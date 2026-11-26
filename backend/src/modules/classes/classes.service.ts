import {
  BadRequestException,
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
  resolveFormTeacherScope,
  resolveTeacherScope,
} from '../../common/helpers/access';
import {
  CreateArmDto,
  CreateClassDto,
  QueryClassesDto,
  UpdateArmDto,
  UpdateClassDto,
} from './dto/class.dto';

@Injectable()
export class ClassesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: QueryClassesDto, actor: AuthenticatedUser) {
    const schoolId =
      actor.roleCode === RoleCode.SUPER_ADMIN
        ? query.schoolId
        : requireSchoolScope(actor);

    let idFilter: { in: string[] } | undefined;
    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      idFilter = { in: scope?.classIds ?? [] };
    } else if (actor.roleCode === RoleCode.FORM_TEACHER) {
      const scope = await resolveFormTeacherScope(this.prisma, actor);
      idFilter = { in: scope?.classIds ?? [] };
    } else if (actor.roleCode === RoleCode.STUDENT) {
      const student = await this.prisma.student.findUnique({
        where: { userId: actor.id },
        select: { classId: true },
      });
      idFilter = { in: student ? [student.classId] : [] };
    }

    return this.prisma.class.findMany({
      where: {
        ...(schoolId ? { schoolId } : {}),
        ...(idFilter ? { id: idFilter } : {}),
      },
      include: {
        formTeacher: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        arms: {
          include: {
            classTeacher: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
              },
            },
            _count: { select: { students: true } },
          },
          orderBy: { name: 'asc' },
        },
        subjects: {
          select: { id: true, name: true, description: true },
          orderBy: { name: 'asc' },
        },
        _count: {
          select: { arms: true, students: true },
        },
      },
      orderBy: [{ levelOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async create(dto: CreateClassDto, actor: AuthenticatedUser) {
    const schoolId = await this.resolveSchoolId(actor, dto.schoolId);
    let formTeacherId: string | undefined;
    if (dto.formTeacherId) {
      formTeacherId = await this.resolveClassTeacher(
        dto.formTeacherId,
        schoolId,
      );
    }
    try {
      return await this.prisma.class.create({
        data: {
          schoolId,
          name: dto.name,
          levelOrder: dto.levelOrder,
          description: dto.description ?? null,
          formTeacherId: formTeacherId ?? null,
        },
      });
    } catch (error) {
      this.throwIfUniqueViolation(
        error,
        'A class with this name already exists in this school',
      );
      throw error;
    }
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    const cls = await this.prisma.class.findUnique({
      where: { id },
      include: {
        formTeacher: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        arms: {
          include: {
            classTeacher: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
              },
            },
            _count: { select: { students: true } },
          },
          orderBy: { name: 'asc' },
        },
        subjects: {
          select: { id: true, name: true, description: true, isActive: true },
          orderBy: { name: 'asc' },
        },
        _count: { select: { students: true, exams: true } },
      },
    });
    if (!cls) {
      throw new NotFoundException('Class not found');
    }
    assertSameSchool(actor, cls.schoolId, 'Class');

    if (actor.roleCode === RoleCode.STUDENT) {
      const student = await this.prisma.student.findUnique({
        where: { userId: actor.id },
        select: { classId: true },
      });
      if (!student || student.classId !== cls.id) {
        throw new NotFoundException('Class not found');
      }
    } else if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      if (!scope || !scope.classIds.includes(cls.id)) {
        throw new NotFoundException('Class not found');
      }
    } else if (actor.roleCode === RoleCode.FORM_TEACHER) {
      const scope = await resolveFormTeacherScope(this.prisma, actor);
      if (!scope || !scope.classIds.includes(cls.id)) {
        throw new NotFoundException('Class not found');
      }
    }

    return cls;
  }

  async update(id: string, dto: UpdateClassDto, actor: AuthenticatedUser) {
    const cls = await this.findOwnedClass(id, actor);
    const data: Prisma.ClassUpdateInput = {};
    if (dto.name !== undefined) {
      data.name = dto.name;
    }
    if (dto.levelOrder !== undefined) {
      data.levelOrder = dto.levelOrder;
    }
    if (dto.description !== undefined) {
      data.description = dto.description;
    }
    if (dto.isActive !== undefined) {
      data.isActive = dto.isActive;
    }
    if (dto.formTeacherId !== undefined) {
      if (dto.formTeacherId) {
        const formTeacherId = await this.resolveClassTeacher(
          dto.formTeacherId,
          cls.schoolId,
        );
        data.formTeacher = { connect: { id: formTeacherId } };
      } else {
        data.formTeacher = { disconnect: true };
      }
    }
    try {
      return await this.prisma.class.update({
        where: { id: cls.id },
        data,
      });
    } catch (error) {
      this.throwIfUniqueViolation(
        error,
        'A class with this name already exists in this school',
      );
      throw error;
    }
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const cls = await this.findOwnedClass(id, actor);
    const [students, exams] = await Promise.all([
      this.prisma.student.count({ where: { classId: cls.id } }),
      this.prisma.exam.count({ where: { classId: cls.id } }),
    ]);
    if (students > 0 || exams > 0) {
      throw new BadRequestException(
        'Cannot delete a class that has students or exams',
      );
    }
    return this.prisma.class.delete({ where: { id: cls.id } });
  }

  async listArms(classId: string, actor: AuthenticatedUser) {
    const cls = await this.findOwnedClass(classId, actor);
    return this.prisma.classArm.findMany({
      where: { classId: cls.id },
      include: {
        classTeacher: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        _count: { select: { students: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async createArm(
    classId: string,
    dto: CreateArmDto,
    actor: AuthenticatedUser,
  ) {
    const cls = await this.findOwnedClass(classId, actor);
    let classTeacherId: string | undefined;
    if (dto.classTeacherId) {
      classTeacherId = await this.resolveClassTeacher(
        dto.classTeacherId,
        cls.schoolId,
      );
    }
    try {
      return await this.prisma.classArm.create({
        data: {
          classId: cls.id,
          name: dto.name,
          room: dto.room ?? null,
          capacity: dto.capacity ?? null,
          classTeacherId: classTeacherId ?? null,
        },
      });
    } catch (error) {
      this.throwIfUniqueViolation(
        error,
        'An arm with this name already exists in this class',
      );
      throw error;
    }
  }

  async updateArm(armId: string, dto: UpdateArmDto, actor: AuthenticatedUser) {
    const arm = await this.findOwnedArm(armId, actor);
    const data: Prisma.ClassArmUpdateInput = {};
    if (dto.name !== undefined) {
      data.name = dto.name;
    }
    if (dto.room !== undefined) {
      data.room = dto.room;
    }
    if (dto.capacity !== undefined) {
      data.capacity = dto.capacity;
    }
    if (dto.isActive !== undefined) {
      data.isActive = dto.isActive;
    }
    if (dto.classTeacherId !== undefined) {
      if (dto.classTeacherId) {
        const teacherId = await this.resolveClassTeacher(
          dto.classTeacherId,
          arm.class.schoolId,
        );
        data.classTeacher = { connect: { id: teacherId } };
      } else {
        data.classTeacher = { disconnect: true };
      }
    }
    try {
      return await this.prisma.classArm.update({
        where: { id: arm.id },
        data,
      });
    } catch (error) {
      this.throwIfUniqueViolation(
        error,
        'An arm with this name already exists in this class',
      );
      throw error;
    }
  }

  async removeArm(armId: string, actor: AuthenticatedUser) {
    const arm = await this.findOwnedArm(armId, actor);
    const [students, exams] = await Promise.all([
      this.prisma.student.count({ where: { armId: arm.id } }),
      this.prisma.exam.count({ where: { armId: arm.id } }),
    ]);
    if (students > 0 || exams > 0) {
      throw new BadRequestException(
        'Cannot delete an arm that has students or exams',
      );
    }
    return this.prisma.classArm.delete({ where: { id: arm.id } });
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

  private async resolveClassTeacher(
    teacherId: string,
    schoolId: string,
  ): Promise<string> {
    const teacher = await this.prisma.user.findFirst({
      where: {
        id: teacherId,
        schoolId,
        isActive: true,
        role: { code: { in: [RoleCode.FORM_TEACHER, RoleCode.TEACHER] } },
      },
      select: { id: true },
    });
    if (!teacher) {
      throw new BadRequestException(
        'Class teacher must be an active teacher or form teacher in this school',
      );
    }
    return teacher.id;
  }

  private async findOwnedClass(id: string, actor: AuthenticatedUser) {
    const cls = await this.prisma.class.findUnique({
      where: { id },
      select: { id: true, schoolId: true },
    });
    if (!cls) {
      throw new NotFoundException('Class not found');
    }
    assertSameSchool(actor, cls.schoolId, 'Class');
    return cls;
  }

  private async findOwnedArm(id: string, actor: AuthenticatedUser) {
    const arm = await this.prisma.classArm.findUnique({
      where: { id },
      include: { class: { select: { schoolId: true } } },
    });
    if (!arm) {
      throw new NotFoundException('Class arm not found');
    }
    assertSameSchool(actor, arm.class.schoolId, 'Class arm');
    return arm;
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
