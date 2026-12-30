import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AchievementStatus,
  AnnouncementStatus,
  ConversationType,
  InboxMessageCategory,
  LearningActivityStatus,
  SkillVerificationStatus,
} from '@prisma/client';
import { InboxFolder, InboxService } from '../notifications/inbox.service';
import { TeacherMessagesService } from './services/teacher-messages.service';
import { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/types/auth.types';
import {
  ChangeTeacherPasswordDto,
  CreateAssignmentDto,
  CreateLearningContentDto,
  CreateQuizDto,
  CreateStudentObservationDto,
  CreateTeacherAnnouncementDto,
  CreateTeacherClubActivityDto,
  EvaluateSubmissionDto,
  QuizQuestionInputDto,
  RecommendStudentCompetitionDto,
  RecordClubAttendanceDto,
  RequestOfficialProfileUpdateDto,
  ReviewAchievementDto,
  ReviewQuizAttemptDto,
  ReviewSkillDto,
  UpdateAssignmentDto,
  UpdateLearningContentDto,
  UpdateQuizDto,
  UpdateTeacherAnnouncementDto,
  UpdateTeacherProfileDto,
  UpdateTeacherSettingsDto,
} from './dto/teacher-portal.dto';
import { TeacherAchievementsService } from './services/teacher-achievements.service';
import { TeacherAnnouncementsService } from './services/teacher-announcements.service';
import { TeacherAssignmentsService } from './services/teacher-assignments.service';
import { TeacherClassesService } from './services/teacher-classes.service';
import { AttendanceStatus } from '@prisma/client';
import { TeacherEventsService } from './services/teacher-events.service';
import { TeacherClubsService } from './services/teacher-clubs.service';
import { TeacherCompetitionsService } from './services/teacher-competitions.service';
import { TeacherDashboardService } from './services/teacher-dashboard.service';
import { TeacherLearningContentService } from './services/teacher-learning-content.service';
import { TeacherProgressService } from './services/teacher-progress.service';
import { TeacherQuizzesService } from './services/teacher-quizzes.service';
import { TeacherReportType, TeacherReportsService } from './services/teacher-reports.service';
import { TeacherSettingsService } from './services/teacher-settings.service';
import { CurrentTeacher, TeacherContext } from './teacher-context.decorators';
import { TeacherGuard } from './teacher.guard';

@ApiTags('Teacher Portal')
@ApiBearerAuth()
@UseGuards(TeacherGuard)
@Controller('teacher-portal')
export class TeacherPortalController {
  constructor(
    private readonly dashboardService: TeacherDashboardService,
    private readonly classesService: TeacherClassesService,
    private readonly announcementsService: TeacherAnnouncementsService,
    private readonly contentService: TeacherLearningContentService,
    private readonly assignmentsService: TeacherAssignmentsService,
    private readonly quizzesService: TeacherQuizzesService,
    private readonly clubsService: TeacherClubsService,
    private readonly eventsService: TeacherEventsService,
    private readonly competitionsService: TeacherCompetitionsService,
    private readonly progressService: TeacherProgressService,
    private readonly achievementsService: TeacherAchievementsService,
    private readonly reportsService: TeacherReportsService,
    private readonly settingsService: TeacherSettingsService,
    private readonly inboxService: InboxService,
    private readonly messagesService: TeacherMessagesService,
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---- 1. Dashboard ----
  @Get('follow-requests')
  @ApiOperation({ summary: 'List incoming student follow requests for the authenticated teacher' })
  async listFollowRequests(@CurrentTeacher() teacher: TeacherContext) {
    const reqs = await this.prisma.socialFollowRequest.findMany({
      where: { targetId: teacher.userId },
      orderBy: { createdAt: 'desc' },
    });
    const requesterIds = Array.from(new Set(reqs.map((r) => r.requesterId)));
    const students =
      requesterIds.length > 0
        ? await this.prisma.studentProfile.findMany({
            where: { userId: { in: requesterIds } },
            select: {
              userId: true,
              studentClass: true,
              section: true,
              school: { select: { name: true } },
              user: { select: { fullName: true } },
            },
          })
        : [];
    const studentMap = new Map(students.map((s) => [s.userId, s]));
    return {
      requests: reqs.map((r) => {
        const st = studentMap.get(r.requesterId);
        return {
          id: r.id,
          requesterId: r.requesterId,
          studentName: st?.user?.fullName || 'Student',
          schoolName: st?.school?.name ?? null,
          studentClass: st?.studentClass ?? null,
          section: st?.section ?? null,
          status: r.status,
          createdAt: r.createdAt,
        };
      }),
    };
  }

  @Patch('follow-requests/:id/respond')
  @ApiOperation({ summary: 'Accept or reject an incoming student follow request' })
  async respondFollowRequest(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { action: 'ACCEPTED' | 'REJECTED' },
  ) {
    const existing = await this.prisma.socialFollowRequest.findFirst({
      where: { id, targetId: teacher.userId },
    });
    if (!existing) {
      throw new NotFoundException('Follow request not found');
    }

    const updated = await this.prisma.socialFollowRequest.update({
      where: { id },
      data: { status: body.action },
    });

    if (body.action === 'ACCEPTED') {
      await this.prisma.socialFollow.upsert({
        where: {
          followerId_followingId: {
            followerId: existing.requesterId,
            followingId: teacher.userId,
          },
        },
        update: {},
        create: {
          followerId: existing.requesterId,
          followingId: teacher.userId,
        },
      });
    }

    await this.notifications
      .create({
        schoolId: teacher.school.id,
        recipientId: existing.requesterId,
        type: body.action === 'ACCEPTED' ? 'FOLLOW_REQUEST_ACCEPTED' : 'FOLLOW_REQUEST_REJECTED',
        title:
          body.action === 'ACCEPTED'
            ? 'Teacher Follow Request Accepted'
            : 'Teacher Follow Request Declined',
        message:
          body.action === 'ACCEPTED'
            ? 'Your follow request was accepted. You can now view the teacher profile in Explore.'
            : 'Your follow request was declined by the teacher.',
        entityType: 'SocialFollowRequest',
        entityId: id,
        actionUrl: '/student/explore',
      })
      .catch(() => undefined);

    return updated;
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Real-time Teacher Dashboard metrics and activity feeds' })
  async getDashboard(@CurrentTeacher() teacher: TeacherContext) {
    return this.dashboardService.getDashboard(teacher);
  }

  // ---- 2. My Classes ----
  @Get('classes')
  @ApiOperation({ summary: 'List assigned classes and subjects for the authenticated teacher' })
  async listClasses(
    @CurrentTeacher() teacher: TeacherContext,
    @Query('className') className?: string,
    @Query('section') section?: string,
    @Query('subject') subject?: string,
  ) {
    return this.classesService.listMyClasses(teacher, { className, section, subject });
  }

  @Get('classes/:assignmentId')
  @ApiOperation({ summary: 'Get class details, assigned student list, and class activities' })
  async getClassDetails(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
  ) {
    return this.classesService.getClassDetails(teacher, assignmentId);
  }

  // ---- 3. Student Profiles ----
  @Get('students')
  @ApiOperation({ summary: 'List students in assigned classes (no parent contact leakage)' })
  async listStudents(
    @CurrentTeacher() teacher: TeacherContext,
    @Query('studentClass') studentClass?: string,
    @Query('section') section?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.classesService.listStudents(teacher, {
      studentClass,
      section,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('students/:studentId')
  @ApiOperation({ summary: 'View permitted profile of an assigned student' })
  async getStudentProfile(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    return this.classesService.getStudentProfile(teacher, studentId);
  }

  @Post('students/:studentId/observations')
  @ApiOperation({
    summary: 'Add a permitted guidance/progress observation for an assigned student',
  })
  async addObservation(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Body() dto: CreateStudentObservationDto,
  ) {
    return this.classesService.addObservation(teacher, user, studentId, dto);
  }

  // ---- 4. Announcements ----
  @Get('announcements')
  async listAnnouncements(
    @CurrentTeacher() teacher: TeacherContext,
    @Query('status') status?: AnnouncementStatus,
    @Query('search') search?: string,
  ) {
    return this.announcementsService.list(teacher, { status, search });
  }

  @Post('announcements')
  async createAnnouncement(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTeacherAnnouncementDto,
  ) {
    return this.announcementsService.create(teacher, user, dto);
  }

  @Patch('announcements/:id')
  async updateAnnouncement(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTeacherAnnouncementDto,
  ) {
    return this.announcementsService.update(teacher, user, id, dto);
  }

  @Post('announcements/:id/publish')
  async publishAnnouncement(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.announcementsService.publish(teacher, user, id);
  }

  @Post('announcements/:id/archive')
  async archiveAnnouncement(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.announcementsService.archive(teacher, user, id);
  }

  // ---- 5. Learning Content ----
  @Get('learning-content')
  async listContent(
    @CurrentTeacher() teacher: TeacherContext,
    @Query('targetClass') targetClass?: string,
    @Query('subject') subject?: string,
    @Query('status') status?: LearningActivityStatus,
    @Query('search') search?: string,
  ) {
    return this.contentService.list(teacher, { targetClass, subject, status, search });
  }

  @Post('learning-content')
  async createContent(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateLearningContentDto,
  ) {
    return this.contentService.create(teacher, user, dto);
  }

  @Patch('learning-content/:id')
  async updateContent(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLearningContentDto,
  ) {
    return this.contentService.update(teacher, user, id, dto);
  }

  @Delete('learning-content/:id')
  async deleteContent(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.contentService.delete(teacher, user, id);
  }

  // ---- 6. Assignments ----
  @Get('assignments')
  async listAssignments(
    @CurrentTeacher() teacher: TeacherContext,
    @Query('targetClass') targetClass?: string,
    @Query('subject') subject?: string,
    @Query('status') status?: LearningActivityStatus,
    @Query('search') search?: string,
  ) {
    return this.assignmentsService.list(teacher, { targetClass, subject, status, search });
  }

  @Post('assignments')
  async createAssignment(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAssignmentDto,
  ) {
    return this.assignmentsService.create(teacher, user, dto);
  }

  @Patch('assignments/:id')
  async updateAssignment(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAssignmentDto,
  ) {
    return this.assignmentsService.update(teacher, user, id, dto);
  }

  @Get('assignments/:id/submissions')
  async listSubmissions(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.assignmentsService.listSubmissions(teacher, id);
  }

  @Post('assignments/:id/submissions/:submissionId/evaluate')
  async evaluateSubmission(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
    @Body() dto: EvaluateSubmissionDto,
  ) {
    return this.assignmentsService.evaluateSubmission(teacher, user, id, submissionId, dto);
  }

  @Post('assignments/:id/release-feedback')
  async releaseFeedback(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.assignmentsService.releaseAllFeedback(teacher, user, id);
  }

  // ---- 7. Quiz Manager ----
  @Get('quizzes')
  async listQuizzes(
    @CurrentTeacher() teacher: TeacherContext,
    @Query('targetClass') targetClass?: string,
    @Query('subject') subject?: string,
    @Query('status') status?: LearningActivityStatus,
    @Query('search') search?: string,
  ) {
    return this.quizzesService.list(teacher, { targetClass, subject, status, search });
  }

  @Get('quizzes/:id')
  async getQuiz(@CurrentTeacher() teacher: TeacherContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.quizzesService.getById(teacher, id);
  }

  @Post('quizzes')
  async createQuiz(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateQuizDto,
  ) {
    return this.quizzesService.create(teacher, user, dto);
  }

  @Patch('quizzes/:id')
  async updateQuiz(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateQuizDto,
  ) {
    return this.quizzesService.update(teacher, user, id, dto);
  }

  @Post('quizzes/:id/questions')
  async addQuestion(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: QuizQuestionInputDto,
  ) {
    return this.quizzesService.addQuestion(teacher, id, dto);
  }

  @Delete('quizzes/:id/questions/:questionId')
  async deleteQuestion(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
  ) {
    return this.quizzesService.deleteQuestion(teacher, id, questionId);
  }

  @Post('quizzes/:id/attempts/:attemptId/review')
  async reviewQuizAttempt(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Body() dto: ReviewQuizAttemptDto,
  ) {
    return this.quizzesService.reviewAttempt(teacher, user, id, attemptId, dto);
  }

  @Post('quizzes/:id/release-results')
  async releaseQuizResults(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.quizzesService.releaseAllResults(teacher, user, id);
  }

  // ---- 8. Club Management ----
  @Get('clubs')
  async listClubs(@CurrentTeacher() teacher: TeacherContext) {
    return this.clubsService.listAssignedClubs(teacher);
  }

  @Get('clubs/:clubId')
  async getClub(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('clubId', ParseUUIDPipe) clubId: string,
  ) {
    return this.clubsService.getClubDetails(teacher, clubId);
  }

  @Post('clubs/:clubId/activities')
  async createClubActivity(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('clubId', ParseUUIDPipe) clubId: string,
    @Body() dto: CreateTeacherClubActivityDto,
  ) {
    return this.clubsService.createActivity(teacher, user, clubId, dto);
  }

  @Delete('clubs/:clubId/activities/:activityId')
  async deleteClubActivity(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('clubId', ParseUUIDPipe) clubId: string,
    @Param('activityId', ParseUUIDPipe) activityId: string,
  ) {
    return this.clubsService.deleteActivity(teacher, user, clubId, activityId);
  }

  @Post('clubs/:clubId/activities/:activityId/attendance')
  async recordClubAttendance(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('clubId', ParseUUIDPipe) clubId: string,
    @Param('activityId', ParseUUIDPipe) activityId: string,
    @Body() dto: RecordClubAttendanceDto,
  ) {
    return this.clubsService.recordAttendance(teacher, user, clubId, activityId, dto);
  }

  @Patch('clubs/:clubId/members/:studentId/performance')
  async updateClubMemberPerformance(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('clubId', ParseUUIDPipe) clubId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Body() dto: { remarks: string },
  ) {
    return this.clubsService.updateMemberPerformance(
      teacher,
      user,
      clubId,
      studentId,
      dto?.remarks ?? '',
    );
  }

  @Post('clubs/:clubId/achievements')
  async recordClubAchievement(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('clubId', ParseUUIDPipe) clubId: string,
    @Body()
    dto: {
      studentId: string;
      title: string;
      position?: string;
      description?: string;
      achievementDate?: string;
    },
  ) {
    return this.clubsService.recordAchievement(teacher, user, clubId, dto);
  }

  @Post('clubs/:clubId/certificates')
  async issueClubCertificate(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('clubId', ParseUUIDPipe) clubId: string,
    @Body()
    dto: {
      studentId: string;
      title: string;
      activityId?: string;
      description?: string;
      achievementDate?: string;
      evidenceFileId?: string;
    },
  ) {
    return this.clubsService.issueCertificate(teacher, user, clubId, dto);
  }

  @Patch('clubs/:clubId/memberships/:membershipId')
  async reviewClubMembership(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('clubId', ParseUUIDPipe) clubId: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Body() dto: { status: 'APPROVED' | 'REJECTED'; remarks?: string },
  ) {
    return this.clubsService.reviewMembership(
      teacher,
      user,
      clubId,
      membershipId,
      dto.status,
      dto.remarks,
    );
  }

  // ---- 9. Competition Support ----
  @Get('competitions')
  async listCompetitions(@CurrentTeacher() teacher: TeacherContext) {
    return this.competitionsService.listCompetitions(teacher);
  }

  @Patch('competitions/:competitionId/assignment-status')
  async updateCompetitionAssignmentStatus(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('competitionId', ParseUUIDPipe) competitionId: string,
    @Body() body: { assignmentStatus: string },
  ) {
    return this.competitionsService.updateAssignmentStatus(
      teacher,
      competitionId,
      body.assignmentStatus,
    );
  }

  @Post('competitions/:competitionId/recommend')
  async recommendStudent(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('competitionId', ParseUUIDPipe) competitionId: string,
    @Body() dto: RecommendStudentCompetitionDto,
  ) {
    return this.competitionsService.recommendStudent(teacher, user, competitionId, dto);
  }

  // ---- 10. Student Progress ----
  @Get('progress')
  async getProgress(
    @CurrentTeacher() teacher: TeacherContext,
    @Query('studentClass') studentClass?: string,
    @Query('section') section?: string,
    @Query('subject') subject?: string,
    @Query('academicYear') academicYear?: string,
    @Query('studentId') studentId?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ) {
    return this.progressService.getOverview(teacher, {
      studentClass,
      section,
      subject,
      academicYear,
      studentId,
      dateFrom,
      dateTo,
    });
  }

  // ---- 11. Achievement Verification ----
  @Get('achievements')
  async listAchievements(
    @CurrentTeacher() teacher: TeacherContext,
    @Query('status') status?: AchievementStatus,
    @Query('category') category?: string,
  ) {
    return this.achievementsService.list(teacher, { status, category });
  }

  @Post('achievements/:id/review')
  async reviewAchievement(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewAchievementDto,
  ) {
    return this.achievementsService.review(teacher, user, id, dto);
  }

  @Get('skills')
  async listStudentSkills(
    @CurrentTeacher() teacher: TeacherContext,
    @Query('status') status?: SkillVerificationStatus,
  ) {
    return this.achievementsService.listSkills(teacher, status);
  }

  @Post('skills/:id/review')
  async reviewStudentSkill(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewSkillDto,
  ) {
    return this.achievementsService.reviewSkill(teacher, user, id, dto);
  }

  // ---- 12. Reports ----
  @Get('reports/:type')
  async getReport(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('type') type: TeacherReportType,
    @Query('className') className?: string,
    @Query('section') section?: string,
    @Query('subject') subject?: string,
    @Query('academicYear') academicYear?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ) {
    return this.reportsService.generate(teacher, type, {
      className,
      section,
      subject,
      academicYear,
      dateFrom,
      dateTo,
    });
  }

  @Get('reports/:type/export')
  async exportReport(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('type') type: TeacherReportType,
    @Query('format') format: 'csv' | 'xlsx' | 'pdf' = 'csv',
    @Query('className') className: string | undefined,
    @Query('section') section: string | undefined,
    @Query('subject') subject: string | undefined,
    @Query('academicYear') academicYear: string | undefined,
    @Query('dateFrom') dateFrom: string | undefined,
    @Query('dateTo') dateTo: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const safeFormat = format === 'xlsx' || format === 'pdf' ? format : 'csv';
    const result = await this.reportsService.exportReport(teacher, type, safeFormat, {
      className,
      section,
      subject,
      academicYear,
      dateFrom,
      dateTo,
    });
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.buffer);
  }

  // ---- 15. Teacher Messages (Dedicated Conversations, Separate from Inbox) ----
  @Get('messages/recipients')
  async listMessageRecipients(
    @CurrentTeacher() teacher: TeacherContext,
    @Query('search') search?: string,
  ) {
    return this.messagesService.listEligibleRecipients(teacher, search);
  }

  @Get('messages/conversations')
  async listTeacherConversations(
    @CurrentTeacher() teacher: TeacherContext,
    @Query('search') search?: string,
  ) {
    return this.messagesService.listConversations(teacher, search);
  }

  @Post('messages/conversations')
  async createTeacherConversation(
    @CurrentTeacher() teacher: TeacherContext,
    @Body() body: { type: ConversationType; title?: string; memberUserIds: string[] },
  ) {
    return this.messagesService.createConversation(teacher, body);
  }

  @Get('messages/conversations/:id')
  async getTeacherMessages(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.messagesService.getMessages(teacher, id);
  }

  @Post('messages/conversations/:id')
  async sendTeacherMessage(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { content: string; attachmentFileId?: string },
  ) {
    return this.messagesService.sendMessage(teacher, id, body.content, body.attachmentFileId);
  }

  @Delete('messages/:messageId')
  async deleteTeacherMessage(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('messageId', ParseUUIDPipe) messageId: string,
  ) {
    return this.messagesService.deleteMessage(teacher, messageId);
  }

  // ---- 14. Teacher Inbox ----
  @Get('inbox')
  async listInbox(
    @CurrentTeacher() teacher: TeacherContext,
    @Query('folder') folder?: InboxFolder,
    @Query('search') search?: string,
    @Query('category') category?: InboxMessageCategory,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.inboxService.listForUser(teacher.userId, {
      folder,
      search,
      category,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('inbox/mark-all-read')
  async markAllInboxRead(@CurrentTeacher() teacher: TeacherContext) {
    return this.inboxService.markAllRead(teacher.userId);
  }

  @Get('inbox/:id')
  async getInboxMessage(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.inboxService.getById(teacher.userId, id);
  }

  @Patch('inbox/:id')
  async updateInboxMessage(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { isRead?: boolean; isImportant?: boolean; isArchived?: boolean },
  ) {
    return this.inboxService.update(teacher.userId, id, body);
  }

  @Delete('inbox/:id')
  async deleteInboxMessage(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.inboxService.delete(teacher.userId, id);
  }

  // ---- 13. My Profile & Settings ----
  @Get('profile')
  @ApiOperation({ summary: 'Get logged-in teacher My Profile details, assignments, and documents' })
  async getMyProfile(@CurrentTeacher() teacher: TeacherContext) {
    return this.settingsService.getMyProfile(teacher);
  }

  @Patch('profile')
  @ApiOperation({ summary: 'Update permitted personal profile fields for logged-in teacher' })
  async updateMyProfile(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateTeacherProfileDto,
  ) {
    return this.settingsService.updateMyProfile(teacher, user, dto);
  }

  @Post('profile/update-request')
  @ApiOperation({
    summary: 'Request School Admin approval to update official teacher profile information',
  })
  async requestOfficialProfileUpdate(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RequestOfficialProfileUpdateDto,
  ) {
    return this.settingsService.requestOfficialProfileUpdate(teacher, user, dto);
  }

  @Get('settings')
  async getSettings(@CurrentTeacher() teacher: TeacherContext) {
    return this.settingsService.getSettings(teacher);
  }

  @Patch('settings')
  async updateSettings(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateTeacherSettingsDto,
  ) {
    return this.settingsService.updateSettings(teacher, user, dto);
  }

  @Post('settings/change-password')
  async changePassword(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangeTeacherPasswordDto,
  ) {
    return this.settingsService.changePassword(teacher, user, dto);
  }

  @Delete('settings/sessions/:sessionId')
  async revokeSession(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ) {
    return this.settingsService.revokeSession(teacher, sessionId);
  }

  @Get('events')
  async listAssignedEvents(@CurrentTeacher() teacher: TeacherContext) {
    return this.eventsService.listAssignedEvents(teacher);
  }

  @Get('events/:id')
  async getAssignedEvent(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.eventsService.getAssignedEventDetails(teacher, id);
  }

  @Post('events/:id/attendance/bulk')
  async bulkEventAttendance(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { records: { registrationId: string; attendanceStatus: AttendanceStatus }[] },
  ) {
    return this.eventsService.bulkAttendance(teacher, user.id, id, body.records ?? []);
  }

  @Post('events/:id/announcements')
  async createEventAnnouncement(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { title: string; body: string },
  ) {
    return this.eventsService.createAnnouncement(teacher, user.id, id, body.title, body.body);
  }
}
