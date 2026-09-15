import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  AnswerKey,
  DifficultyLevel,
  ExamStatus,
  ScoringStrategyType,
} from '../../../generated/prisma/enums';

export class CreateDevExamDto {
  @ApiProperty({
    description: 'Exam title',
    example: 'Term 1 Mid-Term Mathematics Assessment',
  })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({
    description: 'Subject ID',
    example: 'sub_math101',
  })
  @IsString()
  @IsNotEmpty()
  subjectId: string;

  @ApiProperty({
    description: 'Class ID',
    example: 'class_jss1',
  })
  @IsString()
  @IsNotEmpty()
  classId: string;

  @ApiProperty({
    description: 'Academic Term ID',
    example: 'term_first2026',
  })
  @IsString()
  @IsNotEmpty()
  termId: string;

  @ApiPropertyOptional({
    description: 'Academic Session ID (auto-resolved from Term if omitted)',
    example: 'session_2026_2027',
  })
  @IsString()
  @IsOptional()
  sessionId?: string;

  @ApiPropertyOptional({
    description: 'Class Arm ID (optional, omit for all arms in class)',
    example: 'arm_jss1a',
  })
  @IsString()
  @IsOptional()
  armId?: string;

  @ApiPropertyOptional({
    description: 'Overall exam duration in seconds',
    example: 1800,
    default: 1800,
  })
  @IsInt()
  @IsPositive()
  @IsOptional()
  durationSeconds?: number;

  @ApiPropertyOptional({
    description:
      'Strict per-question countdown timer in seconds (enforces zero-tolerance speed scoring)',
    example: 60,
  })
  @IsInt()
  @IsPositive()
  @IsOptional()
  perQuestionTimeSeconds?: number;

  @ApiPropertyOptional({
    description: 'Scoring strategy to apply',
    enum: ScoringStrategyType,
    example: ScoringStrategyType.TCFA_STANDARD,
    default: ScoringStrategyType.TCFA_STANDARD,
  })
  @IsEnum(ScoringStrategyType)
  @IsOptional()
  scoringStrategy?: ScoringStrategyType;

  @ApiPropertyOptional({
    description: 'Minimum percentage score required to pass (0-100)',
    example: 50,
  })
  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  passMark?: number;

  @ApiPropertyOptional({
    description: 'Optional description or instructions for the assessment',
    example: 'Complete all questions within the allocated time.',
  })
  @IsString()
  @IsOptional()
  description?: string;
}

export class DevBulkQuestionItemDto {
  @ApiProperty({
    description: 'The question stem / text',
    example: 'Solve for x: 3x + 9 = 24',
  })
  @IsString()
  @IsNotEmpty()
  questionText: string;

  @ApiProperty({ description: 'Option A content', example: '3' })
  @IsString()
  @IsNotEmpty()
  optionA: string;

  @ApiProperty({ description: 'Option B content', example: '5' })
  @IsString()
  @IsNotEmpty()
  optionB: string;

  @ApiProperty({ description: 'Option C content', example: '7' })
  @IsString()
  @IsNotEmpty()
  optionC: string;

  @ApiProperty({ description: 'Option D content', example: '9' })
  @IsString()
  @IsNotEmpty()
  optionD: string;

  @ApiProperty({
    description: 'Correct option key',
    enum: AnswerKey,
    example: AnswerKey.B,
  })
  @IsEnum(AnswerKey)
  correctAnswer: AnswerKey;

  @ApiPropertyOptional({
    description: 'Knowledge marks awarded for this question',
    example: 2,
    default: 1,
  })
  @IsNumber()
  @Min(0.1)
  @IsOptional()
  marks?: number;

  @ApiPropertyOptional({
    description: 'Individual per-question timer override in seconds',
    example: 45,
  })
  @IsInt()
  @IsPositive()
  @IsOptional()
  timeLimitSeconds?: number;

  @ApiPropertyOptional({
    description: 'Explanation shown in post-exam review',
    example: 'Subtract 9 from 24 to get 15, then divide 15 by 3 to get 5.',
  })
  @IsString()
  @IsOptional()
  explanation?: string;

  @ApiPropertyOptional({
    description: 'Cognitive difficulty level',
    enum: DifficultyLevel,
    example: DifficultyLevel.MEDIUM,
    default: DifficultyLevel.MEDIUM,
  })
  @IsEnum(DifficultyLevel)
  @IsOptional()
  difficultyLevel?: DifficultyLevel;
}

export class DevBulkQuestionsDto {
  @ApiProperty({
    description: 'Array of questions to bulk ingest into the exam',
    type: [DevBulkQuestionItemDto],
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DevBulkQuestionItemDto)
  questions: DevBulkQuestionItemDto[];
}

export class QueryDevExamsDto {
  @ApiPropertyOptional({ description: 'Filter by Subject ID' })
  @IsString()
  @IsOptional()
  subjectId?: string;

  @ApiPropertyOptional({ description: 'Filter by Class ID' })
  @IsString()
  @IsOptional()
  classId?: string;

  @ApiPropertyOptional({ description: 'Filter by Academic Term ID' })
  @IsString()
  @IsOptional()
  termId?: string;

  @ApiPropertyOptional({
    description: 'Filter by Exam Status',
    enum: ExamStatus,
  })
  @IsEnum(ExamStatus)
  @IsOptional()
  status?: ExamStatus;
}
