import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EssayEvaluationRequest,
  EssayEvaluationResult,
} from './essay-evaluation.interface';
import { GeminiEssayEvaluationProvider } from './providers/gemini-essay-evaluation.provider';
import { FallbackEssayEvaluationProvider } from './providers/fallback-essay-evaluation.provider';

@Injectable()
export class AiEssayEvaluationManager {
  private readonly logger = new Logger(AiEssayEvaluationManager.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly geminiProvider: GeminiEssayEvaluationProvider,
    private readonly fallbackProvider: FallbackEssayEvaluationProvider,
  ) {}

  async evaluateEssay(
    request: EssayEvaluationRequest,
  ): Promise<EssayEvaluationResult> {
    const configuredProvider = (
      this.configService.get<string>('AI_PROVIDER') ||
      process.env.AI_PROVIDER ||
      'gemini'
    ).toLowerCase();

    const aiEnabled =
      this.configService.get<string>('AI_ENABLED', 'true') !== 'false';

    if (
      aiEnabled &&
      configuredProvider === 'gemini' &&
      this.geminiProvider.isAvailable()
    ) {
      try {
        this.logger.log(
          `Invoking Gemini AI evaluation for answer: ${request.studentAnswerId}`,
        );
        return await this.geminiProvider.evaluate(request);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Gemini evaluation encountered an error: "${msg}". Falling back to resilient offline evaluation.`,
        );
      }
    } else {
      this.logger.log(
        `Gemini provider unavailable or disabled. Using offline fallback evaluation.`,
      );
    }

    // Resilient fallback evaluation
    return await this.fallbackProvider.evaluate(request);
  }
}
