import {
  DimensionScore,
  EssayEvaluationResult,
} from './essay-evaluation.interface';

export interface RawAiOutputPayload {
  suggestedMarks?: unknown;
  maxMarks?: unknown;
  confidenceScore?: unknown;
  feedbackSummary?: unknown;
  strengths?: unknown;
  weaknesses?: unknown;
  missingConcepts?: unknown;
  dimensionScores?: unknown;
  detectedMisconceptions?: unknown;
}

export class EssayEvaluationValidator {
  public static readonly PROMPT_VERSION = 'v3.0-gemini';

  /**
   * Validates and sanitizes raw AI outputs into a strictly bounded EssayEvaluationResult.
   */
  public static validateAndNormalize(
    raw: unknown,
    expectedMaxMarks: number,
    provider: string,
    model: string,
    latencyMs: number,
    rawResponseStr?: string,
  ): EssayEvaluationResult {
    const payload = (
      typeof raw === 'object' && raw !== null ? raw : {}
    ) as RawAiOutputPayload;

    // 1. Validate & clamp maxMarks
    const maxMarks = Math.max(
      1,
      Number(expectedMaxMarks) || Number(payload.maxMarks) || 10,
    );

    // 2. Validate & clamp suggestedMarks
    let rawSuggested = Number(payload.suggestedMarks);
    if (isNaN(rawSuggested) || rawSuggested < 0) {
      rawSuggested = 0;
    }
    const suggestedMarks = Math.min(
      maxMarks,
      Math.max(0, parseFloat(rawSuggested.toFixed(2))),
    );

    // 3. Validate confidenceScore
    let confidence = Number(payload.confidenceScore);
    if (isNaN(confidence) || confidence < 0) {
      confidence = 0.5;
    } else if (confidence > 1.0) {
      confidence = Math.min(1.0, confidence / 100); // Normalize if model returned percentage 0-100
    }
    const confidenceScore = parseFloat(confidence.toFixed(2));

    // 4. Validate feedbackSummary
    let feedbackSummary =
      typeof payload.feedbackSummary === 'string'
        ? payload.feedbackSummary.trim()
        : '';
    if (!feedbackSummary) {
      feedbackSummary = `AI evaluation completed. Suggested mark is ${suggestedMarks}/${maxMarks}.`;
    }

    // 5. Validate string arrays (strengths, weaknesses, missingConcepts, detectedMisconceptions)
    const strengths = this.sanitizeStringArray(payload.strengths, [
      'Adequate attempt covering basic requirements.',
    ]);
    const weaknesses = this.sanitizeStringArray(payload.weaknesses, []);
    const missingConcepts = this.sanitizeStringArray(
      payload.missingConcepts,
      [],
    );
    const detectedMisconceptions = this.sanitizeStringArray(
      payload.detectedMisconceptions,
      [],
    );

    // 6. Validate dimensionScores
    const dimensionScores: DimensionScore[] = [];
    if (Array.isArray(payload.dimensionScores)) {
      for (const d of payload.dimensionScores) {
        if (typeof d === 'object' && d !== null) {
          const item = d as Record<string, unknown>;
          const criterion =
            typeof item.criterion === 'string' && item.criterion.trim()
              ? item.criterion.trim()
              : 'Criterion';
          const dimMax = Math.max(0.5, Number(item.maxMarks) || 2);
          const dimAwarded = Math.min(
            dimMax,
            Math.max(0, Number(item.awardedMarks) || 0),
          );
          const feedback =
            typeof item.feedback === 'string' ? item.feedback.trim() : '';

          dimensionScores.push({
            criterion,
            awardedMarks: parseFloat(dimAwarded.toFixed(2)),
            maxMarks: parseFloat(dimMax.toFixed(2)),
            feedback,
          });
        }
      }
    }

    return {
      suggestedMarks,
      maxMarks,
      confidenceScore,
      feedbackSummary,
      strengths,
      weaknesses,
      missingConcepts,
      dimensionScores,
      detectedMisconceptions,
      provider,
      model,
      promptVersion: this.PROMPT_VERSION,
      latencyMs,
      rawResponse: rawResponseStr,
    };
  }

  private static sanitizeStringArray(
    value: unknown,
    fallback: string[],
  ): string[] {
    if (Array.isArray(value)) {
      const filtered = value
        .filter((item) => typeof item === 'string' && item.trim().length > 0)
        .map((item) => (item as string).trim());
      return filtered.length > 0 ? filtered : fallback;
    }
    if (typeof value === 'string' && value.trim().length > 0) {
      return [value.trim()];
    }
    return fallback;
  }
}
