import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import {
  ReportIntelligenceMode,
  TcfaDetailLevel,
} from '../../../generated/prisma/enums';

export interface GradeBandItem {
  from: number;
  to: number;
  grade: string;
  remark: string;
}

export interface AssessmentColumnConfig {
  key: string;
  name: string;
  weight: number;
  assessmentType?: string;
}

export interface AutoCommentRule {
  averageFrom: number;
  averageTo: number;
  comment: string;
}

export interface RatingScaleItem {
  value: number;
  label: string;
}

export class UpdateGradingPolicyDto {
  @IsOptional()
  @IsString()
  schoolId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  caWeight?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  examWeight?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  passMark!: number;

  @IsArray()
  gradeBands!: GradeBandItem[];

  @IsOptional()
  @IsArray()
  assessmentColumns?: AssessmentColumnConfig[];
}

export class UpdateReportConfigDto {
  @IsOptional()
  @IsString()
  schoolId?: string;

  @IsEnum(ReportIntelligenceMode)
  intelligenceMode!: ReportIntelligenceMode;

  @IsEnum(TcfaDetailLevel)
  tcfaDetailLevel!: TcfaDetailLevel;

  @IsBoolean()
  showClassPosition!: boolean;

  @IsBoolean()
  showSubjectPosition!: boolean;

  @IsBoolean()
  showPassportPhoto!: boolean;

  @IsOptional()
  @IsArray()
  autoComments?: AutoCommentRule[];

  @IsOptional()
  @IsArray()
  behavioralTraits?: string[];

  @IsOptional()
  @IsArray()
  ratingScale?: RatingScaleItem[];
}

export class QueryReportCardDto {
  @IsString()
  studentId!: string;

  @IsString()
  sessionId!: string;

  @IsString()
  termId!: string;
}

export class SaveFormTeacherEvaluationDto {
  @IsString()
  studentId!: string;

  @IsString()
  sessionId!: string;

  @IsString()
  termId!: string;

  @IsOptional()
  @IsString()
  classId?: string;

  @IsOptional()
  attendance?: {
    timesOpen: number;
    timesPresent: number;
    timesAbsent: number;
  };

  @IsOptional()
  behavioralRatings?: Record<string, number>;

  @IsOptional()
  @IsString()
  formTeacherRemark?: string;

  @IsOptional()
  @IsString()
  formTeacherSignatureUrl?: string;

  @IsOptional()
  @IsString()
  principalSignatureUrl?: string;
}
