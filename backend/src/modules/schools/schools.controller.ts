import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { SchoolsService } from './schools.service';
import {
  CreateSchoolDto,
  QuerySchoolsDto,
  UpdateSchoolDto,
} from './dto/school.dto';
import { Audit } from '../audit/audit.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

@Controller('schools')
export class SchoolsController {
  constructor(private readonly schoolsService: SchoolsService) {}

  @Get()
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  findAll(
    @Query() query: QuerySchoolsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.schoolsService.findAll(query, actor);
  }

  @Post()
  @Audit('SCHOOL_CREATE', 'School')
  @Roles(RoleCode.SUPER_ADMIN)
  create(
    @Body() dto: CreateSchoolDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.schoolsService.create(dto, actor);
  }

  @Get(':id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  findById(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.schoolsService.findById(id, actor);
  }

  @Patch(':id')
  @Audit('SCHOOL_UPDATE', 'School', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateSchoolDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.schoolsService.update(id, dto, actor);
  }

  @Delete(':id')
  @Audit('SCHOOL_DELETE', 'School', 'id')
  @Roles(RoleCode.SUPER_ADMIN)
  remove(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.schoolsService.remove(id, actor);
  }
}
