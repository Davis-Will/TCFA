import { ScoringStrategyType } from '../../../generated/prisma/enums';
import {
  ExamScoringConfig,
  IScoringStrategy,
  QuestionScoringInput,
  QuestionScore,
} from './scoring-strategy.interface';
import { ManualLegacyStrategy } from './manual-legacy.strategy';
import { TCFAStandardStrategy } from './tcfa-standard.strategy';
import { DynamicPercentageStrategy } from './dynamic-percentage.strategy';

const strategies: Record<ScoringStrategyType, IScoringStrategy> = {
  [ScoringStrategyType.MANUAL_LEGACY]: new ManualLegacyStrategy(),
  [ScoringStrategyType.TCFA_STANDARD]: new TCFAStandardStrategy(),
  [ScoringStrategyType.DYNAMIC_PERCENTAGE]: new DynamicPercentageStrategy(),
};

/**
 * Routes a question scoring request to the correct strategy engine.
 * For backward compatibility, null strategy defaults to MANUAL_LEGACY.
 */
export function routeScoringStrategy(
  strategyType: ScoringStrategyType | null | undefined,
  input: QuestionScoringInput,
  config: ExamScoringConfig,
): QuestionScore {
  const strategy =
    strategies[strategyType ?? ScoringStrategyType.MANUAL_LEGACY];
  return strategy.scoreQuestion(input, config);
}

/**
 * Builds an ExamScoringConfig from an exam row (or snapshot).
 * Used by both the attempt answer pipeline and the scoring runPipeline.
 */
export function buildExamScoringConfig(
  exam: {
    scoringStrategy?: ScoringStrategyType | null;
    scoringSnapshot?: Record<string, unknown> | null;
    totalMarks: number;
    speedBonusEnabled?: boolean | null;
    speedBonusTiers?: unknown;
  },
  totalQuestions: number,
): ExamScoringConfig {
  const strategy = exam.scoringStrategy ?? ScoringStrategyType.MANUAL_LEGACY;

  // If a snapshot exists (non-legacy exams), use it for all parameters
  if (exam.scoringSnapshot && strategy !== ScoringStrategyType.MANUAL_LEGACY) {
    const snap = exam.scoringSnapshot;
    const snapTotalMarks = Number(snap.totalMarks);
    const snapTotalQuestions = Number(snap.totalQuestions);
    const effectiveTotalMarks =
      snapTotalMarks > 0
        ? snapTotalMarks
        : Number(exam.totalMarks) || totalQuestions * 1 || 100;
    const effectiveTotalQuestions =
      snapTotalQuestions > 0 ? snapTotalQuestions : totalQuestions || 1;

    return {
      strategy,
      totalMarks: effectiveTotalMarks,
      totalQuestions: effectiveTotalQuestions,
      knowledgePercentage: (snap.knowledgePercentage as number) ?? 50,
      speedPercentage: (snap.speedPercentage as number) ?? 50,
      numberOfBands: (snap.numberOfBands as number) ?? 5,
      bonusSequence: (snap.bonusSequence as number[]) ?? [5, 4, 3, 2, 1],
      decayModel: 'LINEAR',
      speedBonusEnabled: (snap.speedBonusEnabled as boolean) ?? false,
      speedBonusTiers:
        snap.speedBonusTiers as ExamScoringConfig['speedBonusTiers'],
    };
  }

  // Legacy/MANUAL_LEGACY: use exam fields directly
  return {
    strategy,
    totalMarks: exam.totalMarks,
    totalQuestions,
    speedBonusEnabled: exam.speedBonusEnabled ?? false,
    speedBonusTiers:
      exam.speedBonusTiers as ExamScoringConfig['speedBonusTiers'],
  };
}
