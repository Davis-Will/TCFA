import { ScoringStrategyType } from '../../../generated/prisma/enums';

export interface SpeedBonusTierConfig {
  maxSeconds?: number;
  secondsThreshold?: number;
  bonusMarks?: number;
  bonus?: number;
  points?: number;
}

export interface ExamScoringConfig {
  strategy: ScoringStrategyType;
  totalMarks: number;
  totalQuestions: number;
  // MANUAL_LEGACY
  speedBonusEnabled?: boolean;
  speedBonusTiers?: SpeedBonusTierConfig[];
  // TCFA_STANDARD
  numberOfBands?: number;
  bonusSequence?: number[];
  knowledgePercentage?: number; // used for TCFA and DYNAMIC
  speedPercentage?: number; // used for TCFA and DYNAMIC
  // DYNAMIC_PERCENTAGE
  decayModel?: 'LINEAR';
}

export interface QuestionScoringInput {
  isCorrect: boolean;
  timeTakenSeconds: number | null;
  timeLimitSeconds: number;
  questionMarks: number; // the question's weight (e.g. 1)
}

export interface QuestionScore {
  marksAwarded: number;
  speedBonusAwarded: number;
}

export interface IScoringStrategy {
  scoreQuestion(
    input: QuestionScoringInput,
    config: ExamScoringConfig,
  ): QuestionScore;
}
