import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AcademicPoliciesService } from './academic-policies.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import {
  QueryReportCardDto,
  SaveFormTeacherEvaluationDto,
  UpdateGradingPolicyDto,
  UpdateReportConfigDto,
} from './dto/academic-policies.dto';

@Controller('academic-policies')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AcademicPoliciesController {
  constructor(
    private readonly academicPoliciesService: AcademicPoliciesService,
  ) {}

  @Get('grading-policy')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
  )
  async getGradingPolicy(
    @Query('schoolId') targetSchoolId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicPoliciesService.getGradingPolicy(targetSchoolId, actor);
  }

  @Put('grading-policy')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  async updateGradingPolicy(
    @Body() dto: UpdateGradingPolicyDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicPoliciesService.updateGradingPolicy(dto, actor);
  }

  @Get('report-config')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
  )
  async getReportConfig(
    @Query('schoolId') targetSchoolId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicPoliciesService.getReportConfig(targetSchoolId, actor);
  }

  @Put('report-config')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  async updateReportConfig(
    @Body() dto: UpdateReportConfigDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicPoliciesService.updateReportConfig(dto, actor);
  }

  @Get('student-report-card')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  async generateStudentReportCard(
    @Query() query: QueryReportCardDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicPoliciesService.generateStudentReportCard(query, actor);
  }

  @Get('form-teacher-evaluation')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
  )
  async getFormTeacherEvaluation(
    @Query('studentId') studentId: string,
    @Query('sessionId') sessionId: string,
    @Query('termId') termId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicPoliciesService.getFormTeacherEvaluation(
      studentId,
      sessionId,
      termId,
      actor,
    );
  }

  @Post('form-teacher-evaluation')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.FORM_TEACHER,
    RoleCode.TEACHER,
  )
  async saveFormTeacherEvaluation(
    @Body() dto: SaveFormTeacherEvaluationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicPoliciesService.saveFormTeacherEvaluation(dto, actor);
  }
}
