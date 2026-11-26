import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDate,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  AssessmentScoringMode,
  AssessmentType,
  ExamStatus,
  ScoringStrategyType,
} from '../../../generated/prisma/enums';

export class SpeedBonusTierDto {
  @IsOptional()
  @IsNumber()
  secondsThreshold?: number;

  @IsOptional()
  @IsNumber()
  bonusMarks?: number;

  @IsOptional()
  @IsNumber()
  maxSeconds?: number;

  @IsOptional()
  @IsNumber()
  bonus?: number;
}

export class CreateExamDto {
  @IsOptional()
  @IsString()
  schoolId?: string;

  @IsString()
  subjectId: string;

  @IsString()
  classId: string;

  @IsOptional()
  @IsString()
  armId?: string;

  @IsOptional()
  @IsString()
  sessionId?: string;

  @IsOptional()
  @IsString()
  termId?: string;

  @IsString()
  @MaxLength(200)
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsOptional()
  @IsEnum(AssessmentType)
  assessmentType?: AssessmentType;

  @IsOptional()
  @IsEnum(AssessmentScoringMode)
  scoringMode?: AssessmentScoringMode;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  assessmentWeight?: number;

  @IsOptional()
  @IsBoolean()
  allowLateSubmission?: boolean;

  @IsOptional()
  @IsBoolean()
  isLocked?: boolean;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  examDate?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  startTime?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  endTime?: Date;

  @IsOptional()
  @IsInt()
  @Min(30)
  durationSeconds?: number;

  @IsOptional()
  @IsInt()
  @Min(5)
  perQuestionTimeSeconds?: number;

  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @IsOptional()
  @IsBoolean()
  shuffleOptions?: boolean;

  @IsOptional()
  @IsNumber()
  passMark?: number;

  @IsOptional()
  @IsNumber()
  correctScore?: number;

  @IsOptional()
  @IsNumber()
  wrongDeduction?: number;

  @IsOptional()
  @IsNumber()
  timeoutScore?: number;

  @IsOptional()
  @IsBoolean()
  showResultImmediately?: boolean;

  @IsOptional()
  @IsString()
  accessPassword?: string;

  @IsOptional()
  @IsBoolean()
  speedBonusEnabled?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SpeedBonusTierDto)
  speedBonusTiers?: SpeedBonusTierDto[];

  // ── Scoring Strategy ──────────────────────────────────────────────────────
  @IsOptional()
  @IsEnum(ScoringStrategyType)
  scoringStrategy?: ScoringStrategyType;

  // TCFA Standard parameters (teacher-configurable when policy allows)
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
  @IsInt()
  @Min(1)
  tcfaNumberOfBands?: number;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  tcfaBonusSequence?: number[];

  // Dynamic Percentage parameters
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

export class UpdateExamDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsOptional()
  @IsEnum(AssessmentType)
  assessmentType?: AssessmentType;

  @IsOptional()
  @IsEnum(AssessmentScoringMode)
  scoringMode?: AssessmentScoringMode;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  assessmentWeight?: number;

  @IsOptional()
  @IsBoolean()
  allowLateSubmission?: boolean;

  @IsOptional()
  @IsBoolean()
  isLocked?: boolean;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  examDate?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  startTime?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  endTime?: Date;

  @IsOptional()
  @IsInt()
  @Min(30)
  durationSeconds?: number;

  @IsOptional()
  @IsInt()
  @Min(5)
  perQuestionTimeSeconds?: number;

  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @IsOptional()
  @IsBoolean()
  shuffleOptions?: boolean;

  @IsOptional()
  @IsNumber()
  passMark?: number;

  @IsOptional()
  @IsNumber()
  correctScore?: number;

  @IsOptional()
  @IsNumber()
  wrongDeduction?: number;

  @IsOptional()
  @IsNumber()
  timeoutScore?: number;

  @IsOptional()
  @IsBoolean()
  showResultImmediately?: boolean;

  @IsOptional()
  @IsString()
  accessPassword?: string;

  @IsOptional()
  @IsBoolean()
  speedBonusEnabled?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SpeedBonusTierDto)
  speedBonusTiers?: SpeedBonusTierDto[];

  @IsOptional()
  @IsString()
  sessionId?: string;

  @IsOptional()
  @IsString()
  termId?: string;

  @IsOptional()
  @IsEnum(ExamStatus)
  status?: ExamStatus;

  // ── Scoring Strategy ──────────────────────────────────────────────────────
  @IsOptional()
  @IsEnum(ScoringStrategyType)
  scoringStrategy?: ScoringStrategyType;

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
  @IsInt()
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
  dynamicKnowledgePct?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  dynamicSpeedPct?: number;
}

export class QueryExamsDto {
  @IsOptional()
  @IsString()
  schoolId?: string;

  @IsOptional()
  @IsString()
  sessionId?: string;

  @IsOptional()
  @IsString()
  classId?: string;

  @IsOptional()
  @IsString()
  subjectId?: string;

  @IsOptional()
  @IsString()
  termId?: string;

  @IsOptional()
  @IsEnum(ExamStatus)
  status?: ExamStatus;

  @IsOptional()
  @IsEnum(AssessmentType)
  assessmentType?: AssessmentType;

  @IsOptional()
  @IsEnum(AssessmentScoringMode)
  scoringMode?: AssessmentScoringMode;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  limit?: number;
}

export class CopyExamDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  copyQuestions?: 'none' | 'selected' | 'all';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  questionIds?: string[];
}

export class RecalculateExamDto {
  @IsOptional()
  @IsNumber()
  passMark?: number;

  @IsOptional()
  @IsNumber()
  totalScore?: number;

  @IsString()
  reason!: string;
}
