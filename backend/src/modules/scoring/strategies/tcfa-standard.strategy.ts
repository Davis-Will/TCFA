import {
  IScoringStrategy,
  QuestionScoringInput,
  QuestionScore,
  ExamScoringConfig,
} from './scoring-strategy.interface';

/**
 * TCFAStandardStrategy
 *
 * Formula (from spec):
 *   M = total exam marks
 *   Q = total questions
 *   K = M / 2   (knowledge pool)
 *   S = M / 2   (speed pool)
 *   Kq = K / Q  (knowledge marks per correct question)
 *
 * Speed bands:
 *   bandDuration = timeLimitSeconds / numberOfBands
 *   band = which band the student's response time falls into (1 = fastest, N = slowest)
 *   The bonusSequence[band-1] value determines the RELATIVE weight.
 *   Actual bonus = (bonusSequence[band-1] / sum(bonusSequence)) × (S / Q)
 *
 * QuestionScore = C × (Kq + speedBonus)
 * where C = 1 if correct, 0 if incorrect
 */
export class TCFAStandardStrategy implements IScoringStrategy {
  scoreQuestion(
    input: QuestionScoringInput,
    config: ExamScoringConfig,
  ): QuestionScore {
    const { isCorrect, timeTakenSeconds, timeLimitSeconds } = input;
    const {
      totalMarks,
      totalQuestions,
      numberOfBands = 5,
      bonusSequence = [5, 4, 3, 2, 1],
    } = config;

    if (totalQuestions <= 0 || totalMarks <= 0) {
      return { marksAwarded: 0, speedBonusAwarded: 0 };
    }

    const K = totalMarks / 2;
    const S = totalMarks / 2;
    const Kq = K / totalQuestions;
    const SpeedPerQuestion = S / totalQuestions;

    if (!isCorrect) {
      return { marksAwarded: 0, speedBonusAwarded: 0 };
    }

    // Compute speed bonus
    let speedBonusAwarded = 0;
    if (
      timeTakenSeconds !== null &&
      timeLimitSeconds > 0 &&
      numberOfBands >= 1 &&
      bonusSequence.length === numberOfBands
    ) {
      const normalizedTime = Math.max(1, timeTakenSeconds);

      if (normalizedTime <= timeLimitSeconds) {
        const bandDuration = timeLimitSeconds / numberOfBands;
        // Band 1 = fastest (0 to bandDuration seconds)
        const bandIndex = Math.min(
          numberOfBands - 1,
          Math.floor((normalizedTime - 1) / bandDuration),
        );
        // bandIndex 0 = fastest band
        const bonusWeight = bonusSequence[bandIndex];
        const maxBonusWeight = Math.max(...bonusSequence);

        if (maxBonusWeight > 0) {
          speedBonusAwarded = (bonusWeight / maxBonusWeight) * SpeedPerQuestion;
        }
      }
      // else: response beyond time limit → 0 bonus
    }

    return {
      marksAwarded: Kq,
      speedBonusAwarded: Math.max(0, speedBonusAwarded),
    };
  }
}
