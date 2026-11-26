import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { MaterialType } from '../../../generated/prisma/enums';

export class CreateMaterialDto {
  @IsOptional()
  @IsString()
  schoolId?: string;

  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  folder?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsEnum(MaterialType)
  materialType!: MaterialType;

  @IsString()
  sessionId!: string;

  @IsString()
  termId!: string;

  @IsString()
  classId!: string;

  @IsOptional()
  @IsString()
  armId?: string;

  @IsString()
  subjectId!: string;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  // Initial version file metadata
  @IsString()
  fileName!: string;

  @IsString()
  originalName!: string;

  @IsString()
  mimeType!: string;

  @IsNumber()
  @Min(0)
  fileSize!: number;

  @IsString()
  storagePath!: string;

  @IsOptional()
  @IsString()
  previewPath?: string;

  @IsOptional()
  @IsString()
  changeSummary?: string;
}

export class UploadVersionDto {
  @IsOptional()
  @IsString()
  schoolId?: string;

  @IsOptional()
  @IsString()
  folder?: string;

  @IsString()
  fileName!: string;

  @IsString()
  originalName!: string;

  @IsString()
  mimeType!: string;

  @IsNumber()
  @Min(0)
  fileSize!: number;

  @IsString()
  storagePath!: string;

  @IsOptional()
  @IsString()
  previewPath?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsString()
  changeSummary?: string;
}

export class UpdateMaterialDto {
  @IsOptional()
  @IsString()
  schoolId?: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  folder?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsEnum(MaterialType)
  materialType?: MaterialType;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @IsString()
  armId?: string;
}

export class QueryMaterialsDto {
  @IsOptional()
  @IsString()
  schoolId?: string;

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
  folder?: string;

  @IsOptional()
  @IsString()
  sessionId?: string;

  @IsOptional()
  @IsString()
  termId?: string;

  @IsOptional()
  @IsEnum(MaterialType)
  materialType?: MaterialType;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  limit?: number;
}

export class LogAccessDto {
  @IsString()
  action!: 'PREVIEW' | 'DOWNLOAD';
}
