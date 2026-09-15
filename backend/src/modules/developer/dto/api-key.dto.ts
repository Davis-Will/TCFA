import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  Min,
} from 'class-validator';

export class CreateApiKeyDto {
  @ApiProperty({
    description: 'Human-readable name or label for this API key',
    example: 'LMS Sync Integration Key',
  })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({
    description: 'Scoped permissions granted to this API key',
    example: [
      'read:students',
      'read:telemetry',
      'read:exams',
      'write:exams',
      'read:results',
      'read:analytics',
    ],
    type: [String],
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  scopes?: string[];

  @ApiPropertyOptional({
    description:
      'Number of days until this API key expires (null for no expiration)',
    example: 90,
  })
  @IsInt()
  @IsPositive()
  @IsOptional()
  expiresInDays?: number;

  @ApiPropertyOptional({
    description: 'Rate limit (requests per minute)',
    example: 100,
    default: 100,
  })
  @IsInt()
  @Min(10)
  @IsOptional()
  rateLimit?: number;

  @ApiPropertyOptional({
    description:
      'School ID (for Super Admin issuing keys to a specific school)',
    example: 'cm123456789',
  })
  @IsString()
  @IsOptional()
  schoolId?: string;
}
