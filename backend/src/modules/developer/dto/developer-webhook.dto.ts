import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
} from 'class-validator';

export class CreateWebhookDto {
  @ApiProperty({
    description: 'Target endpoint URL to receive webhook POST payloads',
    example: 'https://api.external-lms.com/webhooks/tcfa',
  })
  @IsUrl({ require_tld: false })
  @IsNotEmpty()
  url: string;

  @ApiProperty({
    description: 'List of events to subscribe to',
    example: [
      'exam.attempt.completed',
      'student.at_risk_detected',
      'term.reports.published',
    ],
    type: [String],
  })
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty()
  events: string[];

  @ApiPropertyOptional({
    description:
      'Optional custom shared secret for HMAC-SHA256 signature verification. A cryptographic secret will be auto-generated if omitted.',
    example: 'whsec_9a8b7c6d5e4f3a2b1c0d',
  })
  @IsString()
  @IsOptional()
  secret?: string;

  @ApiPropertyOptional({
    description: 'Optional description or notes for this webhook endpoint',
    example: 'Production LMS sync hook',
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({
    description:
      'School ID (for Super Admin registering for a specific school)',
    example: 'cm123456789',
  })
  @IsString()
  @IsOptional()
  schoolId?: string;
}

export class TestWebhookDto {
  @ApiPropertyOptional({
    description: 'Event type to simulate',
    example: 'exam.attempt.completed',
    default: 'exam.attempt.completed',
  })
  @IsString()
  @IsOptional()
  event?: string;
}
