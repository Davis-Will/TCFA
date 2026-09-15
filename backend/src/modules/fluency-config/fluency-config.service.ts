import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { AuditService } from '../audit/audit.service';
import {
  CreateFluencyConfigDto,
  SimulateFluencyDto,
} from './dto/fluency-config.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import { FluencyConfigStatus, RoleCode } from '../../generated/prisma/enums';

@Injectable()
export class FluencyConfigService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async onModuleInit() {
    await this.ensureDefaultConfig();
  }

  /**
   * Guarantees a default active GLOBAL configuration (v2.0) exists in the database with 50/40/10 weights.
   * Also migrates/normalizes any stale configuration containing completionWeight.
   */
  async ensureDefaultConfig() {
    const defaultGradingScale = [
      { grade: 'A', minScore: 80, remark: 'Excellent' },
      { grade: 'B', minScore: 70, remark: 'Very Good' },
      { grade: 'C', minScore: 60, remark: 'Credit' },
      { grade: 'D', minScore: 50, remark: 'Pass' },
      { grade: 'E', minScore: 40, remark: 'Fair' },
      { grade: 'F', minScore: 0, remark: 'Fail' },
    ];

    const allConfigs =
      await this.prisma.cognitiveFluencyConfiguration.findMany();

    for (const cfg of allConfigs) {
      const sum3 = cfg.accuracyWeight + cfg.speedWeight + cfg.consistencyWeight;
      const needsWeightNormalization =
        Math.abs(sum3 - 100) > 0.001 || (cfg.completionWeight ?? 0) > 0;

      if (needsWeightNormalization) {
        await this.prisma.cognitiveFluencyConfiguration.update({
          where: { id: cfg.id },
          data: {
            accuracyWeight: 50,
            speedWeight: 40,
            completionWeight: 0,
            consistencyWeight: 10,
          },
        });
      }
    }

    const existingGlobal =
      await this.prisma.cognitiveFluencyConfiguration.findFirst({
        where: { status: FluencyConfigStatus.ACTIVE, scope: 'GLOBAL' },
      });

    if (!existingGlobal) {
      const superAdmin = await this.prisma.user.findFirst({
        where: { role: { code: RoleCode.SUPER_ADMIN } },
      });

      if (superAdmin) {
        await this.prisma.cognitiveFluencyConfiguration.create({
          data: {
            version: 'v2.0',
            name: 'TCFA Standard Cognitive Fluency Model',
            scope: 'GLOBAL',
            accuracyWeight: 50,
            speedWeight: 40,
            completionWeight: 0,
            consistencyWeight: 10,
            gradingScale: defaultGradingScale,
            status: FluencyConfigStatus.ACTIVE,
            effectiveFrom: new Date(),
            activatedAt: new Date(),
            createdBy: superAdmin.id,
          },
        });
      }
    }
  }

  /**
   * Retrieves the currently active configuration applicable to the caller's scope, session, or term.
   */
  async getCurrentActiveConfig(
    actor?: AuthenticatedUser,
    schoolId?: string,
    sessionId?: string,
    termId?: string,
  ) {
    const effectiveSchoolId =
      schoolId ??
      (actor?.roleCode !== RoleCode.SUPER_ADMIN ? actor?.schoolId : undefined);

    const [schoolConfig, globalConfig] = await Promise.all([
      effectiveSchoolId
        ? this.prisma.cognitiveFluencyConfiguration.findFirst({
            where: {
              schoolId: effectiveSchoolId,
              status: FluencyConfigStatus.ACTIVE,
              ...(sessionId ? { sessionId } : {}),
              ...(termId ? { termId } : {}),
            },
            include: {
              session: { select: { id: true, name: true } },
              term: { select: { id: true, name: true } },
              creator: {
                select: { firstName: true, lastName: true, email: true },
              },
            },
            orderBy: { activatedAt: 'desc' },
          })
        : null,
      this.prisma.cognitiveFluencyConfiguration.findFirst({
        where: {
          scope: 'GLOBAL',
          status: FluencyConfigStatus.ACTIVE,
        },
        include: {
          session: { select: { id: true, name: true } },
          term: { select: { id: true, name: true } },
          creator: { select: { firstName: true, lastName: true, email: true } },
        },
        orderBy: { activatedAt: 'desc' },
      }),
    ]);

    if (schoolConfig && globalConfig) {
      const schoolTime = schoolConfig.activatedAt?.getTime() ?? 0;
      const globalTime = globalConfig.activatedAt?.getTime() ?? 0;
      return schoolTime >= globalTime ? schoolConfig : globalConfig;
    }

    if (schoolConfig) return schoolConfig;
    if (globalConfig) return globalConfig;

    // 3. Fallback default weights if table empty
    return {
      id: 'default-v2.0',
      version: 'v2.0',
      name: 'TCFA Standard Cognitive Fluency Model',
      scope: 'GLOBAL',
      accuracyWeight: 50,
      speedWeight: 40,
      completionWeight: 0,
      consistencyWeight: 10,
      status: FluencyConfigStatus.ACTIVE,
      effectiveFrom: new Date(),
      createdAt: new Date(),
      session: null,
      term: null,
      creator: {
        firstName: 'System',
        lastName: 'Administrator',
        email: 'admin@spip.edu',
      },
    };
  }

  /**
   * Retrieves all configuration versions (DRAFT, ACTIVE, ARCHIVED).
   */
  async getHistory(actor: AuthenticatedUser, schoolId?: string) {
    const where: Prisma.CognitiveFluencyConfigurationWhereInput = {};
    if (actor.roleCode === RoleCode.SCHOOL_ADMIN) {
      where.OR = [{ scope: 'GLOBAL' }, { schoolId: actor.schoolId }];
    } else if (schoolId) {
      where.OR = [{ scope: 'GLOBAL' }, { schoolId }];
    }

    const list = await this.prisma.cognitiveFluencyConfiguration.findMany({
      where,
      include: {
        school: { select: { id: true, name: true } },
        session: { select: { id: true, name: true } },
        term: { select: { id: true, name: true } },
        creator: { select: { firstName: true, lastName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return list;
  }

  /**
   * Creates a new draft scoring configuration after validating total weights == 100%.
   */
  async createDraftConfig(
    dto: CreateFluencyConfigDto,
    actor: AuthenticatedUser,
  ) {
    if (
      actor.roleCode !== RoleCode.SUPER_ADMIN &&
      actor.roleCode !== RoleCode.SCHOOL_ADMIN
    ) {
      throw new ForbiddenException(
        'Only authorized administrators can modify scoring configuration.',
      );
    }

    const accW = Number(dto.accuracyWeight);
    const spdW = Number(dto.speedWeight);
    const cnsW = Number(dto.consistencyWeight);

    if (accW < 0 || spdW < 0 || cnsW < 0) {
      throw new BadRequestException('Component weights cannot be negative.');
    }

    const totalWeight = accW + spdW + cnsW;

    if (Math.abs(totalWeight - 100) > 0.001) {
      throw new BadRequestException(
        'The component weights (Accuracy, Speed, Consistency) must total exactly 100%.',
      );
    }

    // Determine version number
    const count = await this.prisma.cognitiveFluencyConfiguration.count();
    const version = dto.version ?? `v2.${count}`;
    const scope =
      dto.scope ??
      (actor.roleCode === RoleCode.SUPER_ADMIN ? 'GLOBAL' : 'SCHOOL');
    const schoolId =
      scope === 'SCHOOL' ? (dto.schoolId ?? actor.schoolId) : null;

    const created = await this.prisma.cognitiveFluencyConfiguration.create({
      data: {
        version,
        name: dto.name ?? `Fluency Model ${version}`,
        scope,
        schoolId,
        sessionId: dto.sessionId ?? null,
        termId: dto.termId ?? null,
        accuracyWeight: accW,
        speedWeight: spdW,
        completionWeight: 0,
        consistencyWeight: cnsW,
        gradingScale:
          dto.gradingScale !== undefined
            ? (dto.gradingScale as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        status: FluencyConfigStatus.DRAFT,
        createdBy: actor.id,
      },
      include: {
        session: { select: { id: true, name: true } },
        term: { select: { id: true, name: true } },
        creator: { select: { firstName: true, lastName: true, email: true } },
      },
    });

    await this.auditService.record({
      userId: actor.id,
      schoolId: actor.schoolId ?? undefined,
      action: 'CREATED_FLUENCY_CONFIGURATION',
      entityType: 'CognitiveFluencyConfiguration',
      entityId: created.id,
      afterData: created,
    });

    return created;
  }

  /**
   * Activates a configuration and archives any previous active version in the same scope.
   */
  async activateConfig(id: string, actor: AuthenticatedUser) {
    if (
      actor.roleCode !== RoleCode.SUPER_ADMIN &&
      actor.roleCode !== RoleCode.SCHOOL_ADMIN
    ) {
      throw new ForbiddenException(
        'Only authorized administrators can activate scoring configurations.',
      );
    }

    const target = await this.prisma.cognitiveFluencyConfiguration.findUnique({
      where: { id },
    });

    if (!target) {
      throw new NotFoundException('Fluency configuration not found.');
    }

    // Archive previous active configurations for the same scope
    await this.prisma.cognitiveFluencyConfiguration.updateMany({
      where: {
        scope: target.scope,
        schoolId: target.schoolId,
        status: FluencyConfigStatus.ACTIVE,
      },
      data: {
        status: FluencyConfigStatus.ARCHIVED,
        archivedAt: new Date(),
      },
    });

    // Activate target configuration
    const activated = await this.prisma.cognitiveFluencyConfiguration.update({
      where: { id },
      data: {
        status: FluencyConfigStatus.ACTIVE,
        activatedAt: new Date(),
      },
      include: {
        session: { select: { id: true, name: true } },
        term: { select: { id: true, name: true } },
        creator: { select: { firstName: true, lastName: true, email: true } },
      },
    });

    await this.auditService.record({
      userId: actor.id,
      schoolId: actor.schoolId ?? undefined,
      action: 'ACTIVATED_FLUENCY_CONFIGURATION',
      entityType: 'CognitiveFluencyConfiguration',
      entityId: activated.id,
      afterData: activated,
    });

    return activated;
  }

  /**
   * Live Simulator / Calculation Preview. Purely in-memory, ZERO database mutation.
   */
  simulate(dto: SimulateFluencyDto) {
    const accW = Number(dto.accuracyWeight);
    const spdW = Number(dto.speedWeight);
    const cnsW = Number(dto.consistencyWeight);

    const totalWeight = accW + spdW + cnsW;
    const isValid =
      accW >= 0 &&
      spdW >= 0 &&
      cnsW >= 0 &&
      Math.abs(totalWeight - 100) < 0.001;

    const accuracyContrib = Math.round(dto.accuracy * (accW / 100) * 100) / 100;
    const speedContrib = Math.round(dto.speedScore * (spdW / 100) * 100) / 100;
    const consistencyContrib =
      Math.round(dto.consistency * (cnsW / 100) * 100) / 100;

    const finalFluencyIndex =
      Math.round((accuracyContrib + speedContrib + consistencyContrib) * 10) /
      10;

    return {
      isValid,
      totalWeight,
      validationMessage: isValid
        ? 'Valid configuration. Total weight = 100%.'
        : 'The component weights (Accuracy, Speed, Consistency) must total exactly 100%.',
      inputs: {
        accuracy: dto.accuracy,
        speedScore: dto.speedScore,
        consistency: dto.consistency,
      },
      weights: {
        accuracyWeight: accW,
        speedWeight: spdW,
        consistencyWeight: cnsW,
      },
      contributions: {
        accuracyContrib,
        speedContrib,
        consistencyContrib,
      },
      finalFluencyIndex,
    };
  }
}
