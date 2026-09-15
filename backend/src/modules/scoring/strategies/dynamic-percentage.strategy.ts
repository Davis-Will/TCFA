import {
  IScoringStrategy,
  QuestionScoringInput,
  QuestionScore,
  ExamScoringConfig,
} from './scoring-strategy.interface';

/**
 * DynamicPercentageStrategy
 *
 * Formula (from spec, authoritative — do NOT substitute):
 *   M = totalMarks, Q = totalQuestions
 *   K = M × Pk/100
 *   S = M × Ps/100
 *   Kq = K / Q
 *   Bmax = S / Q
 *
 *   B(t):
 *     if T = 1: B = Bmax for t=1, else 0
 *     if T > 1: B(t) = max(0, Bmax × (T - t) / (T - 1))
 *     normalize: if t < 1, t = 1; if t > T, B = 0
 *
 *   QuestionScore = C × (Kq + B(t))
 *   TotalScore capped at M
 */
export class DynamicPercentageStrategy implements IScoringStrategy {
  scoreQuestion(
    input: QuestionScoringInput,
    config: ExamScoringConfig,
  ): QuestionScore {
    const { isCorrect, timeTakenSeconds, timeLimitSeconds } = input;
    const {
      totalMarks,
      totalQuestions,
      knowledgePercentage = 50,
      speedPercentage = 50,
    } = config;

    if (totalQuestions <= 0 || totalMarks <= 0) {
      return { marksAwarded: 0, speedBonusAwarded: 0 };
    }

    const K = totalMarks * (knowledgePercentage / 100);
    const S = totalMarks * (speedPercentage / 100);
    const Kq = K / totalQuestions;
    const Bmax = S / totalQuestions;

    if (!isCorrect) {
      return { marksAwarded: 0, speedBonusAwarded: 0 };
    }

    // Compute B(t)
    let speedBonusAwarded = 0;
    const T = timeLimitSeconds;

    if (T >= 1) {
      if (timeTakenSeconds === null) {
        // Timeout or missing — no speed bonus
        speedBonusAwarded = 0;
      } else {
        const t = Math.max(1, timeTakenSeconds);

        if (t > T) {
          speedBonusAwarded = 0;
        } else if (T === 1) {
          // Only valid answer is t=1 which we've already normalized to
          speedBonusAwarded = Bmax;
        } else {
          // Linear decay: B(t) = Bmax × (T - t) / (T - 1)
          speedBonusAwarded = Math.max(0, Bmax * ((T - t) / (T - 1)));
        }
      }
    }

    return {
      marksAwarded: Kq,
      speedBonusAwarded: Math.max(0, speedBonusAwarded),
    };
  }
}
