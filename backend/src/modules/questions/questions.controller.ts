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
import { QuestionsService } from './questions.service';
import {
  BulkCreateQuestionsDto,
  CreateQuestionDto,
  ImportQuestionsDto,
  QueryQuestionsDto,
  ReorderQuestionsDto,
  UpdateQuestionDto,
} from './dto/question.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { Audit } from '../audit/audit.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

@Controller('questions')
export class QuestionsController {
  constructor(private readonly questionsService: QuestionsService) {}

  @Get('exams/:examId')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  list(
    @Param('examId') examId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.questionsService.listByExam(examId, actor);
  }

  @Get()
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  listAll(
    @Query() query: QueryQuestionsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.questionsService.list(query, actor);
  }

  @Post('exams/:examId')
  @Audit('QUESTION_CREATE', 'Question')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  create(
    @Param('examId') examId: string,
    @Body() dto: CreateQuestionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.questionsService.create(examId, dto, actor);
  }

  @Post('exams/:examId/bulk')
  @Audit('QUESTION_BULK_CREATE', 'Question')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  bulkCreate(
    @Param('examId') examId: string,
    @Body() dto: BulkCreateQuestionsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.questionsService.bulkCreate(examId, dto, actor);
  }

  @Patch('exams/:examId/reorder')
  @Audit('QUESTION_REORDER', 'Question')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  reorder(
    @Param('examId') examId: string,
    @Body() dto: ReorderQuestionsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.questionsService.reorder(examId, dto, actor);
  }

  @Post('import')
  @Audit('QUESTION_IMPORT', 'Question')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  importQuestions(
    @Body() dto: ImportQuestionsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.questionsService.importQuestions(dto, actor);
  }

  @Patch(':id')
  @Audit('QUESTION_UPDATE', 'Question', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateQuestionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.questionsService.update(id, dto, actor);
  }

  @Delete(':id')
  @Audit('QUESTION_DELETE', 'Question', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  remove(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.questionsService.remove(id, actor);
  }
}
