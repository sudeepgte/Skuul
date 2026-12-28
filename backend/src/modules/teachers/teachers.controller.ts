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
import { School, TeacherStatus } from '@prisma/client';
import { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/types/auth.types';
import { CurrentSchool } from '../school-context/school-context.decorators';
import { SchoolAdminGuard } from '../school-context/school-admin.guard';
import {
  BulkApproveTeachersDto,
  BulkTeacherInvitationDto,
  CreateTeacherInvitationDto,
  TeacherAssignmentDto,
  ToggleTeacherActivationDto,
  UpdateTeacherAssignmentDto,
  UpdateTeacherStatusDto,
} from './dto/teachers.dto';
import { TeachersService } from './teachers.service';

@ApiTags('Teachers')
@ApiBearerAuth()
@UseGuards(SchoolAdminGuard)
@Controller('teachers')
export class TeachersController {
  constructor(private readonly teachersService: TeachersService) {}

  @Get()
  @ApiOperation({
    summary:
      'List teachers for the authenticated School Admin with search, filters, and pagination',
  })
  @ApiQuery({ name: 'status', enum: TeacherStatus, required: false })
  async listTeachers(
    @CurrentSchool() school: School,
    @Query('status') status?: TeacherStatus,
    @Query('department') department?: string,
    @Query('subject') subject?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.teachersService.listForSchool(school.id, {
      status,
      department,
      subject,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('assignments')
  @ApiOperation({ summary: 'List teacher class/section/subject assignments for this school' })
  async listAssignments(@CurrentSchool() school: School, @Query('teacherId') teacherId?: string) {
    return this.teachersService.listAssignments(school.id, teacherId);
  }

  @Get('assignments/options')
  @ApiOperation({
    summary: 'Get school-scoped approved teachers, classes, sections, subjects, and academic years',
  })
  async getAssignmentOptions(@CurrentSchool() school: School) {
    return this.teachersService.getAssignmentOptions(school.id);
  }

  @Get('assignments/history')
  @ApiOperation({ summary: 'Get teacher assignment audit history for this school' })
  async getAssignmentHistory(
    @CurrentSchool() school: School,
    @Query('teacherId') teacherId?: string,
  ) {
    return this.teachersService.getAssignmentHistory(school.id, teacherId);
  }

  @Post('assignments')
  @ApiOperation({ summary: 'Create a teacher assignment (supports single or multiple subjects)' })
  async createAssignment(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TeacherAssignmentDto,
  ) {
    return this.teachersService.createAssignment(school, user, dto);
  }

  @Patch('assignments/:assignmentId')
  @ApiOperation({ summary: 'Update a teacher assignment' })
  async updateAssignment(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @Body() dto: UpdateTeacherAssignmentDto,
  ) {
    return this.teachersService.updateAssignment(school, user, assignmentId, dto);
  }

  @Patch('assignments/:assignmentId/deactivate')
  @ApiOperation({ summary: 'Deactivate a teacher assignment while preserving history' })
  async deactivateAssignment(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
  ) {
    return this.teachersService.deactivateAssignment(school, user, assignmentId);
  }

  @Delete('assignments/:assignmentId')
  @ApiOperation({ summary: 'Delete a teacher assignment' })
  async deleteAssignment(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
  ) {
    return this.teachersService.deleteAssignment(school, user, assignmentId);
  }

  @Get('invitations')
  @ApiOperation({ summary: 'List teacher invitations for this school' })
  async listInvitations(@CurrentSchool() school: School) {
    return this.teachersService.listInvitations(school.id);
  }

  @Post('invitations')
  @ApiOperation({ summary: 'Send an individual teacher invitation' })
  async createInvitation(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTeacherInvitationDto,
  ) {
    return this.teachersService.createInvitation(school, user, dto);
  }

  @Post('invitations/bulk')
  @ApiOperation({ summary: 'Send bulk teacher invitations' })
  async bulkInvite(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BulkTeacherInvitationDto,
  ) {
    return this.teachersService.bulkInvite(school, user, dto.invitations);
  }

  @Delete('invitations/:id')
  @ApiOperation({ summary: 'Revoke a teacher invitation' })
  async revokeInvitation(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.teachersService.revokeInvitation(school, user, id);
  }

  @Post('bulk-approve')
  @ApiOperation({ summary: 'Bulk approve pending teacher registrations' })
  async bulkApprove(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BulkApproveTeachersDto,
  ) {
    return this.teachersService.bulkApprove(school, user, dto.teacherIds);
  }

  @Get('import/jobs')
  @ApiOperation({ summary: 'List teacher bulk import jobs' })
  async listImportJobs(@CurrentSchool() school: School) {
    return this.teachersService.listImportJobs(school.id);
  }

  @Get('references')
  @ApiOperation({ summary: 'List imported teacher reference records and matches' })
  async listReferences(@CurrentSchool() school: School) {
    return this.teachersService.listReferences(school.id);
  }

  @Post('import/preview')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload CSV/XLSX and preview teacher reference import' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  async previewImport(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.teachersService.previewImport(school, user, file);
  }

  @Post('import/:jobId/confirm')
  @ApiOperation({ summary: 'Confirm a previewed teacher bulk import job' })
  async confirmImport(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('jobId', ParseUUIDPipe) jobId: string,
  ) {
    return this.teachersService.confirmImport(school, user, jobId);
  }

  @Get('import/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV error report for a teacher import job' })
  async downloadErrors(
    @CurrentSchool() school: School,
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @Res() res: Response,
  ): Promise<void> {
    const { filename, buffer } = await this.teachersService.getImportErrorCsv(school.id, jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get detailed teacher profile' })
  async getTeacher(@CurrentSchool() school: School, @Param('id', ParseUUIDPipe) id: string) {
    return this.teachersService.getById(school.id, id);
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Approve, reject (with mandatory reason), or request info for a teacher',
  })
  async updateStatus(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTeacherStatusDto,
  ) {
    return this.teachersService.updateTeacherStatus(school, user, id, dto);
  }

  @Patch(':id/activation')
  @ApiOperation({ summary: 'Deactivate or reactivate a teacher association in this school' })
  async toggleActivation(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ToggleTeacherActivationDto,
  ) {
    return this.teachersService.toggleActivation(school, user, id, dto.isActiveInSchool);
  }
}
