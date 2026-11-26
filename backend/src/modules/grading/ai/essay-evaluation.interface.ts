export interface DimensionScore {
  criterion: string;
  awardedMarks: number;
  maxMarks: number;
  feedback: string;
}

export interface EssayEvaluationRequest {
  studentAnswerId: string;
  questionText: string;
  studentAnswer: string;
  maxMarks: number;
  expectedAnswer?: string;
  markingGuidance?: string;
  rubric?: Record<string, unknown> | Array<unknown>;
  subjectName?: string;
  assessmentType?: string;
  gradeLevel?: string;
}

export interface EssayEvaluationResult {
  suggestedMarks: number;
  maxMarks: number;
  confidenceScore: number; // 0.0 to 1.0
  feedbackSummary: string;
  strengths: string[];
  weaknesses: string[];
  missingConcepts: string[];
  dimensionScores: DimensionScore[];
  detectedMisconceptions: string[];
  provider: string;
  model: string;
  promptVersion: string;
  latencyMs: number;
  rawResponse?: string;
}

export interface IEssayEvaluationProvider {
  readonly providerName: string;
  isAvailable(): boolean;
  evaluate(request: EssayEvaluationRequest): Promise<EssayEvaluationResult>;
}
