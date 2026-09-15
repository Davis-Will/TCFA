import { Module } from '@nestjs/common';
import { AttemptsController } from './attempts.controller';
import { ExamAttemptsController } from './attempts.controller';
import { AttemptsService } from './attempts.service';
import { ScoringModule } from '../scoring/scoring.module';

@Module({
  imports: [ScoringModule],
  controllers: [AttemptsController, ExamAttemptsController],
  providers: [AttemptsService],
  exports: [AttemptsService],
})
export class AttemptsModule {}
