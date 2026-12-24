import { ApiProperty } from '@nestjs/swagger';
import { SchoolStatus } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class UpdateSchoolStatusDto {
  @ApiProperty({ enum: SchoolStatus, example: SchoolStatus.APPROVED })
  @IsEnum(SchoolStatus)
  status!: SchoolStatus;
}
