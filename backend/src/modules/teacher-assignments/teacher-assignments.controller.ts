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
import { TeacherAssignmentsService } from './teacher-assignments.service';
import {
  CreateTeacherAssignmentDto,
  QueryTeacherAssignmentsDto,
  UpdateTeacherAssignmentDto,
} from './dto/teacher-assignment.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Audit } from '../audit/audit.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

@Controller('teacher-assignments')
export class TeacherAssignmentsController {
  constructor(
    private readonly teacherAssignmentsService: TeacherAssignmentsService,
  ) {}

  @Get('mine')
  @Roles(RoleCode.TEACHER)
  mine(@CurrentUser() actor: AuthenticatedUser) {
    return this.teacherAssignmentsService.mine(actor);
  }

  @Get()
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  list(
    @Query() query: QueryTeacherAssignmentsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.teacherAssignmentsService.list(query, actor);
  }

  @Post()
  @Audit('TEACHER_ASSIGNMENT_CREATE', 'TeacherAssignment')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  create(
    @Body() dto: CreateTeacherAssignmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.teacherAssignmentsService.create(dto, actor);
  }

  @Patch(':id')
  @Audit('TEACHER_ASSIGNMENT_UPDATE', 'TeacherAssignment', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTeacherAssignmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.teacherAssignmentsService.update(id, dto, actor);
  }

  @Delete(':id')
  @Audit('TEACHER_ASSIGNMENT_DELETE', 'TeacherAssignment', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  remove(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.teacherAssignmentsService.remove(id, actor);
  }
}
