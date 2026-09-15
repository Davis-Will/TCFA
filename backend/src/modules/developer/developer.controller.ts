import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { DeveloperService } from './developer.service';
import { ApiKeyGuard } from '../../common/guards/api-key.guard';
import { Public } from '../../common/decorators/public.decorator';
import { RequireScopes } from '../../common/decorators/require-scopes.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import { CreateApiKeyDto } from './dto/api-key.dto';
import {
  CreateDevExamDto,
  DevBulkQuestionsDto,
  QueryDevExamsDto,
} from './dto/developer-exam.dto';
import {
  QueryQuadrantDistributionDto,
  QuerySpeedVsAccuracyTrendDto,
  QueryTopicWeaknessesDto,
} from './dto/developer-analytics.dto';
import {
  QueryBroadsheetDto,
  QueryStudentReportCardDto,
} from './dto/developer-report.dto';
import { CreateWebhookDto, TestWebhookDto } from './dto/developer-webhook.dto';

@ApiTags('Developer APIs')
@ApiSecurity('x-api-key')
@ApiBearerAuth()
@Controller('dev')
@Public()
@UseGuards(ApiKeyGuard)
export class DeveloperController {
  constructor(private readonly developerService: DeveloperService) {}

  // ---------------------------------------------------------------------------
  // 1. API KEY MANAGEMENT
  // ---------------------------------------------------------------------------

  @Post('keys')
  @RequireScopes('admin:keys')
  @ApiOperation({
    summary: 'Generate a new developer API Key',
    description:
      'Creates a new API key with defined scopes. The plaintext secretKey is returned ONCE.',
  })
  @ApiResponse({
    status: 201,
    description: 'API Key successfully generated.',
  })
  createKey(
    @Body() dto: CreateApiKeyDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.createApiKey(dto, actor);
  }

  @Get('keys')
  @RequireScopes('admin:keys')
  @ApiOperation({
    summary: 'List active API Keys',
    description: 'Lists all developer API keys associated with the school.',
  })
  @ApiResponse({
    status: 200,
    description: 'List of active API keys.',
  })
  listKeys(@CurrentUser() actor: AuthenticatedUser) {
    return this.developerService.listApiKeys(actor);
  }

  @Delete('keys/:id')
  @RequireScopes('admin:keys')
  @ApiOperation({
    summary: 'Revoke an API Key',
    description: 'Deactivates an existing API key immediately.',
  })
  @ApiParam({ name: 'id', description: 'API Key ID' })
  @ApiResponse({
    status: 200,
    description: 'API key successfully revoked.',
  })
  revokeKey(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.developerService.revokeApiKey(id, actor);
  }

  // ---------------------------------------------------------------------------
  // 2. STUDENT TELEMETRY & LONGITUDINAL APIs
  // ---------------------------------------------------------------------------

  @Get('students/:studentId/timeline')
  @RequireScopes('read:students')
  @ApiOperation({
    summary: 'Get Student Assessment Timeline & Telemetry',
    description:
      'Returns a chronological log of all completed assessments with Knowledge + Speed scores, response time variance, timeout counts, and cognitive metrics.',
  })
  @ApiParam({ name: 'studentId', description: 'Student User ID' })
  @ApiResponse({
    status: 200,
    description: 'Chronological assessment timeline and telemetry.',
  })
  getStudentTimeline(
    @Param('studentId') studentId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.getStudentTimeline(studentId, actor);
  }

  @Get('students/:studentId/topic-mastery')
  @RequireScopes('read:students')
  @ApiOperation({
    summary: 'Get Student Topic Mastery & Granular Breakdown',
    description:
      'Returns granular mastery breakdown by subject and question difficulty level (accuracy percentage, avg speed in seconds, timeout rates).',
  })
  @ApiParam({ name: 'studentId', description: 'Student User ID' })
  @ApiResponse({
    status: 200,
    description: 'Granular topic mastery data.',
  })
  getStudentTopicMastery(
    @Param('studentId') studentId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.getStudentTopicMastery(studentId, actor);
  }

  @Get('students/:studentId/profile-360')
  @RequireScopes('read:students')
  @ApiOperation({
    summary: 'Get Student 360° Cognitive Fluency Profile',
    description:
      'Provides a comprehensive cognitive profile including Fluency Score, Grade, Academic Remark, pacing distribution, and aggregate test activity.',
  })
  @ApiParam({ name: 'studentId', description: 'Student User ID' })
  @ApiResponse({
    status: 200,
    description: 'Complete 360° profile.',
  })
  getStudentProfile360(
    @Param('studentId') studentId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.getStudentProfile360(studentId, actor);
  }

  // ---------------------------------------------------------------------------
  // 3. EXAMS & ASSESSMENT MANAGEMENT APIs
  // ---------------------------------------------------------------------------

  @Get('exams')
  @RequireScopes('read:exams')
  @ApiOperation({
    summary: 'List Examinations',
    description:
      'Retrieve a filtered list of exams created for classes and subjects.',
  })
  @ApiResponse({
    status: 200,
    description: 'List of exams matching query parameters.',
  })
  listExams(
    @Query() query: QueryDevExamsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.listExams(query, actor);
  }

  @Get('exams/:examId')
  @RequireScopes('read:exams')
  @ApiOperation({
    summary: 'Get Exam Metadata & Question Structure',
    description:
      'Retrieves full exam configuration, per-question timers, scoring snapshot, and questions.',
  })
  @ApiParam({ name: 'examId', description: 'Exam ID' })
  @ApiResponse({
    status: 200,
    description: 'Detailed exam configuration and question set.',
  })
  getExamDetails(
    @Param('examId') examId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.getExamDetails(examId, actor);
  }

  @Post('exams')
  @RequireScopes('write:exams')
  @ApiOperation({
    summary: 'Create a new Examination',
    description:
      'Programmatically creates an exam with defined timers, scoring strategy, and class targets.',
  })
  @ApiResponse({
    status: 201,
    description: 'Exam created successfully in DRAFT state.',
  })
  createExam(
    @Body() dto: CreateDevExamDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.createExam(dto, actor);
  }

  @Post('exams/:examId/questions/bulk')
  @RequireScopes('write:exams')
  @ApiOperation({
    summary: 'Bulk Ingest Questions into an Examination',
    description:
      'Allows external question banks and curriculum systems to ingest multiple questions in a single request.',
  })
  @ApiParam({ name: 'examId', description: 'Target Exam ID' })
  @ApiResponse({
    status: 201,
    description: 'Questions successfully ingested into the exam.',
  })
  bulkIngestQuestions(
    @Param('examId') examId: string,
    @Body() dto: DevBulkQuestionsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.bulkIngestQuestions(examId, dto, actor);
  }

  // ---------------------------------------------------------------------------
  // 4. EXAM RESULTS & GRANULAR REVIEW APIs
  // ---------------------------------------------------------------------------

  @Get('attempts/:attemptId/review')
  @RequireScopes('read:results')
  @ApiOperation({
    summary: 'Get Granular Attempt Review & Question Telemetry',
    description:
      'Returns complete score breakdown (Knowledge + Speed Bonus) and item-by-item response latency, correctness, and timeout data.',
  })
  @ApiParam({ name: 'attemptId', description: 'Exam Attempt ID' })
  @ApiResponse({
    status: 200,
    description: 'Full evaluation review and response telemetry.',
  })
  getAttemptReview(
    @Param('attemptId') attemptId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.getAttemptReview(attemptId, actor);
  }

  @Get('exams/:examId/results')
  @RequireScopes('read:results')
  @ApiOperation({
    summary: 'Get Exam Results Broadsheet',
    description:
      'Retrieves the ranked broadsheet of all completed attempts for a given exam.',
  })
  @ApiParam({ name: 'examId', description: 'Exam ID' })
  @ApiResponse({
    status: 200,
    description: 'Ranked broadsheet of student results.',
  })
  getExamResultsBroadsheet(
    @Param('examId') examId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.getExamResultsBroadsheet(examId, actor);
  }

  // ---------------------------------------------------------------------------
  // 5. COHORT ANALYTICS & INSIGHTS APIs
  // ---------------------------------------------------------------------------

  @Get('analytics/classes/:classId/fluency-matrix')
  @RequireScopes('read:analytics')
  @ApiOperation({
    summary: 'Get Class-Wide Fluency Matrix',
    description:
      'Returns the cognitive fluency matrix across all students in a class, broken down by subject.',
  })
  @ApiParam({ name: 'classId', description: 'Class ID' })
  @ApiResponse({
    status: 200,
    description: 'Class-wide cognitive fluency matrix.',
  })
  getClassFluencyMatrix(
    @Param('classId') classId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.getClassFluencyMatrix(classId, actor);
  }

  @Get('analytics/quadrant-distribution')
  @RequireScopes('read:analytics')
  @ApiOperation({
    summary: 'Get 4-Quadrant Student Distribution',
    description:
      'Calculates the 4-quadrant student distribution (Fast & Accurate, Slow but Accurate, Fast but Inaccurate, Slow & Inaccurate).',
  })
  @ApiResponse({
    status: 200,
    description: '4-quadrant student distribution analysis.',
  })
  getQuadrantDistribution(
    @Query() query: QueryQuadrantDistributionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.getQuadrantDistribution(query, actor);
  }

  @Get('analytics/topics/weaknesses')
  @RequireScopes('read:analytics')
  @ApiOperation({
    summary: 'Get Topics & Difficulty Weaknesses across Classes',
    description:
      'Identifies the topics and question difficulty levels with the highest error rates and slowest response times.',
  })
  @ApiResponse({
    status: 200,
    description: 'Topics with highest error rates.',
  })
  getTopicWeaknesses(
    @Query() query: QueryTopicWeaknessesDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.getTopicWeaknesses(query, actor);
  }

  @Get('analytics/speed-vs-accuracy-trend')
  @RequireScopes('read:analytics')
  @ApiOperation({
    summary: 'Get Speed vs Accuracy Longitudinal Trends',
    description:
      'Tracks aggregate velocity and accuracy trends across academic terms.',
  })
  @ApiResponse({
    status: 200,
    description: 'Speed vs accuracy longitudinal trajectory.',
  })
  getSpeedVsAccuracyTrend(
    @Query() query: QuerySpeedVsAccuracyTrendDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.getSpeedVsAccuracyTrend(query, actor);
  }

  // ---------------------------------------------------------------------------
  // 6. TERM REPORTS & BROADSHEET APIs
  // ---------------------------------------------------------------------------

  @Get('reports/broadsheet')
  @RequireScopes('read:reports')
  @ApiOperation({
    summary: 'Get Full Class Broadsheet for an Academic Term',
    description:
      'Returns the full class broadsheet with subject totals, positions, class averages, speed bonuses, and grading scale.',
  })
  @ApiResponse({
    status: 200,
    description: 'Full class broadsheet with ranked student positions.',
  })
  getClassBroadsheet(
    @Query() query: QueryBroadsheetDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.getClassBroadsheet(query, actor);
  }

  @Get('reports/students/:studentId/report-card')
  @RequireScopes('read:reports')
  @ApiOperation({
    summary: 'Get Student Term Report Card Data Object',
    description:
      'Returns a complete term report card data structure with subject scores, speed bonus, cognitive remarks, class averages, and institution metadata.',
  })
  @ApiParam({ name: 'studentId', description: 'Student User ID' })
  @ApiResponse({
    status: 200,
    description: 'Student term report card data object.',
  })
  getStudentReportCard(
    @Param('studentId') studentId: string,
    @Query() query: QueryStudentReportCardDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.getStudentReportCard(studentId, query, actor);
  }

  // ---------------------------------------------------------------------------
  // 7. OUTBOUND WEBHOOKS (EVENT-DRIVEN INTEGRATION)
  // ---------------------------------------------------------------------------

  @Post('webhooks')
  @RequireScopes('admin:keys')
  @ApiOperation({
    summary: 'Register an Outbound Webhook Endpoint',
    description:
      'Registers a webhook URL to receive real-time HTTP POST notifications on exam completion, at-risk alerts, and report publications.',
  })
  @ApiResponse({
    status: 201,
    description: 'Webhook successfully registered.',
  })
  registerWebhook(
    @Body() dto: CreateWebhookDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.registerWebhook(dto, actor);
  }

  @Get('webhooks')
  @RequireScopes('admin:keys')
  @ApiOperation({
    summary: 'List Registered Webhook Endpoints',
    description: 'Lists all active webhook subscriptions for the school.',
  })
  @ApiResponse({
    status: 200,
    description: 'List of webhook endpoints.',
  })
  listWebhooks(@CurrentUser() actor: AuthenticatedUser) {
    return this.developerService.listWebhooks(actor);
  }

  @Delete('webhooks/:id')
  @RequireScopes('admin:keys')
  @ApiOperation({
    summary: 'Delete a Webhook Endpoint',
    description: 'Removes a webhook endpoint subscription.',
  })
  @ApiParam({ name: 'id', description: 'Webhook Endpoint ID' })
  @ApiResponse({
    status: 200,
    description: 'Webhook successfully deleted.',
  })
  deleteWebhook(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.deleteWebhook(id, actor);
  }

  @Post('webhooks/:id/test')
  @RequireScopes('admin:keys')
  @ApiOperation({
    summary: 'Send a Test Webhook Event (Ping)',
    description:
      'Dispatches a signed test event payload to the webhook endpoint and returns the response telemetry and signature.',
  })
  @ApiParam({ name: 'id', description: 'Webhook Endpoint ID' })
  @ApiResponse({
    status: 200,
    description: 'Webhook test execution result.',
  })
  testWebhook(
    @Param('id') id: string,
    @Body() dto: TestWebhookDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.developerService.testWebhook(id, dto, actor);
  }
}
