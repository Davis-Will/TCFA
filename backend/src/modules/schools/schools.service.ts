import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { RoleCode } from '../../generated/prisma/enums';
import { PrismaService } from '../../prisma/prisma.service';
import { assertSameSchool, schoolScopeOf } from '../../common/helpers/access';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import {
  CreateSchoolDto,
  QuerySchoolsDto,
  UpdateSchoolDto,
} from './dto/school.dto';

@Injectable()
export class SchoolsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateSchoolDto, actor: AuthenticatedUser) {
    try {
      return await this.prisma.school.create({
        data: {
          name: dto.name,
          code: dto.code,
          address: dto.address,
          phone: dto.phone,
          email: dto.email,
          motto: dto.motto,
          section: dto.section,
          logoUrl: dto.logoUrl,
          createdById: actor.id,
        },
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new BadRequestException('A school with this code already exists');
      }
      throw error;
    }
  }

  async findAll(query: QuerySchoolsDto, actor: AuthenticatedUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const scope = schoolScopeOf(actor);
    const where: Prisma.SchoolWhereInput = scope === null ? {} : { id: scope };
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [total, schools] = await this.prisma.$transaction([
      this.prisma.school.count({ where }),
      this.prisma.school.findMany({
        where,
        select: {
          id: true,
          name: true,
          code: true,
          address: true,
          phone: true,
          email: true,
          logoUrl: true,
          motto: true,
          section: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              students: true,
              teachers: true,
              classes: true,
              exams: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return {
      items: schools,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string, actor: AuthenticatedUser) {
    const school = await this.prisma.school.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        code: true,
        address: true,
        phone: true,
        email: true,
        logoUrl: true,
        motto: true,
        section: true,
        isActive: true,
        createdById: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            students: true,
            teachers: true,
            classes: true,
            exams: true,
            academicSessions: true,
          },
        },
      },
    });
    if (!school) {
      throw new NotFoundException('School not found');
    }
    assertSameSchool(actor, school.id, 'School');
    const schoolAdmins = await this.prisma.user.findMany({
      where: {
        schoolId: school.id,
        role: { code: RoleCode.SCHOOL_ADMIN },
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        username: true,
        isActive: true,
      },
      orderBy: { firstName: 'asc' },
    });
    return { ...school, schoolAdmins };
  }

  async update(id: string, dto: UpdateSchoolDto, actor: AuthenticatedUser) {
    const school = await this.prisma.school.findUnique({ where: { id } });
    if (!school) {
      throw new NotFoundException('School not found');
    }
    if (actor.roleCode !== RoleCode.SUPER_ADMIN) {
      assertSameSchool(actor, school.id, 'School');
    }
    if (dto.code !== undefined && dto.code !== school.code) {
      const duplicate = await this.prisma.school.findUnique({
        where: { code: dto.code },
      });
      if (duplicate) {
        throw new BadRequestException('A school with this code already exists');
      }
    }
    const data: Prisma.SchoolUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.code !== undefined) data.code = dto.code;
    if (dto.address !== undefined) data.address = dto.address;
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.motto !== undefined) data.motto = dto.motto;
    if (dto.section !== undefined) data.section = dto.section;
    if (dto.logoUrl !== undefined) data.logoUrl = dto.logoUrl;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    return this.prisma.school.update({ where: { id }, data });
  }

  async remove(id: string, actor: AuthenticatedUser) {
    if (actor.roleCode !== RoleCode.SUPER_ADMIN) {
      throw new ForbiddenException('Only Super Admin can delete schools');
    }
    const school = await this.prisma.school.findUnique({ where: { id } });
    if (!school) {
      throw new NotFoundException('School not found');
    }

    return this.prisma.$transaction(async (tx) => {
      const exams = await tx.exam.findMany({
        where: { schoolId: id },
        select: { id: true },
      });
      const examIds = exams.map((e) => e.id);
      if (examIds.length > 0) {
        await tx.cognitiveResult.deleteMany({
          where: { examId: { in: examIds } },
        });
        await tx.studentAnswer.deleteMany({
          where: { attempt: { examId: { in: examIds } } },
        });
        await tx.examAttempt.deleteMany({
          where: { examId: { in: examIds } },
        });
        await tx.question.deleteMany({
          where: { examId: { in: examIds } },
        });
        await tx.report.deleteMany({
          where: { examId: { in: examIds } },
        });
        await tx.aiInsight.deleteMany({
          where: { examId: { in: examIds } },
        });
        await tx.exam.deleteMany({ where: { schoolId: id } });
      }

      await tx.teacherAssignment.deleteMany({ where: { schoolId: id } });
      await tx.student.deleteMany({ where: { schoolId: id } });
      await tx.teacher.deleteMany({ where: { schoolId: id } });
      await tx.classArm.deleteMany({ where: { class: { schoolId: id } } });
      await tx.class.deleteMany({ where: { schoolId: id } });
      await tx.subject.deleteMany({ where: { schoolId: id } });
      await tx.term.deleteMany({ where: { schoolId: id } });
      await tx.academicSession.deleteMany({ where: { schoolId: id } });
      await tx.schoolUser.deleteMany({ where: { schoolId: id } });
      await tx.auditLog.deleteMany({ where: { schoolId: id } });
      await tx.user.deleteMany({ where: { schoolId: id } });

      return tx.school.delete({ where: { id } });
    });
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }
}
