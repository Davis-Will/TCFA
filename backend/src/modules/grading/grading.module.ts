import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GradingController } from './grading.controller';
import { GradingService } from './grading.service';
import { GeminiEssayEvaluationProvider } from './ai/providers/gemini-essay-evaluation.provider';
import { FallbackEssayEvaluationProvider } from './ai/providers/fallback-essay-evaluation.provider';
import { AiEssayEvaluationManager } from './ai/essay-evaluation-manager.service';

@Module({
  imports: [ConfigModule],
  controllers: [GradingController],
  providers: [
    GradingService,
    GeminiEssayEvaluationProvider,
    FallbackEssayEvaluationProvider,
    AiEssayEvaluationManager,
  ],
  exports: [
    GradingService,
    GeminiEssayEvaluationProvider,
    FallbackEssayEvaluationProvider,
    AiEssayEvaluationManager,
  ],
})
export class GradingModule {}
