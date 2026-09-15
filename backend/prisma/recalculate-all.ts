import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import {
  calculateAccuracy,
  calculateExamSpeed,
  calculateQuestionSpeedScore,
  calculateTimeUtilization,
  calculateConsistencyScore,
  calculateCompletionRate,
  calculateCFI,
  calculateAcademicScore,
  calculateFinalAcademicScore,
  calculateQuestionSpeedBonus,
  SpeedBonusTier,
} from '../src/modules/scoring/scoring.service';
import { ScoringStrategyType } from '../src/generated/prisma/enums';
import {
  buildExamScoringConfig,
  routeScoringStrategy,
} from '../src/modules/scoring/strategies/scoring-strategy.router';
import { getFluencyLevel } from '../src/common/helpers/interpretation';

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL,
  }),
});

async function main() {
  console.log('--- Starting System-Wide Telemetry & Fluency Recalculation ---');

  // 1. Ensure Active Config with 50/40/10 weights
  let activeConfig = await prisma.cognitiveFluencyConfiguration.findFirst({
    where: { status: 'ACTIVE' },
    orderBy: { activatedAt: 'desc' },
  });

  if (
    !activeConfig ||
    activeConfig.accuracyWeight !== 50 ||
    activeConfig.speedWeight !== 40 ||
    activeConfig.consistencyWeight !== 10 ||
    activeConfig.completionWeight !== 0
  ) {
    console.log('Ensuring 50/40/10 Active Cognitive Fluency Configuration...');
    await prisma.cognitiveFluencyConfiguration.updateMany({
      where: { status: 'ACTIVE' },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    });

    activeConfig = await prisma.cognitiveFluencyConfiguration.create({
      data: {
        scope: 'GLOBAL',
        name: 'TCFA Standard Fluency Matrix v2.0 (Authoritative 3-Component)',
        description: '50% Accuracy, 40% Speed Score, 10% Consistency',
        accuracyWeight: 50,
        speedWeight: 40,
        completionWeight: 0,
        consistencyWeight: 10,
        status: 'ACTIVE',
        activatedAt: new Date(),
      },
    });
  }

  const cfiWeights = {
    accuracyWeight: activeConfig.accuracyWeight,
    speedWeight: activeConfig.speedWeight,
    consistencyWeight: activeConfig.consistencyWeight,
  };

  console.log(`Using CFI Weights: ${JSON.stringify(cfiWeights)}`);

  // 2. Fetch all completed attempts
  const attempts = await prisma.examAttempt.findMany({
    where: { status: 'COMPLETED' },
    include: {
      exam: true,
      answers: {
        include: {
          question: true,
        },
      },
    },
  });

  console.log(`Found ${attempts.length} completed attempt(s) to recalculate.`);

  for (const attempt of attempts) {
    const { exam, answers } = attempt;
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

    for (const a of answers) {
      const qTimeLimit = a.question?.timeLimitSeconds ?? defaultTimeLimit;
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

      let qMarksAwarded = 0;
      let qBonus = 0;

      if (isNewStrategy && examScoringConfig) {
        const result = routeScoringStrategy(
          strategyType,
          {
            isCorrect: a.isCorrect,
            timeTakenSeconds: a.isAnswered ? a.timeTakenSeconds : null,
            timeLimitSeconds: qTimeLimit,
            questionMarks: a.question?.marks ?? 1,
          },
          examScoringConfig,
        );
        qMarksAwarded = result.marksAwarded;
        qBonus = Math.max(0, result.speedBonusAwarded);
      } else {
        if (a.isCorrect) {
          qMarksAwarded = (a.question?.marks ?? 1) * correctScore;
        } else if (a.isAnswered) {
          qMarksAwarded = -((a.question?.marks ?? 1) * wrongDeduction);
        } else if (a.timedOut) {
          qMarksAwarded = (a.question?.marks ?? 1) * timeoutScore;
        }
        if (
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
        }
      }

      baseMarksAwarded += qMarksAwarded;
      totalSpeedBonus += qBonus;

      await prisma.studentAnswer.update({
        where: { id: a.id },
        data: {
          marksAwarded: Math.max(0, qMarksAwarded),
          speedBonusAwarded: qBonus,
        },
      });
    }

    if (baseMarksAwarded < 0) baseMarksAwarded = 0;
    const totalPossibleMarks = exam.totalMarks || totalQuestions * correctScore;
    const totalMarksObtained = Math.min(totalPossibleMarks, baseMarksAwarded);

    const baseAcademicScore = calculateAcademicScore(
      totalMarksObtained,
      totalPossibleMarks,
    );
    const { finalAcademicScore } = calculateFinalAcademicScore(
      baseAcademicScore,
      totalSpeedBonus,
    );

    const accuracy = calculateAccuracy(correct, answered);
    const speedScore = calculateExamSpeed(questionSpeedScores);
    const consistency =
      calculateConsistencyScore(timeUtilizations, 100) ?? 100;
    const measuredConsistency =
      timeUtilizations.length < 2 ? null : consistency;
    const completionRate = calculateCompletionRate(answered, totalQuestions);

    const avgSpeed = answeredTimes.length
      ? answeredTimes.reduce((s, t) => s + t, 0) / answeredTimes.length
      : 0;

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
      accuracy: Math.round(accuracy * 10) / 10,
      speedSeconds: Math.round(avgSpeed * 10) / 10,
      speedScore: Math.round(speedScore * 10) / 10,
      consistency: Math.round(consistency * 10) / 10,
      completionRate: Math.round(completionRate * 10) / 10,
      efficiency: Math.round(consistency * 10) / 10,
      fluencyScore: Math.round(fluencyScore * 10) / 10,
      fluencyLevel,
    };

    console.log(
      `Attempt ${attempt.id} (${exam.title}): Marks: ${totalMarksObtained}/${totalPossibleMarks} (${metrics.finalAcademicScore}%), Accuracy: ${metrics.accuracy}%, Speed: ${metrics.speedSeconds}s (Score: ${metrics.speedScore}), Consistency: ${metrics.consistency}%, CFI: ${metrics.fluencyScore}`,
    );

    await prisma.examAttempt.update({
      where: { id: attempt.id },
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

    await prisma.cognitiveResult.upsert({
      where: { attemptId: attempt.id },
      create: {
        attemptId: attempt.id,
        studentId: attempt.studentId,
        examId: attempt.examId,
        configId: activeConfig?.id ?? null,
        accuracy: metrics.accuracy,
        speedSeconds: metrics.speedSeconds,
        speedScore: metrics.speedScore,
        consistency: metrics.consistency,
        efficiency: metrics.efficiency,
        fluencyScore: metrics.fluencyScore,
        fluencyLevel,
      },
      update: {
        configId: activeConfig?.id ?? null,
        accuracy: metrics.accuracy,
        speedSeconds: metrics.speedSeconds,
        speedScore: metrics.speedScore,
        consistency: metrics.consistency,
        efficiency: metrics.efficiency,
        fluencyScore: metrics.fluencyScore,
        fluencyLevel,
      },
    });
  }

  console.log('--- System-Wide Telemetry & Fluency Recalculation Complete ---');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
