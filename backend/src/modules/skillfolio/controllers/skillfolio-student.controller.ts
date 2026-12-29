import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import {
  RequestSkillVerificationDto,
  ResubmitAchievementDto,
} from '../../student-portal/dto/student-portal.dto';
import { StudentProfileService } from '../../student-portal/services/student-profile.service';
import { CurrentStudent, StudentContext } from '../../student-portal/student-context.decorators';
import { StudentGuard } from '../../student-portal/student.guard';
import {
  CreateCertificateDto,
  CreateSkillfolioAchievementDto,
  CreateSkillfolioSkillDto,
  ImportSocialPostProjectDto,
  OpenDisputeDto,
  RespondRecommendationDto,
  SubmitSkillfolioProjectDto,
  UpdateCertificateDto,
  UpdateSkillfolioProfileDto,
  UpdateSkillfolioSkillDto,
  UpsertSkillfolioProjectDto,
} from '../dto/skillfolio.dto';
import { SkillfolioStudentService } from '../services/skillfolio-student.service';
import { SkillfolioTaxonomyService } from '../services/skillfolio-taxonomy.service';

@ApiTags('Skillfolio - Student')
@ApiBearerAuth()
@UseGuards(StudentGuard)
@Controller('skillfolio/student')
export class SkillfolioStudentController {
  constructor(
    private readonly service: SkillfolioStudentService,
    private readonly legacyProfile: StudentProfileService,
    private readonly taxonomy: SkillfolioTaxonomyService,
  ) {}

  @Get('overview')
  getOverview(@CurrentStudent() student: StudentContext) {
    return this.service.getOverview(student);
  }

  @Get('taxonomy')
  getTaxonomy() {
    return this.taxonomy.getPublicTaxonomy(false);
  }

  @Patch('portfolio/settings')
  updatePortfolioSettings(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateSkillfolioProfileDto,
  ) {
    return this.service.updateProfile(student, user, dto);
  }

  // ---- Skills ----
  @Post('skills')
  createSkill(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSkillfolioSkillDto,
  ) {
    return this.service.createSkill(student, user, dto);
  }

  @Patch('skills/:id')
  updateSkill(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSkillfolioSkillDto,
  ) {
    return this.service.updateSkill(student, id, dto);
  }

  @Post('skills/:id/request-verification')
  requestSkillVerification(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequestSkillVerificationDto,
  ) {
    return this.legacyProfile.requestSkillVerification(student, user, id, dto);
  }

  @Delete('skills/:id')
  deleteSkill(@CurrentStudent() student: StudentContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteSkill(student, id);
  }

  // ---- Projects ----
  @Post('projects')
  createProject(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpsertSkillfolioProjectDto,
  ) {
    return this.service.createProjectDraftOrRecord(student, user, dto);
  }

  @Patch('projects/:id')
  updateProject(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertSkillfolioProjectDto,
  ) {
    return this.service.updateProject(student, id, dto);
  }

  @Post('projects/:id/submit')
  submitProject(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitSkillfolioProjectDto,
  ) {
    return this.service.submitProject(student, user, id, dto);
  }

  @Delete('projects/:id')
  deleteProject(@CurrentStudent() student: StudentContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteProject(student, id);
  }

  @Post('projects/import-social')
  importSocialPost(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ImportSocialPostProjectDto,
  ) {
    return this.service.importFromSocialPost(student, user, dto);
  }

  @Post('projects/:id/share-feed')
  shareProjectToFeed(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.shareProjectToFeed(student, user, id);
  }

  // ---- Certificates ----
  @Post('certificates')
  createCertificate(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCertificateDto,
  ) {
    return this.service.createCertificate(student, user, dto);
  }

  @Patch('certificates/:id')
  updateCertificate(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCertificateDto,
  ) {
    return this.service.updateCertificate(student, user, id, dto);
  }

  @Post('certificates/:id/withdraw')
  withdrawCertificate(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.withdrawCertificate(student, id);
  }

  // ---- Achievements ----
  @Post('achievements')
  createAchievement(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSkillfolioAchievementDto,
  ) {
    return this.service.createAchievement(student, user, dto);
  }

  @Patch('achievements/:id/resubmit')
  resubmitAchievement(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResubmitAchievementDto,
  ) {
    return this.legacyProfile.resubmitAchievement(student, user, id, dto);
  }

  @Post('achievements/:id/withdraw')
  withdrawAchievement(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.withdrawAchievement(student, id);
  }

  // ---- Verification History, Disputes & Recommendations ----
  @Get('verification-history')
  getVerificationHistory(@CurrentStudent() student: StudentContext) {
    return this.service.getVerificationHistory(student);
  }

  @Post('disputes')
  openDispute(
    @CurrentStudent() student: StudentContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: OpenDisputeDto,
  ) {
    return this.service.openDispute(student, user, dto);
  }

  @Patch('recommendations/:id/respond')
  respondRecommendation(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RespondRecommendationDto,
  ) {
    return this.service.respondRecommendation(student, id, dto);
  }
}
