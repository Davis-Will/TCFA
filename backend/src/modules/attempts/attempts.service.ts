import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  calculateQuestionSpeedBonus,
  ScoringService,
  SpeedBonusTier,
} from '../scoring/scoring.service';
import {
  AttemptStatus,
  EssayGradingStatus,
  ExamStatus,
  FluencyConfigStatus,
  QuestionType,
  RoleCode,
  ScoringStrategyType,
} from '../../generated/prisma/enums';
import { getFluencyRemarkFromScale } from '../../common/helpers/interpretation';
import type { Prisma } from '../../generated/prisma/client';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import { AnswerDto, StartAttemptDto } from './dto/attempt.dto';
import {
  buildExamScoringConfig,
  routeScoringStrategy,
} from '../scoring/strategies/scoring-strategy.router';

interface ExamQuestionItem {
  id: string;
  timeLimitSeconds?: number | null;
}

interface ExamTimingContext {
  durationSeconds: number;
  perQuestionTimeSeconds?: number | null;
  perQuestionTimers?: boolean | null;
  questions: ExamQuestionItem[];
}

@Injectable()
export class AttemptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scoringService: ScoringService,
  ) {}

  /**
   * Single authoritative source of truth for per-question timing calculation:
   * Time Per Question = Total Exam Duration in Seconds ÷ Actual Question Count
   *
   * Stale question bank `timeLimitSeconds` (e.g. 57s, 60s, 30s) are IGNORED unless
   * explicit custom per-question timing mode (`perQuestionTimers === true`) is enabled on the exam.
   */
  private getAuthoritativePerQuestionTime(
    exam: ExamTimingContext,
    question?: { timeLimitSeconds?: number | null } | null,
  ): number {
    const totalQuestions = exam.questions?.length || 1;
    const calcPerQ = Math.floor(exam.durationSeconds / totalQuestions);

    if (
      exam.perQuestionTimers &&
      question?.timeLimitSeconds &&
      question.timeLimitSeconds > 0
    ) {
      return question.timeLimitSeconds;
    }

    if (exam.perQuestionTimeSeconds && exam.perQuestionTimeSeconds > 0) {
      return exam.perQuestionTimeSeconds;
    }

    return calcPerQ;
  }

  async start(examId: string, _dto: StartAttemptDto, actor: AuthenticatedUser) {
    if (actor.roleCode !== RoleCode.STUDENT) {
      throw new ForbiddenException('Only students can start exam attempts');
    }

    const student = await this.prisma.student.findUnique({
      where: { userId: actor.id },
    });
    if (!student) {
      throw new BadRequestException('Student profile not found');
    }

    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: {
        questions: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            questionType: true,
            questionText: true,
            optionA: true,
            optionB: true,
            optionC: true,
            optionD: true,
            correctAnswer: true,
            marks: true,
            timeLimitSeconds: true,
            difficultyLevel: true,
          },
        },
      },
    });
    if (!exam) {
      throw new NotFoundException('Exam not found');
    }

    if (exam.schoolId !== actor.schoolId) {
      throw new NotFoundException('Exam not found');
    }
    if (exam.classId !== student.classId) {
      throw new ForbiddenException('This exam is not for your class');
    }
    if (exam.armId && exam.armId !== student.armId) {
      throw new ForbiddenException('This exam is not for your arm');
    }
    const availableStatuses: ExamStatus[] = [
      ExamStatus.PUBLISHED,
      ExamStatus.ACTIVE,
      ExamStatus.LIVE,
    ];
    if (!availableStatuses.includes(exam.status)) {
      throw new BadRequestException('Exam is not available');
    }

    if (exam.status === ExamStatus.LIVE) {
      if (exam.startTime && exam.startTime > new Date()) {
        throw new BadRequestException('Exam has not started yet');
      }
      if (exam.endTime && exam.endTime < new Date()) {
        throw new BadRequestException('Exam has ended');
      }
    }

    if (exam.accessPassword && exam.accessPassword.trim().length > 0) {
      if (
        !_dto.password ||
        _dto.password.trim() !== exam.accessPassword.trim()
      ) {
        throw new ForbiddenException(
          'Invalid exam password. Please enter the correct password provided by your teacher.',
        );
      }
    }

    const existing = await this.prisma.examAttempt.findUnique({
      where: { examId_studentId: { examId, studentId: actor.id } },
    });

    const totalMarks = exam.questions.reduce((sum, q) => {
      const qMark = Number(q.marks);
      if (qMark && qMark !== 1) return sum + qMark;
      return sum + Number(exam.correctScore ?? qMark ?? 1);
    }, 0);

    let attempt;
    if (existing) {
      if (existing.status === AttemptStatus.COMPLETED) {
        throw new BadRequestException('You have already completed this exam');
      }
      if (
        existing.status === AttemptStatus.TIMED_OUT ||
        existing.status === AttemptStatus.ABANDONED
      ) {
        throw new BadRequestException(
          'This attempt has ended and cannot be restarted',
        );
      }
      if (existing.status === AttemptStatus.IN_PROGRESS) {
        attempt = await this.prisma.examAttempt.update({
          where: { id: existing.id },
          data: {
            status: AttemptStatus.IN_PROGRESS,
            startedAt: existing.startedAt ?? new Date(),
          },
        });
      } else {
        attempt = await this.prisma.examAttempt.update({
          where: { id: existing.id },
          data: { status: AttemptStatus.IN_PROGRESS, startedAt: new Date() },
        });
      }
    } else {
      attempt = await this.prisma.examAttempt.create({
        data: {
          examId,
          studentId: actor.id,
          status: AttemptStatus.IN_PROGRESS,
          startedAt: new Date(),
          totalMarks,
          currentQuestionSequence: 0,
        },
      });
    }

    if (exam.questions.length === 0) {
      return this.completeEmptyAttempt(attempt);
    }

    const questionsToOrder = [...exam.questions];
    if (exam.shuffleQuestions) {
      const seedStr = `${attempt.id}_${actor.id}`;
      let seed = 0;
      for (let i = 0; i < seedStr.length; i++) {
        seed = (seed * 31 + seedStr.charCodeAt(i)) & 0xffffffff;
      }
      const seededRandom = () => {
        seed = (seed * 9301 + 49297) % 233280;
        return seed / 233280;
      };
      for (let i = questionsToOrder.length - 1; i > 0; i--) {
        const j = Math.floor(seededRandom() * (i + 1));
        [questionsToOrder[i], questionsToOrder[j]] = [
          questionsToOrder[j],
          questionsToOrder[i],
        ];
      }
    }

    for (let i = 0; i < questionsToOrder.length; i++) {
      const q = questionsToOrder[i];
      await this.prisma.studentAnswer.upsert({
        where: {
          attemptId_questionId: {
            attemptId: attempt.id,
            questionId: q.id,
          },
        },
        create: {
          attemptId: attempt.id,
          questionId: q.id,
          sequenceOrder: i + 1,
          isAnswered: false,
          isCorrect: false,
          timedOut: false,
          questionText: q.questionText,
          optionA: q.optionA,
          optionB: q.optionB,
          optionC: q.optionC,
          optionD: q.optionD,
          correctAnswer: q.correctAnswer,
        },
        update: {},
      });
    }

    const firstQuestion = questionsToOrder[0];
    const now = new Date();
    await this.prisma.studentAnswer.update({
      where: {
        attemptId_questionId: {
          attemptId: attempt.id,
          questionId: firstQuestion.id,
        },
      },
      data: { questionStartedAt: now },
    });

    return this.buildQuestionPayload(
      firstQuestion,
      1,
      exam.questions.length,
      attempt.id,
      true,
      exam,
      now,
      attempt.startedAt ?? now,
    );
  }

  async getCurrent(attemptId: string, actor: AuthenticatedUser) {
    const attempt = await this.loadAttempt(attemptId, actor.id);
    if (attempt.status !== AttemptStatus.IN_PROGRESS) {
      if (attempt.status === AttemptStatus.COMPLETED) {
        return { completed: true };
      }
      throw new BadRequestException('Attempt is not in progress');
    }

    const exam = await this.prisma.exam.findUnique({
      where: { id: attempt.examId },
      include: {
        questions: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            questionType: true,
            questionText: true,
            optionA: true,
            optionB: true,
            optionC: true,
            optionD: true,
            correctAnswer: true,
            marks: true,
            timeLimitSeconds: true,
            difficultyLevel: true,
          },
        },
      },
    });
    if (!exam) throw new NotFoundException('Exam not found');

    if (exam.status === ExamStatus.CANCELLED) {
      throw new BadRequestException('Exam has been cancelled');
    }
    if (
      exam.status === ExamStatus.COMPLETED ||
      this.isPastDeadline(attempt.startedAt, exam.durationSeconds)
    ) {
      await this.finalizeAttempt(attempt.id, exam);
      return { completed: true };
    }

    const answeredIds = await this.prisma.studentAnswer.findMany({
      where: { attemptId, answeredAt: { not: null } },
      select: { questionId: true },
    });
    const answeredSet = new Set(answeredIds.map((a) => a.questionId));

    const timedOutIds = await this.prisma.studentAnswer.findMany({
      where: { attemptId, timedOut: true },
      select: { questionId: true },
    });
    const timedOutSet = new Set(timedOutIds.map((a) => a.questionId));

    for (let i = 0; i < exam.questions.length; i++) {
      const q = exam.questions[i];
      if (!answeredSet.has(q.id) && !timedOutSet.has(q.id)) {
        const timeLimit = this.getAuthoritativePerQuestionTime(exam, q);
        const existing = await this.prisma.studentAnswer.findUnique({
          where: { attemptId_questionId: { attemptId, questionId: q.id } },
        });

        if (!existing || !existing.questionStartedAt) {
          const now = new Date();
          await this.prisma.studentAnswer.upsert({
            where: { attemptId_questionId: { attemptId, questionId: q.id } },
            create: {
              attemptId,
              questionId: q.id,
              sequenceOrder: i + 1,
              isAnswered: false,
              isCorrect: false,
              timedOut: false,
              questionStartedAt: now,
              questionText: q.questionText,
              optionA: q.optionA,
              optionB: q.optionB,
              optionC: q.optionC,
              optionD: q.optionD,
              correctAnswer: q.correctAnswer,
            },
            update: { questionStartedAt: now },
          });
          return this.buildQuestionPayload(
            q,
            i + 1,
            exam.questions.length,
            attempt.id,
            false,
            exam,
            now,
            attempt.startedAt,
          );
        }

        // Server-calculated elapsed question time
        const elapsedSec = Math.floor(
          (Date.now() - existing.questionStartedAt.getTime()) / 1000,
        );

        if (timeLimit > 0 && elapsedSec >= timeLimit) {
          // Question expired while away; record timeout with FULL allocated time and move to next question!
          await this.prisma.studentAnswer.update({
            where: { id: existing.id },
            data: {
              isAnswered: false,
              isCorrect: false,
              timedOut: true,
              selectedAnswer: null,
              timeTakenSeconds: null,
              responseTimeMs: timeLimit * 1000,
              answeredAt: new Date(),
            },
          });
          continue;
        }

        return this.buildQuestionPayload(
          q,
          i + 1,
          exam.questions.length,
          attempt.id,
          false,
          exam,
          existing.questionStartedAt,
          attempt.startedAt,
        );
      }
    }

    return { completed: true };
  }

  async answer(attemptId: string, dto: AnswerDto, actor: AuthenticatedUser) {
    const attempt = await this.loadAttempt(attemptId, actor.id);
    if (attempt.status !== AttemptStatus.IN_PROGRESS) {
      throw new BadRequestException('Attempt is not in progress');
    }

    const exam = await this.prisma.exam.findUnique({
      where: { id: attempt.examId },
      include: {
        questions: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            questionType: true,
            questionText: true,
            optionA: true,
            optionB: true,
            optionC: true,
            optionD: true,
            correctAnswer: true,
            marks: true,
            timeLimitSeconds: true,
            difficultyLevel: true,
          },
        },
      },
    });
    if (!exam) throw new NotFoundException('Exam not found');

    if (exam.status === ExamStatus.CANCELLED) {
      throw new BadRequestException('Exam has been cancelled');
    }
    if (
      exam.status === ExamStatus.COMPLETED ||
      this.isPastDeadline(attempt.startedAt, exam.durationSeconds)
    ) {
      await this.finalizeAttempt(attempt.id, exam);
      return { completed: true, nextQuestion: null };
    }

    const answeredIds = await this.prisma.studentAnswer.findMany({
      where: { attemptId, answeredAt: { not: null } },
      select: { questionId: true },
    });
    const answeredSet = new Set(answeredIds.map((a) => a.questionId));

    const timedOutIds = await this.prisma.studentAnswer.findMany({
      where: { attemptId, timedOut: true },
      select: { questionId: true },
    });
    const timedOutSet = new Set(timedOutIds.map((a) => a.questionId));

    let currentQuestion = null;
    for (const q of exam.questions) {
      if (!answeredSet.has(q.id) && !timedOutSet.has(q.id)) {
        currentQuestion = q;
        break;
      }
    }

    if (!currentQuestion) {
      throw new BadRequestException('No question to answer');
    }

    const answerRow = await this.prisma.studentAnswer.findUnique({
      where: {
        attemptId_questionId: { attemptId, questionId: currentQuestion.id },
      },
    });
    if (!answerRow) throw new NotFoundException('Answer record not found');

    if (!answerRow.questionStartedAt) {
      await this.prisma.studentAnswer.update({
        where: { id: answerRow.id },
        data: { questionStartedAt: new Date() },
      });
      answerRow.questionStartedAt = new Date();
    }

    const timeLimit = this.getAuthoritativePerQuestionTime(
      exam,
      currentQuestion,
    );
    const elapsedSec = Math.max(
      1,
      Math.round((Date.now() - answerRow.questionStartedAt.getTime()) / 1000),
    );

    if (currentQuestion.questionType === QuestionType.ESSAY) {
      const essayText = (dto.essayText ?? '').trim();
      const hasContent = essayText.length > 0;
      const isTimedOut =
        dto.timedOut === true ||
        (timeLimit > 0 && elapsedSec > timeLimit && !hasContent);

      if (isTimedOut) {
        const timeSpent = timeLimit > 0 ? timeLimit : elapsedSec;
        await this.prisma.studentAnswer.update({
          where: { id: answerRow.id },
          data: {
            isAnswered: false,
            isCorrect: false,
            timedOut: true,
            essayText: null,
            wordCount: 0,
            gradingStatus: EssayGradingStatus.NOT_APPLICABLE,
            timeTakenSeconds: timeSpent,
            responseTimeMs: timeSpent * 1000,
            marksAwarded: 0,
            speedBonusAwarded: 0,
            answeredAt: new Date(),
          },
        });
      } else {
        const actualTimeSpent = Math.min(
          elapsedSec,
          timeLimit > 0 ? timeLimit : elapsedSec,
        );
        const wordCount = hasContent
          ? essayText.split(/\s+/).filter(Boolean).length
          : 0;
        await this.prisma.studentAnswer.update({
          where: { id: answerRow.id },
          data: {
            isAnswered: hasContent,
            isCorrect: false,
            timedOut: false,
            essayText: hasContent ? essayText : null,
            wordCount,
            gradingStatus: hasContent
              ? EssayGradingStatus.PENDING_AI
              : EssayGradingStatus.NOT_APPLICABLE,
            timeTakenSeconds: actualTimeSpent,
            responseTimeMs: actualTimeSpent * 1000,
            marksAwarded: 0,
            speedBonusAwarded: 0,
            answeredAt: new Date(),
          },
        });
      }
    } else {
      const timedOut =
        dto.timedOut === true ||
        dto.selectedAnswer == null ||
        (timeLimit > 0 && elapsedSec > timeLimit);

      if (timedOut) {
        const timeSpent = timeLimit > 0 ? timeLimit : elapsedSec;
        await this.prisma.studentAnswer.update({
          where: { id: answerRow.id },
          data: {
            isAnswered: false,
            isCorrect: false,
            timedOut: true,
            selectedAnswer: null,
            timeTakenSeconds: timeSpent,
            responseTimeMs: timeSpent * 1000,
            marksAwarded: 0,
            speedBonusAwarded: 0,
            answeredAt: new Date(),
          },
        });
      } else {
        const isCorrect =
          dto.selectedAnswer != null &&
          currentQuestion.correctAnswer != null &&
          dto.selectedAnswer.toUpperCase() ===
            currentQuestion.correctAnswer.toUpperCase();
        const actualTimeSpent = Math.min(elapsedSec, timeLimit);
        const qMarks = Number(currentQuestion.marks ?? 1);
        const wrongDeduction = Number(exam.wrongDeduction ?? 0);
        const baseMarks = isCorrect
          ? qMarks * Number(exam.correctScore ?? 1)
          : wrongDeduction > 0
            ? -(qMarks * wrongDeduction)
            : 0;

        const strategyType =
          (exam as { scoringStrategy?: ScoringStrategyType | null })
            .scoringStrategy ?? null;
        const isNewStrategy =
          strategyType === ScoringStrategyType.TCFA_STANDARD ||
          strategyType === ScoringStrategyType.DYNAMIC_PERCENTAGE;

        let speedBonusAwarded = 0;
        let marksAwarded = baseMarks;

        if (isNewStrategy) {
          if (isCorrect) {
            const examScoringConfig = buildExamScoringConfig(
              {
                scoringStrategy: strategyType,
                scoringSnapshot:
                  (exam as { scoringSnapshot?: Record<string, unknown> | null })
                    .scoringSnapshot ?? null,
                totalMarks: exam.totalMarks ?? 0,
                speedBonusEnabled: exam.speedBonusEnabled ?? false,
                speedBonusTiers: exam.speedBonusTiers,
              },
              exam.questions.length,
            );
            const result = routeScoringStrategy(
              strategyType,
              {
                isCorrect,
                timeTakenSeconds: actualTimeSpent,
                timeLimitSeconds: timeLimit,
                questionMarks: qMarks,
              },
              examScoringConfig,
            );
            marksAwarded = result.marksAwarded;
            speedBonusAwarded = Math.max(0, result.speedBonusAwarded);
          } else {
            marksAwarded = wrongDeduction > 0 ? -(qMarks * wrongDeduction) : 0;
            speedBonusAwarded = 0;
          }
        } else {
          marksAwarded = baseMarks;
          speedBonusAwarded = isCorrect
            ? calculateQuestionSpeedBonus(
                isCorrect,
                actualTimeSpent,
                exam.speedBonusEnabled ?? false,
                exam.speedBonusTiers as unknown as SpeedBonusTier[],
              )
            : 0;
        }

        await this.prisma.studentAnswer.update({
          where: { id: answerRow.id },
          data: {
            selectedAnswer: dto.selectedAnswer,
            isAnswered: dto.selectedAnswer != null,
            isCorrect,
            timedOut: false,
            timeTakenSeconds: actualTimeSpent,
            responseTimeMs: actualTimeSpent * 1000,
            marksAwarded,
            speedBonusAwarded,
            answeredAt: new Date(),
          },
        });
      }
    }

    const updatedAnswered = new Set([...answeredSet, currentQuestion.id]);
    let nextQ = null;
    let unansweredIndex = -1;
    for (let i = 0; i < exam.questions.length; i++) {
      const q = exam.questions[i];
      if (!updatedAnswered.has(q.id) && !timedOutSet.has(q.id)) {
        nextQ = q;
        unansweredIndex = i;
        break;
      }
    }

    if (!nextQ) {
      await this.finalizeAttempt(attempt.id, exam);
      return { completed: true, nextQuestion: null };
    }

    const nextAnswerRow = await this.prisma.studentAnswer.findUnique({
      where: { attemptId_questionId: { attemptId, questionId: nextQ.id } },
    });
    const now = new Date();
    if (nextAnswerRow && !nextAnswerRow.questionStartedAt) {
      await this.prisma.studentAnswer.update({
        where: { id: nextAnswerRow.id },
        data: { questionStartedAt: now },
      });
    }

    return {
      completed: false,
      nextQuestion: this.buildQuestionPayload(
        nextQ,
        unansweredIndex + 1,
        exam.questions.length,
        attemptId,
        false,
        exam,
        nextAnswerRow?.questionStartedAt ?? now,
        attempt.startedAt,
      ),
    };
  }

  async submit(attemptId: string, actor: AuthenticatedUser) {
    const attempt = await this.loadAttempt(attemptId, actor.id);
    if (attempt.status === AttemptStatus.COMPLETED) {
      return this.getResult(attemptId, actor);
    }
    return this.abandon(attemptId, actor);
  }

  async getResult(attemptId: string, actor: AuthenticatedUser) {
    const attempt = await this.loadAttemptScoped(attemptId, actor, {
      cognitiveResult: true,
      answers: {
        select: {
          id: true,
          questionId: true,
          gradingStatus: true,
          essayText: true,
          teacherScore: true,
          marksAwarded: true,
          isCorrect: true,
          isAnswered: true,
          timedOut: true,
          question: {
            select: {
              id: true,
              questionType: true,
              marks: true,
            },
          },
        },
      },
      exam: {
        select: {
          id: true,
          title: true,
          assessmentType: true,
          scoringMode: true,
          questions: {
            select: {
              id: true,
              questionType: true,
            },
          },
        },
      },
    });
    if (attempt.status !== AttemptStatus.COMPLETED) {
      throw new BadRequestException(
        'Exam attempt is still in progress. Results are not available yet.',
      );
    }
    if (attempt.cognitiveResult) {
      const activeConfig =
        await this.prisma.cognitiveFluencyConfiguration.findFirst({
          where: {
            status: FluencyConfigStatus.ACTIVE,
            OR: [
              { schoolId: actor.schoolId ?? undefined },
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

  async review(attemptId: string, actor: AuthenticatedUser) {
    const attempt = await this.loadAttemptScoped(attemptId, actor, {
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
      answers: {
        include: {
          question: {
            select: {
              id: true,
              questionType: true,
              questionText: true,
              optionA: true,
              optionB: true,
              optionC: true,
              optionD: true,
              correctAnswer: true,
              expectedAnswer: true,
              rubric: true,
              marks: true,
              explanation: true,
              timeLimitSeconds: true,
              difficultyLevel: true,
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
          assessmentType: true,
          scoringMode: true,
          durationSeconds: true,
          perQuestionTimeSeconds: true,
          totalMarks: true,
          correctScore: true,
          wrongDeduction: true,
          timeoutScore: true,
          speedBonusEnabled: true,
          speedBonusTiers: true,
          scoringStrategy: true,
          scoringSnapshot: true,
          subject: { select: { name: true } },
          class: { select: { name: true } },
          schoolId: true,
        },
      },
    });

    const isStaff = (
      [
        RoleCode.SUPER_ADMIN,
        RoleCode.SCHOOL_ADMIN,
        RoleCode.TEACHER,
      ] as RoleCode[]
    ).includes(actor.roleCode);

    if (!isStaff && attempt.status !== AttemptStatus.COMPLETED) {
      throw new BadRequestException(
        'Exam attempt is still in progress. Results are not available yet.',
      );
    }

    if (attempt.cognitiveResult) {
      const activeConfig =
        await this.prisma.cognitiveFluencyConfiguration.findFirst({
          where: {
            status: FluencyConfigStatus.ACTIVE,
            OR: [
              {
                schoolId:
                  (attempt.exam as { schoolId?: string })?.schoolId ??
                  actor.schoolId ??
                  undefined,
              },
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

  async abandon(attemptId: string, actor: AuthenticatedUser) {
    const attempt = await this.loadAttempt(attemptId, actor.id);
    if (attempt.status === AttemptStatus.COMPLETED) {
      return this.getResult(attemptId, actor);
    }
    if (attempt.status !== AttemptStatus.IN_PROGRESS) {
      throw new BadRequestException('Attempt is not in progress');
    }

    const exam = await this.prisma.exam.findUnique({
      where: { id: attempt.examId },
      include: {
        questions: {
          select: { id: true, timeLimitSeconds: true },
        },
      },
    });
    if (!exam) throw new NotFoundException('Exam not found');

    if (exam.status === ExamStatus.CANCELLED) {
      throw new BadRequestException('Exam has been cancelled');
    }

    await this.finalizeAttempt(attempt.id, exam);

    return this.getResult(attemptId, actor);
  }

  async remove(attemptId: string, actor: AuthenticatedUser) {
    const attempt = await this.loadAttemptScoped(attemptId, actor);
    await this.prisma.$transaction(async (tx) => {
      await tx.cognitiveResult.deleteMany({ where: { attemptId: attempt.id } });
      await tx.studentAnswer.deleteMany({ where: { attemptId: attempt.id } });
      await tx.examAttempt.delete({ where: { id: attempt.id } });
    });
    return { success: true, id: attempt.id };
  }

  private isPastDeadline(
    startedAt: Date | null,
    durationSeconds: number,
  ): boolean {
    if (!startedAt) return false;
    const elapsed = (Date.now() - startedAt.getTime()) / 1000;
    return elapsed > durationSeconds;
  }

  private async loadAttempt(attemptId: string, studentId: string) {
    const attempt = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!attempt) {
      throw new NotFoundException('Attempt not found');
    }
    if (attempt.studentId !== studentId) {
      throw new ForbiddenException('Attempt belongs to another student');
    }
    return attempt;
  }

  private async loadAttemptScoped(
    attemptId: string,
    actor: AuthenticatedUser,
    include?: Prisma.ExamAttemptInclude,
  ): Promise<any> {
    const attempt = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
      include,
    });
    if (!attempt) {
      throw new NotFoundException('Attempt not found');
    }
    if (actor.roleCode === RoleCode.STUDENT) {
      if (attempt.studentId !== actor.id) {
        const student = await this.prisma.student.findUnique({
          where: { userId: actor.id },
        });
        if (!student || attempt.studentId !== student.id) {
          throw new ForbiddenException('Attempt belongs to another student');
        }
      }
    }
    return attempt;
  }

  private async finalizeAttempt(
    attemptId: string,
    exam: { durationSeconds: number; questions: ExamQuestionItem[] },
  ) {
    const attempt = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!attempt) return;
    if (attempt.status === AttemptStatus.COMPLETED) return;

    const unansweredRows = await this.prisma.studentAnswer.findMany({
      where: { attemptId, isAnswered: false, timedOut: false },
    });

    for (const row of unansweredRows) {
      const q = exam.questions.find((quest) => quest.id === row.questionId);
      const timeLimit = this.getAuthoritativePerQuestionTime(exam, q);
      await this.prisma.studentAnswer.update({
        where: { id: row.id },
        data: {
          isAnswered: false,
          isCorrect: false,
          timedOut: true,
          selectedAnswer: null,
          timeTakenSeconds: null,
          responseTimeMs: timeLimit * 1000,
          answeredAt: new Date(),
        },
      });
    }

    const now = new Date();
    const totalTime = Math.round(
      (now.getTime() - (attempt.startedAt?.getTime() ?? now.getTime())) / 1000,
    );

    await this.prisma.examAttempt.update({
      where: { id: attemptId },
      data: {
        status: AttemptStatus.COMPLETED,
        submittedAt: now,
        totalTimeSpentSeconds: totalTime,
      },
    });

    await this.scoringService.runPipeline(attemptId);
  }

  private buildQuestionPayload(
    question: {
      id: string;
      questionType?: QuestionType;
      questionText: string;
      optionA?: string | null;
      optionB?: string | null;
      optionC?: string | null;
      optionD?: string | null;
      marks: number;
      timeLimitSeconds?: number | null;
      difficultyLevel: string;
    },
    sequenceOrder: number,
    totalQuestions: number,
    attemptId: string,
    justStarted = false,
    exam: ExamTimingContext,
    questionStartedAt?: Date | null,
    attemptStartedAt?: Date | null,
  ) {
    const timeLimit = this.getAuthoritativePerQuestionTime(exam, question);

    let remainingSeconds = timeLimit;
    if (questionStartedAt) {
      const elapsed = Math.floor(
        (Date.now() - new Date(questionStartedAt).getTime()) / 1000,
      );
      remainingSeconds = Math.max(0, timeLimit - elapsed);
    }

    let overallRemainingSeconds = exam.durationSeconds;
    if (attemptStartedAt) {
      const elapsedOverall = Math.floor(
        (Date.now() - new Date(attemptStartedAt).getTime()) / 1000,
      );
      overallRemainingSeconds = Math.max(
        0,
        exam.durationSeconds - elapsedOverall,
      );
    }

    const isEssay = question.questionType === QuestionType.ESSAY;

    return {
      attemptId,
      question: {
        id: question.id,
        questionType: question.questionType ?? QuestionType.OBJECTIVE,
        questionText: question.questionText,
        optionA: isEssay ? '' : (question.optionA ?? ''),
        optionB: isEssay ? '' : (question.optionB ?? ''),
        optionC: isEssay ? '' : (question.optionC ?? ''),
        optionD: isEssay ? '' : (question.optionD ?? ''),
        marks: question.marks,
        timeLimitSeconds: timeLimit,
        remainingSeconds,
        difficultyLevel: question.difficultyLevel,
      },
      overallRemainingSeconds,
      sequenceOrder,
      totalQuestions,
      justStarted,
    };
  }

  private completeEmptyAttempt(attempt: { id: string }) {
    return {
      attemptId: attempt.id,
      completed: true,
      message: 'Exam has no questions',
    };
  }
}
