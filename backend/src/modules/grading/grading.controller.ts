import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { GradingService } from './grading.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import { GradeEssayDto, QuerySubmissionsDto } from './dto/grading.dto';

@Controller('grading')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  RoleCode.SUPER_ADMIN,
  RoleCode.SCHOOL_ADMIN,
  RoleCode.TEACHER,
  RoleCode.FORM_TEACHER,
)
export class GradingController {
  constructor(private readonly gradingService: GradingService) {}

  @Get('submissions')
  async listSubmissions(
    @Query() query: QuerySubmissionsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.gradingService.listSubmissions(query, actor);
  }

  @Get('submissions/:studentAnswerId')
  async getSubmission(
    @Param('studentAnswerId') studentAnswerId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.gradingService.getSubmission(studentAnswerId, actor);
  }

  @Post('submissions/:studentAnswerId/evaluate-ai')
  async evaluateWithAi(
    @Param('studentAnswerId') studentAnswerId: string,
    @Query('force') force: string | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const forceReevaluate = force === 'true' || force === '1';
    return this.gradingService.evaluateWithAi(
      studentAnswerId,
      actor,
      forceReevaluate,
    );
  }

  @Post('submissions/:studentAnswerId/grade')
  async gradeSubmission(
    @Param('studentAnswerId') studentAnswerId: string,
    @Body() dto: GradeEssayDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.gradingService.gradeSubmission(studentAnswerId, dto, actor);
  }

  @Post('attempts/:attemptId/bulk-evaluate-ai')
  async bulkEvaluateAttemptAi(
    @Param('attemptId') attemptId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.gradingService.bulkEvaluateAttemptAi(attemptId, actor);
  }

  @Post('exams/:examId/bulk-evaluate-ai')
  async bulkEvaluateAi(
    @Param('examId') examId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.gradingService.bulkEvaluateAi(examId, actor);
  }
}
