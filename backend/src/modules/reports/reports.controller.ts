import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { ReportType, RoleCode } from '../../generated/prisma/enums';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import { ClassPerformanceReportQueryDto } from './dto/class-performance-report.dto';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('class-performance')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
  )
  getClassPerformanceReport(
    @Query() query: ClassPerformanceReportQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reportsService.generateClassPerformanceReport(query, actor);
  }

  @Post('class-performance')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
  )
  postClassPerformanceReport(
    @Body() body: ClassPerformanceReportQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reportsService.generateClassPerformanceReport(body, actor);
  }

  @Post('generate')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
  )
  generate(
    @Body() body: { type: ReportType; filters: Record<string, unknown> },
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reportsService.generate(body.type, body.filters, actor);
  }

  @Get()
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  list(@CurrentUser() actor: AuthenticatedUser) {
    return this.reportsService.list(actor);
  }

  @Get(':id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  find(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.reportsService.findById(id, actor);
  }
}
