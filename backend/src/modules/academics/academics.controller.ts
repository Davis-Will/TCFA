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
import { AcademicsService } from './academics.service';
import {
  CreateSessionDto,
  CreateTermDto,
  UpdateSessionDto,
  UpdateTermDto,
} from './dto/academics.dto';
import { Audit } from '../audit/audit.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

@Controller('academics')
export class AcademicsController {
  constructor(private readonly academicsService: AcademicsService) {}

  @Get('sessions/active')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  getActiveSession(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.academicsService.getActiveSession(actor, schoolId);
  }

  @Get('sessions')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  listSessions(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('schoolId') schoolId?: string,
    @Query('activeOnly') activeOnly?: string,
  ) {
    return this.academicsService.listSessions(
      actor,
      schoolId,
      activeOnly === 'true',
    );
  }

  @Post('sessions')
  @Audit('SESSION_CREATE', 'AcademicSession')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  createSession(
    @Body() dto: CreateSessionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicsService.createSession(dto, actor);
  }

  @Post('sessions/:id/activate')
  @Audit('SESSION_ACTIVATE', 'AcademicSession', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  activateSession(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicsService.activateSession(id, actor);
  }

  @Patch('sessions/:id')
  @Audit('SESSION_UPDATE', 'AcademicSession', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  updateSession(
    @Param('id') id: string,
    @Body() dto: UpdateSessionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicsService.updateSession(id, dto, actor);
  }

  @Delete('sessions/:id')
  @Audit('SESSION_DELETE', 'AcademicSession', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  deleteSession(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicsService.deleteSession(id, actor);
  }

  @Get('sessions/:id/terms')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  listTerms(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.academicsService.listTerms(id, actor);
  }

  @Get('terms')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  listAllTerms(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('schoolId') schoolId?: string,
    @Query('sessionId') sessionId?: string,
    @Query('activeOnly') activeOnly?: string,
    @Query('allSessions') allSessions?: string,
  ) {
    return this.academicsService.listAllTerms(
      actor,
      schoolId,
      sessionId,
      activeOnly === 'true',
      allSessions === 'true',
    );
  }

  @Post('sessions/:sessionId/terms')
  @Audit('TERM_CREATE', 'Term')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  createTerm(
    @Param('sessionId') sessionId: string,
    @Body() dto: CreateTermDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicsService.createTerm(sessionId, dto, actor);
  }

  @Patch('terms/:id')
  @Audit('TERM_UPDATE', 'Term', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  updateTerm(
    @Param('id') id: string,
    @Body() dto: UpdateTermDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicsService.updateTerm(id, dto, actor);
  }

  @Delete('terms/:id')
  @Audit('TERM_DELETE', 'Term', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  deleteTerm(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.academicsService.deleteTerm(id, actor);
  }

  @Get('terms/current')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  currentTerm(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.academicsService.currentTerm(actor, schoolId);
  }
}
