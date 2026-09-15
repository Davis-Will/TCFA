import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class GradingScaleItemDto {
  @IsString()
  grade: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  minScore: number;

  @IsOptional()
  @IsString()
  remark?: string;
}

export class CreateFluencyConfigDto {
  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  scope?: 'GLOBAL' | 'SCHOOL';

  @IsOptional()
  @IsString()
  schoolId?: string;

  @IsOptional()
  @IsString()
  sessionId?: string;

  @IsOptional()
  @IsString()
  termId?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  accuracyWeight: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  speedWeight: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  completionWeight?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  consistencyWeight: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GradingScaleItemDto)
  gradingScale?: GradingScaleItemDto[];
}

export class SimulateFluencyDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  accuracyWeight: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  speedWeight: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  completionWeight?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  consistencyWeight: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  accuracy: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  speedScore: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  completionRate?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  consistency: number;
}
