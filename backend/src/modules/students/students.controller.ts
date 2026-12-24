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
import { StudentStatus, UserRole } from '@prisma/client';
import { IsEnum } from 'class-validator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/types/auth.types';
import { StudentsService } from './students.service';

class UpdateStudentStatusDto {
  @IsEnum(StudentStatus)
  status!: StudentStatus;
}

@ApiTags('Students')
@ApiBearerAuth()
@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  private assertSchoolAdmin(user: AuthenticatedUser): void {
    if (user.role !== UserRole.SCHOOL_ADMIN) {
      throw new ForbiddenException('Only School Admin can manage students');
    }
  }

  @Get()
  @ApiOperation({ summary: 'List student registrations for the logged-in School Admin' })
  @ApiQuery({ name: 'status', enum: StudentStatus, required: false })
  async listStudents(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: StudentStatus,
  ) {
    this.assertSchoolAdmin(user);
    return this.studentsService.listForSchoolAdmin(user.id, status);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Approve or reject a student registration' })
  async updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStudentStatusDto,
  ) {
    this.assertSchoolAdmin(user);
    return this.studentsService.updateStudentStatus(user.id, id, dto.status);
  }
}
