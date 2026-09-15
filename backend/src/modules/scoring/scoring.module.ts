import { Module } from '@nestjs/common';
import { ScoringService } from './scoring.service';
import { ScoringPolicyService } from './scoring-policy.service';
import { ScoringPolicyController } from './scoring-policy.controller';

@Module({
  controllers: [ScoringPolicyController],
  providers: [ScoringService, ScoringPolicyService],
  exports: [ScoringService, ScoringPolicyService],
})
export class ScoringModule {}
