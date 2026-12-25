import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SchoolStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateSchoolStatusDto {
  @ApiProperty({ enum: SchoolStatus })
  @IsEnum(SchoolStatus)
  status!: SchoolStatus;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  platformRemarks?: string;
}
