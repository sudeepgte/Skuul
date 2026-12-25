import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { School, StudentStatus } from '@prisma/client';
import { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/types/auth.types';
import { CurrentSchool } from '../school-context/school-context.decorators';
import { SchoolAdminGuard } from '../school-context/school-admin.guard';
import {
  BulkApproveStudentsDto,
  BulkStudentInvitationDto,
  CreateStudentInvitationDto,
  ToggleStudentActivationDto,
  UpdateStudentAcademicDto,
  UpdateStudentStatusDto,
} from './dto/students.dto';
import { StudentsService } from './students.service';

@ApiTags('Students')
@ApiBearerAuth()
@UseGuards(SchoolAdminGuard)
@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Get()
  @ApiOperation({
    summary: 'List students for the authenticated School Admin with filters and pagination',
  })
  @ApiQuery({ name: 'status', enum: StudentStatus, required: false })
  async listStudents(
    @CurrentSchool() school: School,
    @Query('status') status?: StudentStatus,
    @Query('studentClass') studentClass?: string,
    @Query('section') section?: string,
    @Query('academicYear') academicYear?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.studentsService.listForSchool(school.id, {
      status,
      studentClass,
      section,
      academicYear,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('invitations')
  @ApiOperation({ summary: 'List student invitations for this school' })
  async listInvitations(@CurrentSchool() school: School) {
    return this.studentsService.listInvitations(school.id);
  }

  @Post('invitations')
  @ApiOperation({ summary: 'Send an individual student invitation' })
  async createInvitation(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateStudentInvitationDto,
  ) {
    return this.studentsService.createInvitation(school, user, dto);
  }

  @Post('invitations/bulk')
  @ApiOperation({ summary: 'Send bulk student invitations' })
  async bulkInvite(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BulkStudentInvitationDto,
  ) {
    return this.studentsService.bulkInvite(school, user, dto.invitations);
  }

  @Delete('invitations/:id')
  @ApiOperation({ summary: 'Revoke a student invitation' })
  async revokeInvitation(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.studentsService.revokeInvitation(school, user, id);
  }

  @Post('bulk-approve')
  @ApiOperation({ summary: 'Bulk approve pending student registrations' })
  async bulkApprove(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BulkApproveStudentsDto,
  ) {
    return this.studentsService.bulkApprove(school, user, dto.studentIds);
  }

  @Get('import/jobs')
  @ApiOperation({ summary: 'List student bulk import jobs' })
  async listImportJobs(@CurrentSchool() school: School) {
    return this.studentsService.listImportJobs(school.id);
  }

  @Get('references')
  @ApiOperation({ summary: 'List imported student reference records and matches' })
  async listReferences(@CurrentSchool() school: School) {
    return this.studentsService.listReferences(school.id);
  }

  @Post('import/preview')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload CSV/XLSX and preview student reference import' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  async previewImport(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.studentsService.previewImport(school, user, file);
  }

  @Post('import/:jobId/confirm')
  @ApiOperation({ summary: 'Confirm a previewed student bulk import job' })
  async confirmImport(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('jobId', ParseUUIDPipe) jobId: string,
  ) {
    return this.studentsService.confirmImport(school, user, jobId);
  }

  @Get('import/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV error report for a student import job' })
  async downloadErrors(
    @CurrentSchool() school: School,
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @Res() res: Response,
  ): Promise<void> {
    const { filename, buffer } = await this.studentsService.getImportErrorCsv(school.id, jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get detailed student profile' })
  async getStudent(@CurrentSchool() school: School, @Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.getById(school.id, id);
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Approve, reject (with mandatory reason), or request info for a student',
  })
  async updateStatus(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStudentStatusDto,
  ) {
    return this.studentsService.updateStudentStatus(school, user, id, dto);
  }

  @Patch(':id/academic')
  @ApiOperation({ summary: 'Update student class, section, academic year, or admission number' })
  async updateAcademic(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStudentAcademicDto,
  ) {
    return this.studentsService.updateAcademic(school, user, id, dto);
  }

  @Patch(':id/activation')
  @ApiOperation({ summary: 'Deactivate or reactivate a student association in this school' })
  async toggleActivation(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ToggleStudentActivationDto,
  ) {
    return this.studentsService.toggleActivation(school, user, id, dto.isActiveInSchool);
  }
}
