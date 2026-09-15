import { IsOptional, IsString } from 'class-validator';

export class ClassPerformanceReportQueryDto {
  @IsOptional()
  @IsString()
  schoolId?: string;

  @IsOptional()
  @IsString()
  sessionId?: string;

  @IsOptional()
  @IsString()
  termId?: string;

  @IsOptional()
  @IsString()
  classId?: string;

  @IsOptional()
  @IsString()
  armId?: string;

  @IsOptional()
  @IsString()
  subjectId?: string;

  @IsOptional()
  @IsString()
  examId?: string;

  @IsOptional()
  @IsString()
  studentId?: string;

  @IsOptional()
  @IsString()
  rankingMethod?:
    | 'OVERALL_BEST'
    | 'COGNITIVE_FLUENCY'
    | 'HIGHEST_SCORE'
    | 'ACADEMIC_SCORE'
    | 'HIGHEST_ACCURACY'
    | 'HIGHEST_SPEED'
    | 'FASTEST_RESPONSE'
    | 'BEST_SPEED_ACCURACY'
    | 'HIGHEST_FLUENCY'
    | 'LOWEST_PERFORMANCE'
    | 'ALPHABETICAL';
}
