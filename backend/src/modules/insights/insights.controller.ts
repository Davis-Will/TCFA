import { Controller, Get, Param, Query } from '@nestjs/common';
import { InsightsService } from './insights.service';
import { InsightType, RoleCode } from '../../generated/prisma/enums';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

@Controller('insights')
export class InsightsController {
  constructor(private readonly insightsService: InsightsService) {}

  @Get()
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('type') type?: InsightType,
    @Query('entityId') entityId?: string,
  ) {
    return this.insightsService.list(type, entityId, actor);
  }

  @Get('student/:id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  student(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.insightsService.studentInsights(id, actor);
  }

  @Get('exam/:id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  exam(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.insightsService.examInsights(id, actor);
  }
}
