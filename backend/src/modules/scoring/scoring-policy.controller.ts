import { Body, Controller, Get, Put, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  GlobalPolicyMode,
  RoleCode,
  ScoringStrategyType,
  StrategyVisibility,
} from '../../generated/prisma/enums';
import { ScoringPolicyService } from './scoring-policy.service';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import {
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class UpdateScoringPolicyDto {
  @IsOptional()
  @IsString()
  schoolId?: string;

  @IsOptional()
  @IsEnum(GlobalPolicyMode)
  globalMode?: GlobalPolicyMode;

  @IsOptional()
  @IsEnum(ScoringStrategyType)
  enforcedStrategy?: ScoringStrategyType;

  @IsOptional()
  @IsEnum(StrategyVisibility)
  manualVisibility?: StrategyVisibility;

  @IsOptional()
  @IsEnum(StrategyVisibility)
  tcfaVisibility?: StrategyVisibility;

  @IsOptional()
  @IsEnum(StrategyVisibility)
  dynamicVisibility?: StrategyVisibility;

  @IsOptional()
  @IsNumber()
  @Min(1)
  tcfaNumberOfBands?: number;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  tcfaBonusSequence?: number[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  tcfaKnowledgePct?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  tcfaSpeedPct?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  dynamicKnowledgePct?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  dynamicSpeedPct?: number;
}

@Controller('scoring/policy')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ScoringPolicyController {
  constructor(private readonly policyService: ScoringPolicyService) {}

  /**
   * GET /api/v1/scoring/policy
   * Returns effective policy. Used by teacher UI to know what to show.
   */
  @Get()
  async getPolicy(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('schoolId') schoolId?: string,
  ) {
    let effectiveSchoolId: string | null = null;
    if (actor.roleCode === RoleCode.SUPER_ADMIN) {
      if (
        schoolId &&
        schoolId !== 'global' &&
        schoolId !== 'null' &&
        schoolId !== 'undefined'
      ) {
        effectiveSchoolId = schoolId;
      } else {
        effectiveSchoolId = null;
      }
    } else {
      effectiveSchoolId = actor.schoolId ?? null;
    }
    return this.policyService.getEffectivePolicy(effectiveSchoolId);
  }

  /**
   * PUT /api/v1/scoring/policy
   * Admin-only: update scoring policy.
   */
  @Put()
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  async updatePolicy(
    @Body() dto: UpdateScoringPolicyDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    if (actor.roleCode !== RoleCode.SUPER_ADMIN) {
      dto.schoolId = actor.schoolId ?? undefined;
    } else if (
      dto.schoolId === 'global' ||
      dto.schoolId === 'null' ||
      dto.schoolId === ''
    ) {
      dto.schoolId = undefined;
    }
    return this.policyService.upsertPolicy(dto, actor);
  }
}
