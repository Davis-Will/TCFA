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
import { TeachersService } from './teachers.service';
import { CreateTeacherDto, UpdateTeacherDto } from './dto/teacher.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Audit } from '../audit/audit.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

@Controller('teachers')
export class TeachersController {
  constructor(private readonly teachersService: TeachersService) {}

  @Get()
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.teachersService.list(actor, schoolId);
  }

  @Post()
  @Audit('TEACHER_CREATE', 'Teacher')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  create(
    @Body() dto: CreateTeacherDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.teachersService.create(dto, actor);
  }

  @Get(':id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  findOne(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.teachersService.findOne(id, actor);
  }

  @Patch(':id')
  @Audit('TEACHER_UPDATE', 'Teacher', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTeacherDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.teachersService.update(id, dto, actor);
  }

  @Delete(':id')
  @Audit('TEACHER_DELETE', 'Teacher', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  remove(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.teachersService.remove(id, actor);
  }
}
