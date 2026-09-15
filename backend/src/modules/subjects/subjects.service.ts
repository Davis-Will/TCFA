import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RoleCode } from '../../generated/prisma/enums';
import { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import {
  assertSameSchool,
  requireSchoolScope,
  resolveTeacherScope,
} from '../../common/helpers/access';
import {
  CreateSubjectDto,
  QuerySubjectsDto,
  UpdateSubjectDto,
} from './dto/subject.dto';

@Injectable()
export class SubjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: QuerySubjectsDto, actor: AuthenticatedUser) {
    const schoolScope =
      actor.roleCode === RoleCode.SUPER_ADMIN
        ? null
        : requireSchoolScope(actor);

    const where: Prisma.SubjectWhereInput = {};
    if (actor.roleCode === RoleCode.SUPER_ADMIN) {
      if (query.schoolId) {
        where.schoolId = query.schoolId;
      }
    } else if (schoolScope) {
      where.schoolId = schoolScope;
    }

    if (query.search?.trim()) {
      where.name = { contains: query.search.trim(), mode: 'insensitive' };
    }

    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      if (!scope || scope.subjectIds.length === 0) {
        return [];
      }
      if (query.classId) {
        if (!scope.classIds.includes(query.classId)) {
          return [];
        }
        where.AND = [
          { id: { in: scope.subjectIds } },
          {
            OR: [
              { classId: query.classId },
              { exams: { some: { classId: query.classId } } },
              {
                teacherAssignments: {
                  some: {
                    classId: query.classId,
                    teacherId: actor.id,
                    isActive: true,
                  },
                },
              },
            ],
          },
        ];
      } else {
        where.id = { in: scope.subjectIds };
      }
    } else if (actor.roleCode === RoleCode.STUDENT) {
      const student = await this.prisma.student.findUnique({
        where: { userId: actor.id },
        select: { classId: true },
      });
      if (student) {
        where.classId = student.classId;
      } else {
        return [];
      }
    } else if (query.classId) {
      where.OR = [
        { classId: query.classId },
        { exams: { some: { classId: query.classId } } },
        { teacherAssignments: { some: { classId: query.classId } } },
      ];
    }

    return this.prisma.subject.findMany({
      where,
      include: {
        class: {
          select: { id: true, name: true, levelOrder: true },
        },
        _count: { select: { exams: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async create(dto: CreateSubjectDto, actor: AuthenticatedUser) {
    const schoolId = await this.resolveSchoolId(actor, dto.schoolId);
    const cls = await this.prisma.class.findFirst({
      where: { id: dto.classId, schoolId },
      select: { id: true },
    });
    if (!cls) {
      throw new BadRequestException('Class not found in this school');
    }
    try {
      return await this.prisma.subject.create({
        data: {
          schoolId,
          classId: cls.id,
          name: dto.name,
          description: dto.description ?? null,
        },
      });
    } catch (error) {
      this.throwIfUniqueViolation(
        error,
        'A subject with this name already exists in this class',
      );
      throw error;
    }
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    const subject = await this.prisma.subject.findUnique({
      where: { id },
      include: {
        class: {
          select: { id: true, name: true, levelOrder: true },
        },
        _count: { select: { exams: true } },
      },
    });
    if (!subject) {
      throw new NotFoundException('Subject not found');
    }
    assertSameSchool(actor, subject.schoolId, 'Subject');

    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      if (!scope || !scope.subjectIds.includes(subject.id)) {
        throw new ForbiddenException('You are not assigned to this subject');
      }
    }

    if (actor.roleCode === RoleCode.STUDENT) {
      const student = await this.prisma.student.findUnique({
        where: { userId: actor.id },
        select: { classId: true },
      });
      if (!student || student.classId !== subject.classId) {
        throw new NotFoundException('Subject not found');
      }
    }
    return subject;
  }

  async update(id: string, dto: UpdateSubjectDto, actor: AuthenticatedUser) {
    await this.findOne(id, actor);
    const data: Prisma.SubjectUpdateInput = {};
    if (dto.name !== undefined) {
      data.name = dto.name;
    }
    if (dto.description !== undefined) {
      data.description = dto.description;
    }
    if (dto.isActive !== undefined) {
      data.isActive = dto.isActive;
    }
    try {
      return await this.prisma.subject.update({
        where: { id },
        data,
      });
    } catch (error) {
      this.throwIfUniqueViolation(
        error,
        'A subject with this name already exists in this class',
      );
      throw error;
    }
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const subject = await this.prisma.subject.findUnique({
      where: { id },
      select: { id: true, schoolId: true },
    });
    if (!subject) {
      throw new NotFoundException('Subject not found');
    }
    assertSameSchool(actor, subject.schoolId, 'Subject');
    const [exams, teacherAssignments] = await Promise.all([
      this.prisma.exam.count({ where: { subjectId: subject.id } }),
      this.prisma.teacherAssignment.count({ where: { subjectId: subject.id } }),
    ]);
    if (exams > 0 || teacherAssignments > 0) {
      throw new BadRequestException(
        'Cannot delete a subject that has exams or teacher assignments',
      );
    }
    return this.prisma.subject.delete({ where: { id: subject.id } });
  }

  private async resolveSchoolId(
    actor: AuthenticatedUser,
    dtoSchoolId?: string,
  ): Promise<string> {
    if (actor.roleCode !== RoleCode.SUPER_ADMIN) {
      return requireSchoolScope(actor);
    }
    if (!dtoSchoolId) {
      throw new BadRequestException(
        'A schoolId is required when creating on behalf of a school',
      );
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

  private throwIfUniqueViolation(error: unknown, message: string): void {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new BadRequestException(message);
    }
  }
}
