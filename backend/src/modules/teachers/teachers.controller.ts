import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TeacherStatus, UserRole } from '@prisma/client';
import { IsEnum } from 'class-validator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/types/auth.types';
import { TeachersService } from './teachers.service';

class UpdateTeacherStatusDto {
  @IsEnum(TeacherStatus)
  status!: TeacherStatus;
}

@ApiTags('Teachers')
@ApiBearerAuth()
@Controller('teachers')
export class TeachersController {
  constructor(private readonly teachersService: TeachersService) {}

  private assertSchoolAdmin(user: AuthenticatedUser): void {
    if (user.role !== UserRole.SCHOOL_ADMIN) {
      throw new ForbiddenException('Only School Admin can manage teachers');
    }
  }

  @Get()
  @ApiOperation({ summary: 'List teacher registrations for the logged-in School Admin' })
  @ApiQuery({ name: 'status', enum: TeacherStatus, required: false })
  async listTeachers(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: TeacherStatus,
  ) {
    this.assertSchoolAdmin(user);
    return this.teachersService.listForSchoolAdmin(user.id, status);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Approve or reject a teacher registration' })
  async updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTeacherStatusDto,
  ) {
    this.assertSchoolAdmin(user);
    return this.teachersService.updateTeacherStatus(user.id, id, dto.status);
  }
}
