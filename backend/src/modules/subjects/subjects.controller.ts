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
import { SubjectsService } from './subjects.service';
import {
  CreateSubjectDto,
  QuerySubjectsDto,
  UpdateSubjectDto,
} from './dto/subject.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { Audit } from '../audit/audit.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

@Controller('subjects')
export class SubjectsController {
  constructor(private readonly subjectsService: SubjectsService) {}

  @Get()
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  list(
    @Query() query: QuerySubjectsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.subjectsService.list(query, actor);
  }

  @Post()
  @Audit('SUBJECT_CREATE', 'Subject')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  create(
    @Body() dto: CreateSubjectDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.subjectsService.create(dto, actor);
  }

  @Get(':id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  findOne(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.subjectsService.findOne(id, actor);
  }

  @Patch(':id')
  @Audit('SUBJECT_UPDATE', 'Subject', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateSubjectDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.subjectsService.update(id, dto, actor);
  }

  @Delete(':id')
  @Audit('SUBJECT_DELETE', 'Subject', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  remove(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.subjectsService.remove(id, actor);
  }
}
