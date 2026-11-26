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
import { ExamsService } from './exams.service';
import { CreateExamDto, QueryExamsDto, UpdateExamDto } from './dto/exam.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { Audit } from '../audit/audit.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

@Controller('exams')
export class ExamsController {
  constructor(private readonly examsService: ExamsService) {}

  @Post()
  @Audit('EXAM_CREATE', 'Exam')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.FORM_TEACHER,
  )
  create(@Body() dto: CreateExamDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.examsService.create(dto, actor);
  }

  @Get()
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.FORM_TEACHER,
  )
  findAll(
    @Query() query: QueryExamsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.examsService.findAll(query, actor);
  }

  @Get('mine')
  @Roles(RoleCode.STUDENT)
  mine(@CurrentUser() actor: AuthenticatedUser) {
    return this.examsService.listForStudent(actor);
  }

  @Get('mine/results')
  @Roles(RoleCode.STUDENT)
  myResults(@CurrentUser() actor: AuthenticatedUser) {
    return this.examsService.listMyResults(actor);
  }

  @Get(':id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.FORM_TEACHER,
    RoleCode.STUDENT,
  )
  findOne(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.examsService.findById(id, actor);
  }

  @Get(':id/attempts')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.FORM_TEACHER,
    RoleCode.STUDENT,
  )
  attempts(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.examsService.listAttempts(id, actor);
  }

  @Get(':id/attempts/:attemptId')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.FORM_TEACHER,
    RoleCode.STUDENT,
  )
  attempt(
    @Param('id') id: string,
    @Param('attemptId') attemptId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.examsService.findAttempt(id, attemptId, actor);
  }

  @Patch(':id')
  @Audit('EXAM_UPDATE', 'Exam', 'id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.FORM_TEACHER,
  )
  update(
    @Param('id') id: string,
    @Body() dto: UpdateExamDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.examsService.update(id, dto, actor);
  }

  @Delete(':id')
  @Audit('EXAM_DELETE', 'Exam', 'id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.FORM_TEACHER,
  )
  remove(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.examsService.remove(id, actor);
  }

  @Post(':id/publish')
  @Audit('EXAM_PUBLISH', 'Exam', 'id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.FORM_TEACHER,
  )
  publish(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.examsService.publish(id, actor);
  }

  @Post(':id/start')
  @Audit('EXAM_START', 'Exam', 'id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.FORM_TEACHER,
  )
  start(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.examsService.start(id, actor);
  }

  @Post(':id/complete')
  @Audit('EXAM_COMPLETE', 'Exam', 'id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.FORM_TEACHER,
  )
  complete(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.examsService.complete(id, actor);
  }

  @Post(':id/uncomplete')
  @Audit('EXAM_UNCOMPLETE', 'Exam', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  uncomplete(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto?: { newEndTime?: string },
  ) {
    return this.examsService.uncomplete(
      id,
      actor,
      dto?.newEndTime ? { newEndTime: new Date(dto.newEndTime) } : undefined,
    );
  }

  @Post(':id/cancel')
  @Audit('EXAM_CANCEL', 'Exam', 'id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.FORM_TEACHER,
  )
  cancel(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.examsService.cancel(id, actor);
  }

  @Post(':id/copy')
  @Audit('EXAM_COPY', 'Exam', 'id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.FORM_TEACHER,
  )
  copy(
    @Param('id') id: string,
    @Body()
    dto: {
      title?: string;
      copyQuestions?: 'none' | 'selected' | 'all';
      questionIds?: string[];
    },
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.examsService.copy(id, dto, actor);
  }

  @Post(':id/recalculate')
  @Audit('EXAM_RECALCULATE', 'Exam', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  recalculate(
    @Param('id') id: string,
    @Body() dto: { passMark?: number; totalScore?: number; reason: string },
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.examsService.recalculate(id, dto, actor);
  }
}
