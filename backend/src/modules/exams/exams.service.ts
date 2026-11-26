import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AcademicSessionStatus,
  AssessmentScoringMode,
  AssessmentType,
  AttemptStatus,
  ExamStatus,
  FluencyConfigStatus,
  RoleCode,
  ScoringStrategyType,
} from '../../generated/prisma/enums';
import {
  requireSchoolScope,
  resolveTeacherScope,
  schoolScopeOf,
} from '../../common/helpers/access';
import { getFluencyRemarkFromScale } from '../../common/helpers/interpretation';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import { Prisma } from '../../generated/prisma/client';
import { CreateExamDto, QueryExamsDto, UpdateExamDto } from './dto/exam.dto';

import { ScoringService } from '../scoring/scoring.service';
import {
  ScoringPolicyService,
  ScoringPolicyData,
} from '../scoring/scoring-policy.service';

@Injectable()
export class ExamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scoringService: ScoringService,
    private readonly scoringPolicyService: ScoringPolicyService,
  ) {}

  async create(dto: CreateExamDto, actor: AuthenticatedUser) {
    let schoolId: string | null = null;
    if (actor.roleCode === RoleCode.SUPER_ADMIN) {
      schoolId = dto.schoolId ?? actor.schoolId ?? null;
      if (!schoolId && dto.classId) {
        const targetClass = await this.prisma.class.findUnique({
          where: { id: dto.classId },
          select: { schoolId: true },
        });
        if (targetClass?.schoolId) {
          schoolId = targetClass.schoolId;
        }
      }
      if (!schoolId && dto.subjectId) {
        const targetSubject = await this.prisma.subject.findUnique({
          where: { id: dto.subjectId },
          select: { schoolId: true },
        });
        if (targetSubject?.schoolId) {
          schoolId = targetSubject.schoolId;
        }
      }
      if (!schoolId) {
        throw new BadRequestException('schoolId is required');
      }
    } else {
      schoolId = requireSchoolScope(actor);
    }

    const subject = await this.prisma.subject.findFirst({
      where: { id: dto.subjectId, schoolId },
      include: { class: true },
    });
    if (!subject || subject.classId !== dto.classId) {
      throw new BadRequestException('Subject does not belong to this class');
    }

    const cls = await this.prisma.class.findFirst({
      where: { id: dto.classId, schoolId },
    });
    if (!cls) {
      throw new BadRequestException('Class not found in school');
    }

    const armId: string | null = dto.armId ?? null;
    if (armId) {
      const arm = await this.prisma.classArm.findFirst({
        where: { id: armId, classId: cls.id },
      });
      if (!arm) {
        throw new BadRequestException('Class arm does not belong to the class');
      }
    }

    if (
      actor.roleCode === RoleCode.TEACHER ||
      actor.roleCode === RoleCode.FORM_TEACHER
    ) {
      await this.assertTeacherCoverage(actor.id, dto.subjectId, cls.id, armId);
    }

    const { session, term } = await this.resolveSessionTerm(
      schoolId,
      dto.sessionId,
      dto.termId,
    );

    // ── Scoring strategy governance ────────────────────────────────────────
    const policy = await this.scoringPolicyService.getEffectivePolicy(schoolId);
    const resolvedStrategy =
      this.scoringPolicyService.resolveAndValidateStrategy(
        dto.scoringStrategy,
        policy,
        actor,
      );
    if (dto.tcfaKnowledgePct !== undefined || dto.tcfaSpeedPct !== undefined) {
      this.scoringPolicyService.validateStrategyConfig(resolvedStrategy, {
        knowledgePct: dto.tcfaKnowledgePct ?? dto.dynamicKnowledgePct,
        speedPct: dto.tcfaSpeedPct ?? dto.dynamicSpeedPct,
        numberOfBands: dto.tcfaNumberOfBands,
        bonusSequence: dto.tcfaBonusSequence,
      });
    }
    const scoringSnapshotData = this.buildScoringSnapshot(
      resolvedStrategy,
      policy,
      dto,
      0, // totalMarks unknown until questions are added
      0, // totalQuestions unknown until questions are added
    );
    // ─────────────────────────────────────────────────────────────────────────

    const exam = await this.prisma.exam.create({
      data: {
        schoolId,
        subjectId: dto.subjectId,
        classId: cls.id,
        armId,
        teacherId: actor.id,
        sessionId: session.id,
        termId: term.id,
        title: dto.title,
        description: dto.description,
        instructions: dto.instructions,
        assessmentType: dto.assessmentType ?? AssessmentType.EXAMINATION,
        scoringMode: dto.scoringMode ?? AssessmentScoringMode.TCFA_COGNITIVE,
        assessmentWeight: dto.assessmentWeight,
        allowLateSubmission: dto.allowLateSubmission ?? false,
        isLocked: dto.isLocked ?? false,
        examDate: dto.examDate
          ? new Date(dto.examDate)
          : dto.startTime
            ? new Date(dto.startTime)
            : null,
        startTime: dto.startTime
          ? new Date(dto.startTime)
          : dto.examDate
            ? new Date(dto.examDate)
            : null,
        endTime: dto.endTime ? new Date(dto.endTime) : null,
        durationSeconds: dto.durationSeconds ?? 1800,
        perQuestionTimeSeconds: dto.perQuestionTimeSeconds,
        shuffleQuestions: dto.shuffleQuestions ?? false,
        shuffleOptions: dto.shuffleOptions ?? false,
        accessPassword: dto.accessPassword || null,
        speedBonusEnabled: dto.speedBonusEnabled ?? false,
        speedBonusTiers: dto.speedBonusTiers
          ? (dto.speedBonusTiers as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        passMark: dto.passMark,
        correctScore: dto.correctScore,
        wrongDeduction: dto.wrongDeduction,
        timeoutScore: dto.timeoutScore,
        showResultImmediately: dto.showResultImmediately ?? true,
        status: ExamStatus.DRAFT,
        createdById: actor.id,
        // Scoring strategy (null = MANUAL_LEGACY for backward compat)
        scoringStrategy:
          resolvedStrategy !== ScoringStrategyType.MANUAL_LEGACY
            ? resolvedStrategy
            : undefined,
        scoringSnapshot:
          resolvedStrategy !== ScoringStrategyType.MANUAL_LEGACY
            ? (scoringSnapshotData as Prisma.InputJsonValue)
            : Prisma.JsonNull,
      },
      include: {
        subject: { select: { name: true } },
        class: { select: { name: true } },
        arm: { select: { name: true } },
        term: { select: { name: true } },
        session: { select: { name: true } },
      },
    });
    return exam;
  }

  /**
   * Builds a scoring configuration snapshot from policy + DTO overrides.
   * Called at exam creation and refreshed at publish time.
   */
  private buildScoringSnapshot(
    strategy: ScoringStrategyType,
    policy: ScoringPolicyData,
    dto: CreateExamDto | UpdateExamDto,
    totalMarks: number,
    totalQuestions: number,
  ): Record<string, unknown> {
    if (strategy === ScoringStrategyType.MANUAL_LEGACY) {
      return {
        strategy,
        totalMarks,
        totalQuestions,
        speedBonusEnabled: dto.speedBonusEnabled ?? false,
        speedBonusTiers: dto.speedBonusTiers ?? [],
        snapshotVersion: '1.0',
      };
    }

    if (strategy === ScoringStrategyType.TCFA_STANDARD) {
      const useAdminDefaults =
        policy.tcfaVisibility === 'READ_ONLY' ||
        policy.globalMode === 'ENFORCE_ONE_STRATEGY';
      const d = dto as CreateExamDto;
      return {
        strategy,
        totalMarks,
        totalQuestions,
        knowledgePercentage: useAdminDefaults
          ? policy.tcfaKnowledgePct
          : (d.tcfaKnowledgePct ?? policy.tcfaKnowledgePct),
        speedPercentage: useAdminDefaults
          ? policy.tcfaSpeedPct
          : (d.tcfaSpeedPct ?? policy.tcfaSpeedPct),
        numberOfBands: useAdminDefaults
          ? policy.tcfaNumberOfBands
          : (d.tcfaNumberOfBands ?? policy.tcfaNumberOfBands),
        bonusSequence: useAdminDefaults
          ? policy.tcfaBonusSequence
          : (d.tcfaBonusSequence ?? policy.tcfaBonusSequence),
        snapshotVersion: '1.0',
      };
    }

    if (strategy === ScoringStrategyType.DYNAMIC_PERCENTAGE) {
      const useAdminDefaults =
        policy.dynamicVisibility === 'READ_ONLY' ||
        policy.globalMode === 'ENFORCE_ONE_STRATEGY';
      const d = dto as CreateExamDto;
      return {
        strategy,
        totalMarks,
        totalQuestions,
        knowledgePercentage: useAdminDefaults
          ? policy.dynamicKnowledgePct
          : (d.dynamicKnowledgePct ?? policy.dynamicKnowledgePct),
        speedPercentage: useAdminDefaults
          ? policy.dynamicSpeedPct
          : (d.dynamicSpeedPct ?? policy.dynamicSpeedPct),
        decayModel: 'LINEAR',
        snapshotVersion: '1.0',
      };
    }

    return { strategy, totalMarks, totalQuestions, snapshotVersion: '1.0' };
  }

  async findAll(query: QueryExamsDto, actor: AuthenticatedUser) {
    const scope = schoolScopeOf(actor);
    const schoolId =
      query.schoolId &&
      query.schoolId !== 'undefined' &&
      query.schoolId !== 'null'
        ? query.schoolId
        : undefined;

    try {
      await this.autoActivateScheduledExams(scope ?? schoolId);
    } catch {
      // Background activation should never fail findAll
    }

    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit || 20)));
    const classId =
      query.classId && query.classId !== 'undefined' && query.classId !== 'null'
        ? query.classId
        : undefined;
    const subjectId =
      query.subjectId &&
      query.subjectId !== 'undefined' &&
      query.subjectId !== 'null'
        ? query.subjectId
        : undefined;
    const termId =
      query.termId && query.termId !== 'undefined' && query.termId !== 'null'
        ? query.termId
        : undefined;

    const sessionId =
      query.sessionId &&
      query.sessionId !== 'undefined' &&
      query.sessionId !== 'null'
        ? query.sessionId
        : undefined;

    const where: Record<string, unknown> = {};
    if (scope !== null) {
      where['schoolId'] = scope;
    } else if (schoolId) {
      where['schoolId'] = schoolId;
    }

    if (sessionId) {
      where['sessionId'] = sessionId;
    } else if (scope !== null || schoolId) {
      const targetSchoolId = scope ?? schoolId;
      if (
        targetSchoolId &&
        (actor.roleCode === RoleCode.TEACHER ||
          actor.roleCode === RoleCode.STUDENT)
      ) {
        const activeSession = await this.prisma.academicSession.findFirst({
          where: {
            schoolId: targetSchoolId,
            OR: [{ isCurrent: true }, { status: AcademicSessionStatus.ACTIVE }],
          },
          orderBy: [{ isCurrent: 'desc' }, { updatedAt: 'desc' }],
          select: { id: true },
        });
        if (activeSession) {
          where['sessionId'] = activeSession.id;
        } else {
          where['sessionId'] = '__NO_ACTIVE_SESSION__';
        }
      }
    }

    if (actor.roleCode === RoleCode.TEACHER) {
      const teacherScope = await resolveTeacherScope(this.prisma, actor);
      if (teacherScope) {
        where['classId'] = { in: teacherScope.classIds };
        where['subjectId'] = { in: teacherScope.subjectIds };
        if (classId && !teacherScope.classIds.includes(classId)) {
          throw new ForbiddenException('You are not assigned to this class');
        }
        if (subjectId && !teacherScope.subjectIds.includes(subjectId)) {
          throw new ForbiddenException('You are not assigned to this subject');
        }
      } else {
        where['classId'] = { in: [] };
        where['subjectId'] = { in: [] };
      }
    }

    if (classId) where['classId'] = classId;
    if (subjectId) where['subjectId'] = subjectId;
    if (termId) where['termId'] = termId;
    if (
      query.status &&
      query.status !== ('undefined' as unknown) &&
      query.status !== ('null' as unknown)
    ) {
      where['status'] = query.status;
    }
    if (
      query.assessmentType &&
      query.assessmentType !== ('undefined' as unknown) &&
      query.assessmentType !== ('null' as unknown)
    ) {
      where['assessmentType'] = query.assessmentType;
    }
    if (
      query.scoringMode &&
      query.scoringMode !== ('undefined' as unknown) &&
      query.scoringMode !== ('null' as unknown)
    ) {
      where['scoringMode'] = query.scoringMode;
    }
    if (
      query.search &&
      query.search.trim().length > 0 &&
      query.search !== 'undefined' &&
      query.search !== 'null'
    ) {
      where['title'] = { contains: query.search.trim(), mode: 'insensitive' };
    }

    const [total, exams] = await this.prisma.$transaction([
      this.prisma.exam.count({ where }),
      this.prisma.exam.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          subject: { select: { name: true } },
          class: { select: { name: true } },
          arm: { select: { name: true } },
          term: { select: { name: true } },
          session: { select: { name: true } },
          teacher: { select: { firstName: true, lastName: true } },
          _count: { select: { questions: true, attempts: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items: exams.map((e) => ({
        ...e,
        hasPassword: Boolean(
          e.accessPassword && e.accessPassword.trim().length > 0,
        ),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async listForStudent(actor: AuthenticatedUser) {
    const student = await this.prisma.student.findUnique({
      where: { userId: actor.id },
    });
    if (!student || !student.schoolId) return [];

    await this.autoActivateScheduledExams(student.schoolId);

    const activeSession = await this.prisma.academicSession.findFirst({
      where: {
        schoolId: student.schoolId,
        OR: [{ isCurrent: true }, { status: AcademicSessionStatus.ACTIVE }],
      },
      orderBy: [{ isCurrent: 'desc' }, { updatedAt: 'desc' }],
      select: { id: true },
    });

    const studentIds = [actor.id, student.id];

    const exams = await this.prisma.exam.findMany({
      where: {
        OR: [
          {
            schoolId: student.schoolId,
            classId: student.classId,
            ...(activeSession ? { sessionId: activeSession.id } : {}),
            OR: [{ armId: student.armId ?? null }, { armId: null }],
            status: {
              in: [
                ExamStatus.PUBLISHED,
                ExamStatus.LIVE,
                ExamStatus.ACTIVE,
                ExamStatus.SCHEDULED,
              ],
            },
          },
          {
            attempts: {
              some: {
                studentId: { in: studentIds },
              },
            },
          },
        ],
      },
      include: {
        subject: { select: { name: true } },
        class: { select: { name: true } },
        arm: { select: { name: true } },
        _count: { select: { questions: true } },
        attempts: {
          where: { studentId: { in: studentIds } },
          select: { id: true, status: true },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    return exams.map((e) => ({
      ...e,
      accessPassword: undefined,
      hasPassword: Boolean(
        e.accessPassword && e.accessPassword.trim().length > 0,
      ),
    }));
  }

  async listMyResults(actor: AuthenticatedUser) {
    const student = await this.prisma.student.findUnique({
      where: { userId: actor.id },
    });
    const studentIds = student ? [actor.id, student.id] : [actor.id];
    const schoolId = student?.schoolId ?? actor.schoolId;

    const [attempts, activeConfig] = await Promise.all([
      this.prisma.examAttempt.findMany({
        where: {
          studentId: { in: studentIds },
          status: {
            in: [
              AttemptStatus.COMPLETED,
              AttemptStatus.TIMED_OUT,
              AttemptStatus.ABANDONED,
            ],
          },
        },
        include: {
          exam: {
            include: {
              subject: { select: { name: true } },
              class: { select: { name: true } },
            },
          },
          cognitiveResult: true,
        },
        orderBy: { submittedAt: 'desc' },
      }),
      this.prisma.cognitiveFluencyConfiguration.findFirst({
        where: {
          status: FluencyConfigStatus.ACTIVE,
          OR: [{ schoolId: schoolId ?? undefined }, { scope: 'GLOBAL' }],
        },
        orderBy: { activatedAt: 'desc' },
      }),
    ]);

    const gradingScale =
      (activeConfig?.gradingScale as Array<{
        grade: string;
        minScore: number;
        remark: string;
      }>) ?? null;

    return attempts.map((a) => {
      if (a.cognitiveResult) {
        (a.cognitiveResult as unknown as Record<string, unknown>).fluencyLevel =
          getFluencyRemarkFromScale(
            a.cognitiveResult.fluencyScore,
            gradingScale,
          );
      }
      return a;
    });
  }

  async findById(id: string, actor: AuthenticatedUser) {
    const exam = await this.loadExam(id, true);
    await this.assertCanAccess(exam, actor);
    await this.autoActivateScheduledExams(exam.schoolId);

    if (actor.roleCode === RoleCode.STUDENT) {
      const { accessPassword, ...safeExam } = exam;
      return { ...safeExam, hasPassword: Boolean(accessPassword) };
    }
    return { ...exam, hasPassword: Boolean(exam.accessPassword) };
  }

  async update(id: string, dto: UpdateExamDto, actor: AuthenticatedUser) {
    const exam = await this.loadExam(id);
    await this.assertCanManage(exam, actor);
    if (exam.status !== ExamStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT exams can be edited');
    }

    if (dto.sessionId || dto.termId) {
      const { session, term } = await this.resolveSessionTerm(
        exam.schoolId,
        dto.sessionId ?? exam.sessionId,
        dto.termId ?? exam.termId,
      );
      void session;
      if (dto.sessionId) dto.sessionId = session.id;
      if (dto.termId) dto.termId = term.id;
    }

    const data: Prisma.ExamUpdateInput = {
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.instructions !== undefined && { instructions: dto.instructions }),
      ...(dto.assessmentType !== undefined && {
        assessmentType: dto.assessmentType,
      }),
      ...(dto.scoringMode !== undefined && { scoringMode: dto.scoringMode }),
      ...(dto.assessmentWeight !== undefined && {
        assessmentWeight: dto.assessmentWeight,
      }),
      ...(dto.allowLateSubmission !== undefined && {
        allowLateSubmission: dto.allowLateSubmission,
      }),
      ...(dto.isLocked !== undefined && { isLocked: dto.isLocked }),
      ...(dto.examDate !== undefined && {
        examDate: dto.examDate ? new Date(dto.examDate) : null,
      }),
      ...(dto.startTime !== undefined && {
        startTime: dto.startTime ? new Date(dto.startTime) : null,
      }),
      ...(dto.endTime !== undefined && {
        endTime: dto.endTime ? new Date(dto.endTime) : null,
      }),
      ...(dto.sessionId && {
        session: { connect: { id: dto.sessionId } },
      }),
      ...(dto.termId && {
        term: { connect: { id: dto.termId } },
      }),
      ...(dto.durationSeconds !== undefined && {
        durationSeconds: dto.durationSeconds,
      }),
      ...(dto.perQuestionTimeSeconds !== undefined && {
        perQuestionTimeSeconds: dto.perQuestionTimeSeconds,
      }),
      ...(dto.shuffleQuestions !== undefined && {
        shuffleQuestions: dto.shuffleQuestions,
      }),
      ...(dto.shuffleOptions !== undefined && {
        shuffleOptions: dto.shuffleOptions,
      }),
      ...(dto.passMark !== undefined && { passMark: dto.passMark }),
      ...(dto.correctScore !== undefined && { correctScore: dto.correctScore }),
      ...(dto.wrongDeduction !== undefined && {
        wrongDeduction: dto.wrongDeduction,
      }),
      ...(dto.timeoutScore !== undefined && { timeoutScore: dto.timeoutScore }),
      ...(dto.showResultImmediately !== undefined && {
        showResultImmediately: dto.showResultImmediately,
      }),
      ...(dto.accessPassword !== undefined && {
        accessPassword: dto.accessPassword || null,
      }),
      ...(dto.speedBonusEnabled !== undefined && {
        speedBonusEnabled: dto.speedBonusEnabled,
      }),
      ...(dto.speedBonusTiers !== undefined && {
        speedBonusTiers:
          dto.speedBonusTiers && dto.speedBonusTiers.length > 0
            ? (dto.speedBonusTiers as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
      }),
      ...(dto.status !== undefined && { status: dto.status }),
    };

    if (
      dto.scoringStrategy !== undefined ||
      dto.tcfaKnowledgePct !== undefined ||
      dto.dynamicKnowledgePct !== undefined
    ) {
      const policy = await this.scoringPolicyService.getEffectivePolicy(
        exam.schoolId,
      );
      const targetStrategy =
        dto.scoringStrategy ??
        (exam.scoringStrategy as ScoringStrategyType) ??
        ScoringStrategyType.MANUAL_LEGACY;
      const resolvedStrategy =
        this.scoringPolicyService.resolveAndValidateStrategy(
          targetStrategy,
          policy,
          actor,
        );
      if (
        dto.tcfaKnowledgePct !== undefined ||
        dto.tcfaSpeedPct !== undefined
      ) {
        this.scoringPolicyService.validateStrategyConfig(resolvedStrategy, {
          knowledgePct: dto.tcfaKnowledgePct ?? dto.dynamicKnowledgePct,
          speedPct: dto.tcfaSpeedPct ?? dto.dynamicSpeedPct,
          numberOfBands: dto.tcfaNumberOfBands,
          bonusSequence: dto.tcfaBonusSequence,
        });
      }
      const questionsCount = await this.prisma.question.count({
        where: { examId: id, isActive: true },
      });
      const updatedSnapshot = this.buildScoringSnapshot(
        resolvedStrategy,
        policy,
        dto,
        exam.totalMarks,
        questionsCount,
      );
      data.scoringStrategy =
        resolvedStrategy !== ScoringStrategyType.MANUAL_LEGACY
          ? resolvedStrategy
          : null;
      data.scoringSnapshot =
        resolvedStrategy !== ScoringStrategyType.MANUAL_LEGACY
          ? (updatedSnapshot as Prisma.InputJsonValue)
          : Prisma.JsonNull;
    }

    if (dto.correctScore !== undefined || dto.durationSeconds !== undefined) {
      const questions = await this.prisma.question.findMany({
        where: { examId: id, isActive: true },
        select: { marks: true },
      });
      const count = questions.length;
      const correctScore = dto.correctScore ?? exam.correctScore ?? 1;
      const durationSeconds =
        dto.durationSeconds ?? exam.durationSeconds ?? 1800;
      const totalMarks = questions.reduce((sum, q) => {
        const qMark = Number(q.marks);
        if (qMark && qMark !== 1) return sum + qMark;
        return sum + Number(correctScore ?? qMark ?? 1);
      }, 0);
      const perQuestionTimeSeconds =
        count > 0
          ? Math.max(5, Math.round(durationSeconds / count))
          : undefined;

      data.totalMarks = totalMarks;
      if (
        perQuestionTimeSeconds !== undefined &&
        dto.perQuestionTimeSeconds === undefined
      ) {
        data.perQuestionTimeSeconds = perQuestionTimeSeconds;
      }
    }

    await this.prisma.exam.update({
      where: { id },
      data,
    });

    return this.loadExam(id, true);
  }

  private async autoActivateScheduledExams(schoolId?: string) {
    try {
      const now = new Date();
      // 1. Auto-publish/start SCHEDULED exams whose examDate/startTime <= now and have at least 1 question
      const scheduledExams = await this.prisma.exam.findMany({
        where: {
          status: ExamStatus.SCHEDULED,
          ...(schoolId ? { schoolId } : {}),
          OR: [{ examDate: { lte: now } }, { startTime: { lte: now } }],
          questions: { some: { isActive: true } },
        },
        select: { id: true, startTime: true, endTime: true },
      });

      for (const exam of scheduledExams) {
        try {
          const isLiveTime = Boolean(exam.startTime && exam.startTime <= now);
          await this.prisma.exam.update({
            where: { id: exam.id },
            data: {
              status: isLiveTime ? ExamStatus.LIVE : ExamStatus.PUBLISHED,
            },
          });
        } catch {
          // ignore individual update errors
        }
      }

      // 2. Auto-start PUBLISHED exams whose startTime <= now
      const publishedExams = await this.prisma.exam.findMany({
        where: {
          status: ExamStatus.PUBLISHED,
          ...(schoolId ? { schoolId } : {}),
          startTime: { lte: now },
        },
        select: { id: true },
      });

      for (const exam of publishedExams) {
        try {
          await this.prisma.exam.update({
            where: { id: exam.id },
            data: { status: ExamStatus.LIVE },
          });
        } catch {
          // ignore
        }
      }

      // 3. Auto-complete LIVE exams whose endTime <= now
      const expiredLiveExams = await this.prisma.exam.findMany({
        where: {
          status: ExamStatus.LIVE,
          ...(schoolId ? { schoolId } : {}),
          endTime: { lte: now },
        },
        select: { id: true },
      });

      for (const exam of expiredLiveExams) {
        try {
          await this.prisma.exam.update({
            where: { id: exam.id },
            data: { status: ExamStatus.COMPLETED },
          });
        } catch {
          // ignore
        }
      }
    } catch {
      // Background auto activation should never throw
    }
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const exam = await this.loadExam(id);
    await this.assertCanManage(exam, actor);

    // Delete all associated child entities in a safe transaction
    await this.prisma.$transaction(async (tx) => {
      // 1. Delete AI Insights linked to this exam
      await tx.aiInsight.deleteMany({ where: { examId: id } });

      // 2. Delete Reports linked to this exam
      await tx.report.deleteMany({ where: { examId: id } });

      // 3. Delete Cognitive Results linked to this exam
      await tx.cognitiveResult.deleteMany({ where: { examId: id } });

      // 4. Find all attempt IDs for this exam
      const attemptRows = await tx.examAttempt.findMany({
        where: { examId: id },
        select: { id: true },
      });
      const attemptIds = attemptRows.map((a) => a.id);

      if (attemptIds.length > 0) {
        // Delete student answers for these attempts
        await tx.studentAnswer.deleteMany({
          where: { attemptId: { in: attemptIds } },
        });

        // Delete all attempts
        await tx.examAttempt.deleteMany({
          where: { examId: id },
        });
      }

      // 5. Delete all questions for this exam
      await tx.question.deleteMany({
        where: { examId: id },
      });

      // 6. Delete the exam record
      await tx.exam.delete({
        where: { id },
      });
    });

    return { id, deleted: true };
  }

  async publish(id: string, actor: AuthenticatedUser) {
    const exam = await this.loadExam(id);
    await this.assertCanManage(exam, actor);
    if (exam.status !== ExamStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT exams can be published');
    }
    const questions = await this.prisma.question.count({
      where: { examId: id },
    });
    if (questions === 0) {
      throw new BadRequestException(
        'Exam must have at least one question before publishing',
      );
    }
    return this.prisma.exam.update({
      where: { id },
      data: { status: ExamStatus.PUBLISHED },
    });
  }

  async start(id: string, actor: AuthenticatedUser) {
    const exam = await this.loadExam(id);
    await this.assertCanManage(exam, actor);
    if (exam.status !== ExamStatus.PUBLISHED) {
      throw new BadRequestException('Only PUBLISHED exams can be started');
    }
    return this.prisma.exam.update({
      where: { id },
      data: {
        status: ExamStatus.LIVE,
        startTime: exam.startTime ?? new Date(),
      },
    });
  }

  async complete(id: string, actor: AuthenticatedUser) {
    const exam = await this.loadExam(id);
    await this.assertCanManage(exam, actor);
    const completableStatuses: ExamStatus[] = [
      ExamStatus.LIVE,
      ExamStatus.PUBLISHED,
      ExamStatus.ACTIVE,
    ];
    if (!completableStatuses.includes(exam.status)) {
      throw new BadRequestException(
        'Only PUBLISHED or LIVE exams can be completed',
      );
    }
    return this.prisma.exam.update({
      where: { id },
      data: {
        status: ExamStatus.COMPLETED,
        endTime: new Date(),
      },
    });
  }

  async uncomplete(
    id: string,
    actor: AuthenticatedUser,
    dto?: { newEndTime?: Date },
  ) {
    const exam = await this.loadExam(id);
    await this.assertCanManage(exam, actor);
    if (
      actor.roleCode !== RoleCode.SUPER_ADMIN &&
      actor.roleCode !== RoleCode.SCHOOL_ADMIN
    ) {
      throw new ForbiddenException(
        'Only administrators can uncomplete an exam',
      );
    }
    if (exam.status !== ExamStatus.COMPLETED) {
      throw new BadRequestException('Only COMPLETED exams can be uncompleted');
    }
    return this.prisma.exam.update({
      where: { id },
      data: {
        status: ExamStatus.PUBLISHED,
        endTime: dto?.newEndTime ?? null,
      },
    });
  }

  async cancel(id: string, actor: AuthenticatedUser) {
    const exam = await this.loadExam(id);
    await this.assertCanManage(exam, actor);
    if (exam.status === ExamStatus.COMPLETED) {
      throw new BadRequestException('A completed exam cannot be cancelled');
    }
    return this.prisma.exam.update({
      where: { id },
      data: { status: ExamStatus.CANCELLED },
    });
  }

  async listAttempts(examId: string, actor: AuthenticatedUser) {
    const exam = await this.loadExam(examId);
    await this.assertCanAccess(exam, actor);
    const where: Record<string, unknown> = { examId };
    if (actor.roleCode === RoleCode.STUDENT) {
      where.studentId = actor.id;
    }

    const [attempts, activeConfig] = await Promise.all([
      this.prisma.examAttempt.findMany({
        where,
        include: {
          student: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
          cognitiveResult: true,
        },
        orderBy: { submittedAt: 'desc' },
      }),
      this.prisma.cognitiveFluencyConfiguration.findFirst({
        where: {
          status: FluencyConfigStatus.ACTIVE,
          OR: [
            { schoolId: exam.schoolId ?? actor.schoolId ?? undefined },
            { scope: 'GLOBAL' },
          ],
        },
        orderBy: { activatedAt: 'desc' },
      }),
    ]);

    const gradingScale =
      (activeConfig?.gradingScale as Array<{
        grade: string;
        minScore: number;
        remark: string;
      }>) ?? null;

    return attempts.map((a) => {
      if (a.cognitiveResult) {
        (a.cognitiveResult as unknown as Record<string, unknown>).fluencyLevel =
          getFluencyRemarkFromScale(
            a.cognitiveResult.fluencyScore,
            gradingScale,
          );
      }
      return a;
    });
  }

  async findAttempt(
    examId: string,
    attemptId: string,
    actor: AuthenticatedUser,
  ) {
    const exam = await this.loadExam(examId);
    await this.assertCanAccess(exam, actor);
    const attempt = await this.prisma.examAttempt.findFirst({
      where: { id: attemptId, examId },
      include: {
        student: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        answers: {
          include: {
            question: {
              select: {
                id: true,
                questionText: true,
                optionA: true,
                optionB: true,
                optionC: true,
                optionD: true,
                correctAnswer: true,
                marks: true,
                explanation: true,
                timeLimitSeconds: true,
              },
            },
          },
          orderBy: { sequenceOrder: 'asc' },
        },
        cognitiveResult: true,
        exam: {
          select: {
            id: true,
            title: true,
            durationSeconds: true,
            perQuestionTimeSeconds: true,
            speedBonusEnabled: true,
            speedBonusTiers: true,
            totalMarks: true,
            correctScore: true,
            wrongDeduction: true,
            timeoutScore: true,
            scoringStrategy: true,
            scoringSnapshot: true,
          },
        },
      },
    });
    if (!attempt) {
      throw new NotFoundException('Attempt not found');
    }
    if (actor.roleCode === RoleCode.STUDENT) {
      if (attempt.studentId !== actor.id && attempt.student.id !== actor.id) {
        throw new ForbiddenException('You can only view your own exam attempt');
      }
      if (attempt.status === AttemptStatus.IN_PROGRESS) {
        throw new BadRequestException(
          'Exam attempt is still in progress. Results are not available yet.',
        );
      }
    }
    if (attempt.cognitiveResult) {
      const activeConfig =
        await this.prisma.cognitiveFluencyConfiguration.findFirst({
          where: {
            status: FluencyConfigStatus.ACTIVE,
            OR: [
              { schoolId: exam.schoolId ?? actor.schoolId },
              { scope: 'GLOBAL' },
            ],
          },
          orderBy: { activatedAt: 'desc' },
        });
      const gradingScale =
        (activeConfig?.gradingScale as Array<{
          grade: string;
          minScore: number;
          remark: string;
        }>) ?? null;

      (
        attempt.cognitiveResult as unknown as Record<string, unknown>
      ).fluencyLevel = getFluencyRemarkFromScale(
        attempt.cognitiveResult.fluencyScore,
        gradingScale,
      );
    }
    return attempt;
  }

  private async loadExam(id: string, detailed = false) {
    const exam = await this.prisma.exam.findUnique({
      where: { id },
      include: detailed
        ? {
            subject: { select: { name: true } },
            class: { select: { name: true } },
            arm: { select: { name: true } },
            term: { select: { name: true } },
            session: { select: { name: true } },
            teacher: { select: { firstName: true, lastName: true } },
            createdBy: { select: { firstName: true, lastName: true } },
            questions: {
              where: { isActive: true },
              select: {
                id: true,
                examId: true,
                questionText: true,
                optionA: true,
                optionB: true,
                optionC: true,
                optionD: true,
                correctAnswer: true,
                difficultyLevel: true,
                marks: true,
                timeLimitSeconds: true,
                explanation: true,
                sequenceOrder: true,
              },
              orderBy: { sequenceOrder: 'asc' },
            },
            _count: { select: { questions: true, attempts: true } },
          }
        : undefined,
    });
    if (!exam) {
      throw new NotFoundException('Exam not found');
    }
    return exam;
  }

  private async assertCanAccess(
    exam: {
      schoolId: string;
      teacherId: string;
      subjectId: string;
      classId: string;
      armId: string | null;
    },
    actor: AuthenticatedUser,
  ) {
    if (actor.roleCode === RoleCode.SUPER_ADMIN) return;
    if (!actor.schoolId || actor.schoolId !== exam.schoolId) {
      throw new NotFoundException('Exam not found');
    }
    if (actor.roleCode === RoleCode.SCHOOL_ADMIN) return;
    if (
      actor.roleCode === RoleCode.TEACHER ||
      actor.roleCode === RoleCode.FORM_TEACHER
    ) {
      if (exam.teacherId === actor.id) return;
      if (actor.roleCode === RoleCode.FORM_TEACHER) {
        const cls = await this.prisma.class.findFirst({
          where: { id: exam.classId, formTeacherId: actor.id },
        });
        if (cls) return;
      }
      await this.assertTeacherCoverage(
        actor.id,
        exam.subjectId,
        exam.classId,
        exam.armId,
      );
      return;
    }
    if (actor.roleCode === RoleCode.STUDENT) {
      const student = await this.prisma.student.findUnique({
        where: { userId: actor.id },
        select: { classId: true, armId: true },
      });
      if (!student || student.classId !== exam.classId) {
        throw new NotFoundException('Exam not found');
      }
      if (exam.armId && student.armId !== exam.armId) {
        throw new NotFoundException('Exam not found');
      }
      return;
    }
    throw new ForbiddenException('You do not have access to this exam');
  }

  async copy(
    id: string,
    dto: {
      title?: string;
      copyQuestions?: 'none' | 'selected' | 'all';
      questionIds?: string[];
    },
    actor: AuthenticatedUser,
  ) {
    const sourceExam = await this.prisma.exam.findUnique({
      where: { id },
      include: { questions: { orderBy: { sequenceOrder: 'asc' } } },
    });
    if (!sourceExam) throw new NotFoundException('Source exam not found');
    await this.assertCanManage(sourceExam, actor);

    const newExam = await this.prisma.exam.create({
      data: {
        schoolId: sourceExam.schoolId,
        subjectId: sourceExam.subjectId,
        classId: sourceExam.classId,
        armId: sourceExam.armId,
        sessionId: sourceExam.sessionId,
        termId: sourceExam.termId,
        teacherId: actor.id,
        createdById: actor.id,
        title: dto.title ?? `${sourceExam.title} (Copy)`,
        description: sourceExam.description,
        status: ExamStatus.DRAFT,
        examDate: sourceExam.examDate,
        durationSeconds: sourceExam.durationSeconds,
        perQuestionTimeSeconds: sourceExam.perQuestionTimeSeconds,
        shuffleOptions: sourceExam.shuffleOptions,
        passMark: sourceExam.passMark,
        correctScore: sourceExam.correctScore,
        wrongDeduction: sourceExam.wrongDeduction,
        timeoutScore: sourceExam.timeoutScore,
        showResultImmediately: sourceExam.showResultImmediately,
      },
    });

    if (dto.copyQuestions !== 'none' && sourceExam.questions.length > 0) {
      let targetQuestions = sourceExam.questions;
      if (dto.copyQuestions === 'selected' && dto.questionIds?.length) {
        const idSet = new Set(dto.questionIds);
        targetQuestions = sourceExam.questions.filter((q) => idSet.has(q.id));
      }

      for (let i = 0; i < targetQuestions.length; i++) {
        const q = targetQuestions[i];
        await this.prisma.question.create({
          data: {
            examId: newExam.id,
            questionText: q.questionText,
            optionA: q.optionA,
            optionB: q.optionB,
            optionC: q.optionC,
            optionD: q.optionD,
            correctAnswer: q.correctAnswer,
            difficultyLevel: q.difficultyLevel,
            marks: q.marks,
            timeLimitSeconds: q.timeLimitSeconds,
            explanation: q.explanation,
            sequenceOrder: i + 1,
            sourceQuestionId: q.id,
            createdById: actor.id,
          },
        });
      }
    }

    return this.findById(newExam.id, actor);
  }

  async recalculate(
    id: string,
    dto: { passMark?: number; totalScore?: number; reason: string },
    actor: AuthenticatedUser,
  ) {
    if (
      actor.roleCode !== RoleCode.SUPER_ADMIN &&
      actor.roleCode !== RoleCode.SCHOOL_ADMIN
    ) {
      throw new ForbiddenException(
        'Only administrators can recalculate exam grading',
      );
    }
    const exam = await this.loadExam(id);
    await this.assertCanManage(exam, actor);

    const beforeData = { passMark: exam.passMark, status: exam.status };

    if (dto.passMark !== undefined) {
      await this.prisma.exam.update({
        where: { id },
        data: { passMark: dto.passMark },
      });
    }

    const attempts = await this.prisma.examAttempt.findMany({
      where: { examId: id, status: AttemptStatus.COMPLETED },
    });

    for (const attempt of attempts) {
      const answers = await this.prisma.studentAnswer.findMany({
        where: { attemptId: attempt.id },
      });
      const correctCount = answers.filter((a) => a.isCorrect).length;
      const totalQuestions = answers.length;
      const totalMarksObtained = answers.reduce(
        (sum, a) => sum + (a.isCorrect ? (exam.correctScore ?? 1) : 0),
        0,
      );
      const totalMarks = totalQuestions * (exam.correctScore ?? 1);
      const accuracyScore =
        totalQuestions > 0
          ? Math.round((correctCount / totalQuestions) * 100)
          : 0;

      await this.prisma.examAttempt.update({
        where: { id: attempt.id },
        data: {
          totalMarksObtained,
          totalMarks,
          accuracyScore,
        },
      });

      // Re-run scoring pipeline to update Cognitive Fluency, rankings, and analytics
      await this.scoringService.runPipeline(attempt.id);
    }

    await this.prisma.auditLog.create({
      data: {
        userId: actor.id,
        schoolId: actor.schoolId,
        action: 'RECALCULATE_EXAM_GRADING',
        entityType: 'Exam',
        entityId: id,
        beforeData: beforeData,
        afterData: {
          passMark: dto.passMark ?? exam.passMark,
          reason: dto.reason,
          affectedAttempts: attempts.length,
        },
      },
    });

    return {
      examId: id,
      recalculated: true,
      affectedAttemptsCount: attempts.length,
      newPassMark: dto.passMark ?? exam.passMark,
    };
  }

  private async assertCanManage(
    exam: {
      schoolId: string;
      classId: string;
      armId: string | null;
      subjectId: string;
      teacherId: string;
    },
    actor: AuthenticatedUser,
  ) {
    if (actor.roleCode === RoleCode.SUPER_ADMIN) return;
    if (!actor.schoolId || actor.schoolId !== exam.schoolId) {
      throw new NotFoundException('Exam not found');
    }
    if (actor.roleCode === RoleCode.SCHOOL_ADMIN) return;
    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      if (scope && scope.subjectIds.includes(exam.subjectId)) {
        return;
      }
      throw new ForbiddenException(
        'You do not have permission to manage exams for this subject',
      );
    }
    throw new ForbiddenException('You cannot manage this exam');
  }

  private async assertTeacherCoverage(
    teacherId: string,
    subjectId: string,
    classId: string,
    armId: string | null,
  ) {
    const assignment = await this.prisma.teacherAssignment.findFirst({
      where: {
        teacherId,
        subjectId,
        classId,
        isActive: true,
        ...(armId ? { armId } : {}),
      },
    });
    if (!assignment) {
      throw new ForbiddenException(
        'You are not assigned to teach this class/arm/subject',
      );
    }
  }

  private async resolveSessionTerm(
    schoolId: string,
    sessionId?: string,
    termId?: string,
  ) {
    if (sessionId && termId) {
      const session = await this.prisma.academicSession.findFirst({
        where: { id: sessionId, schoolId },
      });
      if (!session) throw new BadRequestException('Session not found');
      const term = await this.prisma.term.findFirst({
        where: { id: termId, sessionId: session.id },
      });
      if (!term) throw new BadRequestException('Term not found');
      return { session, term };
    }

    const session = await this.prisma.academicSession.findFirst({
      where: { schoolId },
      orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
      include: { terms: { orderBy: { isCurrent: 'desc' }, take: 1 } },
    });
    if (!session) {
      throw new BadRequestException(
        'No academic session exists for this school. Create a session first.',
      );
    }
    const term =
      session.terms[0] ??
      (await this.prisma.term.findFirst({
        where: { sessionId: session.id },
        orderBy: { sequence: 'asc' },
      }));
    if (!term) {
      throw new BadRequestException(
        'No term exists for this session. Create a term first.',
      );
    }
    return { session, term };
  }
}
