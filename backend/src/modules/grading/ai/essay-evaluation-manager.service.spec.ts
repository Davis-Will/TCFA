import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AiEssayEvaluationManager } from './essay-evaluation-manager.service';
import { GeminiEssayEvaluationProvider } from './providers/gemini-essay-evaluation.provider';
import { FallbackEssayEvaluationProvider } from './providers/fallback-essay-evaluation.provider';
import { EssayEvaluationRequest } from './essay-evaluation.interface';

describe('AiEssayEvaluationManager', () => {
  let manager: AiEssayEvaluationManager;
  let geminiProvider: {
    isAvailable: jest.Mock;
    evaluate: jest.Mock;
  };
  let fallbackProvider: {
    isAvailable: jest.Mock;
    evaluate: jest.Mock;
  };

  const mockRequest: EssayEvaluationRequest = {
    studentAnswerId: 'ans-1',
    questionText: 'Explain the three tiers of government in Nigeria.',
    studentAnswer:
      'The three tiers are the Federal, State, and Local governments.',
    maxMarks: 10,
  };

  beforeEach(async () => {
    geminiProvider = {
      isAvailable: jest.fn().mockReturnValue(true),
      evaluate: jest.fn().mockResolvedValue({
        suggestedMarks: 8,
        maxMarks: 10,
        confidenceScore: 0.9,
        feedbackSummary: 'Accurate identification of government tiers.',
        strengths: ['Clear answer'],
        weaknesses: [],
        missingConcepts: [],
        dimensionScores: [],
        detectedMisconceptions: [],
        provider: 'gemini',
        model: 'gemini-1.5-flash',
        promptVersion: 'v3.0-gemini',
        latencyMs: 350,
      }),
    };

    fallbackProvider = {
      isAvailable: jest.fn().mockReturnValue(true),
      evaluate: jest.fn().mockResolvedValue({
        suggestedMarks: 7,
        maxMarks: 10,
        confidenceScore: 0.85,
        feedbackSummary: 'Fallback offline evaluation.',
        strengths: ['Adequate answer'],
        weaknesses: [],
        missingConcepts: [],
        dimensionScores: [],
        detectedMisconceptions: [],
        provider: 'internal-heuristic-fallback',
        model: 'tcfa-offline-v3',
        promptVersion: 'v3.0-gemini',
        latencyMs: 5,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiEssayEvaluationManager,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: string) => {
              if (key === 'AI_PROVIDER') return 'gemini';
              if (key === 'AI_ENABLED') return 'true';
              return defaultValue;
            }),
          },
        },
        {
          provide: GeminiEssayEvaluationProvider,
          useValue: geminiProvider,
        },
        {
          provide: FallbackEssayEvaluationProvider,
          useValue: fallbackProvider,
        },
      ],
    }).compile();

    manager = module.get<AiEssayEvaluationManager>(AiEssayEvaluationManager);
  });

  it('should route to Gemini when available and enabled', async () => {
    const result = await manager.evaluateEssay(mockRequest);

    expect(geminiProvider.evaluate).toHaveBeenCalledWith(mockRequest);
    expect(fallbackProvider.evaluate).not.toHaveBeenCalled();
    expect(result.provider).toBe('gemini');
    expect(result.suggestedMarks).toBe(8);
  });

  it('should fall back gracefully to offline evaluator when Gemini throws an error', async () => {
    geminiProvider.evaluate.mockRejectedValue(new Error('Network Timeout'));

    const result = await manager.evaluateEssay(mockRequest);

    expect(geminiProvider.evaluate).toHaveBeenCalledWith(mockRequest);
    expect(fallbackProvider.evaluate).toHaveBeenCalledWith(mockRequest);
    expect(result.provider).toBe('internal-heuristic-fallback');
    expect(result.suggestedMarks).toBe(7);
  });

  it('should route directly to fallback when Gemini is unavailable', async () => {
    geminiProvider.isAvailable.mockReturnValue(false);

    const result = await manager.evaluateEssay(mockRequest);

    expect(geminiProvider.evaluate).not.toHaveBeenCalled();
    expect(fallbackProvider.evaluate).toHaveBeenCalledWith(mockRequest);
    expect(result.provider).toBe('internal-heuristic-fallback');
  });
});
