import { Body, Controller, Get, Patch, Param } from '@nestjs/common';
import { IsArray, IsString } from 'class-validator';
import { RolesService } from './roles.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleCode } from '../../generated/prisma/enums';

class UpdatePermissionsDto {
  @IsArray()
  @IsString({ each: true })
  permissions: string[];
}

@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @Roles(RoleCode.SUPER_ADMIN)
  findAll() {
    return this.rolesService.findAll();
  }

  @Patch(':id/permissions')
  @Roles(RoleCode.SUPER_ADMIN)
  updatePermissions(
    @Param('id') id: string,
    @Body() dto: UpdatePermissionsDto,
  ) {
    return this.rolesService.updatePermissions(id, dto.permissions);
  }
}
