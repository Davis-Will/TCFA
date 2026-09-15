import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateTeacherAssignmentDto {
  @IsString()
  @IsNotEmpty()
  teacherId: string;

  @IsString()
  @IsNotEmpty()
  subjectId: string;

  @IsString()
  @IsNotEmpty()
  classId: string;

  @IsOptional()
  @IsString()
  armId?: string;

  @IsOptional()
  @IsString()
  sessionId?: string;
}

export class UpdateTeacherAssignmentDto {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  armId?: string;

  @IsOptional()
  @IsString()
  sessionId?: string;
}

export class QueryTeacherAssignmentsDto {
  @IsOptional()
  @IsString()
  schoolId?: string;

  @IsOptional()
  @IsString()
  teacherId?: string;

  @IsOptional()
  @IsString()
  classId?: string;

  @IsOptional()
  @IsString()
  subjectId?: string;
}
