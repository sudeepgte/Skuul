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
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AchievementCategory,
  AchievementStatus,
  AnnouncementStatus,
  ClubMembershipStatus,
  ClubStatus,
  CompetitionStatus,
  ConsentStatus,
  ConsentType,
  AttendanceStatus,
  EventStatus,
  School,
} from '@prisma/client';
import { Response } from 'express';
import { AuditService } from '../audit/audit.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/types/auth.types';
import { AllowUnapprovedSchool, CurrentSchool } from '../school-context/school-context.decorators';
import { SchoolAdminGuard } from '../school-context/school-admin.guard';
import {
  AddClubMembershipDto,
  AddEventRegistrationDto,
  ChangeAdminPasswordDto,
  ContactTeacherDto,
  CreateAcademicYearDto,
  CreateAchievementDto,
  CreateAnnouncementDto,
  CreateClubActivityDto,
  CreateClubDto,
  CreateCompetitionTeamDto,
  CreateEventCategoryDto,
  CreateEventDto,
  SaveEventDraftDto,
  CreateProfileChangeRequestDto,
  InviteSchoolsToEventDto,
  ParticipateCompetitionDto,
  RecordClubAttendanceDto,
  RespondEventInvitationDto,
  UpdateAdminAccountDto,
  UpdateAnnouncementDto,
  UpdateClubActivityDto,
  UpdateClubDto,
  UpdateClubMembershipStatusDto,
  UpdateEventDto,
  UpdateEventRegistrationDto,
  UpdateSchoolProfileDto,
  UpdateSchoolSettingsDto,
  VerifyAchievementDto,
} from './dto/school-admin.dto';
import { AchievementsService } from './services/achievements.service';
import { AnnouncementsService } from './services/announcements.service';
import { ClubsService } from './services/clubs.service';
import { CompetitionsService } from './services/competitions.service';
import { ConsentsService } from './services/consents.service';
import { EventsService } from './services/events.service';
import { LearningActivitiesService } from './services/learning-activities.service';
import { ReportsService, ReportType } from './services/reports.service';
import { SchoolDashboardService } from './services/school-dashboard.service';
import { SchoolProfileService } from './services/school-profile.service';
import { SchoolSettingsService } from './services/school-settings.service';

@ApiTags('School Admin')
@ApiBearerAuth()
@UseGuards(SchoolAdminGuard)
@Controller('school-admin')
export class SchoolAdminController {
  constructor(
    private readonly dashboardService: SchoolDashboardService,
    private readonly profileService: SchoolProfileService,
    private readonly clubsService: ClubsService,
    private readonly eventsService: EventsService,
    private readonly competitionsService: CompetitionsService,
    private readonly announcementsService: AnnouncementsService,
    private readonly learningService: LearningActivitiesService,
    private readonly achievementsService: AchievementsService,
    private readonly reportsService: ReportsService,
    private readonly consentsService: ConsentsService,
    private readonly settingsService: SchoolSettingsService,
    private readonly auditService: AuditService,
  ) {}

  // ---- Module 1: Dashboard ----
  @Get('dashboard')
  @ApiOperation({ summary: 'Real-time School Admin dashboard aggregations' })
  async getDashboard(@CurrentSchool() school: School) {
    return this.dashboardService.getDashboard(school.id);
  }

  // ---- Module 2: School Profile ----
  @AllowUnapprovedSchool()
  @Get('profile')
  @ApiOperation({ summary: 'Get authenticated school profile and verification status' })
  async getProfile(@CurrentSchool() school: School) {
    return this.profileService.getProfile(school.id);
  }

  @Patch('profile')
  @ApiOperation({ summary: 'Update permitted school profile fields' })
  async updateProfile(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateSchoolProfileDto,
  ) {
    return this.profileService.updateProfile(school, user, dto);
  }

  @Post('profile/change-requests')
  @ApiOperation({ summary: 'Submit sensitive profile change request for Super Admin review' })
  async createChangeRequest(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateProfileChangeRequestDto,
  ) {
    return this.profileService.createChangeRequest(school, user, dto.requestedChanges, dto.reason);
  }

  @Post('profile/documents')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload school document or logo' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  async uploadSchoolDocument(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
    @Query('type') type?: string,
  ) {
    return this.profileService.uploadDocument(school, user, file, type === 'logo');
  }

  // ---- Module 5: Clubs Management ----
  @Get('clubs')
  async listClubs(
    @CurrentSchool() school: School,
    @Query('status') status?: ClubStatus,
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('coordinatorId') coordinatorId?: string,
    @Query('membershipType') membershipType?: string,
  ) {
    return this.clubsService.list(school.id, {
      status,
      search,
      category,
      coordinatorId,
      membershipType,
    });
  }

  @Get('clubs/academic-options')
  async clubAcademicOptions(@CurrentSchool() school: School) {
    return this.clubsService.getAcademicOptions(school.id);
  }

  @Get('clubs/reports')
  async clubReports(@CurrentSchool() school: School) {
    return this.clubsService.getReports(school.id);
  }

  @Get('clubs/memberships')
  async listClubMemberships(
    @CurrentSchool() school: School,
    @Query('clubId') clubId?: string,
    @Query('status') status?: ClubMembershipStatus,
  ) {
    return this.clubsService.listMemberships(school.id, { clubId, status });
  }

  @Patch('clubs/memberships/:membershipId')
  async updateClubMembershipStatus(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Body() dto: UpdateClubMembershipStatusDto,
  ) {
    return this.clubsService.updateMembershipStatus(
      school,
      user,
      membershipId,
      dto.status,
      dto.remarks,
    );
  }

  @Post('clubs/activities/:activityId/attendance')
  async recordClubAttendance(
    @CurrentSchool() school: School,
    @Param('activityId', ParseUUIDPipe) activityId: string,
    @Body() dto: RecordClubAttendanceDto,
  ) {
    return this.clubsService.recordAttendance(school, activityId, dto.entries);
  }

  @Patch('clubs/activities/:activityId')
  async updateClubActivity(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('activityId', ParseUUIDPipe) activityId: string,
    @Body() dto: UpdateClubActivityDto,
  ) {
    return this.clubsService.updateActivity(school, user, activityId, dto);
  }

  @Get('clubs/:id')
  async getClub(@CurrentSchool() school: School, @Param('id', ParseUUIDPipe) id: string) {
    return this.clubsService.getById(school.id, id);
  }

  @Delete('clubs/:id')
  async deleteClub(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.clubsService.deleteClub(school, user, id);
  }

  @Post('clubs')
  async createClub(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateClubDto,
  ) {
    return this.clubsService.create(school, user, dto);
  }

  @Patch('clubs/:id')
  async updateClub(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateClubDto,
  ) {
    return this.clubsService.update(school, user, id, dto);
  }

  @Post('clubs/:id/memberships')
  async addClubMember(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddClubMembershipDto,
  ) {
    return this.clubsService.addMembership(school, user, id, dto.studentId);
  }

  @Post('clubs/:id/activities')
  async createClubActivity(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateClubActivityDto,
  ) {
    return this.clubsService.createActivity(school, user, id, dto);
  }

  // ---- Module 6: Events Management ----
  @Get('events')
  async listEvents(
    @CurrentSchool() school: School,
    @Query('status') status?: EventStatus,
    @Query('search') search?: string,
  ) {
    return this.eventsService.list(school.id, { status, search });
  }

  @Get('events/overview')
  async getEventsOverview(@CurrentSchool() school: School) {
    return this.eventsService.getOverview(school.id);
  }

  @Get('events/form-config')
  async getEventFormConfig(@CurrentSchool() school: School) {
    return this.eventsService.getFormConfig(school);
  }

  @Get('events/categories')
  async listEventCategories(@CurrentSchool() school: School) {
    return this.eventsService.listCategories(school.id);
  }

  @Post('events/categories')
  async createEventCategory(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateEventCategoryDto,
  ) {
    return this.eventsService.createCategory(school, user, dto.name);
  }

  @Post('events/draft')
  async createEventDraft(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SaveEventDraftDto,
  ) {
    return this.eventsService.saveDraft(school, user, undefined, dto);
  }

  @Patch('events/:id/draft')
  async updateEventDraft(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveEventDraftDto,
  ) {
    return this.eventsService.saveDraft(school, user, id, dto);
  }

  @Get('events/schools-directory')
  async schoolsDirectory(@CurrentSchool() school: School) {
    return this.eventsService.listSchoolsDirectory(school.id);
  }

  @Get('events/invitations/incoming')
  async incomingEventInvitations(@CurrentSchool() school: School) {
    return this.eventsService.listIncomingInvitations(school.id);
  }

  @Patch('events/invitations/:id')
  async respondEventInvitation(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RespondEventInvitationDto,
  ) {
    return this.eventsService.respondToInvitation(school, user, id, dto.status, dto.responseNote);
  }

  @Patch('events/registrations/:regId')
  async updateEventRegistration(
    @CurrentSchool() school: School,
    @Param('regId', ParseUUIDPipe) regId: string,
    @Body() dto: UpdateEventRegistrationDto,
  ) {
    return this.eventsService.updateRegistration(school, regId, dto);
  }

  @Get('events/:id')
  async getEvent(@CurrentSchool() school: School, @Param('id', ParseUUIDPipe) id: string) {
    return this.eventsService.getById(school.id, id);
  }

  @Post('events')
  async createEvent(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateEventDto,
  ) {
    return this.eventsService.create(school, user, dto);
  }

  @Patch('events/:id')
  async updateEvent(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEventDto,
  ) {
    return this.eventsService.update(school, user, id, dto);
  }

  @Delete('events/:id')
  async deleteEventDraft(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.eventsService.deleteDraft(school, user, id);
  }

  @Post('events/:id/duplicate')
  async duplicateEvent(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.eventsService.duplicate(school, user, id);
  }

  @Post('events/:id/publish')
  async publishEvent(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.eventsService.transitionStatus(school, user, id, EventStatus.PUBLISHED);
  }

  @Post('events/:id/cancel')
  async cancelEvent(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.eventsService.transitionStatus(school, user, id, EventStatus.CANCELLED);
  }

  @Post('events/:id/complete')
  async completeEvent(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.eventsService.transitionStatus(school, user, id, EventStatus.COMPLETED);
  }

  @Post('events/registrations/:regId/review')
  async reviewEventRegistration(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('regId', ParseUUIDPipe) regId: string,
    @Body()
    body: { action: 'APPROVE' | 'REJECT' | 'WAITLIST' | 'CANCEL'; rejectionReason?: string },
  ) {
    return this.eventsService.reviewRegistration(
      school,
      user,
      regId,
      body.action,
      body.rejectionReason,
    );
  }

  @Post('events/:id/attendance/bulk')
  async bulkEventAttendance(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { records: { registrationId: string; attendanceStatus: AttendanceStatus }[] },
  ) {
    return this.eventsService.bulkAttendance(school, user, id, body.records ?? []);
  }

  @Get('events/:id/announcements')
  async listEventAnnouncements(
    @CurrentSchool() school: School,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.eventsService.listAnnouncements(school.id, id);
  }

  @Post('events/:id/announcements')
  async createEventAnnouncement(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { title: string; body: string },
  ) {
    return this.eventsService.createAnnouncement(school, user, id, body.title, body.body);
  }

  @Get('events/:id/export-attendance')
  async exportEventAttendance(
    @CurrentSchool() school: School,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.eventsService.exportAttendanceCsv(school.id, id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Post('events/:id/invite-schools')
  async inviteSchools(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InviteSchoolsToEventDto,
  ) {
    return this.eventsService.inviteSchools(school, user, id, dto.schoolIds);
  }

  @Post('events/:id/registrations')
  async addEventRegistration(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddEventRegistrationDto,
  ) {
    return this.eventsService.addRegistration(school, user, id, dto);
  }

  @Get('events/:id/export')
  async exportEventParticipants(
    @CurrentSchool() school: School,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const { filename, buffer } = await this.eventsService.exportParticipantsCsv(school.id, id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  // ---- Module 7: Competitions ----
  @Get('competitions')
  async discoverCompetitions(
    @CurrentSchool() school: School,
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('status') status?: CompetitionStatus,
  ) {
    return this.competitionsService.discover(school.id, { search, category, status });
  }

  @Get('competitions/participations/mine')
  async myParticipations(@CurrentSchool() school: School) {
    return this.competitionsService.listMyParticipations(school.id);
  }

  @Get('competitions/:id')
  async getCompetitionDetails(
    @CurrentSchool() school: School,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.competitionsService.getCompetitionDetails(school.id, id);
  }

  @Get('competitions/results/mine')
  async myCompetitionResults(@CurrentSchool() school: School) {
    return this.competitionsService.listResults(school.id);
  }

  @Post('competitions/:id/participate')
  async participateCompetition(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ParticipateCompetitionDto,
  ) {
    return this.competitionsService.participate(school, user, id, dto);
  }

  @Post('competitions/participations/:participationId/teams')
  async createCompetitionTeam(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('participationId', ParseUUIDPipe) participationId: string,
    @Body() dto: CreateCompetitionTeamDto,
  ) {
    return this.competitionsService.createTeam(school, user, participationId, dto);
  }

  @Delete('competitions/teams/:teamId')
  async deleteCompetitionTeam(
    @CurrentSchool() school: School,
    @Param('teamId', ParseUUIDPipe) teamId: string,
  ) {
    return this.competitionsService.deleteTeam(school, teamId);
  }

  // ---- Module 8: Announcements ----
  @Get('announcements')
  async listAnnouncements(
    @CurrentSchool() school: School,
    @Query('status') status?: AnnouncementStatus,
    @Query('search') search?: string,
  ) {
    return this.announcementsService.list(school.id, { status, search });
  }

  @Post('announcements')
  async createAnnouncement(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAnnouncementDto,
  ) {
    return this.announcementsService.create(school, user, dto);
  }

  @Patch('announcements/:id')
  async updateAnnouncement(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAnnouncementDto,
  ) {
    return this.announcementsService.update(school, user, id, dto);
  }

  @Post('announcements/:id/publish')
  async publishAnnouncement(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.announcementsService.publish(school, user, id);
  }

  @Post('announcements/:id/archive')
  async archiveAnnouncement(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.announcementsService.archive(school, user, id);
  }

  @Delete('announcements/:id')
  async deleteAnnouncement(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.announcementsService.remove(school, user, id);
  }

  // ---- Module 9: Learning Activities (Read/Monitoring Only) ----
  @Get('learning-activities')
  async listLearningActivities(
    @CurrentSchool() school: School,
    @Query('teacherId') teacherId?: string,
    @Query('subject') subject?: string,
    @Query('targetClass') targetClass?: string,
    @Query('targetSection') targetSection?: string,
    @Query('activityType') activityType?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.learningService.list(school.id, {
      teacherId,
      subject,
      targetClass,
      targetSection,
      activityType: activityType as never,
      status: status as never,
      search,
    });
  }

  @Get('learning-activities/:id')
  async getLearningActivityDetail(
    @CurrentSchool() school: School,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.learningService.getActivityDetail(school.id, id);
  }

  @Post('learning-activities/:id/contact-teacher')
  async contactTeacher(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ContactTeacherDto,
  ) {
    return this.learningService.contactTeacher(school, user, id, dto.message);
  }

  // ---- Module 10: Achievements ----
  @Get('achievements')
  async listAchievements(
    @CurrentSchool() school: School,
    @Query('status') status?: AchievementStatus,
    @Query('category') category?: AchievementCategory,
    @Query('search') search?: string,
  ) {
    return this.achievementsService.list(school.id, { status, category, search });
  }

  @Post('achievements')
  async createAchievement(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAchievementDto,
  ) {
    return this.achievementsService.create(school, user, dto);
  }

  @Patch('achievements/:id/verify')
  async verifyAchievement(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyAchievementDto,
  ) {
    return this.achievementsService.verify(school, user, id, dto.status, dto.remarks);
  }

  // ---- Module 11: Reports ----
  @Get('reports/:type')
  async getReport(
    @CurrentSchool() school: School,
    @Param('type') type: ReportType,
    @Query('academicYear') academicYear?: string,
    @Query('studentClass') studentClass?: string,
    @Query('section') section?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ) {
    return this.reportsService.generate(school.id, type, {
      academicYear,
      studentClass,
      section,
      dateFrom,
      dateTo,
    });
  }

  @Get('reports/:type/export')
  async exportReport(
    @CurrentSchool() school: School,
    @Param('type') type: ReportType,
    @Query('format') format: 'csv' | 'xlsx' | 'pdf' = 'csv',
    @Query('academicYear') academicYear: string | undefined,
    @Query('studentClass') studentClass: string | undefined,
    @Query('section') section: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const exported = await this.reportsService.exportReport(school.id, type, format, {
      academicYear,
      studentClass,
      section,
    });
    res.setHeader('Content-Type', exported.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
    res.send(exported.buffer);
  }

  // ---- Module 12: Parent & Consent Management (Read + Reminders + History Only) ----
  @Get('consents')
  async listConsents(
    @CurrentSchool() school: School,
    @Query('status') status?: ConsentStatus,
    @Query('consentType') consentType?: ConsentType,
    @Query('search') search?: string,
  ) {
    return this.consentsService.list(school.id, { status, consentType, search });
  }

  @Get('consents/export')
  async exportConsents(@CurrentSchool() school: School, @Res() res: Response): Promise<void> {
    const { filename, buffer } = await this.consentsService.exportCsv(school.id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Get('consents/:id/history')
  async getConsentHistory(@CurrentSchool() school: School, @Param('id', ParseUUIDPipe) id: string) {
    return this.consentsService.getHistory(school.id, id);
  }

  @Post('consents/:id/remind')
  async sendConsentReminder(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.consentsService.sendReminder(school, user, id);
  }

  // ---- Module 13: Settings & Audit Logs ----
  @Get('settings')
  async getSettings(@CurrentSchool() school: School, @CurrentUser() user: AuthenticatedUser) {
    return this.settingsService.getSettings(school.id, user.id);
  }

  @Patch('settings')
  async updateSettings(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateSchoolSettingsDto,
  ) {
    return this.settingsService.updateSettings(school, user, dto);
  }

  @Patch('settings/account')
  async updateAccount(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateAdminAccountDto,
  ) {
    return this.settingsService.updateAccount(school, user, dto);
  }

  @Post('settings/change-password')
  async changePassword(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangeAdminPasswordDto,
  ) {
    return this.settingsService.changePassword(school, user, dto.currentPassword, dto.newPassword);
  }

  @Get('settings/sessions')
  async listSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.settingsService.listSessions(user.id);
  }

  @Delete('settings/sessions/:id')
  async revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.settingsService.revokeSession(user.id, id);
  }

  @Get('settings/academic-years')
  async listAcademicYears(@CurrentSchool() school: School) {
    return this.settingsService.listAcademicYears(school.id);
  }

  @Post('settings/academic-years')
  async createAcademicYear(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAcademicYearDto,
  ) {
    return this.settingsService.createAcademicYear(school, user, dto);
  }

  @Patch('settings/academic-years/:id/current')
  async setCurrentAcademicYear(
    @CurrentSchool() school: School,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.settingsService.setCurrentAcademicYear(school, id);
  }

  @Get('audit-logs')
  async listAuditLogs(
    @CurrentSchool() school: School,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('entityType') entityType?: string,
    @Query('action') action?: string,
  ) {
    return this.auditService.listForSchool(school.id, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      entityType,
      action,
    });
  }
}
