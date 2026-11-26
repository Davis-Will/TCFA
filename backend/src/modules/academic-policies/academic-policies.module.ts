import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AcademicPoliciesController } from './academic-policies.controller';
import { AcademicPoliciesService } from './academic-policies.service';

@Module({
  imports: [PrismaModule],
  controllers: [AcademicPoliciesController],
  providers: [AcademicPoliciesService],
  exports: [AcademicPoliciesService],
})
export class AcademicPoliciesModule {}
