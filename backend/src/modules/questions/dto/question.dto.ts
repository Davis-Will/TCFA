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
import { AnswerKey, DifficultyLevel } from '../../../generated/prisma/enums';

export class CreateQuestionDto {
  @IsString()
  @MaxLength(1000)
  questionText: string;

  @IsString()
  @MaxLength(500)
  optionA: string;

  @IsString()
  @MaxLength(500)
  optionB: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  optionC?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  optionD?: string;

  @IsEnum(AnswerKey)
  correctAnswer: AnswerKey;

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
  @IsString()
  @MaxLength(1000)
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
