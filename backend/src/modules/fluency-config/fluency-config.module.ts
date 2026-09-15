import { Module } from '@nestjs/common';
import { FluencyConfigController } from './fluency-config.controller';
import { FluencyConfigService } from './fluency-config.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [FluencyConfigController],
  providers: [FluencyConfigService],
  exports: [FluencyConfigService],
})
export class FluencyConfigModule {}
