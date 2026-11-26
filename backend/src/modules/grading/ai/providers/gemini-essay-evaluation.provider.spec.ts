import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { GeminiEssayEvaluationProvider } from './gemini-essay-evaluation.provider';
import { EssayEvaluationRequest } from '../essay-evaluation.interface';

describe('GeminiEssayEvaluationProvider', () => {
  let provider: GeminiEssayEvaluationProvider;
  let configService: ConfigService;

  const mockRequest: EssayEvaluationRequest = {
    studentAnswerId: 'ans-101',
    questionText: 'Explain how to solve quadratic equations by factorisation.',
    studentAnswer:
      'To solve ax^2 + bx + c = 0 by factorisation, find two numbers that multiply to ac and add to b. Rewrite the middle term, factor by grouping, and set each factor to 0.',
    maxMarks: 10,
    expectedAnswer:
      'Find two factors multiplying to ac and summing to b, group terms, equate factors to zero, find roots.',
    markingGuidance:
      'Award 4 marks for method, 4 marks for grouping/roots, 2 marks for clarity.',
    subjectName: 'Mathematics',
    assessmentType: 'EXAM',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GeminiEssayEvaluationProvider,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: string) => {
              if (key === 'GEMINI_API_KEY') return 'test-gemini-key-12345';
              if (key === 'GEMINI_MODEL') return 'gemini-1.5-flash';
              if (key === 'AI_ENABLED') return 'true';
              if (key === 'AI_TIMEOUT_MS') return '5000';
              if (key === 'AI_MAX_RETRIES') return '1';
              return defaultValue;
            }),
          },
        },
      ],
    }).compile();

    provider = module.get<GeminiEssayEvaluationProvider>(
      GeminiEssayEvaluationProvider,
    );
    configService = module.get<ConfigService>(ConfigService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should be available when API key is present and AI is enabled', () => {
    expect(provider.isAvailable()).toBe(true);
  });

  it('should be unavailable when API key is missing', () => {
    jest.spyOn(configService, 'get').mockImplementation((key: string) => {
      if (key === 'GEMINI_API_KEY') return undefined;
      return undefined;
    });
    delete process.env.GEMINI_API_KEY;

    expect(provider.isAvailable()).toBe(false);
  });

  it('should successfully parse valid Gemini JSON response and validate scores', async () => {
    const mockApiResponse = {
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  suggestedMarks: 8.5,
                  maxMarks: 10,
                  confidenceScore: 0.92,
                  feedbackSummary:
                    'Excellent explanation of factorisation steps and zero-product rule.',
                  strengths: [
                    'Correct identification of ac product rule.',
                    'Clear explanation of zero-product property.',
                  ],
                  weaknesses: ['Could provide a small numerical example.'],
                  missingConcepts: [],
                  dimensionScores: [
                    {
                      criterion: 'Factorisation Method',
                      awardedMarks: 3.5,
                      maxMarks: 4,
                      feedback: 'Accurate technique described.',
                    },
                    {
                      criterion: 'Root Calculation',
                      awardedMarks: 3.5,
                      maxMarks: 4,
                      feedback: 'Correct zero product rule.',
                    },
                    {
                      criterion: 'Clarity',
                      awardedMarks: 1.5,
                      maxMarks: 2,
                      feedback: 'Well structured.',
                    },
                  ],
                  detectedMisconceptions: [],
                }),
              },
            ],
          },
        },
      ],
    };

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: jest.fn().mockResolvedValue(mockApiResponse),
    });

    const result = await provider.evaluate(mockRequest);

    expect(result.suggestedMarks).toBe(8.5);
    expect(result.maxMarks).toBe(10);
    expect(result.confidenceScore).toBe(0.92);
    expect(result.provider).toBe('gemini');
    expect(result.model).toBe('gemini-1.5-flash');
    expect(result.dimensionScores).toHaveLength(3);
    expect(result.strengths).toHaveLength(2);
  });

  it('should handle markdown fenced JSON returned by Gemini', async () => {
    const rawFenced =
      '```json\n{"suggestedMarks": 7, "maxMarks": 10, "confidenceScore": 0.8, "feedbackSummary": "Good response.", "strengths": ["Clear steps"], "weaknesses": []}\n```';

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: jest.fn().mockResolvedValue({
        candidates: [{ content: { parts: [{ text: rawFenced }] } }],
      }),
    });

    const result = await provider.evaluate(mockRequest);

    expect(result.suggestedMarks).toBe(7);
    expect(result.confidenceScore).toBe(0.8);
    expect(result.feedbackSummary).toBe('Good response.');
  });

  it('should clamp marks to maxMarks if AI attempts to award more than maximum', async () => {
    const overscoredResponse = {
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  suggestedMarks: 15, // Out of bounds!
                  maxMarks: 10,
                  confidenceScore: 0.9,
                  feedbackSummary: 'Great',
                }),
              },
            ],
          },
        },
      ],
    };

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: jest.fn().mockResolvedValue(overscoredResponse),
    });

    const result = await provider.evaluate(mockRequest);

    expect(result.suggestedMarks).toBe(10); // Clamped to 10
  });

  it('should throw when Gemini API returns 401/403 or network failure', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 403,
      text: jest.fn().mockResolvedValue('API_KEY_INVALID'),
    });

    await expect(provider.evaluate(mockRequest)).rejects.toThrow(
      /Gemini API failed with status 403/,
    );
  });
});
