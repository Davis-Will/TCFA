import {
  IScoringStrategy,
  QuestionScoringInput,
  QuestionScore,
  ExamScoringConfig,
  SpeedBonusTierConfig,
} from './scoring-strategy.interface';

/**
 * Authoritative Question-Level Speed Bonus Calculator.
 *
 * Rules:
 * 1. Bonus applies ONLY when the answer is correct.
 * 2. Bonus applies ONLY to the highest/most favorable matching threshold.
 * 3. Bonus tiers are NOT cumulative.
 *    (e.g., if maxSeconds=1 yields +5 and maxSeconds=2 yields +4,
 *     a 1s answer receives +5, NOT 5+4+3+2+1).
 * 4. Incorrect or timed-out responses receive 0 bonus marks.
 * 5. If timeTaken exceeds all thresholds or no tier matches, bonus = 0.
 */
export function calculateQuestionSpeedBonus(
  isCorrect: boolean,
  timeTakenSeconds: number | null,
  speedBonusEnabled: boolean,
  speedBonusTiers?: SpeedBonusTierConfig[] | string | null,
): number {
  if (
    !isCorrect ||
    !speedBonusEnabled ||
    !speedBonusTiers ||
    timeTakenSeconds === null
  ) {
    return 0;
  }

  let rawTiers: Array<Record<string, unknown>> = [];
  if (typeof speedBonusTiers === 'string') {
    try {
      rawTiers = JSON.parse(speedBonusTiers) as Array<Record<string, unknown>>;
    } catch {
      return 0;
    }
  } else if (Array.isArray(speedBonusTiers)) {
    rawTiers = speedBonusTiers as Array<Record<string, unknown>>;
  } else if (typeof speedBonusTiers === 'object' && speedBonusTiers !== null) {
    rawTiers = Object.values(speedBonusTiers);
  }

  if (!rawTiers.length) return 0;

  const sortedTiers = rawTiers
    .map((t) => {
      const maxSec = Number(
        t.maxSeconds ??
          t.secondsThreshold ??
          t.seconds ??
          t.threshold ??
          t.time ??
          0,
      );
      const bonus = Number(t.bonusMarks ?? t.bonus ?? t.points ?? t.marks ?? 0);
      return { maxSeconds: maxSec, bonusMarks: bonus };
    })
    .filter(
      (t) =>
        !isNaN(t.maxSeconds) &&
        t.maxSeconds > 0 &&
        !isNaN(t.bonusMarks) &&
        t.bonusMarks > 0,
    )
    .sort((a, b) => a.maxSeconds - b.maxSeconds);

  for (const tier of sortedTiers) {
    if (timeTakenSeconds <= tier.maxSeconds) {
      return tier.bonusMarks;
    }
  }

  return 0;
}

/**
 * ManualLegacyStrategy — wraps the existing calculateQuestionSpeedBonus() engine.
 * DO NOT change the underlying formula. This is a zero-logic-change wrapper.
 */
export class ManualLegacyStrategy implements IScoringStrategy {
  scoreQuestion(
    input: QuestionScoringInput,
    config: ExamScoringConfig,
  ): QuestionScore {
    const marksAwarded = 0; // mark allocation is handled by the existing pipeline

    const speedBonusAwarded = calculateQuestionSpeedBonus(
      input.isCorrect,
      input.timeTakenSeconds,
      config.speedBonusEnabled ?? false,
      config.speedBonusTiers,
    );

    return { marksAwarded, speedBonusAwarded };
  }
}
