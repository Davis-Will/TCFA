import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { PrismaClient, Prisma } from '../../generated/prisma/client';
import { RoleCode, UserStatus } from '../../generated/prisma/enums';
import { CreateUserDto, QueryUsersDto, UpdateUserDto } from './dto/user.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import { schoolScopeOf } from '../../common/helpers/access';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateUserDto, actor: AuthenticatedUser) {
    const email = dto.email.toLowerCase().trim();
    const username = dto.username.trim();

    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
    });
    if (existing) {
      throw new ConflictException(
        'A user with this email or username already exists',
      );
    }

    const role = await this.prisma.role.findUnique({
      where: { code: dto.roleCode },
    });
    if (!role) throw new BadRequestException('Invalid role');

    const isSuperAdminRole = role.code === RoleCode.SUPER_ADMIN;
    if (isSuperAdminRole && actor.roleCode !== RoleCode.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Only a super admin can create super admin accounts',
      );
    }

    let schoolId: string | null = null;
    if (isSuperAdminRole) {
      schoolId = null;
    } else if (actor.roleCode !== RoleCode.SUPER_ADMIN) {
      if (dto.schoolId && dto.schoolId !== actor.schoolId) {
        throw new ForbiddenException('Cannot create users in another school');
      }
      if (!actor.schoolId) {
        throw new BadRequestException('A school is required for this role');
      }
      schoolId = dto.schoolId ?? actor.schoolId;
    } else {
      if (!dto.schoolId) {
        if (dto.classId) {
          const cls = await this.prisma.class.findUnique({
            where: { id: dto.classId },
            select: { schoolId: true },
          });
          if (cls) {
            schoolId = cls.schoolId;
          }
        }
        if (!schoolId) {
          throw new BadRequestException('A school is required for this role');
        }
      } else {
        schoolId = dto.schoolId;
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const isStudent = role.code === RoleCode.STUDENT;
    const isTeacher =
      role.code === RoleCode.TEACHER || role.code === RoleCode.FORM_TEACHER;

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          firstName: dto.firstName,
          lastName: dto.lastName,
          email,
          username,
          phone: dto.phone,
          passwordHash,
          roleId: role.id,
          schoolId,
          admissionNumber: dto.admissionNumber,
          gender: dto.gender,
          dateOfBirth: dto.dateOfBirth,
          status: UserStatus.ACTIVE,
          mustChangePassword: true,
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          username: true,
          roleId: true,
          schoolId: true,
          isActive: true,
          createdAt: true,
        },
      });

      await tx.schoolUser.upsert({
        where: { schoolId_userId: { schoolId: schoolId!, userId: user.id } },
        create: { schoolId: schoolId!, userId: user.id },
        update: {},
      });

      if (isStudent && dto.classId && schoolId) {
        await this.createStudentProfile(tx, user.id, dto, schoolId);
      }

      if (isTeacher && schoolId) {
        await tx.teacher.upsert({
          where: { userId: user.id },
          create: { userId: user.id, schoolId },
          update: { schoolId },
        });
      }

      return user;
    });

    return created;
  }

  private async createStudentProfile(
    tx: Omit<
      PrismaClient,
      '$on' | '$connect' | '$disconnect' | '$use' | '$extends'
    >,
    userId: string,
    dto: CreateUserDto,
    schoolId: string,
  ) {
    const cls = await tx.class.findFirst({
      where: { id: dto.classId, schoolId },
      select: { id: true },
    });
    if (!cls) throw new BadRequestException('Class not found in this school');

    const armId: string | null = dto.classArmId ?? null;
    if (armId) {
      const arm = await tx.classArm.findFirst({
        where: { id: armId, classId: cls.id, isActive: true },
        select: { id: true },
      });
      if (!arm)
        throw new BadRequestException('Class arm not found in this class');
    }

    let sessionId = dto.sessionId;
    if (!sessionId) {
      const current = await tx.academicSession.findFirst({
        where: { schoolId, isCurrent: true },
        select: { id: true },
      });
      sessionId = current?.id;
    }
    if (!sessionId) {
      const latest = await tx.academicSession.findFirst({
        where: { schoolId },
        orderBy: { startDate: 'desc' },
        select: { id: true },
      });
      sessionId = latest?.id;
    }

    await tx.student.create({
      data: {
        userId,
        schoolId,
        classId: cls.id,
        armId,
        admissionNumber: dto.admissionNumber,
      },
    });

    if (sessionId) {
      await tx.studentClassHistory.create({
        data: {
          studentId: userId,
          schoolId,
          sessionId,
          classId: cls.id,
          armId,
          startDate: new Date(),
        },
      });
    }
  }

  async findAll(query: QueryUsersDto, actor: AuthenticatedUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Record<string, unknown> = {};

    const scope = schoolScopeOf(actor);
    if (scope !== null) {
      where.schoolId = scope;
    } else if (query.schoolId) {
      where.schoolId = query.schoolId;
    }

    if (query.roleCode) {
      where.role = { code: query.roleCode };
    }
    if (query.status) {
      where.status = query.status;
    }

    const andClauses: Prisma.UserWhereInput[] = [];

    if (query.classId) {
      if (query.roleCode === RoleCode.TEACHER) {
        where.teacherAssignments = {
          some: { classId: query.classId, isActive: true },
        };
      } else if (query.roleCode === RoleCode.FORM_TEACHER) {
        andClauses.push({
          OR: [
            { classesAsFormTeacher: { some: { id: query.classId } } },
            { classArmsTaught: { some: { classId: query.classId } } },
          ],
        });
      } else if (query.roleCode === RoleCode.STUDENT) {
        where.student = { classId: query.classId };
      } else {
        andClauses.push({
          OR: [
            { student: { classId: query.classId } },
            {
              teacherAssignments: {
                some: { classId: query.classId, isActive: true },
              },
            },
            { classesAsFormTeacher: { some: { id: query.classId } } },
            { classArmsTaught: { some: { classId: query.classId } } },
          ],
        });
      }
    }

    if (query.search?.trim()) {
      const s = query.search.trim();
      andClauses.push({
        OR: [
          { firstName: { contains: s, mode: 'insensitive' } },
          { lastName: { contains: s, mode: 'insensitive' } },
          { email: { contains: s, mode: 'insensitive' } },
          { username: { contains: s, mode: 'insensitive' } },
        ],
      });
    }

    if (andClauses.length > 0) {
      where.AND = andClauses;
    }

    const [total, users] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          username: true,
          phone: true,
          schoolId: true,
          isActive: true,
          status: true,
          lastLoginAt: true,
          admissionNumber: true,
          gender: true,
          role: { select: { code: true, name: true } },
          school: { select: { id: true, name: true } },
          student: {
            select: {
              classId: true,
              armId: true,
              class: { select: { name: true } },
              arm: { select: { name: true } },
            },
          },
          teacher: { select: { id: true } },
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items: users,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string, actor: AuthenticatedUser) {
    const scope = schoolScopeOf(actor);
    const user = await this.prisma.user.findFirst({
      where: {
        id,
        ...(scope !== null ? { schoolId: scope } : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        username: true,
        phone: true,
        schoolId: true,
        isActive: true,
        status: true,
        lastLoginAt: true,
        admissionNumber: true,
        dateOfBirth: true,
        gender: true,
        mustChangePassword: true,
        role: { select: { code: true, name: true, permissions: true } },
        school: { select: { id: true, name: true, code: true } },
        student: {
          select: {
            classId: true,
            armId: true,
            class: { select: { name: true } },
            arm: { select: { name: true } },
          },
        },
        teacher: { select: { id: true } },
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async update(id: string, dto: UpdateUserDto, actor: AuthenticatedUser) {
    const target = await this.findById(id, actor);

    if (
      actor.roleCode !== RoleCode.SUPER_ADMIN &&
      dto.schoolId &&
      dto.schoolId !== target.schoolId
    ) {
      throw new ForbiddenException('Cannot reassign users across schools');
    }

    if (dto.schoolId !== undefined && dto.schoolId !== target.schoolId) {
      const school = await this.prisma.school.findUnique({
        where: { id: dto.schoolId },
        select: { id: true },
      });
      if (!school) throw new BadRequestException('School not found');
    }

    const data: Record<string, unknown> = {};
    if (dto.firstName !== undefined) data.firstName = dto.firstName;
    if (dto.lastName !== undefined) data.lastName = dto.lastName;
    if (dto.email !== undefined) data.email = dto.email.toLowerCase().trim();
    if (dto.username !== undefined) data.username = dto.username.trim();
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.admissionNumber !== undefined)
      data.admissionNumber = dto.admissionNumber;
    if (dto.gender !== undefined) data.gender = dto.gender;
    if (dto.dateOfBirth !== undefined)
      data.dateOfBirth = dto.dateOfBirth ? new Date(dto.dateOfBirth) : null;

    if (dto.password) {
      data.passwordHash = await bcrypt.hash(dto.password, 12);
      data.mustChangePassword = false;
      data.passwordChangedAt = new Date();
    }

    if (dto.schoolId !== undefined && dto.schoolId !== target.schoolId) {
      const isSuperAdmin = target.role?.code === RoleCode.SUPER_ADMIN;
      if (isSuperAdmin && dto.schoolId) {
        throw new BadRequestException(
          'Super admin accounts are global and cannot belong to a school',
        );
      }
      data.schoolId = dto.schoolId ?? null;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          username: true,
          gender: true,
          status: true,
          isActive: true,
          schoolId: true,
          role: { select: { code: true } },
          updatedAt: true,
        },
      });

      if (
        user.role.code === RoleCode.STUDENT &&
        (dto.classId || dto.classArmId || dto.schoolId !== undefined)
      ) {
        await this.updateStudentProfile(tx, user.id, dto, user.schoolId);
      }

      return user;
    });

    return updated;
  }

  private async updateStudentProfile(
    tx: Omit<
      PrismaClient,
      '$on' | '$connect' | '$disconnect' | '$use' | '$extends'
    >,
    userId: string,
    dto: UpdateUserDto,
    schoolId: string | null,
  ) {
    if (!schoolId) return;

    const classId = dto.classId;
    const armId = dto.classArmId ?? null;
    let sessionId = dto.sessionId;

    if (classId) {
      const cls = await tx.class.findFirst({
        where: { id: classId, schoolId },
        select: { id: true },
      });
      if (!cls) throw new BadRequestException('Class not found in this school');
    }

    if (armId && classId) {
      const arm = await tx.classArm.findFirst({
        where: { id: armId, classId, isActive: true },
        select: { id: true },
      });
      if (!arm)
        throw new BadRequestException('Class arm not found in this class');
    }

    if (!sessionId) {
      const current = await tx.academicSession.findFirst({
        where: { schoolId, isCurrent: true },
        select: { id: true },
      });
      sessionId = current?.id;
    }
    if (!sessionId) {
      const latest = await tx.academicSession.findFirst({
        where: { schoolId },
        orderBy: { startDate: 'desc' },
        select: { id: true },
      });
      sessionId = latest?.id;
    }
    if (!sessionId || !classId) return;

    const student = await tx.student.findUnique({
      where: { userId },
      select: { classId: true, armId: true },
    });
    if (student && (student.classId !== classId || student.armId !== armId)) {
      const openHistory = await tx.studentClassHistory.findFirst({
        where: { studentId: userId, endDate: null },
      });
      if (openHistory) {
        await tx.studentClassHistory.update({
          where: { id: openHistory.id },
          data: { endDate: new Date() },
        });
      }
      await tx.studentClassHistory.create({
        data: {
          studentId: userId,
          schoolId,
          sessionId,
          classId,
          armId,
          startDate: new Date(),
        },
      });
    }

    await tx.student.update({
      where: { userId },
      data: { classId, armId, schoolId: schoolId ?? undefined },
    });
  }

  async resetPassword(
    userId: string,
    dto: { newPassword?: string } | undefined,
    actor: AuthenticatedUser,
  ) {
    await this.findById(userId, actor);

    const passwordToSet =
      dto?.newPassword && dto.newPassword.trim().length >= 6
        ? dto.newPassword.trim()
        : this.generateTemporaryPassword();

    const passwordHash = await bcrypt.hash(passwordToSet, 12);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: true, passwordChangedAt: null },
    });

    return {
      message: 'Password reset successfully.',
      temporaryPassword: passwordToSet,
    };
  }

  private generateTemporaryPassword(): string {
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let rand = '';
    for (let i = 0; i < 4; i++) {
      rand += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `Spip@${rand}`;
  }
}
