import { EssayEvaluationValidator } from './essay-evaluation-validator';

describe('EssayEvaluationValidator', () => {
  it('should normalize and clamp standard valid scores', () => {
    const raw = {
      suggestedMarks: 8,
      maxMarks: 10,
      confidenceScore: 0.9,
      feedbackSummary: 'Good performance.',
      strengths: ['Identified key causes'],
      weaknesses: ['Missing minor details'],
      missingConcepts: ['Concept A'],
      dimensionScores: [
        {
          criterion: 'Content',
          awardedMarks: 4,
          maxMarks: 5,
          feedback: 'Solid',
        },
      ],
      detectedMisconceptions: [],
    };

    const result = EssayEvaluationValidator.validateAndNormalize(
      raw,
      10,
      'gemini',
      'gemini-1.5-flash',
      120,
    );

    expect(result.suggestedMarks).toBe(8);
    expect(result.maxMarks).toBe(10);
    expect(result.confidenceScore).toBe(0.9);
    expect(result.feedbackSummary).toBe('Good performance.');
    expect(result.dimensionScores[0].criterion).toBe('Content');
  });

  it('should clamp marks when raw AI returns score higher than max marks', () => {
    const raw = {
      suggestedMarks: 15,
      maxMarks: 10,
    };

    const result = EssayEvaluationValidator.validateAndNormalize(
      raw,
      10,
      'gemini',
      'gemini-1.5-flash',
      50,
    );

    expect(result.suggestedMarks).toBe(10);
    expect(result.maxMarks).toBe(10);
  });

  it('should clamp negative marks to 0', () => {
    const raw = {
      suggestedMarks: -5,
      maxMarks: 10,
    };

    const result = EssayEvaluationValidator.validateAndNormalize(
      raw,
      10,
      'gemini',
      'gemini-1.5-flash',
      50,
    );

    expect(result.suggestedMarks).toBe(0);
  });

  it('should handle percentage confidence scores (e.g. 95 -> 0.95)', () => {
    const raw = {
      suggestedMarks: 7,
      confidenceScore: 95,
    };

    const result = EssayEvaluationValidator.validateAndNormalize(
      raw,
      10,
      'gemini',
      'gemini-1.5-flash',
      50,
    );

    expect(result.confidenceScore).toBe(0.95);
  });

  it('should sanitize malformed dimensions and empty feedback strings', () => {
    const raw = {
      suggestedMarks: 'invalid',
      feedbackSummary: null,
      dimensionScores: [
        { criterion: '', awardedMarks: -1, maxMarks: 'bad' },
        null,
        'random string',
      ],
    };

    const result = EssayEvaluationValidator.validateAndNormalize(
      raw,
      10,
      'gemini',
      'gemini-1.5-flash',
      50,
    );

    expect(result.suggestedMarks).toBe(0);
    expect(result.feedbackSummary).toContain('AI evaluation completed');
    expect(result.dimensionScores).toHaveLength(1);
    expect(result.dimensionScores[0].criterion).toBe('Criterion');
    expect(result.dimensionScores[0].awardedMarks).toBe(0);
  });
});
