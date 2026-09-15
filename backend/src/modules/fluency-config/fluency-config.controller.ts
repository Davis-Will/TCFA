import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { FluencyConfigService } from './fluency-config.service';
import {
  CreateFluencyConfigDto,
  SimulateFluencyDto,
} from './dto/fluency-config.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

@Controller('scoring/cognitive-fluency')
export class FluencyConfigController {
  constructor(private readonly fluencyConfigService: FluencyConfigService) {}

  @Get('current')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  getCurrentActiveConfig(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('schoolId') schoolId?: string,
    @Query('sessionId') sessionId?: string,
    @Query('termId') termId?: string,
  ) {
    return this.fluencyConfigService.getCurrentActiveConfig(
      actor,
      schoolId,
      sessionId,
      termId,
    );
  }

  @Get('history')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  getHistory(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.fluencyConfigService.getHistory(actor, schoolId);
  }

  @Post()
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  createDraftConfig(
    @Body() dto: CreateFluencyConfigDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.fluencyConfigService.createDraftConfig(dto, actor);
  }

  @Post(':id/activate')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  activateConfig(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.fluencyConfigService.activateConfig(id, actor);
  }

  @Post('simulate')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  simulate(@Body() dto: SimulateFluencyDto) {
    return this.fluencyConfigService.simulate(dto);
  }
}
