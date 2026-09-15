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
import { StudentsService } from './students.service';
import {
  BulkCreateStudentsDto,
  CreateStudentDto,
  QueryStudentsDto,
  TransferStudentDto,
  UpdateStudentDto,
} from './dto/student.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Audit } from '../audit/audit.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Get('trace-search')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  searchTrace(
    @Query('query') query: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentsService.searchTrace(query, actor);
  }

  @Get()
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  list(
    @Query() query: QueryStudentsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentsService.list(query, actor);
  }

  @Post()
  @Audit('STUDENT_CREATE', 'Student')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  create(
    @Body() dto: CreateStudentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentsService.create(dto, actor);
  }

  @Post('bulk')
  @Audit('STUDENT_BULK_CREATE', 'Student')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  bulkCreate(
    @Body() dto: BulkCreateStudentsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentsService.bulkCreate(dto, actor);
  }

  @Get(':id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  findOne(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.studentsService.findOne(id, actor);
  }

  @Get(':id/profile')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  getProfile(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Query('termId') termId?: string,
  ) {
    return this.studentsService.getProfile(id, actor, termId);
  }

  @Patch(':id')
  @Audit('STUDENT_UPDATE', 'Student', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateStudentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentsService.update(id, dto, actor);
  }

  @Post(':id/transfer')
  @Audit('STUDENT_TRANSFER', 'Student', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  transfer(
    @Param('id') id: string,
    @Body() dto: TransferStudentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentsService.transfer(id, dto, actor);
  }

  @Delete(':id')
  @Audit('STUDENT_DELETE', 'Student', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  remove(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.studentsService.remove(id, actor);
  }
}
