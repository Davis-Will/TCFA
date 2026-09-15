import { Injectable, NotFoundException } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { RoleCode } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import { resolveTeacherScope } from '../../common/helpers/access';

export interface RecordAuditParams {
  userId?: string;
  schoolId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  afterData?: unknown;
  ipAddress?: string;
  userAgent?: string;
}

export class QueryAuditLogsDto {
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  entityType?: string;

  @IsOptional()
  @IsString()
  entityId?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(params: RecordAuditParams) {
    return this.prisma.auditLog.create({
      data: {
        userId: params.userId ?? null,
        schoolId: params.schoolId ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        afterData:
          params.afterData === undefined
            ? Prisma.DbNull
            : (params.afterData as Prisma.InputJsonValue),
        ipAddress: params.ipAddress ?? null,
        userAgent: params.userAgent ?? null,
      },
      select: { id: true, createdAt: true },
    });
  }

  async findAll(query: QueryAuditLogsDto, actor: AuthenticatedUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.AuditLogWhereInput = {};

    if (actor.roleCode !== RoleCode.SUPER_ADMIN) {
      where.schoolId = actor.schoolId;
    }
    if (query.entityType) {
      where.entityType = query.entityType;
    }
    if (query.entityId) {
      where.entityId = query.entityId;
    }

    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      if (!scope || scope.classIds.length === 0) {
        return {
          items: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
        };
      }

      const studentRecords = await this.prisma.student.findMany({
        where: {
          classId: { in: scope.classIds },
          schoolId: actor.schoolId ?? undefined,
        },
        select: { userId: true, id: true },
      });
      const studentIds = studentRecords.map((s) => s.id);
      const studentUserIds = studentRecords.map((s) => s.userId);

      const examRecords = await this.prisma.exam.findMany({
        where: {
          schoolId: actor.schoolId ?? undefined,
          OR: [
            { teacherId: actor.id },
            {
              classId: { in: scope.classIds },
              subjectId: { in: scope.subjectIds },
            },
          ],
        },
        select: { id: true },
      });
      const examIds = examRecords.map((e) => e.id);

      const relevantEntityIds = Array.from(
        new Set([
          ...scope.classIds,
          ...scope.subjectIds,
          ...studentIds,
          ...studentUserIds,
          ...examIds,
          actor.id,
        ]),
      );

      where.AND = [
        {
          OR: [
            { userId: { in: [actor.id, ...studentUserIds] } },
            { entityId: { in: relevantEntityIds } },
          ],
        },
      ];
    }

    const [total, items] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        select: {
          id: true,
          userId: true,
          schoolId: true,
          action: true,
          entityType: true,
          entityId: true,
          afterData: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true,
          user: {
            select: {
              firstName: true,
              lastName: true,
              email: true,
              username: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    const log = await this.prisma.auditLog.findFirst({
      where: {
        id,
        ...(actor.roleCode !== RoleCode.SUPER_ADMIN
          ? { schoolId: actor.schoolId }
          : {}),
      },
    });
    if (!log) {
      throw new NotFoundException('Audit log not found');
    }
    return log;
  }
}
