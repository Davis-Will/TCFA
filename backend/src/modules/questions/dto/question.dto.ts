import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  AnswerKey,
  DifficultyLevel,
  QuestionType,
} from '../../../generated/prisma/enums';

export class CreateQuestionDto {
  @IsOptional()
  @IsEnum(QuestionType)
  questionType?: QuestionType;

  @IsString()
  @MaxLength(2000)
  questionText: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  optionA?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  optionB?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  optionC?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  optionD?: string;

  @IsOptional()
  @IsEnum(AnswerKey)
  correctAnswer?: AnswerKey;

  @IsOptional()
  @IsString()
  expectedAnswer?: string;

  @IsOptional()
  rubric?: any;

  @IsOptional()
  @IsString()
  markingGuidance?: string;

  @IsOptional()
  @IsEnum(DifficultyLevel)
  difficultyLevel?: DifficultyLevel;

  @IsOptional()
  @IsNumber()
  @Min(0)
  marks?: number;

  @IsOptional()
  @IsInt()
  @Min(3)
  timeLimitSeconds?: number;

  @IsOptional()
  @IsString()
  explanation?: string;
}

export class UpdateQuestionDto {
  @IsOptional()
  @IsEnum(QuestionType)
  questionType?: QuestionType;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  questionText?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  optionA?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  optionB?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  optionC?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  optionD?: string;

  @IsOptional()
  @IsEnum(AnswerKey)
  correctAnswer?: AnswerKey;

  @IsOptional()
  @IsString()
  expectedAnswer?: string;

  @IsOptional()
  rubric?: any;

  @IsOptional()
  @IsString()
  markingGuidance?: string;

  @IsOptional()
  @IsEnum(DifficultyLevel)
  difficultyLevel?: DifficultyLevel;

  @IsOptional()
  @IsNumber()
  @Min(0)
  marks?: number;

  @IsOptional()
  @IsInt()
  @Min(3)
  timeLimitSeconds?: number;

  @IsOptional()
  @IsString()
  explanation?: string;
}

export class BulkCreateQuestionsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateQuestionDto)
  questions: CreateQuestionDto[];
}

export class ImportQuestionsDto {
  @IsString()
  sourceExamId: string;

  @IsString()
  targetExamId: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  questionIds?: string[];
}

export class ReorderQuestionsDto {
  @IsArray()
  @IsString({ each: true })
  questionIds: string[];
}

export class QueryQuestionsDto {
  @IsOptional()
  @IsString()
  examId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  schoolId?: string;

  @IsOptional()
  @Type(() => Number)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  limit?: number;
}
