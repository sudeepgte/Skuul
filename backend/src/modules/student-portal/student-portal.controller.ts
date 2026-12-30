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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SpecialExperienceType } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/types/auth.types';
import {
  AddStudentSkillDto,
  ChangeStudentPasswordDto,
  CreateContentReportDto,
  CreateConversationDto,
  CreateSocialCommentDto,
  CreateSocialPostDto,
  CreateStudentProjectDto,
  JoinCompetitionTeamDto,
  ParticipateSpecialExperienceDto,
  RequestSkillVerificationDto,
  ResubmitAchievementDto,
  SendMessageDto,
  SubmitAssignmentDto,
  SubmitQuizAttemptDto,
  SubmitStudentAchievementDto,
  UpdateSocialPostDto,
  UpdateStudentInterestsDto,
  UpdateStudentProfileDto,
  UpdateStudentProjectDto,
  UpdateStudentSettingsDto,
  UpdateStudentSkillDto,
} from './dto/student-portal.dto';
import { StudentActivitiesService } from './services/student-activities.service';
import { StudentHomeService } from './services/student-home.service';
import { StudentLearningService } from './services/student-learning.service';
import { StudentProfileService } from './services/student-profile.service';
import { StudentSocialService } from './services/student-social.service';
import { CurrentStudent, StudentContext } from './student-context.decorators';
import { StudentGuard } from './student.guard';

@ApiTags('Student Portal')
@ApiBearerAuth()
@UseGuards(StudentGuard)
@Controller('student-portal')
export class StudentPortalController {
  constructor(
    private readonly homeService: StudentHomeService,
    private readonly profileService: StudentProfileService,
    private readonly socialService: StudentSocialService,
    private readonly activitiesService: StudentActivitiesService,
    private readonly learningService: StudentLearningService,
  ) {}

  // ---- 1. Home ----
  @Get('home')
  @ApiOperation({ summary: 'Personalized Student Home data from live PostgreSQL records' })
  async getHome(@CurrentStudent() student: StudentContext) {
    return this.homeService.getHome(student);
  }

  // ---- 2. My Profile & 8. Talent Passport ----
  @Get('profile')
  async getProfile(@CurrentStudent() student: StudentContext) {
    return this.profileService.getMyProfile(student);
  }

  @Patch('profile')
  async updateProfile(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateStudentProfileDto,
  ) {
    return this.profileService.updateMyProfile(student, user, dto);
  }

  @Patch('profile/interests')
  async setInterests(
    @CurrentStudent() student: StudentContext,
    @Body() dto: UpdateStudentInterestsDto,
  ) {
    return this.profileService.setInterests(student, dto.interests);
  }

  @Get('passport')
  async getTalentPassport(@CurrentStudent() student: StudentContext) {
    return this.profileService.getTalentPassport(student);
  }

  @Post('profile/skills')
  async addSkill(@CurrentStudent() student: StudentContext, @Body() dto: AddStudentSkillDto) {
    return this.profileService.addSkill(student, dto);
  }

  @Patch('profile/skills/:id')
  async updateSkill(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStudentSkillDto,
  ) {
    return this.profileService.updateSkill(student, id, dto);
  }

  @Post('profile/skills/:id/request-verification')
  async requestSkillVerification(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequestSkillVerificationDto,
  ) {
    return this.profileService.requestSkillVerification(student, user, id, dto);
  }

  @Delete('profile/skills/:id')
  async removeSkill(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.profileService.removeSkill(student, id);
  }

  @Post('passport/projects')
  async createProject(
    @CurrentStudent() student: StudentContext,
    @Body() dto: CreateStudentProjectDto,
  ) {
    return this.profileService.createProject(student, dto);
  }

  @Patch('passport/projects/:id')
  async updateProject(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStudentProjectDto,
  ) {
    return this.profileService.updateProject(student, id, dto);
  }

  @Delete('passport/projects/:id')
  async deleteProject(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.profileService.deleteProject(student, id);
  }

  @Post('passport/achievements')
  async submitAchievement(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SubmitStudentAchievementDto,
  ) {
    return this.profileService.submitAchievement(student, user, dto);
  }

  @Patch('passport/achievements/:id/resubmit')
  async resubmitAchievement(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResubmitAchievementDto,
  ) {
    return this.profileService.resubmitAchievement(student, user, id, dto);
  }

  @Post('passport/share')
  async generateShareLink(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.profileService.generateShareLink(student, user);
  }

  @Delete('passport/share')
  async revokeShareLink(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.profileService.revokeShareLink(student, user);
  }

  // ---- 3. Social Feed ----
  @Get('feed')
  async getFeed(
    @CurrentStudent() student: StudentContext,
    @Query('scope') scope?: 'FOR_YOU' | 'SCHOOL' | 'FOLLOWING' | 'SAVED',
    @Query('search') search?: string,
    @Query('postType') postType?: string,
  ) {
    return this.socialService.getFeed(student, scope, { search, postType });
  }

  @Post('feed/posts')
  async createPost(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSocialPostDto,
  ) {
    return this.socialService.createPost(student, user, dto);
  }

  @Patch('feed/posts/:id')
  async updatePost(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSocialPostDto,
  ) {
    return this.socialService.updatePost(student, id, dto);
  }

  @Delete('feed/posts/:id')
  async deletePost(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.socialService.deletePost(student, id);
  }

  @Post('feed/posts/:id/like')
  async toggleLike(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.socialService.toggleLike(student, id);
  }

  @Post('feed/posts/:id/save')
  async toggleSave(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.socialService.toggleSave(student, id);
  }

  @Post('feed/posts/:id/comments')
  async addComment(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateSocialCommentDto,
  ) {
    return this.socialService.addComment(student, id, dto.content, dto.parentId);
  }

  @Patch('feed/comments/:id')
  async updateComment(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateSocialCommentDto,
  ) {
    return this.socialService.updateComment(student, id, dto.content);
  }

  @Delete('feed/comments/:id')
  async deleteComment(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.socialService.deleteComment(student, id);
  }

  @Post('social/follow/:userId')
  async toggleFollow(
    @CurrentStudent() student: StudentContext,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.socialService.toggleFollow(student, userId);
  }

  @Post('reports')
  async reportContent(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateContentReportDto,
  ) {
    return this.socialService.reportContent(student, user, dto);
  }

  // ---- 4. Explore ----
  @Get('explore')
  async explore(@CurrentStudent() student: StudentContext, @Query('search') search?: string) {
    return this.socialService.explore(student, search);
  }

  @Get('explore/students/:studentId/skillfolio')
  async exploreStudentSkillfolio(
    @CurrentStudent() student: StudentContext,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    return this.socialService.getStudentSkillfolio(student, studentId);
  }

  @Post('explore/teachers/:teacherUserId/follow')
  async requestFollowTeacher(
    @CurrentStudent() student: StudentContext,
    @Param('teacherUserId', ParseUUIDPipe) teacherUserId: string,
  ) {
    return this.socialService.requestFollowTeacher(student, teacherUserId);
  }

  @Get('explore/teachers/:teacherUserId/profile')
  async exploreTeacherProfile(
    @CurrentStudent() student: StudentContext,
    @Param('teacherUserId', ParseUUIDPipe) teacherUserId: string,
  ) {
    return this.socialService.getTeacherProfileForStudent(student, teacherUserId);
  }

  // ---- 5. Messages ----
  @Get('messages/recipients')
  async listRecipients(
    @CurrentStudent() student: StudentContext,
    @Query('search') search?: string,
  ) {
    return this.socialService.listEligibleRecipients(student, search);
  }

  @Get('messages/conversations')
  async listConversations(
    @CurrentStudent() student: StudentContext,
    @Query('search') search?: string,
  ) {
    return this.socialService.listConversations(student, search);
  }

  @Delete('messages/:messageId')
  async deleteMessage(
    @CurrentStudent() student: StudentContext,
    @Param('messageId', ParseUUIDPipe) messageId: string,
  ) {
    return this.socialService.deleteMessage(student, messageId);
  }

  @Post('messages/conversations')
  async createConversation(
    @CurrentStudent() student: StudentContext,
    @Body() dto: CreateConversationDto,
  ) {
    return this.socialService.createConversation(student, dto);
  }

  @Get('messages/conversations/:id')
  async getMessages(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.socialService.getMessages(student, id);
  }

  @Post('messages/conversations/:id')
  async sendMessage(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.socialService.sendMessage(student, id, dto.content, dto.attachmentFileId);
  }

  @Post('messages/block/:userId')
  async blockUser(
    @CurrentStudent() student: StudentContext,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.socialService.blockUser(student, userId);
  }

  // ---- 6. Communities ----
  @Get('communities')
  async listCommunities(@CurrentStudent() student: StudentContext) {
    return this.activitiesService.listCommunities(student);
  }

  @Get('communities/:clubId')
  async getCommunityDetail(
    @CurrentStudent() student: StudentContext,
    @Param('clubId', ParseUUIDPipe) clubId: string,
  ) {
    return this.activitiesService.getCommunityDetail(student, clubId);
  }

  @Post('communities/:clubId/join')
  async joinCommunity(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('clubId', ParseUUIDPipe) clubId: string,
  ) {
    return this.activitiesService.requestClubMembership(student, user, clubId);
  }

  @Post('communities/:clubId/leave')
  async leaveCommunity(
    @CurrentStudent() student: StudentContext,
    @Param('clubId', ParseUUIDPipe) clubId: string,
  ) {
    return this.activitiesService.leaveClub(student, clubId);
  }

  // ---- 7. Competition Arena ----
  @Get('competitions')
  async listCompetitions(@CurrentStudent() student: StudentContext) {
    return this.activitiesService.listCompetitions(student);
  }

  @Post('competitions/:id/register')
  async registerCompetition(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: JoinCompetitionTeamDto,
  ) {
    return this.activitiesService.registerCompetition(student, user, id, {
      teamName: dto.name,
      description: dto.description,
    });
  }

  // ---- 9. Learning Hub ----
  @Get('learning')
  async getLearning(@CurrentStudent() student: StudentContext) {
    return this.learningService.getLearningHub(student);
  }

  @Post('learning/:activityId/submit')
  async submitAssignment(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('activityId', ParseUUIDPipe) activityId: string,
    @Body() dto: SubmitAssignmentDto,
  ) {
    return this.learningService.submitAssignment(student, user, activityId, dto);
  }

  @Post('learning/:activityId/quiz-start')
  async startQuizAttempt(
    @CurrentStudent() student: StudentContext,
    @Param('activityId', ParseUUIDPipe) activityId: string,
  ) {
    return this.learningService.startQuizAttempt(student, activityId);
  }

  @Post('learning/:activityId/quiz-attempt')
  async submitQuizAttempt(
    @CurrentStudent() student: StudentContext,
    @Param('activityId', ParseUUIDPipe) activityId: string,
    @Body() dto: SubmitQuizAttemptDto,
  ) {
    return this.learningService.submitQuizAttempt(student, activityId, dto.answers, dto.attemptId);
  }

  @Post('learning/:activityId/bookmark')
  async bookmarkLearning(
    @CurrentStudent() student: StudentContext,
    @Param('activityId', ParseUUIDPipe) activityId: string,
  ) {
    return this.learningService.bookmarkActivity(student, activityId);
  }

  @Delete('learning/:activityId/bookmark')
  async unbookmarkLearning(
    @CurrentStudent() student: StudentContext,
    @Param('activityId', ParseUUIDPipe) activityId: string,
  ) {
    return this.learningService.unbookmarkActivity(student, activityId);
  }

  // ---- 10. Events ----
  @Get('events')
  async listEvents(@CurrentStudent() student: StudentContext) {
    return this.activitiesService.listEvents(student);
  }

  @Post('events/:id/register')
  async registerEvent(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.activitiesService.registerEvent(student, user, id);
  }

  @Post('events/:id/withdraw')
  async withdrawEvent(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.activitiesService.withdrawEvent(student, id);
  }

  // ---- 11. Leaderboard ----
  @Get('leaderboard')
  async getLeaderboard(
    @CurrentStudent() student: StudentContext,
    @Query('scope') scope?: 'OVERALL' | 'SCHOOL' | 'MONTHLY',
  ) {
    return this.learningService.getLeaderboard(student, scope);
  }

  // ---- 12. Special Experiences ----
  @Get('experiences')
  async listExperiences(
    @CurrentStudent() student: StudentContext,
    @Query('type') type?: SpecialExperienceType,
  ) {
    return this.learningService.listExperiences(student, type);
  }

  @Post('experiences/:id/participate')
  async participateExperience(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ParticipateSpecialExperienceDto,
  ) {
    return this.learningService.participateExperience(student, user, id, dto);
  }

  // ---- 13. Settings ----
  @Get('settings')
  async getSettings(@CurrentStudent() student: StudentContext) {
    return this.learningService.getSettings(student);
  }

  @Patch('settings')
  async updateSettings(
    @CurrentStudent() student: StudentContext,
    @Body() dto: UpdateStudentSettingsDto,
  ) {
    return this.learningService.updateSettings(student, dto);
  }

  @Post('settings/change-password')
  async changePassword(
    @CurrentStudent() student: StudentContext,
    @Body() dto: ChangeStudentPasswordDto,
  ) {
    return this.learningService.changePassword(student, dto.currentPassword, dto.newPassword);
  }

  @Delete('settings/sessions/:id')
  async revokeSession(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.learningService.revokeSession(student, id);
  }
}
