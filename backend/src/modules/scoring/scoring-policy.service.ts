import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  GlobalPolicyMode,
  RoleCode,
  ScoringStrategyType,
  StrategyVisibility,
} from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

export interface ScoringPolicyData {
  globalMode: GlobalPolicyMode;
  enforcedStrategy: ScoringStrategyType | null;
  manualVisibility: StrategyVisibility;
  tcfaVisibility: StrategyVisibility;
  dynamicVisibility: StrategyVisibility;
  tcfaNumberOfBands: number;
  tcfaBonusSequence: number[];
  tcfaKnowledgePct: number;
  tcfaSpeedPct: number;
  dynamicKnowledgePct: number;
  dynamicSpeedPct: number;
}

const DEFAULT_POLICY: ScoringPolicyData = {
  globalMode: GlobalPolicyMode.ALLOW_TEACHER_CHOICE,
  enforcedStrategy: null,
  manualVisibility: StrategyVisibility.TEACHER_CONFIGURABLE,
  tcfaVisibility: StrategyVisibility.TEACHER_CONFIGURABLE,
  dynamicVisibility: StrategyVisibility.TEACHER_CONFIGURABLE,
  tcfaNumberOfBands: 5,
  tcfaBonusSequence: [5, 4, 3, 2, 1],
  tcfaKnowledgePct: 50,
  tcfaSpeedPct: 50,
  dynamicKnowledgePct: 50,
  dynamicSpeedPct: 50,
};

@Injectable()
export class ScoringPolicyService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Retrieve the effective scoring policy for a school.
   * School-specific policy overrides global policy.
   * Falls back to defaults if no policy record exists.
   */
  async getEffectivePolicy(
    schoolId?: string | null,
  ): Promise<ScoringPolicyData> {
    const conditions: Array<Record<string, unknown>> = [{ schoolId: null }];
    if (schoolId) conditions.unshift({ schoolId });

    const policy = await this.prisma.scoringPolicy.findFirst({
      where: { OR: conditions },
      orderBy: { schoolId: 'desc' }, // school-specific first
    });

    if (!policy) return { ...DEFAULT_POLICY };

    return {
      globalMode: policy.globalMode,
      enforcedStrategy: policy.enforcedStrategy,
      manualVisibility: policy.manualVisibility,
      tcfaVisibility: policy.tcfaVisibility,
      dynamicVisibility: policy.dynamicVisibility,
      tcfaNumberOfBands: policy.tcfaNumberOfBands,
      tcfaBonusSequence: (policy.tcfaBonusSequence as number[]) ?? [
        5, 4, 3, 2, 1,
      ],
      tcfaKnowledgePct: policy.tcfaKnowledgePct,
      tcfaSpeedPct: policy.tcfaSpeedPct,
      dynamicKnowledgePct: policy.dynamicKnowledgePct,
      dynamicSpeedPct: policy.dynamicSpeedPct,
    };
  }

  /**
   * Returns visibility for a given strategy.
   */
  getStrategyVisibility(
    policy: ScoringPolicyData,
    strategy: ScoringStrategyType,
  ): StrategyVisibility {
    switch (strategy) {
      case ScoringStrategyType.MANUAL_LEGACY:
        return policy.manualVisibility;
      case ScoringStrategyType.TCFA_STANDARD:
        return policy.tcfaVisibility;
      case ScoringStrategyType.DYNAMIC_PERCENTAGE:
        return policy.dynamicVisibility;
    }
  }

  /**
   * Validates that a teacher is allowed to use the requested strategy.
   * Throws ForbiddenException if not permitted.
   * Returns the resolved (possibly overridden) strategy.
   */
  resolveAndValidateStrategy(
    requestedStrategy: ScoringStrategyType | null | undefined,
    policy: ScoringPolicyData,
    actor: AuthenticatedUser,
  ): ScoringStrategyType {
    const isTeacher = actor.roleCode === RoleCode.TEACHER;

    // If globally enforced, override teacher choice silently
    if (
      policy.globalMode === GlobalPolicyMode.ENFORCE_ONE_STRATEGY &&
      policy.enforcedStrategy
    ) {
      return policy.enforcedStrategy;
    }

    // No strategy requested → use MANUAL_LEGACY (backward compat)
    const strategy = requestedStrategy ?? ScoringStrategyType.MANUAL_LEGACY;

    if (isTeacher) {
      const visibility = this.getStrategyVisibility(policy, strategy);
      if (visibility === StrategyVisibility.HIDDEN) {
        throw new ForbiddenException(
          `Scoring strategy '${strategy}' is not available.`,
        );
      }
    }

    return strategy;
  }

  /**
   * Validate strategy configuration parameters.
   */
  validateStrategyConfig(
    strategy: ScoringStrategyType,
    params: {
      knowledgePct?: number;
      speedPct?: number;
      numberOfBands?: number;
      bonusSequence?: number[];
    },
  ): void {
    if (
      strategy === ScoringStrategyType.TCFA_STANDARD ||
      strategy === ScoringStrategyType.DYNAMIC_PERCENTAGE
    ) {
      const k = params.knowledgePct;
      const s = params.speedPct;
      if (k !== undefined && s !== undefined) {
        if (k < 0 || k > 100 || s < 0 || s > 100) {
          throw new BadRequestException(
            'Percentages must be between 0 and 100.',
          );
        }
        if (Math.abs(k + s - 100) > 0.001) {
          throw new BadRequestException(
            'Knowledge percentage + Speed percentage must equal 100%.',
          );
        }
      }
    }

    if (strategy === ScoringStrategyType.TCFA_STANDARD) {
      const bands = params.numberOfBands;
      const seq = params.bonusSequence;
      if (bands !== undefined && bands < 1) {
        throw new BadRequestException('numberOfBands must be >= 1.');
      }
      if (bands !== undefined && seq !== undefined && seq.length !== bands) {
        throw new BadRequestException(
          `bonusSequence length (${seq.length}) must equal numberOfBands (${bands}).`,
        );
      }
    }
  }

  /**
   * Admin: upsert scoring policy for a school (or global).
   */
  async upsertPolicy(
    data: Partial<ScoringPolicyData> & { schoolId?: string | null },
    actor: AuthenticatedUser,
  ) {
    const schoolId =
      actor.roleCode === RoleCode.SUPER_ADMIN
        ? (data.schoolId ?? null)
        : (actor.schoolId ?? null);

    // Validate percentages if provided
    if (
      data.tcfaKnowledgePct !== undefined &&
      data.tcfaSpeedPct !== undefined
    ) {
      if (Math.abs(data.tcfaKnowledgePct + data.tcfaSpeedPct - 100) > 0.001) {
        throw new BadRequestException(
          'TCFA knowledge + speed percentage must equal 100%.',
        );
      }
    }
    if (
      data.dynamicKnowledgePct !== undefined &&
      data.dynamicSpeedPct !== undefined
    ) {
      if (
        Math.abs(data.dynamicKnowledgePct + data.dynamicSpeedPct - 100) > 0.001
      ) {
        throw new BadRequestException(
          'Dynamic knowledge + speed percentage must equal 100%.',
        );
      }
    }
    if (
      data.tcfaNumberOfBands !== undefined &&
      data.tcfaBonusSequence !== undefined
    ) {
      if (data.tcfaBonusSequence.length !== data.tcfaNumberOfBands) {
        throw new BadRequestException(
          `bonusSequence length must equal numberOfBands (${data.tcfaNumberOfBands}).`,
        );
      }
    }

    const existing = await this.prisma.scoringPolicy.findFirst({
      where: { schoolId: schoolId ?? null },
    });

    if (existing) {
      return this.prisma.scoringPolicy.update({
        where: { id: existing.id },
        data: {
          ...(data.globalMode !== undefined && { globalMode: data.globalMode }),
          ...(data.enforcedStrategy !== undefined && {
            enforcedStrategy: data.enforcedStrategy,
          }),
          ...(data.manualVisibility !== undefined && {
            manualVisibility: data.manualVisibility,
          }),
          ...(data.tcfaVisibility !== undefined && {
            tcfaVisibility: data.tcfaVisibility,
          }),
          ...(data.dynamicVisibility !== undefined && {
            dynamicVisibility: data.dynamicVisibility,
          }),
          ...(data.tcfaNumberOfBands !== undefined && {
            tcfaNumberOfBands: data.tcfaNumberOfBands,
          }),
          ...(data.tcfaBonusSequence !== undefined && {
            tcfaBonusSequence: data.tcfaBonusSequence,
          }),
          ...(data.tcfaKnowledgePct !== undefined && {
            tcfaKnowledgePct: data.tcfaKnowledgePct,
          }),
          ...(data.tcfaSpeedPct !== undefined && {
            tcfaSpeedPct: data.tcfaSpeedPct,
          }),
          ...(data.dynamicKnowledgePct !== undefined && {
            dynamicKnowledgePct: data.dynamicKnowledgePct,
          }),
          ...(data.dynamicSpeedPct !== undefined && {
            dynamicSpeedPct: data.dynamicSpeedPct,
          }),
          updatedById: actor.id,
        },
      });
    }

    return this.prisma.scoringPolicy.create({
      data: {
        schoolId,
        globalMode: data.globalMode ?? GlobalPolicyMode.ALLOW_TEACHER_CHOICE,
        enforcedStrategy: data.enforcedStrategy ?? null,
        manualVisibility:
          data.manualVisibility ?? StrategyVisibility.TEACHER_CONFIGURABLE,
        tcfaVisibility:
          data.tcfaVisibility ?? StrategyVisibility.TEACHER_CONFIGURABLE,
        dynamicVisibility:
          data.dynamicVisibility ?? StrategyVisibility.TEACHER_CONFIGURABLE,
        tcfaNumberOfBands: data.tcfaNumberOfBands ?? 5,
        tcfaBonusSequence: data.tcfaBonusSequence ?? [5, 4, 3, 2, 1],
        tcfaKnowledgePct: data.tcfaKnowledgePct ?? 50,
        tcfaSpeedPct: data.tcfaSpeedPct ?? 50,
        dynamicKnowledgePct: data.dynamicKnowledgePct ?? 50,
        dynamicSpeedPct: data.dynamicSpeedPct ?? 50,
        updatedById: actor.id,
      },
    });
  }

  async getPolicyForAdmin(schoolId?: string | null) {
    return this.prisma.scoringPolicy.findFirst({
      where: { schoolId: schoolId ?? null },
    });
  }
}
