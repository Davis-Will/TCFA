import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import {
  AcademicSessionStatus,
  RoleCode,
  TermStatus,
} from '../../generated/prisma/enums';
import { PrismaService } from '../../prisma/prisma.service';
import {
  assertSameSchool,
  requireSchoolScope,
  schoolScopeOf,
} from '../../common/helpers/access';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import {
  CreateSessionDto,
  CreateTermDto,
  UpdateSessionDto,
  UpdateTermDto,
} from './dto/academics.dto';

@Injectable()
export class AcademicsService {
  constructor(private readonly prisma: PrismaService) {}

  async getActiveSession(actor: AuthenticatedUser, schoolId?: string) {
    const scope = schoolScopeOf(actor);
    const targetSchoolId = scope ?? schoolId;
    if (!targetSchoolId && actor.roleCode === RoleCode.SUPER_ADMIN) {
      return null;
    }
    const where: Prisma.AcademicSessionWhereInput = {
      OR: [{ isCurrent: true }, { status: AcademicSessionStatus.ACTIVE }],
    };
    if (targetSchoolId) {
      where.schoolId = targetSchoolId;
    }
    const session = await this.prisma.academicSession.findFirst({
      where,
      include: {
        terms: {
          orderBy: { sequence: 'asc' },
        },
      },
      orderBy: [{ isCurrent: 'desc' }, { updatedAt: 'desc' }],
    });
    if (!session) {
      if (actor.roleCode === RoleCode.SUPER_ADMIN || !targetSchoolId) {
        return null;
      }
      throw new NotFoundException(
        'No active academic session has been configured. Please contact your school administrator.',
      );
    }
    return session;
  }

  async activateSession(id: string, actor: AuthenticatedUser) {
    const session = await this.findScopedSession(id, actor);
    return this.prisma.$transaction(async (tx) => {
      // Deactivate all other sessions for this school
      await tx.academicSession.updateMany({
        where: { schoolId: session.schoolId, id: { not: session.id } },
        data: {
          isCurrent: false,
          status: AcademicSessionStatus.COMPLETED,
        },
      });

      // Deactivate terms of other sessions
      await tx.term.updateMany({
        where: { schoolId: session.schoolId, sessionId: { not: session.id } },
        data: { isCurrent: false },
      });

      // Activate the target session
      const activated = await tx.academicSession.update({
        where: { id: session.id },
        data: {
          isCurrent: true,
          status: AcademicSessionStatus.ACTIVE,
        },
        include: {
          terms: { orderBy: { sequence: 'asc' } },
        },
      });

      // Ensure at least the first term is active if none are
      const hasCurrentTerm = activated.terms?.some((t) => t.isCurrent);
      if (!hasCurrentTerm && (activated.terms?.length ?? 0) > 0) {
        await tx.term.update({
          where: { id: activated.terms[0].id },
          data: {
            isCurrent: true,
            status: TermStatus.ACTIVE,
          },
        });
      }

      return activated;
    });
  }

  async listSessions(
    actor: AuthenticatedUser,
    schoolId?: string,
    activeOnly = false,
  ) {
    const scope = schoolScopeOf(actor);
    const where: Prisma.AcademicSessionWhereInput = {};
    if (scope !== null) {
      where.schoolId = scope;
    } else if (schoolId) {
      where.schoolId = schoolId;
    }

    if (
      activeOnly ||
      actor.roleCode === RoleCode.TEACHER ||
      actor.roleCode === RoleCode.STUDENT
    ) {
      where.OR = [
        { isCurrent: true },
        { status: AcademicSessionStatus.ACTIVE },
      ];
    }

    return this.prisma.academicSession.findMany({
      where,
      include: {
        _count: { select: { terms: true } },
        terms: { orderBy: { sequence: 'asc' } },
      },
      orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
    });
  }

  async createSession(dto: CreateSessionDto, actor: AuthenticatedUser) {
    const schoolId = await this.resolveSchoolId(actor, dto.schoolId);
    this.assertDateRange(dto.startDate, dto.endDate);
    const status = dto.status ?? AcademicSessionStatus.UPCOMING;
    const isCurrent = status === AcademicSessionStatus.ACTIVE;
    try {
      const session = await this.prisma.academicSession.create({
        data: {
          schoolId,
          name: dto.name,
          startDate: dto.startDate,
          endDate: dto.endDate,
          status,
          isCurrent,
        },
      });
      if (isCurrent) {
        await this.prisma.academicSession.updateMany({
          where: { schoolId, id: { not: session.id } },
          data: {
            isCurrent: false,
            status: AcademicSessionStatus.COMPLETED,
          },
        });
      }
      return session;
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new BadRequestException(
          'A session with this name already exists in this school',
        );
      }
      throw error;
    }
  }

  async updateSession(
    id: string,
    dto: UpdateSessionDto,
    actor: AuthenticatedUser,
  ) {
    const session = await this.findScopedSession(id, actor);
    if (dto.name !== undefined && dto.name !== session.name) {
      const duplicate = await this.prisma.academicSession.findUnique({
        where: {
          schoolId_name: { schoolId: session.schoolId, name: dto.name },
        },
      });
      if (duplicate) {
        throw new BadRequestException(
          'A session with this name already exists in this school',
        );
      }
    }
    const startDate = dto.startDate ?? session.startDate;
    const endDate = dto.endDate ?? session.endDate;
    this.assertDateRange(startDate, endDate);
    const data: Prisma.AcademicSessionUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.startDate !== undefined) data.startDate = dto.startDate;
    if (dto.endDate !== undefined) data.endDate = dto.endDate;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.status === AcademicSessionStatus.ACTIVE || dto.isCurrent === true) {
      data.isCurrent = true;
      data.status = AcademicSessionStatus.ACTIVE;
    } else if (dto.isCurrent !== undefined) {
      data.isCurrent = dto.isCurrent;
    }
    const updated = await this.prisma.academicSession.update({
      where: { id },
      data,
    });
    if (data.isCurrent === true) {
      await this.prisma.academicSession.updateMany({
        where: { schoolId: session.schoolId, id: { not: id } },
        data: {
          isCurrent: false,
          status: AcademicSessionStatus.COMPLETED,
        },
      });
    }
    return updated;
  }

  async deleteSession(id: string, actor: AuthenticatedUser) {
    const session = await this.findScopedSession(id, actor);
    const examCount = await this.prisma.exam.count({
      where: { sessionId: session.id },
    });
    if (examCount > 0) {
      throw new BadRequestException('Cannot delete a session that has exams');
    }
    return this.prisma.academicSession.delete({ where: { id: session.id } });
  }

  async listTerms(sessionId: string, actor: AuthenticatedUser) {
    await this.findScopedSession(sessionId, actor);
    return this.prisma.term.findMany({
      where: { sessionId },
      include: { session: true },
      orderBy: { sequence: 'asc' },
    });
  }

  async listAllTerms(
    actor: AuthenticatedUser,
    schoolId?: string,
    sessionId?: string,
    activeOnly = false,
    allSessions = false,
  ) {
    const scope = schoolScopeOf(actor);
    const targetSchoolId = scope ?? schoolId;
    const where: Prisma.TermWhereInput = {};
    if (targetSchoolId) {
      where.schoolId = targetSchoolId;
    }

    if (activeOnly) {
      where.OR = [{ isCurrent: true }, { status: TermStatus.ACTIVE }];
    }

    if (sessionId) {
      where.sessionId = sessionId;
    } else if (!allSessions) {
      const activeSession = await this.prisma.academicSession.findFirst({
        where: {
          ...(targetSchoolId ? { schoolId: targetSchoolId } : {}),
          OR: [{ isCurrent: true }, { status: AcademicSessionStatus.ACTIVE }],
        },
        orderBy: [{ isCurrent: 'desc' }, { updatedAt: 'desc' }],
        select: { id: true },
      });
      if (activeSession) {
        where.sessionId = activeSession.id;
      } else {
        where.sessionId = '__NO_ACTIVE_SESSION__';
      }
    }

    return this.prisma.term.findMany({
      where,
      include: { session: true },
      orderBy: [{ sequence: 'asc' }, { name: 'asc' }],
    });
  }

  async currentTerm(actor: AuthenticatedUser, schoolId?: string) {
    const scope = schoolScopeOf(actor);
    const targetSchoolId = scope ?? schoolId;
    if (!targetSchoolId) {
      throw new BadRequestException('A schoolId is required');
    }
    const term = await this.prisma.term.findFirst({
      where: { schoolId: targetSchoolId, isCurrent: true },
      include: { session: true },
      orderBy: { updatedAt: 'desc' },
    });
    if (!term) {
      throw new NotFoundException('No current term found for this school');
    }
    return term;
  }

  async createTerm(
    sessionId: string,
    dto: CreateTermDto,
    actor: AuthenticatedUser,
  ) {
    const session = await this.findScopedSession(sessionId, actor);
    this.assertDateRange(dto.startDate, dto.endDate);
    const status = dto.status ?? TermStatus.UPCOMING;
    const isCurrent = status === TermStatus.ACTIVE;
    try {
      const term = await this.prisma.term.create({
        data: {
          sessionId: session.id,
          schoolId: session.schoolId,
          name: dto.name,
          sequence: dto.sequence,
          startDate: dto.startDate,
          endDate: dto.endDate,
          status,
          isCurrent,
        },
      });
      if (isCurrent) {
        await this.prisma.term.updateMany({
          where: { sessionId: session.id, id: { not: term.id } },
          data: { isCurrent: false },
        });
      }
      return term;
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new BadRequestException(
          'A term with this name already exists in this session',
        );
      }
      throw error;
    }
  }

  async updateTerm(id: string, dto: UpdateTermDto, actor: AuthenticatedUser) {
    const term = await this.findScopedTerm(id, actor);
    if (dto.name !== undefined && dto.name !== term.name) {
      const duplicate = await this.prisma.term.findUnique({
        where: {
          sessionId_name: { sessionId: term.sessionId, name: dto.name },
        },
      });
      if (duplicate) {
        throw new BadRequestException(
          'A term with this name already exists in this session',
        );
      }
    }
    const startDate = dto.startDate ?? term.startDate;
    const endDate = dto.endDate ?? term.endDate;
    this.assertDateRange(startDate, endDate);
    const data: Prisma.TermUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.sequence !== undefined) data.sequence = dto.sequence;
    if (dto.startDate !== undefined) data.startDate = dto.startDate;
    if (dto.endDate !== undefined) data.endDate = dto.endDate;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.status === TermStatus.ACTIVE || dto.isCurrent === true) {
      data.isCurrent = true;
    } else if (dto.isCurrent !== undefined) {
      data.isCurrent = dto.isCurrent;
    }
    const updated = await this.prisma.term.update({ where: { id }, data });
    if (data.isCurrent === true) {
      await this.prisma.term.updateMany({
        where: { sessionId: term.sessionId, id: { not: id } },
        data: { isCurrent: false },
      });
    }
    return updated;
  }

  async deleteTerm(id: string, actor: AuthenticatedUser) {
    const term = await this.findScopedTerm(id, actor);
    const examCount = await this.prisma.exam.count({
      where: { termId: term.id },
    });
    if (examCount > 0) {
      throw new BadRequestException('Cannot delete a term that has exams');
    }
    return this.prisma.term.delete({ where: { id: term.id } });
  }

  private async resolveSchoolId(
    actor: AuthenticatedUser,
    dtoSchoolId?: string,
  ): Promise<string> {
    if (actor.roleCode !== RoleCode.SUPER_ADMIN) {
      return requireSchoolScope(actor);
    }
    if (!dtoSchoolId) {
      throw new BadRequestException('A schoolId is required');
    }
    const school = await this.prisma.school.findUnique({
      where: { id: dtoSchoolId },
      select: { id: true },
    });
    if (!school) {
      throw new NotFoundException('School not found');
    }
    return school.id;
  }

  private async findScopedSession(id: string, actor: AuthenticatedUser) {
    const session = await this.prisma.academicSession.findUnique({
      where: { id },
    });
    if (!session) {
      throw new NotFoundException('Academic session not found');
    }
    assertSameSchool(actor, session.schoolId, 'Academic session');
    return session;
  }

  private async findScopedTerm(id: string, actor: AuthenticatedUser) {
    const term = await this.prisma.term.findUnique({ where: { id } });
    if (!term) {
      throw new NotFoundException('Term not found');
    }
    assertSameSchool(actor, term.schoolId, 'Term');
    return term;
  }

  private assertDateRange(startDate: Date, endDate: Date): void {
    if (endDate.getTime() <= startDate.getTime()) {
      throw new BadRequestException('endDate must be after startDate');
    }
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }
}
