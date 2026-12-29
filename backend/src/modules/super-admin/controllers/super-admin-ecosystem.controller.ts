import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AchievementStatus,
  AdminPermissionAction,
  ClubStatus,
  CompetitionStatus,
  EventStatus,
  PlatformContentStatus,
  PostModerationStatus,
  SpecialExperienceStatus,
} from '@prisma/client';
import {
  AdjustLeaderboardPointsDto,
  CreateCampaignDto,
  CreatePlatformCompetitionDto,
  ModeratePostDto,
  UpdatePlatformCompetitionDto,
  UpsertPlatformContentDto,
  UpsertSpecialExperienceDto,
} from '../dto/super-admin.dto';
import { RequireSuperAdminPermission } from '../super-admin.decorators';
import { RequestWithSuperAdmin, SuperAdminGuard } from '../super-admin.guard';
import { SuperAdminEcosystemService } from '../services/super-admin-ecosystem.service';
import { SuperAdminGrowthService } from '../services/super-admin-growth.service';

@ApiTags('Super Admin - Ecosystem & Growth')
@ApiBearerAuth()
@UseGuards(SuperAdminGuard)
@Controller('super-admin')
export class SuperAdminEcosystemController {
  constructor(
    private readonly ecosystem: SuperAdminEcosystemService,
    private readonly growth: SuperAdminGrowthService,
  ) {}

  // ---- Platform Content ----
  @RequireSuperAdminPermission('content', AdminPermissionAction.VIEW)
  @Get('content')
  listContent(
    @Query('search') search?: string,
    @Query('status') status?: PlatformContentStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.ecosystem.listContent({
      search,
      status,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
  }

  @RequireSuperAdminPermission('content', AdminPermissionAction.CREATE)
  @Post('content')
  createContent(@Req() req: RequestWithSuperAdmin, @Body() dto: UpsertPlatformContentDto) {
    return this.ecosystem.createContent(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('content', AdminPermissionAction.PUBLISH)
  @Patch('content/:id/status')
  updateContentStatus(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: PlatformContentStatus },
  ) {
    return this.ecosystem.updateContentStatus(req.superAdminContext!, id, body.status);
  }

  // ---- Social Feed Moderation ----
  @RequireSuperAdminPermission('social_feed', AdminPermissionAction.VIEW)
  @Get('social-feed')
  listSocialPosts(
    @Query('search') search?: string,
    @Query('status') status?: PostModerationStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.ecosystem.listSocialPosts({
      search,
      status,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
  }

  @RequireSuperAdminPermission('social_feed', AdminPermissionAction.VIEW)
  @Get('social-feed/:id')
  getSocialPostDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.ecosystem.getSocialPostDetail(id);
  }

  @RequireSuperAdminPermission('social_feed', AdminPermissionAction.SUSPEND)
  @Patch('social-feed/:id/moderate')
  moderatePost(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModeratePostDto,
  ) {
    return this.ecosystem.moderatePost(req.superAdminContext!, id, dto);
  }

  // ---- Communities & Clubs ----
  @RequireSuperAdminPermission('communities', AdminPermissionAction.VIEW)
  @Get('communities')
  listCommunities(
    @Query('search') search?: string,
    @Query('schoolId') schoolId?: string,
    @Query('status') status?: ClubStatus,
    @Query('page') page?: string,
  ) {
    return this.ecosystem.listClubs({
      search,
      schoolId,
      status,
      page: Number(page) || 1,
      limit: 20,
    });
  }

  @RequireSuperAdminPermission('clubs', AdminPermissionAction.VIEW)
  @Get('clubs')
  listClubs(
    @Query('search') search?: string,
    @Query('schoolId') schoolId?: string,
    @Query('status') status?: ClubStatus,
    @Query('page') page?: string,
  ) {
    return this.ecosystem.listClubs({
      search,
      schoolId,
      status,
      page: Number(page) || 1,
      limit: 20,
    });
  }

  @RequireSuperAdminPermission('clubs', AdminPermissionAction.EDIT)
  @Patch('clubs/:id/status')
  updateClubStatus(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: ClubStatus; reason?: string },
  ) {
    return this.ecosystem.updateClubStatus(req.superAdminContext!, id, body.status, body.reason);
  }

  // ---- Learning Hub Overview ----
  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.VIEW)
  @Get('learning-hub')
  listLearningActivities(
    @Query('search') search?: string,
    @Query('schoolId') schoolId?: string,
    @Query('activityType') activityType?: string,
    @Query('page') page?: string,
  ) {
    return this.ecosystem.listLearningActivities({
      search,
      schoolId,
      activityType,
      page: Number(page) || 1,
      limit: 20,
    });
  }

  // ---- Competitions ----
  @RequireSuperAdminPermission('competitions', AdminPermissionAction.VIEW)
  @Get('competitions')
  listCompetitions(
    @Query('search') search?: string,
    @Query('status') status?: CompetitionStatus,
    @Query('page') page?: string,
  ) {
    return this.ecosystem.listCompetitions({ search, status, page: Number(page) || 1, limit: 20 });
  }

  @RequireSuperAdminPermission('competitions', AdminPermissionAction.VIEW)
  @Get('competitions/:id')
  getCompetition(@Param('id', ParseUUIDPipe) id: string) {
    return this.ecosystem.getCompetition(id);
  }

  @RequireSuperAdminPermission('competitions', AdminPermissionAction.CREATE)
  @Post('competitions')
  createCompetition(@Req() req: RequestWithSuperAdmin, @Body() dto: CreatePlatformCompetitionDto) {
    return this.ecosystem.createCompetition(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('competitions', AdminPermissionAction.EDIT)
  @Patch('competitions/:id')
  updateCompetition(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlatformCompetitionDto,
  ) {
    return this.ecosystem.updateCompetition(req.superAdminContext!, id, dto);
  }

  // ---- Events ----
  @RequireSuperAdminPermission('events', AdminPermissionAction.VIEW)
  @Get('events')
  listEvents(
    @Query('search') search?: string,
    @Query('schoolId') schoolId?: string,
    @Query('status') status?: EventStatus,
    @Query('page') page?: string,
  ) {
    return this.ecosystem.listEvents({
      search,
      schoolId,
      status,
      page: Number(page) || 1,
      limit: 20,
    });
  }

  @RequireSuperAdminPermission('events', AdminPermissionAction.VIEW)
  @Get('events/policy')
  getEventPolicy() {
    return this.ecosystem.getEventPolicy();
  }

  @RequireSuperAdminPermission('events', AdminPermissionAction.EDIT)
  @Patch('events/policy')
  updateEventPolicy(@Req() req: RequestWithSuperAdmin, @Body() body: { requireApproval: boolean }) {
    return this.ecosystem.updateEventPolicy(req.superAdminContext!, Boolean(body.requireApproval));
  }

  @RequireSuperAdminPermission('events', AdminPermissionAction.VIEW)
  @Get('events/categories')
  listGlobalEventCategories() {
    return this.ecosystem.listGlobalEventCategories();
  }

  @RequireSuperAdminPermission('events', AdminPermissionAction.EDIT)
  @Post('events/categories')
  createGlobalEventCategory(@Req() req: RequestWithSuperAdmin, @Body() body: { name: string }) {
    return this.ecosystem.createGlobalEventCategory(req.superAdminContext!, body.name);
  }

  @RequireSuperAdminPermission('events', AdminPermissionAction.EDIT)
  @Patch('events/categories/:id')
  toggleGlobalEventCategory(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { isActive: boolean },
  ) {
    return this.ecosystem.toggleGlobalEventCategory(req.superAdminContext!, id, body.isActive);
  }

  @RequireSuperAdminPermission('events', AdminPermissionAction.EDIT)
  @Patch('events/:id/status')
  updateEventStatus(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: EventStatus; reason?: string },
  ) {
    return this.ecosystem.updateEventStatus(req.superAdminContext!, id, body.status, body.reason);
  }

  // ---- Talent Passports ----
  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.VIEW)
  @Get('talent-passports')
  listAchievements(
    @Query('search') search?: string,
    @Query('schoolId') schoolId?: string,
    @Query('status') status?: AchievementStatus,
    @Query('page') page?: string,
  ) {
    return this.growth.listAchievements({
      search,
      schoolId,
      status,
      page: Number(page) || 1,
      limit: 20,
    });
  }

  // ---- Leaderboards ----
  @RequireSuperAdminPermission('leaderboards', AdminPermissionAction.VIEW)
  @Get('leaderboards')
  getLeaderboards(@Query('schoolId') schoolId?: string) {
    return this.growth.getLeaderboardOverview(schoolId);
  }

  @RequireSuperAdminPermission('leaderboards', AdminPermissionAction.EDIT)
  @Post('leaderboards/adjust')
  adjustPoints(@Req() req: RequestWithSuperAdmin, @Body() dto: AdjustLeaderboardPointsDto) {
    return this.growth.adjustPoints(req.superAdminContext!, dto);
  }

  // ---- Special Experiences ----
  @RequireSuperAdminPermission('special_experiences', AdminPermissionAction.VIEW)
  @Get('special-experiences')
  listExperiences() {
    return this.growth.listExperiences();
  }

  @RequireSuperAdminPermission('special_experiences', AdminPermissionAction.CREATE)
  @Post('special-experiences')
  createExperience(@Req() req: RequestWithSuperAdmin, @Body() dto: UpsertSpecialExperienceDto) {
    return this.growth.createExperience(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('special_experiences', AdminPermissionAction.PUBLISH)
  @Patch('special-experiences/:id/status')
  updateExperienceStatus(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: SpecialExperienceStatus },
  ) {
    return this.growth.updateExperienceStatus(req.superAdminContext!, id, body.status);
  }

  // ---- Notification Campaigns ----
  @RequireSuperAdminPermission('notifications', AdminPermissionAction.VIEW)
  @Get('notifications')
  listCampaigns() {
    return this.growth.listCampaigns();
  }

  @RequireSuperAdminPermission('notifications', AdminPermissionAction.CREATE)
  @Post('notifications')
  createCampaign(@Req() req: RequestWithSuperAdmin, @Body() dto: CreateCampaignDto) {
    return this.growth.createCampaign(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('notifications', AdminPermissionAction.EDIT)
  @Patch('notifications/:id/cancel')
  cancelCampaign(@Req() req: RequestWithSuperAdmin, @Param('id', ParseUUIDPipe) id: string) {
    return this.growth.cancelCampaign(req.superAdminContext!, id);
  }

  @RequireSuperAdminPermission('competitions', AdminPermissionAction.VIEW)
  @Get('organisers')
  listOrganisers(@Query('status') status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED') {
    return this.ecosystem.listOrganisers(status);
  }

  @RequireSuperAdminPermission('competitions', AdminPermissionAction.EDIT)
  @Post('organisers')
  createOrganiser(
    @Req() req: RequestWithSuperAdmin,
    @Body()
    body: {
      name: string;
      type?: string;
      contactPerson?: string;
      email: string;
      phone?: string;
      registrationInfo?: string;
    },
  ) {
    return this.ecosystem.createOrganiser(req.superAdminContext!, body);
  }

  @RequireSuperAdminPermission('competitions', AdminPermissionAction.EDIT)
  @Patch('organisers/:id/status')
  updateOrganiserStatus(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED'; reason?: string },
  ) {
    return this.ecosystem.updateOrganiserStatus(
      req.superAdminContext!,
      id,
      body.status,
      body.reason,
    );
  }

  @RequireSuperAdminPermission('competitions', AdminPermissionAction.VIEW)
  @Get('competitions/:id/judges')
  listCompetitionJudges(@Param('id', ParseUUIDPipe) id: string) {
    return this.ecosystem.listCompetitionJudges(id);
  }

  @RequireSuperAdminPermission('competitions', AdminPermissionAction.EDIT)
  @Post('competitions/:id/judges')
  assignCompetitionJudge(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { userId: string },
  ) {
    return this.ecosystem.assignCompetitionJudge(req.superAdminContext!, id, body.userId);
  }

  @RequireSuperAdminPermission('competitions', AdminPermissionAction.VIEW)
  @Get('competitions/:id/criteria')
  listCompetitionCriteria(@Param('id', ParseUUIDPipe) id: string) {
    return this.ecosystem.listCompetitionCriteria(id);
  }

  @RequireSuperAdminPermission('competitions', AdminPermissionAction.EDIT)
  @Post('competitions/:id/criteria')
  createCompetitionCriteria(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      name: string;
      description?: string;
      maxMarks: number;
      weightage?: number;
      orderIndex?: number;
    },
  ) {
    return this.ecosystem.createCompetitionCriteria(req.superAdminContext!, id, body);
  }

  @RequireSuperAdminPermission('competitions', AdminPermissionAction.VIEW)
  @Get('competitions/:id/evaluations/progress')
  getEvaluationProgress(@Param('id', ParseUUIDPipe) id: string) {
    return this.ecosystem.getEvaluationProgress(id);
  }
}
