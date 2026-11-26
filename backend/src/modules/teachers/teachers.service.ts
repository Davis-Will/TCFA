import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { Prisma } from '../../generated/prisma/client';
import { RoleCode, UserStatus } from '../../generated/prisma/enums';
import { PrismaService } from '../../prisma/prisma.service';
import {
  assertSameSchool,
  resolveSchoolId,
  schoolScopeOf,
} from '../../common/helpers/access';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import { CreateTeacherDto, UpdateTeacherDto } from './dto/teacher.dto';

@Injectable()
export class TeachersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(actor: AuthenticatedUser, schoolId?: string) {
    const scope = schoolScopeOf(actor);
    const targetSchoolId = scope ?? schoolId;
    const where: Prisma.TeacherWhereInput = targetSchoolId
      ? { schoolId: targetSchoolId }
      : {};
    return this.prisma.teacher.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            username: true,
            phone: true,
            gender: true,
            isActive: true,
            status: true,
            role: { select: { code: true, name: true } },
            classesAsFormTeacher: { select: { id: true, name: true } },
            classArmsTaught: {
              select: {
                id: true,
                name: true,
                class: { select: { name: true } },
              },
            },
            _count: { select: { teacherAssignments: true } },
          },
        },
      },
      orderBy: { user: { lastName: 'asc' } },
    });
  }

  async create(dto: CreateTeacherDto, actor: AuthenticatedUser) {
    const schoolId = await resolveSchoolId(this.prisma, actor, dto.schoolId);

    const targetRoleCode =
      dto.roleCode === RoleCode.FORM_TEACHER
        ? RoleCode.FORM_TEACHER
        : RoleCode.TEACHER;

    const role = await this.prisma.role.findUnique({
      where: { code: targetRoleCode },
      select: { id: true },
    });
    if (!role) {
      throw new BadRequestException('Teacher role not found');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const email = dto.email.toLowerCase().trim();
    const username = dto.username.trim();

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            schoolId,
            roleId: role.id,
            firstName: dto.firstName,
            lastName: dto.lastName,
            email,
            username,
            passwordHash,
            phone: dto.phone ?? null,
            dateOfBirth: dto.dateOfBirth ?? null,
            gender: dto.gender ?? null,
            status: UserStatus.ACTIVE,
            isActive: true,
          },
          select: { id: true },
        });

        const teacher = await tx.teacher.create({
          data: {
            userId: user.id,
            schoolId,
          },
          select: { id: true },
        });

        await tx.schoolUser.create({
          data: { schoolId, userId: user.id },
        });

        return teacher.id;
      });

      return this.findOne(created, actor);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException('Email or username already in use');
      }
      throw error;
    }
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    const teacher = await this.prisma.teacher.findFirst({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            username: true,
            phone: true,
            gender: true,
            dateOfBirth: true,
            isActive: true,
            status: true,
            role: { select: { code: true, name: true } },
            classesAsFormTeacher: { select: { id: true, name: true } },
            classArmsTaught: {
              select: {
                id: true,
                name: true,
                class: { select: { name: true } },
              },
            },
            teacherAssignments: {
              include: {
                class: { select: { id: true, name: true } },
                arm: { select: { id: true, name: true } },
                subject: { select: { id: true, name: true } },
                session: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    });
    if (!teacher) {
      throw new NotFoundException('Teacher not found');
    }
    assertSameSchool(actor, teacher.schoolId, 'Teacher');
    return teacher;
  }

  async update(id: string, dto: UpdateTeacherDto, actor: AuthenticatedUser) {
    const teacher = await this.findTeacher(id, actor);

    const data: Prisma.UserUpdateInput = {};
    if (dto.firstName !== undefined) data.firstName = dto.firstName;
    if (dto.lastName !== undefined) data.lastName = dto.lastName;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.username !== undefined) data.username = dto.username;
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.gender !== undefined) data.gender = dto.gender;
    if (dto.dateOfBirth !== undefined) data.dateOfBirth = dto.dateOfBirth;
    if (dto.roleCode !== undefined) {
      const role = await this.prisma.role.findUnique({
        where: { code: dto.roleCode },
        select: { id: true },
      });
      if (role) {
        data.role = { connect: { id: role.id } };
      }
    }

    try {
      await this.prisma.user.update({
        where: { id: teacher.userId },
        data,
      });
      return this.findOne(id, actor);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException('Email or username already in use');
      }
      throw error;
    }
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const teacher = await this.findTeacher(id, actor);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: teacher.userId },
        data: { isActive: false },
      }),
      this.prisma.teacher.update({
        where: { id: teacher.id },
        data: { isActive: false },
      }),
    ]);
    return { id };
  }

  private async findTeacher(id: string, actor: AuthenticatedUser) {
    const teacher = await this.prisma.teacher.findUnique({
      where: { id },
      select: { id: true, userId: true, schoolId: true },
    });
    if (!teacher) {
      throw new NotFoundException('Teacher not found');
    }
    assertSameSchool(actor, teacher.schoolId, 'Teacher');
    return teacher;
  }
}
