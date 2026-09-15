import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import {
  AnalyticsQueryDto,
  QueryAnalyticsStudentsDto,
} from './dto/analytics.dto';

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('scoring-formula')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  scoringFormula() {
    return this.analyticsService.getScoringFormula();
  }

  @Post('simulate-fluency')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  simulateFluency(
    @Body()
    dto: {
      accuracy?: number;
      speedScore?: number;
      completionRate?: number;
      consistency?: number;
    },
  ) {
    return this.analyticsService.simulateFluency(dto);
  }

  @Get('overview')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  overview(
    @Query() query: AnalyticsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.overview(actor, query);
  }

  @Get('performance')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  performance(
    @Query() query: AnalyticsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.performanceAnalysis(actor, query);
  }

  @Get('assessment')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  assessment(
    @Query() query: AnalyticsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.assessmentAnalysis(actor, query);
  }

  @Get('question')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  question(
    @Query() query: AnalyticsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.questionAnalysis(actor, query);
  }

  @Get('students')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  students(
    @Query() query: QueryAnalyticsStudentsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.studentsList(query, actor);
  }

  @Get('teachers')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  teachers(
    @Query() query: AnalyticsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.teacherAnalysis(actor, query);
  }

  @Get('classes')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  classes(
    @Query() query: AnalyticsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.classAnalysis(actor, query);
  }

  @Get('class-arms')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  classArms(
    @Query() query: AnalyticsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.classArmAnalysis(actor, query);
  }

  @Get('subjects')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  subjects(
    @Query() query: AnalyticsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.subjectAnalysis(actor, query);
  }

  @Get('schools')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  schools(
    @Query() query: AnalyticsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.schoolAnalysis(actor, query);
  }

  @Get('attendance')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  attendance(
    @Query() query: AnalyticsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.attendanceAnalysis(actor, query);
  }

  @Get('time')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  time(
    @Query() query: AnalyticsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.timeAnalysis(actor, query);
  }

  @Get('trends')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  trends(
    @Query() query: AnalyticsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.trendAnalysis(actor, query);
  }

  @Get('rankings')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  rankings(
    @Query() query: AnalyticsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.rankingAnalysis(actor, query);
  }

  @Get('progress')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  progress(
    @Query() query: AnalyticsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.progressAnalysis(actor, query);
  }

  @Get('reports-export')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  reportsExport(
    @Query() query: AnalyticsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.analyticsService.reportsExport(actor, query);
  }

  @Get('students/:id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  student(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Query('termId') termId?: string,
  ) {
    return this.analyticsService.studentAnalytics(id, actor, termId);
  }
}
