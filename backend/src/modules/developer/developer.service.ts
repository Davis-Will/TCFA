import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import {
  DifficultyLevel,
  ExamStatus,
  FluencyLevel,
  RoleCode,
  ScoringStrategyType,
} from '../../generated/prisma/enums';
import { CreateApiKeyDto } from './dto/api-key.dto';
import {
  CreateDevExamDto,
  DevBulkQuestionsDto,
  QueryDevExamsDto,
} from './dto/developer-exam.dto';
import {
  QueryQuadrantDistributionDto,
  QuerySpeedVsAccuracyTrendDto,
  QueryTopicWeaknessesDto,
} from './dto/developer-analytics.dto';
import {
  QueryBroadsheetDto,
  QueryStudentReportCardDto,
} from './dto/developer-report.dto';
import { CreateWebhookDto, TestWebhookDto } from './dto/developer-webhook.dto';

export interface GradingScaleItem {
  grade: string;
  minScore: number;
  remark: string;
}

@Injectable()
export class DeveloperService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------------------
  // Helper: Resolve Grading Scale & Remarks
  // ---------------------------------------------------------------------------
  private async getEffectiveGradingScale(
    schoolId?: string | null,
  ): Promise<GradingScaleItem[]> {
    const config = await this.prisma.cognitiveFluencyConfiguration.findFirst({
      where: {
        status: 'ACTIVE',
        OR: [
          ...(schoolId ? [{ scope: 'SCHOOL', schoolId }] : []),
          { scope: 'GLOBAL' },
        ],
      },
      orderBy: { scope: 'asc' },
    });

    if (
      config?.gradingScale &&
      Array.isArray(config.gradingScale) &&
      config.gradingScale.length > 0
    ) {
      return (config.gradingScale as unknown as GradingScaleItem[]).sort(
        (a, b) => b.minScore - a.minScore,
      );
    }

    return [
      { grade: 'A', minScore: 80, remark: 'Excellent' },
      { grade: 'B', minScore: 70, remark: 'Very Good' },
      { grade: 'C', minScore: 60, remark: 'Credit' },
      { grade: 'D', minScore: 50, remark: 'Pass' },
      { grade: 'E', minScore: 40, remark: 'Fair' },
      { grade: 'F', minScore: 0, remark: 'Fail' },
    ];
  }

  private resolveGradeAndRemark(
    score: number,
    scale: GradingScaleItem[],
  ): { grade: string; remark: string } {
    const matched = scale.find((item) => score >= item.minScore);
    if (matched) {
      return { grade: matched.grade, remark: matched.remark };
    }
    return { grade: 'F', remark: 'Fail' };
  }

  // ---------------------------------------------------------------------------
  // 1. API KEY MANAGEMENT
  // ---------------------------------------------------------------------------

  async createApiKey(dto: CreateApiKeyDto, actor: AuthenticatedUser) {
    const targetSchoolId =
      actor.roleCode === RoleCode.SUPER_ADMIN && dto.schoolId
        ? dto.schoolId
        : actor.schoolId;

    if (!targetSchoolId) {
      throw new BadRequestException(
        'A valid schoolId is required to generate an API key.',
      );
    }

    const school = await this.prisma.school.findUnique({
      where: { id: targetSchoolId },
    });
    if (!school) {
      throw new NotFoundException(`School "${targetSchoolId}" not found.`);
    }

    const randomHex = crypto.randomBytes(24).toString('hex');
    const secretKey = `tcfa_live_${randomHex}`;
    const keyHash = crypto.createHash('sha256').update(secretKey).digest('hex');
    const keyPrefix = `tcfa_live_${randomHex.substring(0, 8)}...`;

    const defaultScopes = [
      'read:students',
      'read:telemetry',
      'read:exams',
      'write:exams',
      'read:results',
      'read:analytics',
      'read:reports',
    ];
    const scopes =
      dto.scopes && dto.scopes.length > 0 ? dto.scopes : defaultScopes;

    const expiresAt = dto.expiresInDays
      ? new Date(Date.now() + dto.expiresInDays * 24 * 60 * 60 * 1000)
      : null;

    const apiKey = await this.prisma.apiKey.create({
      data: {
        name: dto.name,
        keyPrefix,
        keyHash,
        schoolId: targetSchoolId,
        userId: actor.id,
        scopes,
        rateLimit: dto.rateLimit ?? 100,
        expiresAt,
        isActive: true,
      },
    });

    return {
      id: apiKey.id,
      name: apiKey.name,
      keyPrefix: apiKey.keyPrefix,
      secretKey,
      scopes: apiKey.scopes,
      rateLimit: apiKey.rateLimit,
      expiresAt: apiKey.expiresAt,
      schoolId: apiKey.schoolId,
      createdAt: apiKey.createdAt,
      warning:
        'Please record your secretKey immediately. You will not be able to view it again.',
    };
  }

  async listApiKeys(actor: AuthenticatedUser) {
    const whereClause: Record<string, any> = {};
    if (actor.roleCode !== RoleCode.SUPER_ADMIN || actor.schoolId) {
      whereClause.schoolId = actor.schoolId;
    }

    const keys = await this.prisma.apiKey.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        schoolId: true,
        userId: true,
        scopes: true,
        rateLimit: true,
        lastUsedAt: true,
        expiresAt: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return keys;
  }

  async revokeApiKey(keyId: string, actor: AuthenticatedUser) {
    const key = await this.prisma.apiKey.findUnique({
      where: { id: keyId },
    });

    if (!key) {
      throw new NotFoundException(`API Key with ID "${keyId}" not found.`);
    }

    if (
      actor.roleCode !== RoleCode.SUPER_ADMIN &&
      key.schoolId !== actor.schoolId
    ) {
      throw new ForbiddenException(
        'You do not have permission to revoke this API key.',
      );
    }

    const updated = await this.prisma.apiKey.update({
      where: { id: keyId },
      data: { isActive: false },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        isActive: true,
        updatedAt: true,
      },
    });

    return {
      message: `API Key "${key.name}" has been revoked successfully.`,
      apiKey: updated,
    };
  }

  // ---------------------------------------------------------------------------
  // 2. STUDENT TELEMETRY & LONGITUDINAL APIs
  // ---------------------------------------------------------------------------

  async getStudentTimeline(studentId: string, actor: AuthenticatedUser) {
    const studentUser = await this.prisma.user.findFirst({
      where: {
        id: studentId,
        ...(actor.roleCode !== RoleCode.SUPER_ADMIN && actor.schoolId
          ? { schoolId: actor.schoolId }
          : {}),
      },
      include: {
        student: {
          include: {
            class: true,
            arm: true,
          },
        },
      },
    });

    if (!studentUser) {
      throw new NotFoundException(
        `Student with ID "${studentId}" was not found.`,
      );
    }

    const gradingScale = await this.getEffectiveGradingScale(
      studentUser.schoolId,
    );

    const attempts = await this.prisma.examAttempt.findMany({
      where: {
        studentId,
        status: { in: ['COMPLETED', 'TIMED_OUT'] },
      },
      include: {
        exam: {
          include: {
            subject: true,
            class: true,
            arm: true,
            term: true,
            session: true,
          },
        },
        answers: true,
        cognitiveResult: true,
      },
      orderBy: { submittedAt: 'desc' },
    });

    const timeline = attempts.map((attempt) => {
      const answered = attempt.answers.filter((a) => a.isAnswered);
      const responseTimes = answered
        .filter((a) => a.timeTakenSeconds != null)
        .map((a) => a.timeTakenSeconds as number);

      const fastest =
        responseTimes.length > 0 ? Math.min(...responseTimes) : null;
      const slowest =
        responseTimes.length > 0 ? Math.max(...responseTimes) : null;
      const avg =
        responseTimes.length > 0
          ? Math.round(
              (responseTimes.reduce((acc, v) => acc + v, 0) /
                responseTimes.length) *
                10,
            ) / 10
          : null;

      const percentageScore =
        attempt.totalMarks > 0
          ? Math.round(
              (attempt.totalMarksObtained / attempt.totalMarks) * 1000,
            ) / 10
          : 0;

      const gradeInfo = this.resolveGradeAndRemark(
        percentageScore,
        gradingScale,
      );

      return {
        attemptId: attempt.id,
        examId: attempt.exam.id,
        examTitle: attempt.exam.title,
        subject: attempt.exam.subject.name,
        className: attempt.exam.class.name,
        classArm: attempt.exam.arm?.name ?? null,
        termName: attempt.exam.term.name,
        sessionName: attempt.exam.session.name,
        status: attempt.status,
        submittedAt: attempt.submittedAt ?? attempt.updatedAt,
        scores: {
          totalMarksObtained: attempt.totalMarksObtained,
          totalMarks: attempt.totalMarks,
          percentageScore,
          speedBonusEarned: attempt.totalSpeedBonus,
          accuracyScore: attempt.accuracyScore,
          speedScore: attempt.speedScore,
          efficiencyScore: attempt.efficiencyScore,
          fluencyScore:
            attempt.cognitiveResult?.fluencyScore ?? attempt.fluencyScore,
          fluencyLevel: attempt.cognitiveResult?.fluencyLevel ?? 'MODERATE',
          grade: gradeInfo.grade,
          academicRemark: gradeInfo.remark,
        },
        telemetry: {
          totalQuestions: attempt.answers.length,
          totalAnswered: attempt.totalAnswered,
          totalCorrect: attempt.totalCorrect,
          totalTimeouts: attempt.totalTimeouts,
          totalTimeSpentSeconds: attempt.totalTimeSpentSeconds,
          fastestResponseSeconds: fastest,
          slowestResponseSeconds: slowest,
          avgResponseSeconds: avg,
        },
      };
    });

    return {
      student: {
        id: studentUser.id,
        firstName: studentUser.firstName,
        lastName: studentUser.lastName,
        email: studentUser.email,
        admissionNumber:
          studentUser.student?.admissionNumber ?? studentUser.admissionNumber,
        class: studentUser.student?.class.name ?? null,
        arm: studentUser.student?.arm?.name ?? null,
      },
      totalExamsCompleted: timeline.length,
      timeline,
    };
  }

  async getStudentTopicMastery(studentId: string, actor: AuthenticatedUser) {
    const studentUser = await this.prisma.user.findFirst({
      where: {
        id: studentId,
        ...(actor.roleCode !== RoleCode.SUPER_ADMIN && actor.schoolId
          ? { schoolId: actor.schoolId }
          : {}),
      },
    });

    if (!studentUser) {
      throw new NotFoundException(
        `Student with ID "${studentId}" was not found.`,
      );
    }

    const answers = await this.prisma.studentAnswer.findMany({
      where: {
        attempt: {
          studentId,
          status: { in: ['COMPLETED', 'TIMED_OUT'] },
        },
      },
      include: {
        question: true,
        attempt: {
          include: {
            exam: {
              include: {
                subject: true,
              },
            },
          },
        },
      },
    });

    const subjectTopicMap = new Map<
      string,
      {
        subjectId: string;
        subjectName: string;
        totalQuestions: number;
        totalAnswered: number;
        totalCorrect: number;
        totalTimeouts: number;
        totalSpeedBonus: number;
        totalTimeSpent: number;
        byDifficulty: Record<
          DifficultyLevel,
          {
            total: number;
            correct: number;
            accuracy: number;
            avgSpeedSeconds: number;
          }
        >;
      }
    >();

    for (const ans of answers) {
      const sub = ans.attempt.exam.subject;
      if (!subjectTopicMap.has(sub.id)) {
        subjectTopicMap.set(sub.id, {
          subjectId: sub.id,
          subjectName: sub.name,
          totalQuestions: 0,
          totalAnswered: 0,
          totalCorrect: 0,
          totalTimeouts: 0,
          totalSpeedBonus: 0,
          totalTimeSpent: 0,
          byDifficulty: {
            EASY: { total: 0, correct: 0, accuracy: 0, avgSpeedSeconds: 0 },
            MEDIUM: { total: 0, correct: 0, accuracy: 0, avgSpeedSeconds: 0 },
            HARD: { total: 0, correct: 0, accuracy: 0, avgSpeedSeconds: 0 },
          },
        });
      }

      const item = subjectTopicMap.get(sub.id)!;
      item.totalQuestions++;
      if (ans.isAnswered) item.totalAnswered++;
      if (ans.isCorrect) item.totalCorrect++;
      if (ans.timedOut) item.totalTimeouts++;
      item.totalSpeedBonus += ans.speedBonusAwarded;
      if (ans.timeTakenSeconds != null) {
        item.totalTimeSpent += ans.timeTakenSeconds;
      }

      const diff = ans.question?.difficultyLevel ?? DifficultyLevel.MEDIUM;
      item.byDifficulty[diff].total++;
      if (ans.isCorrect) {
        item.byDifficulty[diff].correct++;
      }
    }

    const topics = Array.from(subjectTopicMap.values()).map((topic) => {
      const accuracy =
        topic.totalQuestions > 0
          ? Math.round((topic.totalCorrect / topic.totalQuestions) * 1000) / 10
          : 0;
      const avgSpeedSeconds =
        topic.totalAnswered > 0
          ? Math.round((topic.totalTimeSpent / topic.totalAnswered) * 10) / 10
          : 0;

      (Object.keys(topic.byDifficulty) as DifficultyLevel[]).forEach((diff) => {
        const d = topic.byDifficulty[diff];
        d.accuracy =
          d.total > 0 ? Math.round((d.correct / d.total) * 1000) / 10 : 0;
      });

      return {
        subjectId: topic.subjectId,
        subjectName: topic.subjectName,
        totalQuestionsEncountered: topic.totalQuestions,
        totalQuestionsAnswered: topic.totalAnswered,
        totalCorrectAnswers: topic.totalCorrect,
        totalTimeouts: topic.totalTimeouts,
        accuracyPercentage: accuracy,
        avgSpeedSeconds,
        totalSpeedBonusEarned: Math.round(topic.totalSpeedBonus * 100) / 100,
        masteryLevel:
          accuracy >= 80
            ? 'HIGH_MASTERY'
            : accuracy >= 60
              ? 'PROFICIENT'
              : accuracy >= 40
                ? 'DEVELOPING'
                : 'NEEDS_SUPPORT',
        breakdownByDifficulty: topic.byDifficulty,
      };
    });

    return {
      studentId,
      topicsMastery: topics,
    };
  }

  async getStudentProfile360(studentId: string, actor: AuthenticatedUser) {
    const studentUser = await this.prisma.user.findFirst({
      where: {
        id: studentId,
        ...(actor.roleCode !== RoleCode.SUPER_ADMIN && actor.schoolId
          ? { schoolId: actor.schoolId }
          : {}),
      },
      include: {
        student: {
          include: {
            class: true,
            arm: true,
          },
        },
      },
    });

    if (!studentUser) {
      throw new NotFoundException(
        `Student with ID "${studentId}" was not found.`,
      );
    }

    const gradingScale = await this.getEffectiveGradingScale(
      studentUser.schoolId,
    );

    const attempts = await this.prisma.examAttempt.findMany({
      where: {
        studentId,
        status: { in: ['COMPLETED', 'TIMED_OUT'] },
      },
      include: {
        exam: {
          include: {
            subject: true,
            term: true,
          },
        },
        answers: true,
        cognitiveResult: true,
      },
    });

    let totalAnswered = 0;
    let fastAccurate = 0;
    let slowAccurate = 0;
    let fastInaccurate = 0;
    let slowInaccurate = 0;

    let accuracySum = 0;
    let speedScoreSum = 0;
    let consistencySum = 0;
    let efficiencySum = 0;
    let fluencySum = 0;
    let totalTimeSpent = 0;
    let totalQuestionsCount = 0;

    for (const attempt of attempts) {
      accuracySum += attempt.accuracyScore;
      speedScoreSum += attempt.speedScore;
      efficiencySum += attempt.efficiencyScore;
      fluencySum +=
        attempt.cognitiveResult?.fluencyScore ?? attempt.fluencyScore;
      consistencySum += attempt.cognitiveResult?.consistency ?? 80;
      totalQuestionsCount += attempt.answers.length;

      for (const ans of attempt.answers) {
        if (!ans.isAnswered) continue;
        totalAnswered++;
        const limit = attempt.exam.perQuestionTimeSeconds ?? 60;
        const isFast = (ans.timeTakenSeconds ?? 0) <= limit / 2;
        if (isFast && ans.isCorrect) fastAccurate++;
        else if (!isFast && ans.isCorrect) slowAccurate++;
        else if (isFast && !ans.isCorrect) fastInaccurate++;
        else slowInaccurate++;

        if (ans.timeTakenSeconds != null) {
          totalTimeSpent += ans.timeTakenSeconds;
        }
      }
    }

    const count = attempts.length;
    const overallAccuracy =
      count > 0 ? Math.round((accuracySum / count) * 10) / 10 : 0;
    const overallSpeedScore =
      count > 0 ? Math.round((speedScoreSum / count) * 10) / 10 : 0;
    const overallConsistency =
      count > 0 ? Math.round((consistencySum / count) * 10) / 10 : 0;
    const overallEfficiency =
      count > 0 ? Math.round((efficiencySum / count) * 10) / 10 : 0;
    const overallFluency =
      count > 0 ? Math.round((fluencySum / count) * 10) / 10 : 0;
    const avgResponseTimeSeconds =
      totalAnswered > 0
        ? Math.round((totalTimeSpent / totalAnswered) * 10) / 10
        : 0;

    const fluencyInfo = this.resolveGradeAndRemark(
      overallFluency,
      gradingScale,
    );

    const pacing = {
      fastAndAccuratePct:
        totalAnswered > 0
          ? Math.round((fastAccurate / totalAnswered) * 1000) / 10
          : 0,
      slowButAccuratePct:
        totalAnswered > 0
          ? Math.round((slowAccurate / totalAnswered) * 1000) / 10
          : 0,
      fastButInaccuratePct:
        totalAnswered > 0
          ? Math.round((fastInaccurate / totalAnswered) * 1000) / 10
          : 0,
      slowAndInaccuratePct:
        totalAnswered > 0
          ? Math.round((slowInaccurate / totalAnswered) * 1000) / 10
          : 0,
      interpretation:
        'Fast response = completed in <= 50% of time limit. Slow response = completed in > 50% of time limit.',
    };

    return {
      student: {
        id: studentUser.id,
        name: `${studentUser.firstName} ${studentUser.lastName}`,
        email: studentUser.email,
        admissionNumber:
          studentUser.student?.admissionNumber ?? studentUser.admissionNumber,
        className: studentUser.student?.class.name ?? null,
        classArm: studentUser.student?.arm?.name ?? null,
      },
      cognitiveFluencyProfile: {
        fluencyScore: overallFluency,
        fluencyGrade: fluencyInfo.grade,
        fluencyRemark: fluencyInfo.remark,
        fluencyLevel:
          overallFluency >= 80
            ? FluencyLevel.EXCEPTIONAL
            : overallFluency >= 60
              ? FluencyLevel.HIGH
              : overallFluency >= 40
                ? FluencyLevel.MODERATE
                : FluencyLevel.LOW,
        metrics: {
          accuracyScore: overallAccuracy,
          speedScore: overallSpeedScore,
          consistencyScore: overallConsistency,
          efficiencyScore: overallEfficiency,
          averageResponseTimeSeconds: avgResponseTimeSeconds,
        },
      },
      responsePacing: pacing,
      aggregateActivity: {
        totalExamsTaken: count,
        totalQuestionsFaced: totalQuestionsCount,
        totalQuestionsAnswered: totalAnswered,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 3. EXAMS & ASSESSMENT MANAGEMENT APIs
  // ---------------------------------------------------------------------------

  async listExams(query: QueryDevExamsDto, actor: AuthenticatedUser) {
    const where: Record<string, any> = {};

    if (actor.roleCode !== RoleCode.SUPER_ADMIN || actor.schoolId) {
      where.schoolId = actor.schoolId;
    }
    if (query.subjectId) where.subjectId = query.subjectId;
    if (query.classId) where.classId = query.classId;
    if (query.termId) where.termId = query.termId;
    if (query.status) where.status = query.status;

    const exams = await this.prisma.exam.findMany({
      where,
      include: {
        subject: { select: { id: true, name: true } },
        class: { select: { id: true, name: true } },
        arm: { select: { id: true, name: true } },
        term: { select: { id: true, name: true } },
        session: { select: { id: true, name: true } },
        _count: {
          select: {
            questions: true,
            attempts: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return exams.map((e) => ({
      id: e.id,
      title: e.title,
      description: e.description,
      status: e.status,
      subject: e.subject,
      class: e.class,
      arm: e.arm,
      term: e.term,
      session: e.session,
      durationSeconds: e.durationSeconds,
      perQuestionTimeSeconds: e.perQuestionTimeSeconds,
      scoringStrategy: e.scoringStrategy ?? 'MANUAL_LEGACY',
      passMark: e.passMark,
      totalMarks: e.totalMarks,
      totalQuestions: e._count.questions,
      totalAttempts: e._count.attempts,
      createdAt: e.createdAt,
      updatedAt: e.updatedAt,
    }));
  }

  async getExamDetails(examId: string, actor: AuthenticatedUser) {
    const exam = await this.prisma.exam.findFirst({
      where: {
        id: examId,
        ...(actor.roleCode !== RoleCode.SUPER_ADMIN && actor.schoolId
          ? { schoolId: actor.schoolId }
          : {}),
      },
      include: {
        subject: true,
        class: true,
        arm: true,
        term: true,
        session: true,
        examScoringSnapshot: true,
        questions: {
          where: { isActive: true },
          orderBy: { sequenceOrder: 'asc' },
          select: {
            id: true,
            questionText: true,
            optionA: true,
            optionB: true,
            optionC: true,
            optionD: true,
            correctAnswer: true,
            marks: true,
            timeLimitSeconds: true,
            explanation: true,
            difficultyLevel: true,
            sequenceOrder: true,
          },
        },
      },
    });

    if (!exam) {
      throw new NotFoundException(`Exam with ID "${examId}" not found.`);
    }

    return {
      id: exam.id,
      title: exam.title,
      description: exam.description,
      status: exam.status,
      subject: exam.subject,
      class: exam.class,
      arm: exam.arm,
      term: exam.term,
      session: exam.session,
      durationSeconds: exam.durationSeconds,
      perQuestionTimeSeconds: exam.perQuestionTimeSeconds,
      scoringStrategy: exam.scoringStrategy ?? 'MANUAL_LEGACY',
      passMark: exam.passMark,
      totalMarks: exam.totalMarks,
      scoringSnapshot: exam.examScoringSnapshot ?? exam.scoringSnapshot,
      questionsCount: exam.questions.length,
      questions: exam.questions,
      createdAt: exam.createdAt,
      updatedAt: exam.updatedAt,
    };
  }

  async createExam(dto: CreateDevExamDto, actor: AuthenticatedUser) {
    const targetSchoolId = actor.schoolId;
    if (!targetSchoolId) {
      throw new BadRequestException('A valid schoolId is required.');
    }

    let sessionId = dto.sessionId;
    if (!sessionId) {
      const term = await this.prisma.term.findUnique({
        where: { id: dto.termId },
      });
      if (!term) {
        throw new NotFoundException(`Term "${dto.termId}" not found.`);
      }
      sessionId = term.sessionId;
    }

    const [subject, targetClass] = await Promise.all([
      this.prisma.subject.findFirst({
        where: { id: dto.subjectId, schoolId: targetSchoolId },
      }),
      this.prisma.class.findFirst({
        where: { id: dto.classId, schoolId: targetSchoolId },
      }),
    ]);

    if (!subject) {
      throw new NotFoundException(`Subject "${dto.subjectId}" not found.`);
    }
    if (!targetClass) {
      throw new NotFoundException(`Class "${dto.classId}" not found.`);
    }

    const exam = await this.prisma.exam.create({
      data: {
        schoolId: targetSchoolId,
        subjectId: dto.subjectId,
        classId: dto.classId,
        armId: dto.armId,
        termId: dto.termId,
        sessionId,
        teacherId: actor.id,
        createdById: actor.id,
        title: dto.title,
        description: dto.description,
        durationSeconds: dto.durationSeconds ?? 1800,
        perQuestionTimeSeconds: dto.perQuestionTimeSeconds ?? 60,
        scoringStrategy:
          dto.scoringStrategy ?? ScoringStrategyType.TCFA_STANDARD,
        passMark: dto.passMark ?? 50,
        status: ExamStatus.DRAFT,
      },
      include: {
        subject: true,
        class: true,
        term: true,
      },
    });

    return {
      message: 'Exam created successfully in DRAFT state.',
      exam,
    };
  }

  async bulkIngestQuestions(
    examId: string,
    dto: DevBulkQuestionsDto,
    actor: AuthenticatedUser,
  ) {
    const exam = await this.prisma.exam.findFirst({
      where: {
        id: examId,
        ...(actor.roleCode !== RoleCode.SUPER_ADMIN && actor.schoolId
          ? { schoolId: actor.schoolId }
          : {}),
      },
      include: {
        questions: { select: { id: true } },
      },
    });

    if (!exam) {
      throw new NotFoundException(`Exam with ID "${examId}" not found.`);
    }

    let nextOrder = exam.questions.length + 1;
    const questionsToCreate = dto.questions.map((q) => ({
      examId,
      createdById: actor.id,
      questionText: q.questionText,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      correctAnswer: q.correctAnswer,
      marks: q.marks ?? 1,
      timeLimitSeconds: q.timeLimitSeconds ?? exam.perQuestionTimeSeconds ?? 60,
      explanation: q.explanation ?? null,
      difficultyLevel: q.difficultyLevel ?? DifficultyLevel.MEDIUM,
      sequenceOrder: nextOrder++,
      isActive: true,
    }));

    await this.prisma.question.createMany({
      data: questionsToCreate,
    });

    const allQuestions = await this.prisma.question.findMany({
      where: { examId, isActive: true },
    });
    const totalMarks = allQuestions.reduce((sum, q) => sum + q.marks, 0);

    await this.prisma.exam.update({
      where: { id: examId },
      data: { totalMarks },
    });

    return {
      message: `Successfully ingested ${questionsToCreate.length} questions into exam "${exam.title}".`,
      examId,
      totalQuestionsCount: allQuestions.length,
      updatedTotalMarks: totalMarks,
    };
  }

  // ---------------------------------------------------------------------------
  // 4. EXAM RESULTS & GRANULAR REVIEW APIs
  // ---------------------------------------------------------------------------

  async getAttemptReview(attemptId: string, actor: AuthenticatedUser) {
    const attempt = await this.prisma.examAttempt.findFirst({
      where: {
        id: attemptId,
        ...(actor.roleCode !== RoleCode.SUPER_ADMIN && actor.schoolId
          ? { exam: { schoolId: actor.schoolId } }
          : {}),
      },
      include: {
        student: true,
        exam: {
          include: {
            subject: true,
            class: true,
            term: true,
            session: true,
          },
        },
        answers: {
          orderBy: { sequenceOrder: 'asc' },
          include: {
            question: true,
          },
        },
        cognitiveResult: true,
      },
    });

    if (!attempt) {
      throw new NotFoundException(
        `Exam attempt with ID "${attemptId}" not found.`,
      );
    }

    const gradingScale = await this.getEffectiveGradingScale(
      attempt.exam.schoolId,
    );

    const percentage =
      attempt.totalMarks > 0
        ? Math.round((attempt.totalMarksObtained / attempt.totalMarks) * 1000) /
          10
        : 0;

    const gradeInfo = this.resolveGradeAndRemark(percentage, gradingScale);

    const telemetryItems = attempt.answers.map((ans) => {
      const q = ans.question;
      return {
        questionId: ans.questionId,
        sequenceOrder: ans.sequenceOrder,
        questionText: ans.questionText ?? q?.questionText ?? '',
        options: {
          A: ans.optionA ?? q?.optionA ?? '',
          B: ans.optionB ?? q?.optionB ?? '',
          C: ans.optionC ?? q?.optionC ?? '',
          D: ans.optionD ?? q?.optionD ?? '',
        },
        selectedAnswer: ans.selectedAnswer,
        correctAnswer: ans.correctAnswer ?? q?.correctAnswer,
        isAnswered: ans.isAnswered,
        isCorrect: ans.isCorrect,
        timedOut: ans.timedOut,
        timeTakenSeconds: ans.timeTakenSeconds,
        responseTimeMs: ans.responseTimeMs,
        timeLimitSeconds:
          q?.timeLimitSeconds ?? attempt.exam.perQuestionTimeSeconds,
        marksAwarded: ans.marksAwarded,
        speedBonusAwarded: ans.speedBonusAwarded,
        explanation: q?.explanation ?? null,
      };
    });

    return {
      attemptId: attempt.id,
      student: {
        id: attempt.student.id,
        name: `${attempt.student.firstName} ${attempt.student.lastName}`,
        email: attempt.student.email,
        admissionNumber: attempt.student.admissionNumber,
      },
      exam: {
        id: attempt.exam.id,
        title: attempt.exam.title,
        subject: attempt.exam.subject.name,
        class: attempt.exam.class.name,
        term: attempt.exam.term.name,
        session: attempt.exam.session.name,
        passMark: attempt.exam.passMark,
      },
      evaluation: {
        status: attempt.status,
        submittedAt: attempt.submittedAt ?? attempt.updatedAt,
        totalMarksObtained: attempt.totalMarksObtained,
        totalPossibleMarks: attempt.totalMarks,
        percentageScore: percentage,
        speedBonusEarned: attempt.totalSpeedBonus,
        isPassed:
          attempt.exam.passMark != null
            ? percentage >= attempt.exam.passMark
            : percentage >= 50,
        academicGrade: gradeInfo.grade,
        academicRemark: gradeInfo.remark,
        fluencyScore:
          attempt.cognitiveResult?.fluencyScore ?? attempt.fluencyScore,
        fluencyLevel:
          attempt.cognitiveResult?.fluencyLevel ?? FluencyLevel.MODERATE,
      },
      itemByItemTelemetry: telemetryItems,
    };
  }

  async getExamResultsBroadsheet(examId: string, actor: AuthenticatedUser) {
    const exam = await this.prisma.exam.findFirst({
      where: {
        id: examId,
        ...(actor.roleCode !== RoleCode.SUPER_ADMIN && actor.schoolId
          ? { schoolId: actor.schoolId }
          : {}),
      },
      include: {
        subject: true,
        class: true,
        arm: true,
        term: true,
        session: true,
      },
    });

    if (!exam) {
      throw new NotFoundException(`Exam with ID "${examId}" not found.`);
    }

    const gradingScale = await this.getEffectiveGradingScale(exam.schoolId);

    const attempts = await this.prisma.examAttempt.findMany({
      where: {
        examId,
        status: { in: ['COMPLETED', 'TIMED_OUT'] },
      },
      include: {
        student: {
          include: {
            student: {
              include: {
                arm: true,
              },
            },
          },
        },
        cognitiveResult: true,
      },
      orderBy: { totalMarksObtained: 'desc' },
    });

    const broadsheet = attempts.map((att, idx) => {
      const percentage =
        att.totalMarks > 0
          ? Math.round((att.totalMarksObtained / att.totalMarks) * 1000) / 10
          : 0;

      const gradeInfo = this.resolveGradeAndRemark(percentage, gradingScale);

      return {
        rank: idx + 1,
        attemptId: att.id,
        studentId: att.student.id,
        studentName: `${att.student.firstName} ${att.student.lastName}`,
        admissionNumber:
          att.student.student?.admissionNumber ?? att.student.admissionNumber,
        classArm: att.student.student?.arm?.name ?? exam.arm?.name ?? null,
        scores: {
          knowledgeScore:
            Math.round((att.totalMarksObtained - att.totalSpeedBonus) * 100) /
            100,
          speedBonus: att.totalSpeedBonus,
          totalMarksObtained: att.totalMarksObtained,
          totalPossibleMarks: att.totalMarks,
          percentageScore: percentage,
          grade: gradeInfo.grade,
          academicRemark: gradeInfo.remark,
          isPassed:
            exam.passMark != null
              ? percentage >= exam.passMark
              : percentage >= 50,
        },
        cognitiveMetrics: {
          accuracyScore: att.accuracyScore,
          speedScore: att.speedScore,
          efficiencyScore: att.efficiencyScore,
          fluencyScore: att.cognitiveResult?.fluencyScore ?? att.fluencyScore,
          fluencyLevel:
            att.cognitiveResult?.fluencyLevel ?? FluencyLevel.MODERATE,
        },
        submittedAt: att.submittedAt ?? att.updatedAt,
      };
    });

    return {
      exam: {
        id: exam.id,
        title: exam.title,
        subject: exam.subject.name,
        class: exam.class.name,
        term: exam.term.name,
        session: exam.session.name,
        totalPossibleMarks: exam.totalMarks,
        passMark: exam.passMark,
      },
      totalCandidates: broadsheet.length,
      broadsheet,
    };
  }

  // ---------------------------------------------------------------------------
  // 5. COHORT ANALYTICS & INSIGHTS APIs
  // ---------------------------------------------------------------------------

  async getClassFluencyMatrix(classId: string, actor: AuthenticatedUser) {
    const targetClass = await this.prisma.class.findFirst({
      where: {
        id: classId,
        ...(actor.roleCode !== RoleCode.SUPER_ADMIN && actor.schoolId
          ? { schoolId: actor.schoolId }
          : {}),
      },
      include: {
        students: {
          include: {
            user: true,
            arm: true,
          },
        },
        subjects: true,
      },
    });

    if (!targetClass) {
      throw new NotFoundException(`Class with ID "${classId}" not found.`);
    }

    const gradingScale = await this.getEffectiveGradingScale(
      targetClass.schoolId,
    );

    const studentIds = targetClass.students.map((s) => s.userId);

    const attempts = await this.prisma.examAttempt.findMany({
      where: {
        studentId: { in: studentIds },
        status: { in: ['COMPLETED', 'TIMED_OUT'] },
        exam: { classId },
      },
      include: {
        exam: {
          include: {
            subject: true,
          },
        },
        cognitiveResult: true,
      },
    });

    const matrix = targetClass.students.map((st) => {
      const stAttempts = attempts.filter((a) => a.studentId === st.userId);

      const subjectBreakdown: Record<
        string,
        {
          subjectName: string;
          accuracy: number;
          speedSeconds: number;
          fluencyScore: number;
          grade: string;
          remark: string;
        }
      > = {};

      let totalFluency = 0;
      let totalAcc = 0;
      let totalSpeed = 0;

      for (const att of stAttempts) {
        const sub = att.exam.subject;
        const fl = att.cognitiveResult?.fluencyScore ?? att.fluencyScore;
        const gr = this.resolveGradeAndRemark(fl, gradingScale);

        subjectBreakdown[sub.id] = {
          subjectName: sub.name,
          accuracy: att.accuracyScore,
          speedSeconds: att.cognitiveResult?.speedSeconds ?? 0,
          fluencyScore: fl,
          grade: gr.grade,
          remark: gr.remark,
        };

        totalFluency += fl;
        totalAcc += att.accuracyScore;
        totalSpeed += att.speedScore;
      }

      const count = stAttempts.length;
      const overallFluency =
        count > 0 ? Math.round((totalFluency / count) * 10) / 10 : 0;
      const overallAcc =
        count > 0 ? Math.round((totalAcc / count) * 10) / 10 : 0;
      const overallSpeed =
        count > 0 ? Math.round((totalSpeed / count) * 10) / 10 : 0;

      const overallGrade = this.resolveGradeAndRemark(
        overallFluency,
        gradingScale,
      );

      return {
        studentId: st.userId,
        studentName: `${st.user.firstName} ${st.user.lastName}`,
        admissionNumber: st.admissionNumber ?? st.user.admissionNumber,
        arm: st.arm?.name ?? null,
        examsCompletedCount: count,
        overallFluencyScore: overallFluency,
        overallAccuracy: overallAcc,
        overallSpeedScore: overallSpeed,
        overallGrade: overallGrade.grade,
        overallRemark: overallGrade.remark,
        subjectMatrix: subjectBreakdown,
      };
    });

    return {
      class: {
        id: targetClass.id,
        name: targetClass.name,
        totalEnrolled: targetClass.students.length,
      },
      matrix,
    };
  }

  async getQuadrantDistribution(
    query: QueryQuadrantDistributionDto,
    actor: AuthenticatedUser,
  ) {
    const whereAttempt: Record<string, any> = {
      status: { in: ['COMPLETED', 'TIMED_OUT'] },
    };

    if (actor.roleCode !== RoleCode.SUPER_ADMIN || actor.schoolId) {
      whereAttempt.exam = { schoolId: actor.schoolId };
    }
    if (query.classId) {
      whereAttempt.exam = {
        ...(whereAttempt.exam || {}),
        classId: query.classId,
      };
    }
    if (query.termId) {
      whereAttempt.exam = {
        ...(whereAttempt.exam || {}),
        termId: query.termId,
      };
    }
    if (query.sessionId) {
      whereAttempt.exam = {
        ...(whereAttempt.exam || {}),
        sessionId: query.sessionId,
      };
    }

    const attempts = await this.prisma.examAttempt.findMany({
      where: whereAttempt,
      include: {
        student: {
          include: {
            student: {
              include: {
                class: true,
                arm: true,
              },
            },
          },
        },
        cognitiveResult: true,
      },
    });

    // Student map aggregation
    const studentAgg = new Map<
      string,
      {
        studentId: string;
        name: string;
        admissionNumber: string | null;
        className: string | null;
        armName: string | null;
        totalAccuracy: number;
        totalSpeedScore: number;
        count: number;
      }
    >();

    for (const a of attempts) {
      if (!studentAgg.has(a.studentId)) {
        studentAgg.set(a.studentId, {
          studentId: a.studentId,
          name: `${a.student.firstName} ${a.student.lastName}`,
          admissionNumber:
            a.student.student?.admissionNumber ?? a.student.admissionNumber,
          className: a.student.student?.class.name ?? null,
          armName: a.student.student?.arm?.name ?? null,
          totalAccuracy: 0,
          totalSpeedScore: 0,
          count: 0,
        });
      }
      const item = studentAgg.get(a.studentId)!;
      item.totalAccuracy += a.accuracyScore;
      item.totalSpeedScore += a.speedScore;
      item.count++;
    }

    const quadrant1: any[] = []; // High Accuracy + Fast Speed (Cognitive Mastery)
    const quadrant2: any[] = []; // High Accuracy + Slow Speed (Deliberate / Methodical)
    const quadrant3: any[] = []; // Low Accuracy + Fast Speed (Impulsive / Guessing)
    const quadrant4: any[] = []; // Low Accuracy + Slow Speed (At Risk / Struggling)

    for (const item of studentAgg.values()) {
      const avgAccuracy =
        Math.round((item.totalAccuracy / item.count) * 10) / 10;
      const avgSpeedScore =
        Math.round((item.totalSpeedScore / item.count) * 10) / 10;

      const studentData = {
        studentId: item.studentId,
        name: item.name,
        admissionNumber: item.admissionNumber,
        className: item.className,
        armName: item.armName,
        accuracyScore: avgAccuracy,
        speedScore: avgSpeedScore,
        examsCompleted: item.count,
      };

      if (avgAccuracy >= 60 && avgSpeedScore >= 50) {
        quadrant1.push(studentData);
      } else if (avgAccuracy >= 60 && avgSpeedScore < 50) {
        quadrant2.push(studentData);
      } else if (avgAccuracy < 60 && avgSpeedScore >= 50) {
        quadrant3.push(studentData);
      } else {
        quadrant4.push(studentData);
      }
    }

    const totalStudents = studentAgg.size;

    return {
      totalAnalyzedStudents: totalStudents,
      thresholds: {
        accuracyCutoff: '>= 60% (High Accuracy)',
        speedScoreCutoff: '>= 50 (Fast Velocity)',
      },
      quadrants: {
        highAccuracyFastSpeed: {
          label: 'Cognitive Mastery (Fast & Accurate)',
          count: quadrant1.length,
          percentage:
            totalStudents > 0
              ? Math.round((quadrant1.length / totalStudents) * 1000) / 10
              : 0,
          students: quadrant1,
        },
        highAccuracySlowSpeed: {
          label: 'Deliberate & Methodical (Slow but Accurate)',
          count: quadrant2.length,
          percentage:
            totalStudents > 0
              ? Math.round((quadrant2.length / totalStudents) * 1000) / 10
              : 0,
          students: quadrant2,
        },
        lowAccuracyFastSpeed: {
          label: 'Impulsive / Guessing (Fast but Inaccurate)',
          count: quadrant3.length,
          percentage:
            totalStudents > 0
              ? Math.round((quadrant3.length / totalStudents) * 1000) / 10
              : 0,
          students: quadrant3,
        },
        lowAccuracySlowSpeed: {
          label: 'At Risk / Struggling (Slow and Inaccurate)',
          count: quadrant4.length,
          percentage:
            totalStudents > 0
              ? Math.round((quadrant4.length / totalStudents) * 1000) / 10
              : 0,
          students: quadrant4,
        },
      },
    };
  }

  async getTopicWeaknesses(
    query: QueryTopicWeaknessesDto,
    actor: AuthenticatedUser,
  ) {
    const whereAns: Record<string, any> = {
      attempt: {
        status: { in: ['COMPLETED', 'TIMED_OUT'] },
        ...(actor.roleCode !== RoleCode.SUPER_ADMIN && actor.schoolId
          ? { exam: { schoolId: actor.schoolId } }
          : {}),
      },
    };

    if (query.classId) {
      whereAns.attempt.exam = {
        ...(whereAns.attempt.exam || {}),
        classId: query.classId,
      };
    }
    if (query.termId) {
      whereAns.attempt.exam = {
        ...(whereAns.attempt.exam || {}),
        termId: query.termId,
      };
    }

    const answers = await this.prisma.studentAnswer.findMany({
      where: whereAns,
      include: {
        question: true,
        attempt: {
          include: {
            exam: {
              include: {
                subject: true,
                class: true,
              },
            },
          },
        },
      },
    });

    // Group by Subject and Difficulty level
    const topicMap = new Map<
      string,
      {
        subjectName: string;
        className: string;
        difficultyLevel: DifficultyLevel;
        totalAttempts: number;
        totalIncorrect: number;
        totalTimeouts: number;
        totalTimeTakenSeconds: number;
      }
    >();

    for (const ans of answers) {
      const subName = ans.attempt.exam.subject.name;
      const clsName = ans.attempt.exam.class.name;
      const diff = ans.question?.difficultyLevel ?? DifficultyLevel.MEDIUM;
      const key = `${subName}_${clsName}_${diff}`;

      if (!topicMap.has(key)) {
        topicMap.set(key, {
          subjectName: subName,
          className: clsName,
          difficultyLevel: diff,
          totalAttempts: 0,
          totalIncorrect: 0,
          totalTimeouts: 0,
          totalTimeTakenSeconds: 0,
        });
      }

      const item = topicMap.get(key)!;
      item.totalAttempts++;
      if (!ans.isCorrect) item.totalIncorrect++;
      if (ans.timedOut) item.totalTimeouts++;
      if (ans.timeTakenSeconds != null) {
        item.totalTimeTakenSeconds += ans.timeTakenSeconds;
      }
    }

    const limit = query.limit ?? 10;
    const weaknesses = Array.from(topicMap.values())
      .map((t) => {
        const errorRate =
          t.totalAttempts > 0
            ? Math.round((t.totalIncorrect / t.totalAttempts) * 1000) / 10
            : 0;
        const avgResponseTimeSeconds =
          t.totalAttempts > 0
            ? Math.round((t.totalTimeTakenSeconds / t.totalAttempts) * 10) / 10
            : 0;

        return {
          subjectName: t.subjectName,
          className: t.className,
          difficultyLevel: t.difficultyLevel,
          totalQuestionsAttempted: t.totalAttempts,
          totalIncorrectAnswers: t.totalIncorrect,
          totalTimeouts: t.totalTimeouts,
          errorRatePercentage: errorRate,
          accuracyPercentage: Math.round((100 - errorRate) * 10) / 10,
          avgResponseTimeSeconds,
          severityLevel:
            errorRate >= 60
              ? 'CRITICAL'
              : errorRate >= 40
                ? 'HIGH_RISK'
                : 'MODERATE',
        };
      })
      .sort((a, b) => b.errorRatePercentage - a.errorRatePercentage)
      .slice(0, limit);

    return {
      weaknessesCount: weaknesses.length,
      topicsWithHighestErrorRates: weaknesses,
    };
  }

  async getSpeedVsAccuracyTrend(
    query: QuerySpeedVsAccuracyTrendDto,
    actor: AuthenticatedUser,
  ) {
    const schoolId = actor.schoolId;
    const terms = await this.prisma.term.findMany({
      where: {
        schoolId: schoolId ?? undefined,
        ...(query.sessionId ? { sessionId: query.sessionId } : {}),
      },
      include: {
        session: true,
      },
      orderBy: { sequence: 'asc' },
    });

    const trend = await Promise.all(
      terms.map(async (term) => {
        const attempts = await this.prisma.examAttempt.findMany({
          where: {
            status: { in: ['COMPLETED', 'TIMED_OUT'] },
            exam: {
              termId: term.id,
              ...(query.classId ? { classId: query.classId } : {}),
              ...(schoolId ? { schoolId } : {}),
            },
          },
          include: {
            cognitiveResult: true,
          },
        });

        if (attempts.length === 0) {
          return {
            termId: term.id,
            termName: term.name,
            sessionName: term.session.name,
            totalExamsCompleted: 0,
            avgAccuracyPercentage: 0,
            avgSpeedScore: 0,
            avgFluencyScore: 0,
            avgResponseTimeSeconds: 0,
          };
        }

        const totalAcc = attempts.reduce((s, a) => s + a.accuracyScore, 0);
        const totalSpd = attempts.reduce((s, a) => s + a.speedScore, 0);
        const totalFlu = attempts.reduce(
          (s, a) => s + (a.cognitiveResult?.fluencyScore ?? a.fluencyScore),
          0,
        );
        const totalRespTime = attempts.reduce(
          (s, a) => s + (a.cognitiveResult?.speedSeconds ?? 0),
          0,
        );

        const count = attempts.length;
        return {
          termId: term.id,
          termName: term.name,
          sessionName: term.session.name,
          totalExamsCompleted: count,
          avgAccuracyPercentage: Math.round((totalAcc / count) * 10) / 10,
          avgSpeedScore: Math.round((totalSpd / count) * 10) / 10,
          avgFluencyScore: Math.round((totalFlu / count) * 10) / 10,
          avgResponseTimeSeconds: Math.round((totalRespTime / count) * 10) / 10,
        };
      }),
    );

    return {
      trend,
    };
  }

  // ---------------------------------------------------------------------------
  // 6. TERM REPORTS & BROADSHEET APIs
  // ---------------------------------------------------------------------------

  async getClassBroadsheet(
    query: QueryBroadsheetDto,
    actor: AuthenticatedUser,
  ) {
    const targetClass = await this.prisma.class.findFirst({
      where: {
        id: query.classId,
        ...(actor.roleCode !== RoleCode.SUPER_ADMIN && actor.schoolId
          ? { schoolId: actor.schoolId }
          : {}),
      },
      include: {
        subjects: true,
        students: {
          include: {
            user: true,
            arm: true,
          },
        },
      },
    });

    if (!targetClass) {
      throw new NotFoundException(`Class "${query.classId}" not found.`);
    }

    const term = await this.prisma.term.findUnique({
      where: { id: query.termId },
      include: { session: true },
    });

    if (!term) {
      throw new NotFoundException(`Term "${query.termId}" not found.`);
    }

    const gradingScale = await this.getEffectiveGradingScale(
      targetClass.schoolId,
    );

    const exams = await this.prisma.exam.findMany({
      where: {
        classId: query.classId,
        termId: query.termId,
        ...(query.sessionId ? { sessionId: query.sessionId } : {}),
      },
      include: {
        subject: true,
        attempts: {
          where: { status: { in: ['COMPLETED', 'TIMED_OUT'] } },
          include: {
            student: true,
            cognitiveResult: true,
          },
        },
      },
    });

    // Build student broadsheet rows
    const studentRows = targetClass.students.map((st) => {
      let totalKnowledge = 0;
      let totalSpeedBonus = 0;
      let totalMarksObtained = 0;
      let totalPossible = 0;
      let totalFluency = 0;
      let examsTaken = 0;

      const subjectScores: Record<
        string,
        {
          subjectName: string;
          knowledgeScore: number;
          speedBonus: number;
          totalScore: number;
          maxMarks: number;
          percentage: number;
          grade: string;
          remark: string;
        }
      > = {};

      for (const ex of exams) {
        const att = ex.attempts.find((a) => a.studentId === st.userId);
        if (att) {
          examsTaken++;
          const pct =
            att.totalMarks > 0
              ? Math.round((att.totalMarksObtained / att.totalMarks) * 1000) /
                10
              : 0;
          const gr = this.resolveGradeAndRemark(pct, gradingScale);

          subjectScores[ex.subjectId] = {
            subjectName: ex.subject.name,
            knowledgeScore:
              Math.round((att.totalMarksObtained - att.totalSpeedBonus) * 100) /
              100,
            speedBonus: att.totalSpeedBonus,
            totalScore: att.totalMarksObtained,
            maxMarks: att.totalMarks,
            percentage: pct,
            grade: gr.grade,
            remark: gr.remark,
          };

          totalKnowledge += att.totalMarksObtained - att.totalSpeedBonus;
          totalSpeedBonus += att.totalSpeedBonus;
          totalMarksObtained += att.totalMarksObtained;
          totalPossible += att.totalMarks;
          totalFluency += att.cognitiveResult?.fluencyScore ?? att.fluencyScore;
        }
      }

      const overallPercentage =
        totalPossible > 0
          ? Math.round((totalMarksObtained / totalPossible) * 1000) / 10
          : 0;
      const overallFluency =
        examsTaken > 0 ? Math.round((totalFluency / examsTaken) * 10) / 10 : 0;
      const overallGrade = this.resolveGradeAndRemark(
        overallPercentage,
        gradingScale,
      );

      return {
        studentId: st.userId,
        name: `${st.user.firstName} ${st.user.lastName}`,
        admissionNumber: st.admissionNumber ?? st.user.admissionNumber,
        arm: st.arm?.name ?? null,
        examsCompleted: examsTaken,
        totalKnowledgeScore: Math.round(totalKnowledge * 100) / 100,
        totalSpeedBonusEarned: Math.round(totalSpeedBonus * 100) / 100,
        totalMarksObtained: Math.round(totalMarksObtained * 100) / 100,
        totalPossibleMarks: Math.round(totalPossible * 100) / 100,
        overallPercentage,
        overallGrade: overallGrade.grade,
        overallRemark: overallGrade.remark,
        overallFluencyScore: overallFluency,
        subjectScores,
      };
    });

    // Rank students by totalMarksObtained descending
    studentRows.sort((a, b) => b.totalMarksObtained - a.totalMarksObtained);
    const rankedRows = studentRows.map((r, idx) => ({
      position: idx + 1,
      ...r,
    }));

    const scoresList = rankedRows.map((r) => r.overallPercentage);
    const classAvg =
      scoresList.length > 0
        ? Math.round(
            (scoresList.reduce((s, v) => s + v, 0) / scoresList.length) * 10,
          ) / 10
        : 0;

    return {
      class: {
        id: targetClass.id,
        name: targetClass.name,
      },
      term: {
        id: term.id,
        name: term.name,
        session: term.session.name,
      },
      summary: {
        totalEnrolled: targetClass.students.length,
        totalExamined: rankedRows.filter((r) => r.examsCompleted > 0).length,
        classAveragePercentage: classAvg,
        highestPercentage: scoresList.length > 0 ? Math.max(...scoresList) : 0,
        lowestPercentage: scoresList.length > 0 ? Math.min(...scoresList) : 0,
      },
      broadsheet: rankedRows,
    };
  }

  async getStudentReportCard(
    studentId: string,
    query: QueryStudentReportCardDto,
    actor: AuthenticatedUser,
  ) {
    const studentUser = await this.prisma.user.findFirst({
      where: {
        id: studentId,
        ...(actor.roleCode !== RoleCode.SUPER_ADMIN && actor.schoolId
          ? { schoolId: actor.schoolId }
          : {}),
      },
      include: {
        school: true,
        student: {
          include: {
            class: true,
            arm: true,
          },
        },
      },
    });

    if (!studentUser) {
      throw new NotFoundException(
        `Student with ID "${studentId}" was not found.`,
      );
    }

    const term = await this.prisma.term.findUnique({
      where: { id: query.termId },
      include: { session: true },
    });

    if (!term) {
      throw new NotFoundException(`Term "${query.termId}" not found.`);
    }

    const gradingScale = await this.getEffectiveGradingScale(
      studentUser.schoolId,
    );

    const attempts = await this.prisma.examAttempt.findMany({
      where: {
        studentId,
        status: { in: ['COMPLETED', 'TIMED_OUT'] },
        exam: {
          termId: query.termId,
          ...(query.sessionId ? { sessionId: query.sessionId } : {}),
        },
      },
      include: {
        exam: {
          include: {
            subject: true,
          },
        },
        cognitiveResult: true,
      },
    });

    // Compute class stats for each subject to provide benchmark metrics
    const classId = studentUser.student?.classId;
    const subjectBreakdown = await Promise.all(
      attempts.map(async (att) => {
        const pct =
          att.totalMarks > 0
            ? Math.round((att.totalMarksObtained / att.totalMarks) * 1000) / 10
            : 0;
        const gr = this.resolveGradeAndRemark(pct, gradingScale);

        // Fetch subject peers
        const peerAttempts = classId
          ? await this.prisma.examAttempt.findMany({
              where: {
                exam: {
                  classId,
                  subjectId: att.exam.subjectId,
                  termId: query.termId,
                },
                status: { in: ['COMPLETED', 'TIMED_OUT'] },
              },
              select: { totalMarksObtained: true, totalMarks: true },
            })
          : [];

        const peerPercentages = peerAttempts.map((p) =>
          p.totalMarks > 0
            ? Math.round((p.totalMarksObtained / p.totalMarks) * 1000) / 10
            : 0,
        );

        const classAverage =
          peerPercentages.length > 0
            ? Math.round(
                (peerPercentages.reduce((s, v) => s + v, 0) /
                  peerPercentages.length) *
                  10,
              ) / 10
            : pct;

        const classHighest =
          peerPercentages.length > 0 ? Math.max(...peerPercentages) : pct;

        return {
          subjectId: att.exam.subjectId,
          subjectName: att.exam.subject.name,
          knowledgeMarks:
            Math.round((att.totalMarksObtained - att.totalSpeedBonus) * 100) /
            100,
          speedBonusEarned: att.totalSpeedBonus,
          totalScoreObtained: att.totalMarksObtained,
          maximumPossibleMarks: att.totalMarks,
          percentageScore: pct,
          grade: gr.grade,
          academicRemark: gr.remark,
          classAverage,
          classHighest,
          fluencyScore: att.cognitiveResult?.fluencyScore ?? att.fluencyScore,
          fluencyLevel:
            att.cognitiveResult?.fluencyLevel ?? FluencyLevel.MODERATE,
        };
      }),
    );

    const totalObtained = subjectBreakdown.reduce(
      (s, sub) => s + sub.totalScoreObtained,
      0,
    );
    const totalMax = subjectBreakdown.reduce(
      (s, sub) => s + sub.maximumPossibleMarks,
      0,
    );
    const totalBonus = subjectBreakdown.reduce(
      (s, sub) => s + sub.speedBonusEarned,
      0,
    );
    const overallPct =
      totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : 0;

    const overallFluency =
      subjectBreakdown.length > 0
        ? Math.round(
            (subjectBreakdown.reduce((s, sub) => s + sub.fluencyScore, 0) /
              subjectBreakdown.length) *
              10,
          ) / 10
        : 0;

    const overallGradeInfo = this.resolveGradeAndRemark(
      overallPct,
      gradingScale,
    );
    const fluencyGradeInfo = this.resolveGradeAndRemark(
      overallFluency,
      gradingScale,
    );

    return {
      school: {
        name: studentUser.school?.name ?? 'TCFA Academic Institution',
        address: studentUser.school?.address ?? null,
        motto: studentUser.school?.motto ?? null,
        section: studentUser.school?.section ?? null,
        phone: studentUser.school?.phone ?? null,
        logoUrl: studentUser.school?.logoUrl ?? null,
      },
      student: {
        id: studentUser.id,
        name: `${studentUser.firstName} ${studentUser.lastName}`,
        admissionNumber:
          studentUser.student?.admissionNumber ?? studentUser.admissionNumber,
        className: studentUser.student?.class.name ?? null,
        classArm: studentUser.student?.arm?.name ?? null,
      },
      academicPeriod: {
        termName: term.name,
        sessionName: term.session.name,
      },
      termSummary: {
        totalSubjects: subjectBreakdown.length,
        totalMarksObtained: Math.round(totalObtained * 100) / 100,
        totalPossibleMarks: Math.round(totalMax * 100) / 100,
        totalSpeedBonusEarned: Math.round(totalBonus * 100) / 100,
        overallPercentageScore: overallPct,
        overallAcademicGrade: overallGradeInfo.grade,
        overallAcademicRemark: overallGradeInfo.remark,
        overallFluencyScore: overallFluency,
        fluencyRemark: fluencyGradeInfo.remark,
        fluencyLevel:
          overallFluency >= 80
            ? FluencyLevel.EXCEPTIONAL
            : overallFluency >= 60
              ? FluencyLevel.HIGH
              : overallFluency >= 40
                ? FluencyLevel.MODERATE
                : FluencyLevel.LOW,
      },
      subjectsReport: subjectBreakdown,
      activeGradingScale: gradingScale,
    };
  }

  // ---------------------------------------------------------------------------
  // 7. OUTBOUND WEBHOOKS (EVENT-DRIVEN INTEGRATION)
  // ---------------------------------------------------------------------------

  async registerWebhook(dto: CreateWebhookDto, actor: AuthenticatedUser) {
    const targetSchoolId =
      actor.roleCode === RoleCode.SUPER_ADMIN && dto.schoolId
        ? dto.schoolId
        : actor.schoolId;

    if (!targetSchoolId) {
      throw new BadRequestException('A valid schoolId is required.');
    }

    const secret =
      dto.secret ?? `whsec_${crypto.randomBytes(20).toString('hex')}`;

    const endpoint = await this.prisma.webhookEndpoint.create({
      data: {
        schoolId: targetSchoolId,
        url: dto.url,
        secret,
        events: dto.events,
        description: dto.description,
        isActive: true,
      },
    });

    return {
      message: 'Webhook endpoint registered successfully.',
      endpoint: {
        id: endpoint.id,
        url: endpoint.url,
        secret: endpoint.secret,
        events: endpoint.events,
        description: endpoint.description,
        isActive: endpoint.isActive,
        createdAt: endpoint.createdAt,
      },
    };
  }

  async listWebhooks(actor: AuthenticatedUser) {
    const where: Record<string, any> = {};
    if (actor.roleCode !== RoleCode.SUPER_ADMIN || actor.schoolId) {
      where.schoolId = actor.schoolId;
    }

    return this.prisma.webhookEndpoint.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async deleteWebhook(webhookId: string, actor: AuthenticatedUser) {
    const endpoint = await this.prisma.webhookEndpoint.findUnique({
      where: { id: webhookId },
    });

    if (!endpoint) {
      throw new NotFoundException(`Webhook endpoint "${webhookId}" not found.`);
    }

    if (
      actor.roleCode !== RoleCode.SUPER_ADMIN &&
      endpoint.schoolId !== actor.schoolId
    ) {
      throw new ForbiddenException(
        'You do not have permission to delete this webhook.',
      );
    }

    await this.prisma.webhookEndpoint.delete({
      where: { id: webhookId },
    });

    return {
      message: `Webhook endpoint "${webhookId}" deleted successfully.`,
    };
  }

  async testWebhook(
    webhookId: string,
    dto: TestWebhookDto,
    actor: AuthenticatedUser,
  ) {
    const endpoint = await this.prisma.webhookEndpoint.findUnique({
      where: { id: webhookId },
    });

    if (!endpoint) {
      throw new NotFoundException(`Webhook endpoint "${webhookId}" not found.`);
    }

    if (
      actor.roleCode !== RoleCode.SUPER_ADMIN &&
      endpoint.schoolId !== actor.schoolId
    ) {
      throw new ForbiddenException(
        'You do not have permission to test this webhook.',
      );
    }

    const eventName = dto.event ?? 'exam.attempt.completed';
    const payload = {
      id: `evt_${crypto.randomBytes(12).toString('hex')}`,
      event: eventName,
      timestamp: new Date().toISOString(),
      schoolId: endpoint.schoolId,
      data: {
        attemptId: 'att_simulated_test',
        examId: 'exam_simulated_test',
        studentId: actor.id,
        scores: {
          knowledgeScore: 45,
          speedBonus: 5,
          totalMarksObtained: 50,
          totalPossibleMarks: 50,
          percentageScore: 100,
          accuracyScore: 100,
          speedScore: 92.5,
          fluencyScore: 96.2,
          fluencyLevel: 'EXCEPTIONAL',
        },
      },
    };

    const payloadJson = JSON.stringify(payload);
    const signature = crypto
      .createHmac('sha256', endpoint.secret)
      .update(payloadJson)
      .digest('hex');

    const startTime = Date.now();
    let status = 0;
    let responseBody = '';
    let isSuccess = false;

    try {
      const res = await fetch(endpoint.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-TCFA-Event': eventName,
          'X-TCFA-Signature': `sha256=${signature}`,
          'X-TCFA-Delivery-Id': payload.id,
          'User-Agent': 'TCFA-Webhook-Dispatcher/1.0',
        },
        body: payloadJson,
      });

      status = res.status;
      responseBody = await res.text();
      isSuccess = res.ok;
    } catch (err) {
      status = 0;
      responseBody = err instanceof Error ? err.message : 'Connection failed';
    }

    const durationMs = Date.now() - startTime;

    return {
      testResult: isSuccess ? 'DELIVERY_SUCCESS' : 'DELIVERY_FAILED',
      httpStatus: status,
      durationMs,
      targetUrl: endpoint.url,
      sentPayload: payload,
      signatureSent: `sha256=${signature}`,
      responseBody: responseBody.slice(0, 500),
    };
  }
}
