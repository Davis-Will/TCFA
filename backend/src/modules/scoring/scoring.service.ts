import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  FluencyLevel,
  QuestionType,
  ScoringStrategyType,
} from '../../generated/prisma/enums';
import {
  interpretExamMetrics,
  getFluencyLevel,
} from '../../common/helpers/interpretation';
import {
  buildExamScoringConfig,
  routeScoringStrategy,
} from './strategies/scoring-strategy.router';
import { calculateQuestionSpeedBonus } from './strategies/manual-legacy.strategy';

export interface CfiWeights {
  accuracyWeight: number; // e.g. 50
  speedWeight: number; // e.g. 40
  consistencyWeight: number; // e.g. 10
}

export const DEFAULT_CFI_WEIGHTS: CfiWeights = {
  accuracyWeight: 50,
  speedWeight: 40,
  consistencyWeight: 10,
};

export interface PeriodQuestionItem {
  isAnswered: boolean;
  isCorrect: boolean;
  timedOut: boolean;
  timeUsed: number;
  timeLimit: number;
  marks?: number;
  marksAwarded?: number;
  speedBonusAwarded?: number;
  totalMarks?: number;
}

export interface PeriodAggregatedMetrics {
  isAssessed: boolean;
  totalQuestions: number;
  totalAnswered: number;
  totalCorrect: number;
  totalTimeouts: number;
  totalMarksObtained: number;
  totalPossibleMarks: number;
  totalSpeedBonus: number;
  baseAcademicScore: number | null;
  finalAcademicScore: number | null;
  academicScorePct: number | null;
  accuracyPct: number | null;
  speedScore: number | null;
  consistencyScore: number | null;
  completionRatePct: number | null;
  periodCfi: number | null;
  averageResponseTimeSeconds: number | null;
  fluencyLevel: FluencyLevel | 'NOT_ASSESSED';
}

/**
 * Authoritative Question-Level Speed Score calculation.
 * Formula: ((Time Limit - Time Used + 1) / Time Limit) * 100
 * Clamped strictly to [0, 100].
 *
 * NOTE ON +1 TERM:
 * The +1 term is INTENTIONAL so that a 1-second response represents the
 * theoretical maximum speed score of 100 on any configured time limit
 * (e.g., on a 15s limit: ((15 - 1 + 1) / 15) * 100 = 100).
 *
 * Time Used for an answered question is normalized to >= 1 second to prevent
 * timer rounding anomalies (e.g. 0s response).
 */
export function calculateQuestionSpeedScore(
  timeUsed: number,
  timeLimit: number,
): number {
  if (timeLimit <= 0) return 0;
  const normalizedTimeUsed = Math.max(1, timeUsed);
  const rawScore = ((timeLimit - normalizedTimeUsed + 1) / timeLimit) * 100;
  return Math.max(0, Math.min(100, rawScore));
}

/**
 * Authoritative Exam-Level Speed Score.
 * Sum of question speed scores / Number of eligible questions.
 */
export function calculateExamSpeed(questionSpeedScores: number[]): number {
  if (!questionSpeedScores || questionSpeedScores.length === 0) return 0;
  const sum = questionSpeedScores.reduce((acc, score) => acc + score, 0);
  return sum / questionSpeedScores.length;
}

/**
 * Normalized Time Utilization per question.
 * Formula: Time Used / Time Limit
 */
export function calculateTimeUtilization(
  timeUsed: number,
  timeLimit: number,
): number {
  if (timeLimit <= 0) return 1.0;
  const normalizedTimeUsed = Math.max(1, timeUsed);
  return normalizedTimeUsed / timeLimit;
}

/**
 * Authoritative Consistency Score based on normalized time utilization standard deviation.
 * SD = sqrt(sum((u_i - mean)^2) / N)
 * Consistency = max(0, min(100, (1 - SD) * 100))
 *
 * When fewer than 2 eligible timing observations exist (N < 2), pacing variation
 * cannot be measured reliably. In this case, consistency is marked as insufficient,
 * returning the fallback value (defaulting to 100 as a neutral compatibility fallback).
 */
export function calculateConsistencyScore(
  timeUtilizations: number[],
  fallbackValue: number | null = null,
): number | null {
  const N = timeUtilizations.length;
  if (N < 2) return fallbackValue;

  const mean = timeUtilizations.reduce((acc, u) => acc + u, 0) / N;
  const variance =
    timeUtilizations.reduce((acc, u) => acc + Math.pow(u - mean, 2), 0) / N;
  const sd = Math.sqrt(variance);

  const consistency = (1 - sd) * 100;
  return Math.max(0, Math.min(100, consistency));
}

/**
 * Authoritative Accuracy calculation.
 * Accuracy % = (Correct Answers / Answered Questions) * 100
 * Clamped strictly to [0, 100]. Returns 0 if answeredCount is 0.
 */
export function calculateAccuracy(
  correctCount: number,
  answeredCount: number,
): number {
  if (answeredCount <= 0) return 0;
  const raw = (correctCount / answeredCount) * 100;
  return Math.max(0, Math.min(100, raw));
}

/**
 * Authoritative Completion Rate calculation.
 * Completion % = (Questions Answered / Total Questions) * 100
 * Kept as a separate reporting/diagnostic metric (never included in CFI).
 */
export function calculateCompletionRate(
  answeredCount: number,
  totalQuestions: number,
): number {
  if (totalQuestions <= 0) return 0;
  const raw = (answeredCount / totalQuestions) * 100;
  return Math.max(0, Math.min(100, raw));
}

/**
 * Authoritative Academic Score %.
 * Formula: (Marks Obtained / Total Possible Marks) * 100
 * Clamped strictly to [0, 100].
 */
export function calculateAcademicScore(
  marksObtained: number,
  totalMarks: number,
): number {
  if (totalMarks <= 0) return 0;
  const raw = (marksObtained / totalMarks) * 100;
  return Math.max(0, Math.min(100, raw));
}

export interface SpeedBonusTier {
  maxSeconds?: number;
  secondsThreshold?: number;
  bonusMarks?: number;
  bonus?: number;
  points?: number;
}

export { calculateQuestionSpeedBonus };

/**
 * Authoritative Final Academic Score with speed bonus capping.
 * Formula: min(100, Base Academic Score + Speed Bonus)
 * Speed bonus must NEVER cause a score to exceed 100%.
 */
export function calculateFinalAcademicScore(
  baseAcademicScore: number,
  speedBonus = 0,
): {
  baseAcademicScore: number;
  speedBonus: number;
  finalAcademicScore: number;
} {
  const clampedBase = Math.max(0, Math.min(100, baseAcademicScore));
  const clampedBonus = Math.max(0, speedBonus);
  const finalScore = Math.min(100, clampedBase + clampedBonus);
  return {
    baseAcademicScore: clampedBase,
    speedBonus: clampedBonus,
    finalAcademicScore: finalScore,
  };
}

/**
 * Authoritative Cognitive Fluency Index (CFI) Composite Formula.
 * Formula: (0.50 * Accuracy) + (0.40 * Speed) + (0.10 * Consistency)
 * Clamped strictly to [0, 100].
 *
 * If consistency data is insufficient/unavailable (null or N < 2),
 * CFI preserves the relative weighting of available metrics:
 * CFI = (0.50 * Accuracy + 0.40 * Speed) / 0.90
 */
export function calculateCFI(
  accuracy: number,
  speedScore: number,
  consistencyScore: number | null,
  weights: CfiWeights = DEFAULT_CFI_WEIGHTS,
): number {
  let accW = weights.accuracyWeight ?? 50;
  let spdW = weights.speedWeight ?? 40;
  let cnsW = weights.consistencyWeight ?? 10;

  if (accW + spdW + cnsW <= 1.5) {
    // Already in decimal fraction format (e.g. 0.5, 0.3, 0.2)
  } else {
    accW = accW / 100;
    spdW = spdW / 100;
    cnsW = cnsW / 100;
  }

  if (consistencyScore === null || isNaN(consistencyScore)) {
    const availableWeight = accW + spdW;
    if (availableWeight <= 0) return 0;
    const rawCFI = (accuracy * accW + speedScore * spdW) / availableWeight;
    return Math.max(0, Math.min(100, rawCFI));
  }

  const rawCFI = accuracy * accW + speedScore * spdW + consistencyScore * cnsW;
  return Math.max(0, Math.min(100, rawCFI));
}

/**
 * Authoritative Cumulative Period Metrics Aggregation.
 * Aggregates underlying question-level telemetry across exams/subjects
 * to produce accurate combined Accuracy, Speed, Consistency, Completion, and CFI.
 */
export function aggregatePeriodMetrics(
  items: PeriodQuestionItem[],
  weights: CfiWeights = DEFAULT_CFI_WEIGHTS,
): PeriodAggregatedMetrics {
  const totalQuestions = items.length;
  if (totalQuestions === 0) {
    return {
      isAssessed: false,
      totalQuestions: 0,
      totalAnswered: 0,
      totalCorrect: 0,
      totalTimeouts: 0,
      totalMarksObtained: 0,
      totalPossibleMarks: 0,
      totalSpeedBonus: 0,
      baseAcademicScore: null,
      finalAcademicScore: null,
      academicScorePct: null,
      accuracyPct: null,
      speedScore: null,
      consistencyScore: null,
      completionRatePct: null,
      periodCfi: null,
      averageResponseTimeSeconds: null,
      fluencyLevel: 'NOT_ASSESSED',
    };
  }

  const answeredItems = items.filter((q) => q.isAnswered);
  const totalAnswered = answeredItems.length;
  const totalCorrect = items.filter((q) => q.isCorrect).length;
  const totalTimeouts = items.filter((q) => q.timedOut).length;

  const totalMarksObtained = items.reduce(
    (sum, q) => sum + (q.marksAwarded ?? 0),
    0,
  );
  const totalPossibleMarks = items.reduce(
    (sum, q) => sum + (q.marks ?? q.totalMarks ?? 1),
    0,
  );
  const totalSpeedBonus = items.reduce(
    (sum, q) => sum + (q.speedBonusAwarded ?? 0),
    0,
  );

  const baseAcademicScore = calculateAcademicScore(
    totalMarksObtained,
    totalPossibleMarks,
  );
  const speedBonusPct =
    totalPossibleMarks > 0 ? (totalSpeedBonus / totalPossibleMarks) * 100 : 0;
  const { finalAcademicScore } = calculateFinalAcademicScore(
    baseAcademicScore,
    speedBonusPct,
  );

  const accuracyPct = calculateAccuracy(totalCorrect, totalAnswered);
  const completionRatePct = calculateCompletionRate(
    totalAnswered,
    totalQuestions,
  );

  const questionSpeedScores = answeredItems.map((q) =>
    calculateQuestionSpeedScore(q.timeUsed, q.timeLimit),
  );
  const speedScore = calculateExamSpeed(questionSpeedScores);

  const timeUtilizations = answeredItems.map((q) =>
    calculateTimeUtilization(q.timeUsed, q.timeLimit),
  );
  const consistencyScore = calculateConsistencyScore(timeUtilizations, null);

  const periodCfi = calculateCFI(
    accuracyPct,
    speedScore,
    consistencyScore,
    weights,
  );

  const totalTimeSpent = answeredItems.reduce((sum, q) => sum + q.timeUsed, 0);
  const averageResponseTimeSeconds =
    totalAnswered > 0 ? totalTimeSpent / totalAnswered : 0;

  const fluencyLevel = getFluencyLevel(periodCfi);

  return {
    isAssessed: true,
    totalQuestions,
    totalAnswered,
    totalCorrect,
    totalTimeouts,
    totalMarksObtained,
    totalPossibleMarks,
    totalSpeedBonus,
    baseAcademicScore,
    finalAcademicScore,
    academicScorePct: finalAcademicScore,
    accuracyPct,
    speedScore,
    consistencyScore,
    completionRatePct,
    periodCfi,
    averageResponseTimeSeconds,
    fluencyLevel,
  };
}

interface ScoredAttempt {
  attemptId: string;
  studentId: string;
  examId: string;
  exam: {
    schoolId: string;
    perQuestionTimeSeconds: number | null;
    durationSeconds: number;
    passMark: number | null;
    correctScore: number | null;
    wrongDeduction: number | null;
    timeoutScore: number | null;
    totalMarks: number;
    subjectId: string;
    classId: string;
    termId: string;
    sessionId: string;
    speedBonusEnabled?: boolean | null;
    speedBonusTiers?: unknown;
  };
  answers: {
    id: string;
    questionId: string;
    questionType?: QuestionType;
    teacherScore?: number | null;
    isAnswered: boolean;
    isCorrect: boolean;
    timedOut: boolean;
    timeTakenSeconds: number | null;
    marks: number;
    timeLimitSeconds?: number | null;
    marksAwarded?: number;
    speedBonusAwarded?: number;
  }[];
}

interface CognitiveResultPayload {
  attemptId: string;
  studentId: string;
  examId: string;
  configId?: string | null;
  accuracy: number;
  speedSeconds: number;
  speedScore: number;
  consistency: number;
  efficiency: number;
  fluencyScore: number;
  fluencyLevel: FluencyLevel;
}

@Injectable()
export class ScoringService {
  constructor(private readonly prisma: PrismaService) {}

  // Expose core authoritative functions as class methods
  calculateQuestionSpeed(timeUsed: number, timeLimit: number): number {
    return calculateQuestionSpeedScore(timeUsed, timeLimit);
  }

  calculateExamSpeed(questionSpeedScores: number[]): number {
    return calculateExamSpeed(questionSpeedScores);
  }

  calculateConsistency(
    timeUtilizations: number[],
    fallbackValue: number | null = 100,
  ): number | null {
    return calculateConsistencyScore(timeUtilizations, fallbackValue);
  }

  calculateAccuracy(correctCount: number, answeredCount: number): number {
    return calculateAccuracy(correctCount, answeredCount);
  }

  calculateCompletion(answeredCount: number, totalQuestions: number): number {
    return calculateCompletionRate(answeredCount, totalQuestions);
  }

  calculateAcademicScore(marksObtained: number, totalMarks: number): number {
    return calculateAcademicScore(marksObtained, totalMarks);
  }

  calculateFinalAcademicScore(
    baseAcademicScore: number,
    speedBonus = 0,
  ): {
    baseAcademicScore: number;
    speedBonus: number;
    finalAcademicScore: number;
  } {
    return calculateFinalAcademicScore(baseAcademicScore, speedBonus);
  }

  calculateCFI(
    accuracy: number,
    speedScore: number,
    consistencyScore: number | null,
    weights?: CfiWeights,
  ): number {
    return calculateCFI(accuracy, speedScore, consistencyScore, weights);
  }

  aggregatePeriodMetrics(
    items: PeriodQuestionItem[],
    weights?: CfiWeights,
  ): PeriodAggregatedMetrics {
    return aggregatePeriodMetrics(items, weights);
  }

  async runPipeline(attemptId: string) {
    const scored = await this.loadScoredAttempt(attemptId);
    const { attempt, metrics, cognitiveResult } =
      await this.computeMetrics(scored);

    await this.prisma.$transaction(async (tx) => {
      for (const a of scored.answers) {
        if (a.id) {
          await tx.studentAnswer.update({
            where: { id: a.id },
            data: {
              marksAwarded: a.marksAwarded ?? 0,
              speedBonusAwarded: a.speedBonusAwarded ?? 0,
            },
          });
        }
      }
      await this.updateAttempt(tx, attemptId, metrics);
      await this.upsertCognitiveResult(tx, cognitiveResult);
      await this.upsertProgressHistories(tx, cognitiveResult, scored);
      await this.upsertTermSummary(tx, cognitiveResult, scored);
      await this.upsertTimeline(tx, cognitiveResult, scored);
      await this.generateInsight(tx, cognitiveResult, metrics, scored);
    });

    return { attempt: { ...attempt, ...metrics }, cognitiveResult };
  }

  private async loadScoredAttempt(attemptId: string): Promise<ScoredAttempt> {
    const attempt = await this.prisma.examAttempt.findUniqueOrThrow({
      where: { id: attemptId },
      include: {
        exam: {
          select: {
            schoolId: true,
            perQuestionTimeSeconds: true,
            durationSeconds: true,
            passMark: true,
            correctScore: true,
            wrongDeduction: true,
            timeoutScore: true,
            totalMarks: true,
            subjectId: true,
            classId: true,
            termId: true,
            sessionId: true,
            speedBonusEnabled: true,
            speedBonusTiers: true,
            scoringStrategy: true,
            scoringSnapshot: true,
          },
        },
        answers: {
          select: {
            id: true,
            questionId: true,
            isAnswered: true,
            isCorrect: true,
            timedOut: true,
            timeTakenSeconds: true,
            marksAwarded: true,
            speedBonusAwarded: true,
            teacherScore: true,
            question: {
              select: {
                marks: true,
                timeLimitSeconds: true,
                questionType: true,
              },
            },
          },
        },
      },
    });

    return {
      attemptId: attempt.id,
      studentId: attempt.studentId,
      examId: attempt.examId,
      exam: attempt.exam,
      answers: attempt.answers.map((a) => ({
        id: a.id,
        questionId: a.questionId,
        questionType: a.question?.questionType ?? QuestionType.OBJECTIVE,
        teacherScore: a.teacherScore,
        isAnswered: a.isAnswered,
        isCorrect: a.isCorrect,
        timedOut: a.timedOut,
        timeTakenSeconds: a.timeTakenSeconds,
        marks: a.question?.marks ?? 1,
        timeLimitSeconds: a.question?.timeLimitSeconds,
        marksAwarded: a.marksAwarded,
        speedBonusAwarded: a.speedBonusAwarded,
      })),
    };
  }

  private async computeMetrics(scored: ScoredAttempt) {
    const { exam, answers } = scored;
    const totalQuestions = answers.length;
    const correct = answers.filter((a) => a.isCorrect).length;
    const timedOut = answers.filter((a) => a.timedOut).length;
    const answered = answers.filter((a) => a.isAnswered).length;

    const correctScore = exam.correctScore ?? 1;
    const wrongDeduction = exam.wrongDeduction ?? 0;
    const timeoutScore = exam.timeoutScore ?? 0;

    let baseMarksAwarded = 0;
    let totalSpeedBonus = 0;

    const questionSpeedScores: number[] = [];
    const timeUtilizations: number[] = [];
    const answeredTimes: number[] = [];

    const defaultTimeLimit =
      exam.perQuestionTimeSeconds ??
      (exam.durationSeconds > 0 && totalQuestions > 0
        ? Math.round(exam.durationSeconds / totalQuestions)
        : 30);

    // ── Strategy routing setup ───────────────────────────────────────────────
    const strategyType =
      (exam as { scoringStrategy?: ScoringStrategyType | null })
        .scoringStrategy ?? null;
    const isNewStrategy =
      strategyType === ScoringStrategyType.TCFA_STANDARD ||
      strategyType === ScoringStrategyType.DYNAMIC_PERCENTAGE;
    const examScoringConfig = isNewStrategy
      ? buildExamScoringConfig(
          {
            scoringStrategy: strategyType,
            scoringSnapshot:
              (exam as { scoringSnapshot?: Record<string, unknown> | null })
                .scoringSnapshot ?? null,
            totalMarks: exam.totalMarks,
            speedBonusEnabled: exam.speedBonusEnabled ?? false,
            speedBonusTiers: exam.speedBonusTiers,
          },
          totalQuestions,
        )
      : null;
    // ────────────────────────────────────────────────────────────────────────

    for (const a of answers) {
      const qTimeLimit = a.timeLimitSeconds ?? defaultTimeLimit;
      const qTimeUsed =
        a.isAnswered && a.timeTakenSeconds !== null
          ? a.timeTakenSeconds
          : qTimeLimit;

      if (a.isAnswered && a.timeTakenSeconds !== null) {
        answeredTimes.push(a.timeTakenSeconds);
        const qSpeed = calculateQuestionSpeedScore(qTimeUsed, qTimeLimit);
        questionSpeedScores.push(qSpeed);
        timeUtilizations.push(calculateTimeUtilization(qTimeUsed, qTimeLimit));
      }

      if (a.questionType === QuestionType.ESSAY) {
        // Essay question: if graded by teacher, use teacher score; else 0 pending review
        const essayMarks =
          typeof a.teacherScore === 'number'
            ? a.teacherScore
            : (a.marksAwarded ?? 0);
        a.marksAwarded = essayMarks;
        baseMarksAwarded += essayMarks;
        a.speedBonusAwarded = 0;
      } else if (isNewStrategy && examScoringConfig) {
        // ── New strategy engine for objective questions ──────────────────────
        if (a.isCorrect) {
          const result = routeScoringStrategy(
            strategyType,
            {
              isCorrect: a.isCorrect,
              timeTakenSeconds: a.isAnswered
                ? (a.timeTakenSeconds ?? null)
                : null,
              timeLimitSeconds: qTimeLimit,
              questionMarks: a.marks,
            },
            examScoringConfig,
          );
          baseMarksAwarded += result.marksAwarded;
          a.marksAwarded = result.marksAwarded;
          const qBonus = Math.max(0, result.speedBonusAwarded);
          a.speedBonusAwarded = qBonus;
          totalSpeedBonus += qBonus;
        } else if (a.isAnswered) {
          const deduction = a.marks * wrongDeduction;
          baseMarksAwarded -= deduction;
          a.marksAwarded = -deduction;
          a.speedBonusAwarded = 0;
        } else {
          a.marksAwarded = 0;
          a.speedBonusAwarded = 0;
        }
      } else {
        // ── MANUAL_LEGACY: existing behavior unchanged ───────────────────────
        if (a.isCorrect) {
          const awarded = a.marks * correctScore;
          a.marksAwarded = awarded;
          baseMarksAwarded += awarded;
        } else if (a.isAnswered) {
          const deduction = a.marks * wrongDeduction;
          baseMarksAwarded -= deduction;
          a.marksAwarded = -deduction;
        } else if (a.timedOut) {
          const awarded = a.marks * timeoutScore;
          a.marksAwarded = awarded;
          baseMarksAwarded += awarded;
        }
        let qBonus = Number(a.speedBonusAwarded || 0);
        if (
          qBonus === 0 &&
          exam.speedBonusEnabled &&
          exam.speedBonusTiers &&
          a.isCorrect &&
          a.timeTakenSeconds !== null
        ) {
          qBonus = calculateQuestionSpeedBonus(
            a.isCorrect,
            a.timeTakenSeconds,
            Boolean(exam.speedBonusEnabled),
            exam.speedBonusTiers as SpeedBonusTier[],
          );
          a.speedBonusAwarded = qBonus;
        }
        totalSpeedBonus += qBonus;
      }
    }

    if (baseMarksAwarded < 0) baseMarksAwarded = 0;
    const totalPossibleMarks = exam.totalMarks || totalQuestions * correctScore;
    const totalMarksObtained = Math.min(totalPossibleMarks, baseMarksAwarded);

    const baseAcademicScore = calculateAcademicScore(
      totalMarksObtained,
      totalPossibleMarks,
    );
    const speedBonusPct =
      totalPossibleMarks > 0 ? (totalSpeedBonus / totalPossibleMarks) * 100 : 0;
    const { finalAcademicScore } = calculateFinalAcademicScore(
      baseAcademicScore,
      speedBonusPct,
    );

    const accuracy = calculateAccuracy(correct, answered);
    const speedScore = calculateExamSpeed(questionSpeedScores);
    const consistency = calculateConsistencyScore(timeUtilizations, 100) ?? 100;
    const measuredConsistency =
      timeUtilizations.length < 2 ? null : consistency;
    const completionRate = calculateCompletionRate(answered, totalQuestions);

    const avgSpeed = answeredTimes.length
      ? answeredTimes.reduce((s, t) => s + t, 0) / answeredTimes.length
      : 0;

    // Retrieve active configuration weights (default: 50% acc, 40% speed, 10% consistency)
    const activeConfig =
      await this.prisma.cognitiveFluencyConfiguration.findFirst({
        where: {
          OR: [
            { schoolId: exam.schoolId, status: 'ACTIVE' },
            { scope: 'GLOBAL', status: 'ACTIVE' },
          ],
        },
        orderBy: { activatedAt: 'desc' },
      });

    const cfiWeights: CfiWeights = {
      accuracyWeight: activeConfig?.accuracyWeight ?? 50,
      speedWeight: activeConfig?.speedWeight ?? 40,
      consistencyWeight: activeConfig?.consistencyWeight ?? 10,
    };

    const fluencyScore = calculateCFI(
      accuracy,
      speedScore,
      measuredConsistency,
      cfiWeights,
    );
    const fluencyLevel = getFluencyLevel(fluencyScore);

    const metrics = {
      totalQuestions,
      answered,
      correct,
      timedOut,
      totalMarksObtained,
      totalSpeedBonus,
      totalMarks: totalPossibleMarks,
      baseAcademicScore: Math.round(baseAcademicScore * 10) / 10,
      finalAcademicScore: Math.round(finalAcademicScore * 10) / 10,
      academicScorePct: Math.round(finalAcademicScore * 10) / 10,
      accuracy: Math.round(accuracy * 10) / 10,
      speedSeconds: Math.round(avgSpeed * 10) / 10,
      speedScore: Math.round(speedScore * 10) / 10,
      consistency: Math.round(consistency * 10) / 10,
      completionRate: Math.round(completionRate * 10) / 10,
      efficiency: Math.round(consistency * 10) / 10,
      fluencyScore: Math.round(fluencyScore * 10) / 10,
      fluencyLevel,
    };

    const cognitiveResult: CognitiveResultPayload = {
      attemptId: scored.attemptId,
      studentId: scored.studentId,
      examId: scored.examId,
      configId: activeConfig?.id ?? null,
      accuracy: metrics.accuracy,
      speedSeconds: metrics.speedSeconds,
      speedScore: metrics.speedScore,
      consistency: metrics.consistency,
      efficiency: metrics.efficiency,
      fluencyScore: metrics.fluencyScore,
      fluencyLevel,
    };

    return { attempt: { id: scored.attemptId }, metrics, cognitiveResult };
  }

  private async updateAttempt(
    tx: Prisma.TransactionClient,
    attemptId: string,
    metrics: {
      totalQuestions: number;
      answered: number;
      correct: number;
      timedOut: number;
      totalMarksObtained: number;
      totalSpeedBonus: number;
      totalMarks: number;
      accuracy: number;
      speedSeconds: number;
      speedScore: number;
      efficiency: number;
      fluencyScore: number;
    },
  ) {
    await tx.examAttempt.update({
      where: { id: attemptId },
      data: {
        totalAnswered: metrics.answered,
        totalCorrect: metrics.correct,
        totalTimeouts: metrics.timedOut,
        totalMarksObtained: metrics.totalMarksObtained,
        totalSpeedBonus: metrics.totalSpeedBonus,
        totalMarks: metrics.totalMarks,
        accuracyScore: metrics.accuracy,
        speedScore: metrics.speedScore,
        efficiencyScore: metrics.efficiency,
        fluencyScore: metrics.fluencyScore,
      },
    });
  }

  private async upsertCognitiveResult(
    tx: Prisma.TransactionClient,
    cognitiveResult: CognitiveResultPayload,
  ) {
    await tx.cognitiveResult.upsert({
      where: { attemptId: cognitiveResult.attemptId },
      create: cognitiveResult,
      update: cognitiveResult,
    });
  }

  private async upsertProgressHistories(
    tx: Prisma.TransactionClient,
    cognitiveResult: CognitiveResultPayload,
    scored: ScoredAttempt,
  ) {
    const { exam } = scored;

    const allResults = await tx.cognitiveResult.findMany({
      where: {
        studentId: cognitiveResult.studentId,
        exam: { subjectId: exam.subjectId, termId: exam.termId },
      },
    });

    const count = allResults.length;
    if (count === 0) return;

    const avgAccuracy = allResults.reduce((s, r) => s + r.accuracy, 0) / count;
    const avgSpeed = allResults.reduce((s, r) => s + r.speedSeconds, 0) / count;
    const avgEfficiency =
      allResults.reduce((s, r) => s + r.efficiency, 0) / count;
    const avgFluency =
      allResults.reduce((s, r) => s + r.fluencyScore, 0) / count;

    await tx.studentProgressHistory.upsert({
      where: {
        studentId_sessionId_termId_subjectId: {
          studentId: cognitiveResult.studentId,
          sessionId: exam.sessionId,
          termId: exam.termId,
          subjectId: exam.subjectId,
        },
      },
      create: {
        studentId: cognitiveResult.studentId,
        schoolId: exam.schoolId,
        sessionId: exam.sessionId,
        termId: exam.termId,
        classId: exam.classId,
        subjectId: exam.subjectId,
        examCount: count,
        accuracyAverage: Math.round(avgAccuracy * 10) / 10,
        speedAverageSeconds: Math.round(avgSpeed * 10) / 10,
        efficiencyAverage: Math.round(avgEfficiency * 10) / 10,
        fluencyScore: Math.round(avgFluency * 10) / 10,
      },
      update: {
        examCount: count,
        accuracyAverage: Math.round(avgAccuracy * 10) / 10,
        speedAverageSeconds: Math.round(avgSpeed * 10) / 10,
        efficiencyAverage: Math.round(avgEfficiency * 10) / 10,
        fluencyScore: Math.round(avgFluency * 10) / 10,
      },
    });
  }

  private async upsertTermSummary(
    tx: Prisma.TransactionClient,
    cognitiveResult: CognitiveResultPayload,
    scored: ScoredAttempt,
  ) {
    const { exam } = scored;

    const allResults = await tx.cognitiveResult.findMany({
      where: {
        studentId: cognitiveResult.studentId,
        exam: { termId: exam.termId },
      },
    });

    if (allResults.length === 0) return;

    const examIds = [...new Set(allResults.map((r) => r.examId))];
    const exams = await tx.exam.findMany({
      where: { id: { in: examIds } },
      select: { id: true, subjectId: true },
    });
    const subjectByExam = new Map(exams.map((e) => [e.id, e.subjectId]));

    const subjectAccuracies = new Map<string, { sum: number; count: number }>();
    for (const r of allResults) {
      const subjectId = subjectByExam.get(r.examId);
      if (!subjectId) continue;
      const prev = subjectAccuracies.get(subjectId) ?? { sum: 0, count: 0 };
      subjectAccuracies.set(subjectId, {
        sum: prev.sum + r.accuracy,
        count: prev.count + 1,
      });
    }

    let bestSubjectId: string | null = null;
    let worstSubjectId: string | null = null;
    let bestAvg = -1;
    let worstAvg = 101;
    for (const [subId, v] of subjectAccuracies) {
      const avg = v.sum / v.count;
      if (avg > bestAvg) {
        bestAvg = avg;
        bestSubjectId = subId;
      }
      if (avg < worstAvg) {
        worstAvg = avg;
        worstSubjectId = subId;
      }
    }

    const answerAgg = await tx.studentAnswer.findMany({
      where: {
        attemptId: { in: allResults.map((r) => r.attemptId) },
      },
      select: { isAnswered: true, timedOut: true },
    });
    const totalQuestionsAnswered = answerAgg.length;
    const totalTimeouts = answerAgg.filter((a) => a.timedOut).length;

    const prevSummary = await tx.studentTermSummary.findUnique({
      where: {
        studentId_termId: {
          studentId: cognitiveResult.studentId,
          termId: exam.termId,
        },
      },
    });

    let improvement = 0;
    if (prevSummary) {
      improvement = cognitiveResult.fluencyScore - prevSummary.fluencyScore;
    }

    const summaryData = {
      totalExams: allResults.length,
      averageAccuracy:
        Math.round(
          (allResults.reduce((s, r) => s + r.accuracy, 0) / allResults.length) *
            10,
        ) / 10,
      averageResponseSeconds:
        Math.round(
          (allResults.reduce((s, r) => s + r.speedSeconds, 0) /
            allResults.length) *
            10,
        ) / 10,
      averageEfficiency:
        Math.round(
          (allResults.reduce((s, r) => s + r.efficiency, 0) /
            allResults.length) *
            10,
        ) / 10,
      fluencyScore:
        Math.round(
          (allResults.reduce((s, r) => s + r.fluencyScore, 0) /
            allResults.length) *
            10,
        ) / 10,
      bestSubjectId,
      weakestSubjectId: worstSubjectId,
      improvementScore: Math.round(improvement * 10) / 10,
      totalQuestionsAnswered,
      totalTimeouts,
    };

    await tx.studentTermSummary.upsert({
      where: {
        studentId_termId: {
          studentId: cognitiveResult.studentId,
          termId: exam.termId,
        },
      },
      create: {
        studentId: cognitiveResult.studentId,
        termId: exam.termId,
        schoolId: exam.schoolId,
        ...summaryData,
      },
      update: summaryData,
    });
  }

  private async upsertTimeline(
    tx: Prisma.TransactionClient,
    cognitiveResult: CognitiveResultPayload,
    scored: ScoredAttempt,
  ) {
    const { exam } = scored;

    const allResults = await tx.cognitiveResult.findMany({
      where: {
        studentId: cognitiveResult.studentId,
        exam: { subjectId: exam.subjectId, termId: exam.termId },
      },
    });

    const count = allResults.length;
    if (count === 0) return;

    const avgAccuracy = allResults.reduce((s, r) => s + r.accuracy, 0) / count;
    const avgSpeed = allResults.reduce((s, r) => s + r.speedSeconds, 0) / count;
    const avgEfficiency =
      allResults.reduce((s, r) => s + r.efficiency, 0) / count;
    const avgFluency =
      allResults.reduce((s, r) => s + r.fluencyScore, 0) / count;

    const currentTerm = await tx.term.findUnique({
      where: { id: exam.termId },
      select: { sequence: true },
    });

    const previousResults = await tx.cognitiveResult.findMany({
      where: {
        studentId: cognitiveResult.studentId,
        exam: { subjectId: exam.subjectId },
      },
      include: {
        exam: { select: { term: { select: { id: true, sequence: true } } } },
      },
    });

    const previousFluency = previousResults
      .filter(
        (r) =>
          currentTerm !== null && r.exam.term.sequence < currentTerm.sequence,
      )
      .sort(
        (a, b) => b.computedAt.getTime() - a.computedAt.getTime(),
      )[0]?.fluencyScore;

    const improvement =
      cognitiveResult.fluencyScore -
      (previousFluency ?? cognitiveResult.fluencyScore);

    const timelineData = {
      examCount: count,
      avgAccuracy: Math.round(avgAccuracy * 10) / 10,
      avgSpeedSeconds: Math.round(avgSpeed * 10) / 10,
      avgEfficiency: Math.round(avgEfficiency * 10) / 10,
      fluencyScore: Math.round(avgFluency * 10) / 10,
      improvement: Math.round(improvement * 10) / 10,
    };

    await tx.studentTimeline.upsert({
      where: {
        studentId_termId_subjectId: {
          studentId: cognitiveResult.studentId,
          termId: exam.termId,
          subjectId: exam.subjectId,
        },
      },
      create: {
        studentId: cognitiveResult.studentId,
        schoolId: exam.schoolId,
        sessionId: exam.sessionId,
        termId: exam.termId,
        subjectId: exam.subjectId,
        ...timelineData,
      },
      update: timelineData,
    });
  }

  private async generateInsight(
    tx: Prisma.TransactionClient,
    cognitiveResult: CognitiveResultPayload,
    metrics: {
      accuracy: number;
      speedScore: number;
      consistency: number;
      efficiency: number;
      fluencyScore: number;
      fluencyLevel: FluencyLevel;
    },
    scored: ScoredAttempt,
  ) {
    const interpretation = interpretExamMetrics({
      accuracy: metrics.accuracy,
      speedScore: metrics.speedScore,
      consistency: metrics.consistency,
    });

    await tx.aiInsight.create({
      data: {
        schoolId: scored.exam.schoolId,
        examId: scored.examId,
        studentId: cognitiveResult.studentId,
        type: 'STUDENT',
        title: interpretation.title,
        content: interpretation.content,
        recommendations: interpretation.recommendations,
        metrics: {
          accuracy: metrics.accuracy,
          speedScore: metrics.speedScore,
          consistency: metrics.consistency,
          efficiency: metrics.efficiency,
          fluencyScore: metrics.fluencyScore,
          fluencyLevel: metrics.fluencyLevel,
        },
        modelVersion: 'cfap-v1',
      },
    });
  }
}
