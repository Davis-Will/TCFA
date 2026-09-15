import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { AttemptsService } from './attempts.service';
import { AnswerDto, StartAttemptDto } from './dto/attempt.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

@Controller('exams/:examId/attempts')
export class ExamAttemptsController {
  constructor(private readonly attemptsService: AttemptsService) {}

  @Post()
  @Roles(RoleCode.STUDENT)
  start(
    @Param('examId') examId: string,
    @Body() dto: StartAttemptDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attemptsService.start(examId, dto, actor);
  }

  @Delete(':attemptId')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  remove(
    @Param('attemptId') attemptId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attemptsService.remove(attemptId, actor);
  }
}

@Controller('attempts')
export class AttemptsController {
  constructor(private readonly attemptsService: AttemptsService) {}

  @Get(':attemptId/current')
  @Roles(RoleCode.STUDENT)
  current(
    @Param('attemptId') attemptId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attemptsService.getCurrent(attemptId, actor);
  }

  @Post(':attemptId/answer')
  @Roles(RoleCode.STUDENT)
  answer(
    @Param('attemptId') attemptId: string,
    @Body() dto: AnswerDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attemptsService.answer(attemptId, dto, actor);
  }

  @Post(':attemptId/submit')
  @Roles(RoleCode.STUDENT)
  submit(
    @Param('attemptId') attemptId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attemptsService.submit(attemptId, actor);
  }

  @Get(':attemptId/result')
  @Roles(
    RoleCode.STUDENT,
    RoleCode.TEACHER,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.SUPER_ADMIN,
  )
  result(
    @Param('attemptId') attemptId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attemptsService.getResult(attemptId, actor);
  }

  @Get(':attemptId/review')
  @Roles(
    RoleCode.STUDENT,
    RoleCode.TEACHER,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.SUPER_ADMIN,
  )
  review(
    @Param('attemptId') attemptId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attemptsService.review(attemptId, actor);
  }

  @Delete(':attemptId')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN, RoleCode.TEACHER)
  remove(
    @Param('attemptId') attemptId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attemptsService.remove(attemptId, actor);
  }
}
