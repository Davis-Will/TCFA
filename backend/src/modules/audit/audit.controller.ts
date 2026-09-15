import { Controller, Get, Param, Query } from '@nestjs/common';
import { AuditService, QueryAuditLogsDto } from './audit.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

@Controller('audit-logs')
@Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  findAll(
    @Query() query: QueryAuditLogsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.auditService.findAll(query, actor);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.auditService.findOne(id, actor);
  }
}
