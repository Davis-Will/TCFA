import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { RolesModule } from './modules/roles/roles.module';
import { HealthModule } from './modules/health/health.module';
import { SchoolsModule } from './modules/schools/schools.module';
import { AcademicsModule } from './modules/academics/academics.module';
import { ClassesModule } from './modules/classes/classes.module';
import { SubjectsModule } from './modules/subjects/subjects.module';
import { StudentsModule } from './modules/students/students.module';
import { TeachersModule } from './modules/teachers/teachers.module';
import { TeacherAssignmentsModule } from './modules/teacher-assignments/teacher-assignments.module';
import { ExamsModule } from './modules/exams/exams.module';
import { QuestionsModule } from './modules/questions/questions.module';
import { AttemptsModule } from './modules/attempts/attempts.module';
import { ScoringModule } from './modules/scoring/scoring.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { ReportsModule } from './modules/reports/reports.module';
import { InsightsModule } from './modules/insights/insights.module';
import { AuditModule } from './modules/audit/audit.module';
import { FluencyConfigModule } from './modules/fluency-config/fluency-config.module';
import { DeveloperModule } from './modules/developer/developer.module';
import { GradingModule } from './modules/grading/grading.module';
import { MaterialsModule } from './modules/materials/materials.module';
import { AcademicPoliciesModule } from './modules/academic-policies/academic-policies.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { AuditInterceptor } from './modules/audit/audit.interceptor';
import { RolesService } from './modules/roles/roles.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
    }),
    ThrottlerModule.forRoot([
      {
        ttl: Number(process.env.THROTTLE_TTL_SECONDS ?? 60) * 1000,
        limit: Number(process.env.THROTTLE_LIMIT ?? 100),
      },
    ]),
    PrismaModule,
    AuthModule,
    UsersModule,
    RolesModule,
    HealthModule,
    SchoolsModule,
    AcademicsModule,
    ClassesModule,
    SubjectsModule,
    StudentsModule,
    TeachersModule,
    TeacherAssignmentsModule,
    ExamsModule,
    QuestionsModule,
    AttemptsModule,
    ScoringModule,
    AnalyticsModule,
    ReportsModule,
    InsightsModule,
    AuditModule,
    FluencyConfigModule,
    DeveloperModule,
    GradingModule,
    MaterialsModule,
    AcademicPoliciesModule,
  ],
  providers: [
    RolesService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TransformInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditInterceptor,
    },
  ],
})
export class AppModule {}
