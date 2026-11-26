import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { RoleCode } from '../../generated/prisma/enums';
import { PrismaService } from '../../prisma/prisma.service';
import { assertSameSchool, schoolScopeOf } from '../../common/helpers/access';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import {
  CreateTeacherAssignmentDto,
  QueryTeacherAssignmentsDto,
  UpdateTeacherAssignmentDto,
} from './dto/teacher-assignment.dto';

@Injectable()
export class TeacherAssignmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateTeacherAssignmentDto, actor: AuthenticatedUser) {
    const schoolScope = schoolScopeOf(actor);

    const teacher = await this.prisma.user.findFirst({
      where: {
        id: dto.teacherId,
        role: { code: { in: [RoleCode.TEACHER, RoleCode.FORM_TEACHER] } },
        ...(schoolScope ? { schoolId: schoolScope } : {}),
      },
      select: { id: true, schoolId: true },
    });
    if (!teacher) {
      throw new NotFoundException('Teacher not found');
    }
    if (!teacher.schoolId) {
      throw new BadRequestException('Teacher has no school assignment');
    }
    const schoolId = schoolScope ?? teacher.schoolId;

    const subject = await this.prisma.subject.findFirst({
      where: { id: dto.subjectId, schoolId },
      select: { id: true },
    });
    if (!subject) {
      throw new BadRequestException('Subject not found in this school');
    }

    const cls = await this.prisma.class.findFirst({
      where: { id: dto.classId, schoolId },
      select: { id: true },
    });
    if (!cls) {
      throw new BadRequestException('Class not found in this school');
    }

    const armId = await this.resolveArmId(cls.id, dto.armId);

    if (dto.sessionId) {
      const session = await this.prisma.academicSession.findFirst({
        where: { id: dto.sessionId, schoolId },
        select: { id: true },
      });
      if (!session) {
        throw new BadRequestException('Session not found in this school');
      }
    }

    try {
      return await this.prisma.teacherAssignment.create({
        data: {
          schoolId,
          teacherId: dto.teacherId,
          subjectId: dto.subjectId,
          classId: dto.classId,
          armId,
          sessionId: dto.sessionId ?? null,
          isActive: true,
        },
        include: this.assignmentInclude(),
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException('Assignment already exists');
      }
      throw error;
    }
  }

  async list(query: QueryTeacherAssignmentsDto, actor: AuthenticatedUser) {
    const where: Prisma.TeacherAssignmentWhereInput = {};
    if (actor.roleCode === RoleCode.SUPER_ADMIN) {
      if (query.schoolId) {
        where.schoolId = query.schoolId;
      }
    } else {
      const schoolScope = schoolScopeOf(actor);
      if (schoolScope) {
        where.schoolId = schoolScope;
      }
    }
    if (query.teacherId) {
      where.teacherId = query.teacherId;
    }
    if (query.classId) {
      where.classId = query.classId;
    }
    if (query.subjectId) {
      where.subjectId = query.subjectId;
    }

    return this.prisma.teacherAssignment.findMany({
      where,
      include: this.assignmentInclude(),
      orderBy: { createdAt: 'desc' },
    });
  }

  async mine(actor: AuthenticatedUser) {
    return this.prisma.teacherAssignment.findMany({
      where: { teacherId: actor.id, isActive: true },
      include: this.assignmentInclude(),
      orderBy: { createdAt: 'desc' },
    });
  }

  async update(
    id: string,
    dto: UpdateTeacherAssignmentDto,
    actor: AuthenticatedUser,
  ) {
    const assignment = await this.findAssignment(id, actor);

    const data: Prisma.TeacherAssignmentUncheckedUpdateInput = {};
    if (dto.armId !== undefined) {
      const arm = await this.prisma.classArm.findFirst({
        where: { id: dto.armId, classId: assignment.classId, isActive: true },
        select: { id: true },
      });
      if (!arm) {
        throw new BadRequestException('Class arm not found in this class');
      }
      data.armId = arm.id;
    }
    if (dto.sessionId !== undefined) {
      const session = await this.prisma.academicSession.findFirst({
        where: { id: dto.sessionId, schoolId: assignment.schoolId },
        select: { id: true },
      });
      if (!session) {
        throw new BadRequestException('Session not found in this school');
      }
      data.sessionId = session.id;
    }
    if (dto.isActive !== undefined) {
      data.isActive = dto.isActive;
    }

    return this.prisma.teacherAssignment.update({
      where: { id },
      data,
      include: this.assignmentInclude(),
    });
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const assignment = await this.findAssignment(id, actor);
    await this.prisma.teacherAssignment.delete({
      where: { id: assignment.id },
    });
    return { id };
  }

  private async resolveArmId(classId: string, armId?: string) {
    if (!armId) {
      return null;
    }
    const arm = await this.prisma.classArm.findFirst({
      where: { id: armId, classId, isActive: true },
      select: { id: true },
    });
    if (!arm) {
      throw new BadRequestException('Class arm not found in this class');
    }
    return arm.id;
  }

  private async findAssignment(id: string, actor: AuthenticatedUser) {
    const assignment = await this.prisma.teacherAssignment.findUnique({
      where: { id },
    });
    if (!assignment) {
      throw new NotFoundException('Teacher assignment not found');
    }
    assertSameSchool(actor, assignment.schoolId, 'Teacher assignment');
    return assignment;
  }

  private assignmentInclude() {
    return {
      teacher: {
        select: { id: true, firstName: true, lastName: true },
      },
      class: { select: { id: true, name: true } },
      arm: { select: { id: true, name: true } },
      subject: { select: { id: true, name: true } },
      session: { select: { id: true, name: true } },
    };
  }
}
