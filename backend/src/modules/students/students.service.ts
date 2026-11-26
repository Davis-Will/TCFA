import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { Prisma } from '../../generated/prisma/client';
import {
  AcademicSessionStatus,
  FluencyConfigStatus,
  Gender,
  RoleCode,
  UserStatus,
} from '../../generated/prisma/enums';
import { PrismaService } from '../../prisma/prisma.service';
import {
  assertStudentAccess,
  assertSameSchool,
  requireSchoolScope,
  resolveAccessFilter,
  resolveSchoolId,
  resolveTeacherScope,
} from '../../common/helpers/access';
import { getFluencyRemarkFromScale } from '../../common/helpers/interpretation';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import {
  BulkCreateStudentsDto,
  CreateStudentDto,
  QueryStudentsDto,
  TransferStudentDto,
  UpdateStudentDto,
} from './dto/student.dto';
import {
  aggregatePeriodMetrics,
  CfiWeights,
  DEFAULT_CFI_WEIGHTS,
  PeriodQuestionItem,
} from '../scoring/scoring.service';

interface ProfileAttempt {
  id: string;
  examId: string;
  studentId: string;
  status: string;
  startedAt: Date | null;
  submittedAt: Date | null;
  createdAt: Date;
  totalTimeSpentSeconds: number;
  totalAnswered: number;
  totalCorrect: number;
  totalTimeouts: number;
  totalMarksObtained: number;
  totalMarks: number;
  accuracyScore: number;
  speedScore: number;
  efficiencyScore: number;
  fluencyScore: number;
  exam: {
    id: string;
    title: string;
    subjectId: string;
    subject: { id: string; name: string };
    class: { id: string; name: string };
    term: { id: string; name: string };
    session: { id: string; name: string };
    totalMarks: number;
    correctScore?: number | null;
    durationSeconds: number;
    perQuestionTimeSeconds?: number | null;
  };
  cognitiveResult?: {
    accuracy: number;
    speedSeconds: number;
    speedScore?: number;
    efficiency: number;
    fluencyScore: number;
    fluencyLevel: string;
  } | null;
  answers: {
    id: string;
    isAnswered: boolean;
    isCorrect: boolean;
    timedOut: boolean;
    timeTakenSeconds: number | null;
    marksAwarded?: number | null;
    speedBonusAwarded?: number | null;
    question?: {
      timeLimitSeconds?: number | null;
      marks?: number;
    } | null;
  }[];
}

@Injectable()
export class StudentsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: QueryStudentsDto, actor: AuthenticatedUser) {
    const where: Prisma.StudentWhereInput = {};
    if (actor.roleCode === RoleCode.SUPER_ADMIN) {
      if (
        query.schoolId &&
        query.schoolId !== 'undefined' &&
        query.schoolId !== 'null'
      ) {
        where.schoolId = query.schoolId;
      }
    } else {
      const accessFilter = await resolveAccessFilter(this.prisma, actor);
      if (accessFilter?.schoolId) {
        where.schoolId = accessFilter.schoolId;
      }
    }

    const classId =
      query.classId && query.classId !== 'undefined' && query.classId !== 'null'
        ? query.classId
        : undefined;
    const armId =
      query.armId && query.armId !== 'undefined' && query.armId !== 'null'
        ? query.armId
        : undefined;

    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      const classIds = scope?.classIds ?? [];
      const armIds = scope?.classArmIds ?? [];
      if (classId && !classIds.includes(classId)) {
        throw new NotFoundException('Students not found');
      }
      if (armId && !armIds.includes(armId)) {
        throw new NotFoundException('Students not found');
      }
      where.classId = { in: classIds };
    }

    if (classId) {
      where.classId = classId;
    }
    if (armId) {
      where.armId = armId;
    }
    if (
      query.search &&
      query.search.trim().length > 0 &&
      query.search !== 'undefined' &&
      query.search !== 'null'
    ) {
      where.user = {
        OR: [
          { firstName: { contains: query.search.trim(), mode: 'insensitive' } },
          { lastName: { contains: query.search.trim(), mode: 'insensitive' } },
          {
            admissionNumber: {
              contains: query.search.trim(),
              mode: 'insensitive',
            },
          },
        ],
      };
    }

    const limit = query.limit
      ? Math.min(1000, Math.max(1, Number(query.limit)))
      : undefined;
    const page = query.page ? Math.max(1, Number(query.page)) : undefined;
    const skip = page && limit ? (page - 1) * limit : undefined;

    return this.prisma.student.findMany({
      where,
      include: this.studentInclude(),
      orderBy: { user: { lastName: 'asc' } },
      ...(limit ? { take: limit } : {}),
      ...(skip !== undefined ? { skip } : {}),
    });
  }

  async create(dto: CreateStudentDto, actor: AuthenticatedUser) {
    const schoolId = await resolveSchoolId(this.prisma, actor, dto.schoolId);

    const cls = await this.prisma.class.findFirst({
      where: { id: dto.classId, schoolId },
      select: { id: true },
    });
    if (!cls) {
      throw new BadRequestException('Class not found in this school');
    }

    const armId = await this.resolveArmId(cls.id, dto.armId);
    const session = await this.resolveSession(schoolId);

    const role = await this.prisma.role.findUnique({
      where: { code: RoleCode.STUDENT },
      select: { id: true },
    });
    if (!role) {
      throw new BadRequestException('Student role not found');
    }

    const passwordHash = await bcrypt.hash(dto.password ?? 'Student@2026', 12);
    const email = dto.email.toLowerCase().trim();
    const username = dto.username.trim();

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            schoolId,
            roleId: role.id,
            firstName: dto.firstName,
            lastName: dto.lastName,
            email,
            username,
            passwordHash,
            phone: dto.phone ?? null,
            admissionNumber: dto.admissionNumber ?? null,
            dateOfBirth: dto.dateOfBirth ?? null,
            gender: dto.gender ?? null,
            status: UserStatus.ACTIVE,
            isActive: true,
          },
          select: { id: true },
        });

        const student = await tx.student.create({
          data: {
            userId: user.id,
            schoolId,
            classId: cls.id,
            armId,
            admissionNumber: dto.admissionNumber ?? null,
          },
          select: { id: true },
        });

        await tx.schoolUser.create({
          data: { schoolId, userId: user.id },
        });

        await tx.studentClassHistory.create({
          data: {
            studentId: user.id,
            schoolId,
            sessionId: session.id,
            classId: cls.id,
            armId,
            startDate: new Date(),
          },
        });

        return student.id;
      });

      return this.findOne(created, actor);
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException('Email or username already in use');
      }
      throw error;
    }
  }

  async bulkCreate(dto: BulkCreateStudentsDto, actor: AuthenticatedUser) {
    if (!dto.students || dto.students.length === 0) {
      throw new BadRequestException('No student records provided in payload');
    }

    let schoolId: string;
    if (actor.roleCode === RoleCode.SUPER_ADMIN) {
      if (dto.schoolId) {
        schoolId = dto.schoolId;
      } else {
        const cls = await this.prisma.class.findUnique({
          where: { id: dto.classId },
          select: { schoolId: true },
        });
        if (!cls) throw new BadRequestException('Class not found');
        schoolId = cls.schoolId;
      }
    } else {
      schoolId = requireSchoolScope(actor);
    }

    const cls = await this.prisma.class.findFirst({
      where: { id: dto.classId, schoolId },
      select: { id: true, name: true },
    });
    if (!cls) {
      throw new BadRequestException('Class not found in this school');
    }

    const armId = await this.resolveArmId(cls.id, dto.armId);
    const session = await this.resolveSession(schoolId);

    const role = await this.prisma.role.findUnique({
      where: { code: RoleCode.STUDENT },
      select: { id: true },
    });
    if (!role) {
      throw new BadRequestException('Student role not found');
    }

    const defaultPassword = 'Student@2026';
    const defaultPasswordHash = await bcrypt.hash(defaultPassword, 12);

    const created: Array<{
      id: string;
      firstName: string;
      lastName: string;
      email: string;
      username: string;
      admissionNumber: string | null;
      temporaryPassword: string;
    }> = [];

    const errors: Array<{
      row: number;
      name: string;
      error: string;
    }> = [];

    for (let i = 0; i < dto.students.length; i++) {
      const row = dto.students[i];
      const rowNum = i + 1;
      const firstName = row.firstName?.trim();
      const lastName = row.lastName?.trim();

      if (!firstName || !lastName) {
        errors.push({
          row: rowNum,
          name: `${firstName || ''} ${lastName || ''}`.trim() || 'Unknown',
          error: 'First name and last name are required',
        });
        continue;
      }

      // Clean or auto-generate email
      let email = row.email?.toLowerCase().trim();
      if (!email) {
        const cleanFirst = firstName.toLowerCase().replace(/[^a-z0-9]/g, '');
        const cleanLast = lastName.toLowerCase().replace(/[^a-z0-9]/g, '');
        const suffix = Math.floor(1000 + Math.random() * 9000);
        email = `${cleanFirst}.${cleanLast}${suffix}@student.spip.local`;
      }

      // Clean or auto-generate username
      let username = row.username?.trim();
      if (!username) {
        const cleanFirst = firstName.toLowerCase().replace(/[^a-z0-9]/g, '');
        const cleanLast = lastName.toLowerCase().replace(/[^a-z0-9]/g, '');
        const suffix = Math.floor(1000 + Math.random() * 9000);
        username = `${cleanFirst}${cleanLast}${suffix}`;
      }

      const rawPassword = row.password?.trim() || defaultPassword;
      const passHash =
        rawPassword === defaultPassword
          ? defaultPasswordHash
          : await bcrypt.hash(rawPassword, 12);

      const admissionNumber = row.admissionNumber?.trim() || null;
      const phone = row.phone?.trim() || null;

      let gender: Gender | null = null;
      if (row.gender) {
        const gUpper = row.gender.trim().toUpperCase();
        if (gUpper === 'MALE' || gUpper === 'M') gender = Gender.MALE;
        else if (gUpper === 'FEMALE' || gUpper === 'F') gender = Gender.FEMALE;
        else if (gUpper === 'OTHER' || gUpper === 'O') gender = Gender.OTHER;
      }

      let dateOfBirth: Date | null = null;
      if (row.dateOfBirth) {
        const parsedDate = new Date(row.dateOfBirth);
        if (!isNaN(parsedDate.getTime())) {
          dateOfBirth = parsedDate;
        }
      }

      try {
        const newStudentId = await this.prisma.$transaction(async (tx) => {
          const existing = await tx.user.findFirst({
            where: { OR: [{ email }, { username }] },
            select: { id: true, email: true, username: true },
          });
          if (existing) {
            throw new Error(
              existing.email === email
                ? `Email '${email}' already registered`
                : `Username '${username}' already in use`,
            );
          }

          const user = await tx.user.create({
            data: {
              schoolId,
              roleId: role.id,
              firstName,
              lastName,
              email,
              username,
              passwordHash: passHash,
              phone,
              admissionNumber,
              dateOfBirth,
              gender,
              status: UserStatus.ACTIVE,
              isActive: true,
              mustChangePassword: true,
            },
            select: { id: true },
          });

          const student = await tx.student.create({
            data: {
              userId: user.id,
              schoolId,
              classId: cls.id,
              armId,
              admissionNumber,
            },
            select: { id: true },
          });

          await tx.schoolUser.create({
            data: { schoolId, userId: user.id },
          });

          await tx.studentClassHistory.create({
            data: {
              studentId: user.id,
              schoolId,
              sessionId: session.id,
              classId: cls.id,
              armId,
              startDate: new Date(),
            },
          });

          return student.id;
        });

        created.push({
          id: newStudentId,
          firstName,
          lastName,
          email,
          username,
          admissionNumber,
          temporaryPassword: rawPassword,
        });
      } catch (err: unknown) {
        errors.push({
          row: rowNum,
          name: `${firstName} ${lastName}`,
          error:
            err instanceof Error
              ? err.message
              : 'Failed to create student account',
        });
      }
    }

    return {
      message: `Bulk student import completed. ${created.length} created, ${errors.length} failed.`,
      totalSubmitted: dto.students.length,
      createdCount: created.length,
      failedCount: errors.length,
      created,
      errors,
    };
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    await assertStudentAccess(this.prisma, id, actor);

    const student = await this.prisma.student.findFirst({
      where: {
        OR: [{ id }, { userId: id }],
      },
      include: this.studentDetailInclude(),
    });
    if (!student) {
      throw new NotFoundException('Student not found');
    }

    return student;
  }

  async getProfile(id: string, actor: AuthenticatedUser, termId?: string) {
    const student = await this.findOne(id, actor);
    const userId = student.userId;

    const school = await this.prisma.school.findUnique({
      where: { id: student.schoolId },
      select: {
        id: true,
        name: true,
        code: true,
        logoUrl: true,
        motto: true,
        section: true,
        address: true,
        phone: true,
        email: true,
      },
    });

    const session = await this.prisma.academicSession.findFirst({
      where: {
        schoolId: student.schoolId,
        OR: [{ isCurrent: true }, { status: AcademicSessionStatus.ACTIVE }],
      },
      orderBy: [{ isCurrent: 'desc' }, { updatedAt: 'desc' }],
      select: { id: true, name: true },
    });

    const availableTerms = await this.prisma.term.findMany({
      where: session
        ? { sessionId: session.id, schoolId: student.schoolId }
        : { session: { schoolId: student.schoolId } },
      select: {
        id: true,
        name: true,
        isCurrent: true,
        sequence: true,
        session: { select: { id: true, name: true } },
      },
      orderBy: { sequence: 'asc' },
    });

    let teacherSubjectIds: string[] | null = null;
    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      teacherSubjectIds = scope ? scope.subjectIds : [];
    }

    const subjectsWhere: Prisma.SubjectWhereInput = {
      classId: student.classId,
      ...(teacherSubjectIds !== null ? { id: { in: teacherSubjectIds } } : {}),
    };

    const subjects = await this.prisma.subject.findMany({
      where: subjectsWhere,
      include: {
        teacherAssignments: {
          where: { isActive: true },
          include: {
            teacher: { select: { id: true, firstName: true, lastName: true } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const attemptWhere: Prisma.ExamAttemptWhereInput = {
      studentId: userId,
      ...(teacherSubjectIds !== null
        ? {
            exam: {
              subjectId: { in: teacherSubjectIds },
              ...(termId ? { termId } : {}),
            },
          }
        : termId
          ? { exam: { termId } }
          : {}),
    };

    const attempts = await this.prisma.examAttempt.findMany({
      where: attemptWhere,
      include: {
        exam: {
          select: {
            id: true,
            title: true,
            subjectId: true,
            subject: { select: { id: true, name: true } },
            class: { select: { id: true, name: true } },
            term: { select: { id: true, name: true } },
            session: { select: { id: true, name: true } },
            totalMarks: true,
            correctScore: true,
            durationSeconds: true,
            perQuestionTimeSeconds: true,
          },
        },
        cognitiveResult: true,
        answers: {
          select: {
            id: true,
            isAnswered: true,
            isCorrect: true,
            timedOut: true,
            timeTakenSeconds: true,
            marksAwarded: true,
            speedBonusAwarded: true,
            question: {
              select: {
                timeLimitSeconds: true,
                marks: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const typedAttempts: ProfileAttempt[] = attempts;

    const completedAttempts = typedAttempts.filter(
      (a) =>
        a.status === 'COMPLETED' &&
        a.cognitiveResult !== null &&
        a.cognitiveResult !== undefined,
    );
    const inProgressAttempts = typedAttempts.filter(
      (a) => a.status === 'IN_PROGRESS',
    );
    const abandonedAttempts = typedAttempts.filter(
      (a) => a.status === 'TIMED_OUT' || a.status === 'ABANDONED',
    );

    let totalQuestions = 0;
    let totalAnswered = 0;
    let totalCorrect = 0;
    let totalIncorrect = 0;
    let totalTimeouts = 0;

    for (const a of typedAttempts) {
      totalQuestions += a.answers.length;
      for (const ans of a.answers) {
        if (ans.isAnswered) {
          totalAnswered++;
          if (ans.isCorrect) totalCorrect++;
          else totalIncorrect++;
        } else if (ans.timedOut) {
          totalTimeouts++;
        }
      }
    }

    const completedCount = completedAttempts.length;
    const allQuestionItems: PeriodQuestionItem[] = completedAttempts.flatMap(
      (a) => {
        const defaultLimit =
          a.exam.perQuestionTimeSeconds ??
          (a.exam.durationSeconds > 0 && a.answers.length > 0
            ? Math.round(a.exam.durationSeconds / a.answers.length)
            : 30);
        return a.answers.map((ans) => {
          const qLimit = ans.question?.timeLimitSeconds ?? defaultLimit;
          const qUsed =
            ans.isAnswered && ans.timeTakenSeconds !== null
              ? ans.timeTakenSeconds
              : ans.timedOut
                ? qLimit
                : (ans.timeTakenSeconds ?? qLimit);
          const rawMarks = Number(ans.question?.marks ?? 1);
          const multiplier = Number(a.exam.correctScore ?? 1);
          const questionTotalMarks = rawMarks * multiplier;
          const marksAwarded =
            ans.marksAwarded != null && Number(ans.marksAwarded) > 0
              ? Number(ans.marksAwarded)
              : ans.isCorrect
                ? questionTotalMarks
                : 0;

          return {
            isAnswered: ans.isAnswered,
            isCorrect: ans.isCorrect,
            timedOut: ans.timedOut,
            timeUsed: qUsed,
            timeLimit: qLimit,
            marks: questionTotalMarks,
            marksAwarded,
            speedBonusAwarded: Number(ans.speedBonusAwarded ?? 0),
            totalMarks: questionTotalMarks,
          };
        });
      },
    );

    const activeConfig =
      await this.prisma.cognitiveFluencyConfiguration.findFirst({
        where: {
          status: FluencyConfigStatus.ACTIVE,
          OR: [{ schoolId: student.schoolId }, { scope: 'GLOBAL' }],
        },
        orderBy: { activatedAt: 'desc' },
      });

    const cfiWeights: CfiWeights = {
      accuracyWeight:
        activeConfig?.accuracyWeight ?? DEFAULT_CFI_WEIGHTS.accuracyWeight,
      speedWeight: activeConfig?.speedWeight ?? DEFAULT_CFI_WEIGHTS.speedWeight,
      consistencyWeight:
        activeConfig?.consistencyWeight ??
        DEFAULT_CFI_WEIGHTS.consistencyWeight,
    };

    const gradingScale =
      (activeConfig?.gradingScale as Array<{
        grade: string;
        minScore: number;
        remark: string;
      }>) ?? null;

    const overallAgg = aggregatePeriodMetrics(allQuestionItems, cfiWeights);
    const overallAccuracy =
      overallAgg.accuracyPct !== null
        ? Math.round(overallAgg.accuracyPct * 10) / 10
        : null;
    const avgResponseSpeed =
      overallAgg.averageResponseTimeSeconds !== null
        ? Math.round(overallAgg.averageResponseTimeSeconds * 10) / 10
        : null;
    const avgEfficiency =
      overallAgg.consistencyScore !== null
        ? Math.round(overallAgg.consistencyScore * 10) / 10
        : null;
    const overallFluencyScore =
      overallAgg.periodCfi !== null
        ? Math.round(overallAgg.periodCfi * 10) / 10
        : null;
    const overallFluencyLevel =
      overallFluencyScore !== null
        ? getFluencyRemarkFromScale(overallFluencyScore, gradingScale)
        : 'N/A';

    // Subject breakdown using aggregatePeriodMetrics
    const subjectQItemsMap = new Map<
      string,
      { name: string; items: PeriodQuestionItem[]; examsCount: number }
    >();

    for (const a of completedAttempts) {
      const sub = a.exam.subject;
      if (!sub) continue;
      const defaultLimit =
        a.exam.perQuestionTimeSeconds ??
        (a.exam.durationSeconds > 0 && a.answers.length > 0
          ? Math.round(a.exam.durationSeconds / a.answers.length)
          : 30);
      const qItems: PeriodQuestionItem[] = a.answers.map((ans) => {
        const qLimit = ans.question?.timeLimitSeconds ?? defaultLimit;
        const qUsed =
          ans.isAnswered && ans.timeTakenSeconds !== null
            ? ans.timeTakenSeconds
            : ans.timedOut
              ? qLimit
              : (ans.timeTakenSeconds ?? qLimit);
        const rawMarks = Number(ans.question?.marks ?? 1);
        const multiplier = Number(a.exam.correctScore ?? 1);
        const questionTotalMarks = rawMarks * multiplier;
        const marksAwarded =
          ans.marksAwarded != null && Number(ans.marksAwarded) > 0
            ? Number(ans.marksAwarded)
            : ans.isCorrect
              ? questionTotalMarks
              : 0;

        return {
          isAnswered: ans.isAnswered,
          isCorrect: ans.isCorrect,
          timedOut: ans.timedOut,
          timeUsed: qUsed,
          timeLimit: qLimit,
          marks: questionTotalMarks,
          marksAwarded,
          speedBonusAwarded: Number(ans.speedBonusAwarded ?? 0),
          totalMarks: questionTotalMarks,
        };
      });

      const prev = subjectQItemsMap.get(sub.id) ?? {
        name: sub.name,
        items: [],
        examsCount: 0,
      };
      prev.examsCount++;
      prev.items.push(...qItems);
      subjectQItemsMap.set(sub.id, prev);
    }

    const subjectPerformance = Array.from(subjectQItemsMap.entries()).map(
      ([id, s]) => {
        const subAgg = aggregatePeriodMetrics(s.items, cfiWeights);
        const subFluency =
          subAgg.periodCfi !== null
            ? Math.round(subAgg.periodCfi * 10) / 10
            : null;
        return {
          subjectId: id,
          name: s.name,
          examsCount: s.examsCount,
          accuracy:
            subAgg.accuracyPct !== null
              ? Math.round(subAgg.accuracyPct * 10) / 10
              : null,
          speedScore:
            subAgg.speedScore !== null
              ? Math.round(subAgg.speedScore * 10) / 10
              : null,
          speedSeconds:
            subAgg.averageResponseTimeSeconds !== null
              ? Math.round(subAgg.averageResponseTimeSeconds * 10) / 10
              : null,
          fluencyScore: subFluency,
          fluencyLevel:
            subFluency !== null
              ? getFluencyRemarkFromScale(subFluency, gradingScale)
              : 'N/A',
        };
      },
    );

    // Strengths & Needs Attention
    const strengths = subjectPerformance
      .filter((s) => (s.accuracy ?? 0) >= 70 || (s.fluencyScore ?? 0) >= 70)
      .map((s) => s.name);
    const areasRequiringAttention = subjectPerformance
      .filter(
        (s) =>
          (s.accuracy !== null && s.accuracy < 50) ||
          (s.speedSeconds !== null && s.speedSeconds > 20),
      )
      .map(
        (s) =>
          `${s.name} (${s.accuracy}% accuracy, ${s.speedSeconds}s avg response)`,
      );

    // Timeline entries
    const timeline = completedAttempts.map((a) => {
      const times = a.answers
        .filter((ans) => ans.isAnswered && ans.timeTakenSeconds !== null)
        .map((ans) => ans.timeTakenSeconds!);
      const fastest = times.length > 0 ? Math.min(...times) : 0;
      const slowest = times.length > 0 ? Math.max(...times) : 0;
      const expectedPerQuestionSeconds =
        a.exam.perQuestionTimeSeconds ??
        (a.answers.length > 0
          ? Math.round(a.exam.durationSeconds / a.answers.length)
          : 60);
      const totalExpectedTimeSeconds =
        a.exam.durationSeconds > 0
          ? a.exam.durationSeconds
          : expectedPerQuestionSeconds * a.answers.length;

      const answersSpeedBonus = a.answers.reduce(
        (sum, ans) => sum + Number(ans.speedBonusAwarded ?? 0),
        0,
      );
      const speedScoreEarned = answersSpeedBonus;
      const totalPossible = a.totalMarks || a.exam.totalMarks || 100;
      const totalEarnedScore = Math.min(
        totalPossible,
        Number((Number(a.totalMarksObtained) + speedScoreEarned).toFixed(2)),
      );

      const rawFluencyScore = a.cognitiveResult?.fluencyScore ?? a.fluencyScore;
      const parsedFluencyScore =
        rawFluencyScore !== null && rawFluencyScore !== undefined
          ? Math.round(Number(rawFluencyScore) * 10) / 10
          : null;
      const dynamicFluencyLevel =
        parsedFluencyScore !== null
          ? getFluencyRemarkFromScale(parsedFluencyScore, gradingScale)
          : 'N/A';

      return {
        attemptId: a.id,
        examId: a.exam.id,
        examTitle: a.exam.title,
        subjectName: a.exam.subject.name,
        className: a.exam.class.name,
        termName: a.exam.term.name,
        sessionName: a.exam.session.name,
        date: a.submittedAt ?? a.createdAt,
        startTime: a.startedAt,
        submitTime: a.submittedAt,
        durationSeconds: a.totalTimeSpentSeconds,
        expectedPerQuestionSeconds,
        totalExpectedTimeSeconds,
        totalQuestions: a.answers.length,
        questionsAnswered: a.totalAnswered,
        questionsUnanswered: a.answers.length - a.totalAnswered,
        correctAnswers: a.totalCorrect,
        incorrectAnswers: a.totalAnswered - a.totalCorrect,
        score: totalEarnedScore,
        totalMarks: totalPossible,
        accuracy: a.cognitiveResult?.accuracy ?? a.accuracyScore,
        speedScore:
          a.cognitiveResult?.speedScore != null
            ? Math.round(a.cognitiveResult.speedScore * 10) / 10
            : a.speedScore != null
              ? Math.round(a.speedScore * 10) / 10
              : null,
        averageResponseTimeSeconds: a.cognitiveResult?.speedSeconds ?? 0,
        fastestResponseSeconds: fastest,
        slowestResponseSeconds: slowest,
        efficiencyScore: a.cognitiveResult?.efficiency ?? a.efficiencyScore,
        fluencyScore: parsedFluencyScore,
        fluencyLevel: dynamicFluencyLevel,
      };
    });

    return {
      availableTerms,
      selectedTermId: termId ?? null,
      student: {
        id: student.id,
        userId: student.userId,
        firstName: student.user.firstName,
        lastName: student.user.lastName,
        email: student.user.email,
        username: student.user.username,
        admissionNumber:
          student.admissionNumber ?? student.user.admissionNumber,
        phone: student.user.phone,
        gender: student.user.gender,
        dateOfBirth: student.user.dateOfBirth,
        school: school ?? { id: student.schoolId, name: 'School', code: 'SCH' },
        currentClass: student.class,
        currentArm: student.arm,
        currentSession: session,
      },
      classHistories: student.user.classHistories ?? [],
      subjects: subjects.map((sub) => ({
        id: sub.id,
        name: sub.name,
        description: sub.description,
        teachers: sub.teacherAssignments.map((ta) => ta.teacher),
      })),
      overallMetrics: {
        totalExams: attempts.length,
        completedExams: completedCount,
        inProgressExams: inProgressAttempts.length,
        abandonedExams: abandonedAttempts.length,
        totalQuestionsAttempted: totalQuestions,
        totalQuestionsAnswered: totalAnswered,
        totalQuestionsUnanswered: totalQuestions - totalAnswered,
        totalCorrectAnswers: totalCorrect,
        totalIncorrectAnswers: totalIncorrect,
        totalTimeouts,
        overallAccuracy,
        overallSpeedScore:
          overallAgg.speedScore !== null
            ? Math.round(overallAgg.speedScore * 10) / 10
            : null,
        averageResponseSpeedSeconds: avgResponseSpeed,
        averageEfficiencyScore: avgEfficiency,
        overallFluencyScore,
        overallFluencyLevel,
      },
      subjectPerformance,
      strengths,
      areasRequiringAttention,
      timeline,
    };
  }

  async update(id: string, dto: UpdateStudentDto, actor: AuthenticatedUser) {
    const student = await this.findStudent(id, actor);

    const data: Prisma.UserUpdateInput = {};
    if (dto.firstName !== undefined) data.firstName = dto.firstName;
    if (dto.lastName !== undefined) data.lastName = dto.lastName;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.username !== undefined) data.username = dto.username;
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.admissionNumber !== undefined)
      data.admissionNumber = dto.admissionNumber;
    if (dto.gender !== undefined) data.gender = dto.gender;
    if (dto.dateOfBirth !== undefined) data.dateOfBirth = dto.dateOfBirth;

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: student.userId },
          data,
        });
        if (dto.admissionNumber !== undefined) {
          await tx.student.update({
            where: { id: student.id },
            data: { admissionNumber: dto.admissionNumber },
          });
        }
      });

      return this.findOne(id, actor);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException('Email or username already in use');
      }
      throw error;
    }
  }

  async transfer(
    id: string,
    dto: TransferStudentDto,
    actor: AuthenticatedUser,
  ) {
    const student = await this.findStudent(id, actor);

    const cls = await this.prisma.class.findFirst({
      where: { id: dto.classId, schoolId: student.schoolId },
      select: { id: true },
    });
    if (!cls) {
      throw new BadRequestException('Class not found in this school');
    }

    const armId = await this.resolveArmId(cls.id, dto.armId);
    const session = await this.resolveSession(student.schoolId);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.studentClassHistory.updateMany({
        where: { studentId: student.userId, endDate: null },
        data: { endDate: now },
      });
      await tx.studentClassHistory.create({
        data: {
          studentId: student.userId,
          schoolId: student.schoolId,
          sessionId: session.id,
          classId: cls.id,
          armId,
          startDate: now,
        },
      });
      await tx.student.update({
        where: { id: student.id },
        data: { classId: cls.id, armId },
      });
    });

    return this.findOne(id, actor);
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const student = await this.findStudent(id, actor);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: student.userId },
        data: { isActive: false },
      }),
      this.prisma.student.update({
        where: { id: student.id },
        data: { isActive: false },
      }),
    ]);
    return { id };
  }

  private async findStudent(id: string, actor: AuthenticatedUser) {
    const student = await this.prisma.student.findUnique({
      where: { id },
      select: { id: true, userId: true, schoolId: true, classId: true },
    });
    if (!student) {
      throw new NotFoundException('Student not found');
    }
    assertSameSchool(actor, student.schoolId, 'Student');
    return student;
  }

  private async resolveArmId(classId: string, armId?: string) {
    if (!armId) {
      return null;
    }
    const arm = await this.prisma.classArm.findFirst({
      where: { id: armId, classId },
      select: { id: true },
    });
    if (!arm) {
      throw new BadRequestException('Class arm not found in this class');
    }
    return arm.id;
  }

  private async resolveSession(schoolId: string) {
    const current = await this.prisma.academicSession.findFirst({
      where: { schoolId, isCurrent: true },
      orderBy: { startDate: 'desc' },
      select: { id: true },
    });
    if (current) {
      return current;
    }
    const latest = await this.prisma.academicSession.findFirst({
      where: { schoolId },
      orderBy: { startDate: 'desc' },
      select: { id: true },
    });
    if (latest) {
      return latest;
    }
    throw new BadRequestException('No academic session exists for this school');
  }

  private studentInclude() {
    return {
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          username: true,
          admissionNumber: true,
          phone: true,
        },
      },
      class: { select: { id: true, name: true } },
      arm: { select: { id: true, name: true } },
    };
  }

  async searchTrace(searchQuery: string, actor: AuthenticatedUser) {
    const schoolId =
      actor.roleCode === RoleCode.SUPER_ADMIN
        ? undefined
        : requireSchoolScope(actor);
    const where: Prisma.StudentWhereInput = {};
    if (schoolId) where.schoolId = schoolId;
    if (searchQuery) {
      where.user = {
        OR: [
          { firstName: { contains: searchQuery, mode: 'insensitive' } },
          { lastName: { contains: searchQuery, mode: 'insensitive' } },
          { email: { contains: searchQuery, mode: 'insensitive' } },
          { username: { contains: searchQuery, mode: 'insensitive' } },
          { admissionNumber: { contains: searchQuery, mode: 'insensitive' } },
        ],
      };
    }

    let teacherSubjectIds: string[] | null = null;
    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      teacherSubjectIds = scope ? scope.subjectIds : [];
    }

    const students = await this.prisma.student.findMany({
      where,
      include: {
        user: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
            username: true,
            admissionNumber: true,
            attempts: {
              where: {
                status: 'COMPLETED',
                ...(teacherSubjectIds !== null
                  ? { exam: { subjectId: { in: teacherSubjectIds } } }
                  : {}),
              },
              include: {
                cognitiveResult: true,
                exam: {
                  select: { title: true, subject: { select: { name: true } } },
                },
              },
              take: 10,
            },
          },
        },
        school: { select: { name: true, code: true } },
        class: { select: { name: true } },
        arm: { select: { name: true } },
      },
      take: 20,
    });

    return students.map((s) => ({
      id: s.id,
      userId: s.userId,
      name: `${s.user.firstName} ${s.user.lastName}`,
      email: s.user.email,
      username: s.user.username,
      admissionNumber: s.user.admissionNumber ?? s.admissionNumber,
      school: s.school.name,
      class: s.class.name,
      arm: s.arm?.name ?? null,
      completedAttemptsCount: s.user.attempts.length,
      attempts: s.user.attempts.map((a) => ({
        id: a.id,
        examTitle: a.exam.title,
        subject: a.exam.subject.name,
        score: Math.min(
          a.totalMarks || 100,
          Number(
            (
              Number(a.totalMarksObtained) + Number(a.totalSpeedBonus ?? 0)
            ).toFixed(2),
          ),
        ),
        totalMarks: a.totalMarks,
        accuracy: a.cognitiveResult?.accuracy ?? a.accuracyScore,
        fluencyScore: a.cognitiveResult?.fluencyScore ?? a.fluencyScore,
        date: a.submittedAt ?? a.createdAt,
      })),
    }));
  }

  private studentDetailInclude() {
    return {
      user: {
        include: {
          classHistories: {
            include: {
              session: { select: { id: true, name: true } },
              class: { select: { id: true, name: true } },
              arm: { select: { id: true, name: true } },
            },
            orderBy: { startDate: 'desc' as const },
          },
        },
      },
      class: { select: { id: true, name: true } },
      arm: { select: { id: true, name: true } },
    };
  }
}
