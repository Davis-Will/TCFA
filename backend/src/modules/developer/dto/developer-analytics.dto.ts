import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class QueryQuadrantDistributionDto {
  @ApiPropertyOptional({ description: 'Filter by Class ID' })
  @IsString()
  @IsOptional()
  classId?: string;

  @ApiPropertyOptional({ description: 'Filter by Academic Term ID' })
  @IsString()
  @IsOptional()
  termId?: string;

  @ApiPropertyOptional({ description: 'Filter by Academic Session ID' })
  @IsString()
  @IsOptional()
  sessionId?: string;
}

export class QueryTopicWeaknessesDto {
  @ApiPropertyOptional({ description: 'Filter by Class ID' })
  @IsString()
  @IsOptional()
  classId?: string;

  @ApiPropertyOptional({ description: 'Filter by Academic Term ID' })
  @IsString()
  @IsOptional()
  termId?: string;

  @ApiPropertyOptional({
    description: 'Maximum number of weak topics to return',
    example: 10,
    default: 10,
  })
  @IsInt()
  @IsPositive()
  @Min(1)
  @Max(50)
  @IsOptional()
  limit?: number;
}

export class QuerySpeedVsAccuracyTrendDto {
  @ApiPropertyOptional({ description: 'Filter by Class ID' })
  @IsString()
  @IsOptional()
  classId?: string;

  @ApiPropertyOptional({ description: 'Filter by Academic Session ID' })
  @IsString()
  @IsOptional()
  sessionId?: string;
}
