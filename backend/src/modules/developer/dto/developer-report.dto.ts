import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class QueryBroadsheetDto {
  @ApiProperty({ description: 'Class ID', example: 'class_jss1' })
  @IsString()
  @IsNotEmpty()
  classId: string;

  @ApiProperty({ description: 'Academic Term ID', example: 'term_first2026' })
  @IsString()
  @IsNotEmpty()
  termId: string;

  @ApiPropertyOptional({
    description: 'Academic Session ID',
    example: 'session_2026_2027',
  })
  @IsString()
  @IsOptional()
  sessionId?: string;
}

export class QueryStudentReportCardDto {
  @ApiProperty({ description: 'Academic Term ID', example: 'term_first2026' })
  @IsString()
  @IsNotEmpty()
  termId: string;

  @ApiPropertyOptional({
    description: 'Academic Session ID',
    example: 'session_2026_2027',
  })
  @IsString()
  @IsOptional()
  sessionId?: string;
}
