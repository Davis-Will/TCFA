import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RoleCode } from '../../generated/prisma/enums';
import { Prisma } from '../../generated/prisma/client';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import {
  CreateMaterialDto,
  LogAccessDto,
  QueryMaterialsDto,
  UpdateMaterialDto,
  UploadVersionDto,
} from './dto/materials.dto';

@Injectable()
export class MaterialsService {
  constructor(private readonly prisma: PrismaService) {}

  async createMaterial(dto: CreateMaterialDto, actor: AuthenticatedUser) {
    const schoolId = actor.schoolId || dto.schoolId;
    if (!schoolId && actor.roleCode !== RoleCode.SUPER_ADMIN) {
      throw new BadRequestException(
        'School ID is required to create learning materials.',
      );
    }

    // Verify subject, class, session, term exist and belong to school
    const [classRecord, subjectRecord, sessionRecord, termRecord] =
      await Promise.all([
        this.prisma.class.findUnique({ where: { id: dto.classId } }),
        this.prisma.subject.findUnique({ where: { id: dto.subjectId } }),
        this.prisma.academicSession.findUnique({
          where: { id: dto.sessionId },
        }),
        this.prisma.term.findUnique({ where: { id: dto.termId } }),
      ]);

    if (!classRecord || (schoolId && classRecord.schoolId !== schoolId)) {
      throw new NotFoundException('Class not found in this school.');
    }
    if (!subjectRecord || (schoolId && subjectRecord.schoolId !== schoolId)) {
      throw new NotFoundException('Subject not found in this school.');
    }
    if (!sessionRecord || (schoolId && sessionRecord.schoolId !== schoolId)) {
      throw new NotFoundException('Academic session not found in this school.');
    }
    if (!termRecord || (schoolId && termRecord.sessionId !== dto.sessionId)) {
      throw new NotFoundException('Term not found in this session.');
    }

    return this.prisma.$transaction(async (tx) => {
      const material = await tx.learningMaterial.create({
        data: {
          schoolId: classRecord.schoolId,
          sessionId: dto.sessionId,
          termId: dto.termId,
          classId: dto.classId,
          armId: dto.armId ?? null,
          subjectId: dto.subjectId,
          folder: dto.folder?.trim() || 'General',
          title: dto.title.trim(),
          description: dto.description?.trim() ?? null,
          content: dto.content?.trim() ?? null,
          materialType: dto.materialType,
          currentVersion: 1,
          isPublished: dto.isPublished ?? true,
          createdById: actor.id,
        },
      });

      const version = await tx.learningMaterialVersion.create({
        data: {
          materialId: material.id,
          versionNumber: 1,
          fileName: dto.fileName,
          originalName: dto.originalName,
          mimeType: dto.mimeType,
          fileSize: dto.fileSize,
          storagePath: dto.storagePath,
          previewPath: dto.previewPath ?? null,
          content: dto.content?.trim() ?? null,
          changeSummary: dto.changeSummary ?? 'Initial version upload',
          uploadedById: actor.id,
        },
      });

      return {
        ...material,
        versions: [version],
      };
    });
  }

  async listMaterials(query: QueryMaterialsDto, actor: AuthenticatedUser) {
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit || 20)));
    const skip = (page - 1) * limit;

    const whereClause: Prisma.LearningMaterialWhereInput = {};

    if (actor.roleCode === RoleCode.STUDENT) {
      // Find student's enrolled class & arm
      const studentProfile = await this.prisma.student.findUnique({
        where: { userId: actor.id },
      });

      if (!studentProfile || !studentProfile.schoolId) {
        return {
          items: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
        };
      }

      whereClause.schoolId = studentProfile.schoolId;
      if (studentProfile.classId) {
        whereClause.classId = studentProfile.classId;
      }
      whereClause.isPublished = true;

      if (studentProfile.armId) {
        whereClause.OR = [{ armId: null }, { armId: studentProfile.armId }];
      } else {
        whereClause.armId = null;
      }
    } else {
      if (actor.roleCode !== RoleCode.SUPER_ADMIN && actor.schoolId) {
        whereClause.schoolId = actor.schoolId;
      } else if (
        query.schoolId &&
        query.schoolId !== 'undefined' &&
        query.schoolId !== 'null'
      ) {
        whereClause.schoolId = query.schoolId;
      }

      if (
        query.classId &&
        query.classId !== 'undefined' &&
        query.classId !== 'null'
      ) {
        whereClause.classId = query.classId;
      }
      if (
        query.armId &&
        query.armId !== 'undefined' &&
        query.armId !== 'null'
      ) {
        whereClause.armId = query.armId;
      }
    }

    if (
      query.subjectId &&
      query.subjectId !== 'undefined' &&
      query.subjectId !== 'null'
    ) {
      whereClause.subjectId = query.subjectId;
    }
    if (
      query.sessionId &&
      query.sessionId !== 'undefined' &&
      query.sessionId !== 'null'
    ) {
      whereClause.sessionId = query.sessionId;
    }
    if (
      query.termId &&
      query.termId !== 'undefined' &&
      query.termId !== 'null'
    ) {
      whereClause.termId = query.termId;
    }
    if (
      query.folder &&
      query.folder !== 'undefined' &&
      query.folder !== 'null'
    ) {
      whereClause.folder = query.folder;
    }
    if (
      query.materialType &&
      query.materialType !== ('undefined' as unknown) &&
      query.materialType !== ('null' as unknown)
    ) {
      whereClause.materialType = query.materialType;
    }
    if (
      query.search &&
      query.search.trim().length > 0 &&
      query.search !== 'undefined' &&
      query.search !== 'null'
    ) {
      whereClause.title = {
        contains: query.search.trim(),
        mode: 'insensitive',
      };
    }

    const [items, total] = await Promise.all([
      this.prisma.learningMaterial.findMany({
        where: whereClause,
        include: {
          class: { select: { id: true, name: true } },
          arm: { select: { id: true, name: true } },
          subject: { select: { id: true, name: true } },
          session: { select: { id: true, name: true } },
          term: { select: { id: true, name: true } },
          createdBy: { select: { id: true, firstName: true, lastName: true } },
          versions: {
            orderBy: { versionNumber: 'desc' },
            include: {
              uploadedBy: {
                select: { id: true, firstName: true, lastName: true },
              },
            },
          },
          _count: {
            select: {
              versions: true,
              accessLogs: true,
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.learningMaterial.count({ where: whereClause }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getMaterial(id: string, actor: AuthenticatedUser) {
    const material = await this.prisma.learningMaterial.findUnique({
      where: { id },
      include: {
        class: { select: { id: true, name: true } },
        arm: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true } },
        session: { select: { id: true, name: true } },
        term: { select: { id: true, name: true } },
        createdBy: { select: { id: true, firstName: true, lastName: true } },
        versions: {
          orderBy: { versionNumber: 'desc' },
          include: {
            uploadedBy: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
        },
      },
    });

    if (!material) {
      throw new NotFoundException('Learning material not found.');
    }

    if (actor.roleCode === RoleCode.STUDENT) {
      const studentProfile = await this.prisma.student.findUnique({
        where: { userId: actor.id },
      });
      if (
        !studentProfile ||
        studentProfile.classId !== material.classId ||
        studentProfile.schoolId !== material.schoolId ||
        !material.isPublished
      ) {
        throw new ForbiddenException(
          'Access denied to this learning material.',
        );
      }
      if (material.armId && material.armId !== studentProfile.armId) {
        throw new ForbiddenException(
          'Access denied to learning material for another class arm.',
        );
      }
    } else if (
      actor.roleCode !== RoleCode.SUPER_ADMIN &&
      material.schoolId !== actor.schoolId
    ) {
      throw new ForbiddenException(
        'Access denied to learning material from another school.',
      );
    }

    return material;
  }

  async uploadVersion(
    id: string,
    dto: UploadVersionDto,
    actor: AuthenticatedUser,
  ) {
    const material = await this.getMaterial(id, actor);

    if (actor.roleCode === RoleCode.STUDENT) {
      throw new ForbiddenException(
        'Students cannot upload new material versions.',
      );
    }

    const nextVersionNumber = material.currentVersion + 1;

    return this.prisma.$transaction(async (tx) => {
      const version = await tx.learningMaterialVersion.create({
        data: {
          materialId: material.id,
          versionNumber: nextVersionNumber,
          fileName: dto.fileName,
          originalName: dto.originalName,
          mimeType: dto.mimeType,
          fileSize: dto.fileSize,
          storagePath: dto.storagePath,
          previewPath: dto.previewPath ?? null,
          content: dto.content?.trim() ?? null,
          changeSummary:
            dto.changeSummary ?? `Updated to version ${nextVersionNumber}`,
          uploadedById: actor.id,
        },
      });

      const updatedMaterial = await tx.learningMaterial.update({
        where: { id: material.id },
        data: {
          currentVersion: nextVersionNumber,
          content: dto.content?.trim() || material.content,
          updatedAt: new Date(),
        },
      });

      return {
        ...updatedMaterial,
        version,
      };
    });
  }

  async updateMaterial(
    id: string,
    dto: UpdateMaterialDto,
    actor: AuthenticatedUser,
  ) {
    const material = await this.getMaterial(id, actor);

    if (actor.roleCode === RoleCode.STUDENT) {
      throw new ForbiddenException(
        'Students cannot modify learning materials.',
      );
    }

    return this.prisma.learningMaterial.update({
      where: { id: material.id },
      data: {
        title: dto.title !== undefined ? dto.title.trim() : undefined,
        description:
          dto.description !== undefined ? dto.description.trim() : undefined,
        folder: dto.folder !== undefined ? dto.folder.trim() : undefined,
        content: dto.content !== undefined ? dto.content.trim() : undefined,
        materialType: dto.materialType,
        isPublished: dto.isPublished,
        armId: dto.armId !== undefined ? dto.armId || null : undefined,
      },
    });
  }

  async deleteMaterial(id: string, actor: AuthenticatedUser) {
    const material = await this.getMaterial(id, actor);

    if (actor.roleCode === RoleCode.STUDENT) {
      throw new ForbiddenException(
        'Students cannot delete learning materials.',
      );
    }

    await this.prisma.learningMaterial.delete({
      where: { id: material.id },
    });

    return {
      success: true,
      message: 'Learning material deleted successfully.',
    };
  }

  async logAccess(
    id: string,
    dto: LogAccessDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const material = await this.getMaterial(id, actor);

    await this.prisma.learningMaterialAccess.create({
      data: {
        materialId: material.id,
        userId: actor.id,
        action: dto.action,
        ipAddress: ipAddress ?? null,
      },
    });

    return { success: true };
  }
}
