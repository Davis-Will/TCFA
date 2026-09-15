import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { AnswerKey } from '../../../generated/prisma/enums';

export class StartAttemptDto {
  @IsOptional()
  @IsString()
  password?: string;
}

export class AnswerDto {
  @IsOptional()
  @IsEnum(AnswerKey)
  selectedAnswer?: AnswerKey | null;

  @IsOptional()
  @IsBoolean()
  timedOut?: boolean;
}
