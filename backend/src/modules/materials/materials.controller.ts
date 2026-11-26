import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { MaterialsService } from './materials.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import {
  CreateMaterialDto,
  LogAccessDto,
  QueryMaterialsDto,
  UpdateMaterialDto,
  UploadVersionDto,
} from './dto/materials.dto';

@Controller('materials')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MaterialsController {
  constructor(private readonly materialsService: MaterialsService) {}

  @Post()
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
  )
  async createMaterial(
    @Body() dto: CreateMaterialDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.materialsService.createMaterial(dto, actor);
  }

  @Get()
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  async listMaterials(
    @Query() query: QueryMaterialsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.materialsService.listMaterials(query, actor);
  }

  @Get(':id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  async getMaterial(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.materialsService.getMaterial(id, actor);
  }

  @Post(':id/versions')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
  )
  async uploadVersion(
    @Param('id') id: string,
    @Body() dto: UploadVersionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.materialsService.uploadVersion(id, dto, actor);
  }

  @Patch(':id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
  )
  async updateMaterial(
    @Param('id') id: string,
    @Body() dto: UpdateMaterialDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.materialsService.updateMaterial(id, dto, actor);
  }

  @Delete(':id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
  )
  async deleteMaterial(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.materialsService.deleteMaterial(id, actor);
  }

  @Post(':id/access')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  async logAccess(
    @Param('id') id: string,
    @Body() dto: LogAccessDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip =
      (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
    return this.materialsService.logAccess(id, dto, actor, ip);
  }
}
