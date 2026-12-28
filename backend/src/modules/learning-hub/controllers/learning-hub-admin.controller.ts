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
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AdminPermissionAction,
  LearningResourceStatus,
  LearningResourceType,
} from '@prisma/client';
import { RequireSuperAdminPermission } from '../../super-admin/super-admin.decorators';
import { RequestWithSuperAdmin, SuperAdminGuard } from '../../super-admin/super-admin.guard';
import {
  CreateCareerDto,
  CreateCourseDto,
  CreateCourseLessonDto,
  CreateCourseModuleDto,
  CreateLearningResourceDto,
  CreatePathwayDto,
  CreatePracticeQuizDto,
  PathwayStepInputDto,
  PracticeQuestionDto,
  ReviewLearningResourceDto,
  UpdateLearningResourceDto,
  UpsertCareerCategoryDto,
  UpsertLearningCategoryDto,
  UpsertLearningSubjectDto,
} from '../dto/learning-hub.dto';
import { LearningHubCatalogService } from '../services/learning-hub-catalog.service';
import { LearningHubPathwaysService } from '../services/learning-hub-pathways.service';
import { LearningHubPracticeService } from '../services/learning-hub-practice.service';

@ApiTags('Learning Hub - Super Admin')
@ApiBearerAuth()
@UseGuards(SuperAdminGuard)
@Controller('learning-hub/admin')
export class LearningHubAdminController {
  constructor(
    private readonly catalog: LearningHubCatalogService,
    private readonly practice: LearningHubPracticeService,
    private readonly pathways: LearningHubPathwaysService,
  ) {}

  // ---- Categories & Subjects ----
  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.VIEW)
  @Get('categories')
  listCategories() {
    return this.catalog.listCategories(false);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.CREATE)
  @Post('categories')
  createCategory(@Req() req: RequestWithSuperAdmin, @Body() dto: UpsertLearningCategoryDto) {
    return this.catalog.createCategory(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.EDIT)
  @Patch('categories/:id')
  updateCategory(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertLearningCategoryDto,
  ) {
    return this.catalog.updateCategory(req.superAdminContext!, id, dto);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.VIEW)
  @Get('subjects')
  listSubjects() {
    return this.catalog.listSubjects(false);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.CREATE)
  @Post('subjects')
  createSubject(@Req() req: RequestWithSuperAdmin, @Body() dto: UpsertLearningSubjectDto) {
    return this.catalog.createSubject(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.EDIT)
  @Patch('subjects/:id')
  updateSubject(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertLearningSubjectDto,
  ) {
    return this.catalog.updateSubject(req.superAdminContext!, id, dto);
  }

  // ---- Platform Resources (Materials, Videos, Notes, Review Queue) ----
  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.VIEW)
  @Get('resources')
  listResources(
    @Query('search') search?: string,
    @Query('resourceType') resourceType?: LearningResourceType,
    @Query('status') status?: LearningResourceStatus,
    @Query('subject') subject?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.catalog.listResourcesAdmin({
      search,
      resourceType,
      status,
      subject,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.CREATE)
  @Post('resources')
  createResource(@Req() req: RequestWithSuperAdmin, @Body() dto: CreateLearningResourceDto) {
    return this.catalog.createResource(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.EDIT)
  @Patch('resources/:id')
  updateResource(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLearningResourceDto,
  ) {
    return this.catalog.updateResource(req.superAdminContext!, id, dto);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.APPROVE)
  @Post('resources/:id/review')
  reviewResource(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewLearningResourceDto,
  ) {
    return this.catalog.reviewResource(req.superAdminContext!, id, dto);
  }

  // ---- Courses ----
  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.VIEW)
  @Get('courses')
  listCourses() {
    return this.catalog.listCoursesAdmin();
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.CREATE)
  @Post('courses')
  createCourse(@Req() req: RequestWithSuperAdmin, @Body() dto: CreateCourseDto) {
    return this.catalog.createCourse(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.EDIT)
  @Patch('courses/:id')
  updateCourse(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<CreateCourseDto>,
  ) {
    return this.catalog.updateCourse(req.superAdminContext!, id, dto);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.PUBLISH)
  @Patch('courses/:id/status')
  updateCourseStatus(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: LearningResourceStatus },
  ) {
    return this.catalog.updateCourseStatus(req.superAdminContext!, id, body.status);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.EDIT)
  @Post('courses/:id/modules')
  addCourseModule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCourseModuleDto,
  ) {
    return this.catalog.addCourseModule(id, dto);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.EDIT)
  @Post('modules/:moduleId/lessons')
  addCourseLesson(
    @Param('moduleId', ParseUUIDPipe) moduleId: string,
    @Body() dto: CreateCourseLessonDto,
  ) {
    return this.catalog.addCourseLesson(moduleId, dto);
  }

  // ---- Practice Quizzes ----
  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.VIEW)
  @Get('practice-quizzes')
  listPracticeQuizzes() {
    return this.practice.listAdmin();
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.VIEW)
  @Get('practice-quizzes/:id')
  getPracticeQuiz(@Param('id', ParseUUIDPipe) id: string) {
    return this.practice.getAdminById(id);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.CREATE)
  @Post('practice-quizzes')
  createPracticeQuiz(@Req() req: RequestWithSuperAdmin, @Body() dto: CreatePracticeQuizDto) {
    return this.practice.create(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.PUBLISH)
  @Patch('practice-quizzes/:id/status')
  updatePracticeQuizStatus(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: LearningResourceStatus },
  ) {
    return this.practice.updateStatus(req.superAdminContext!, id, body.status);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.EDIT)
  @Post('practice-quizzes/:id/questions')
  addPracticeQuestion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PracticeQuestionDto,
  ) {
    return this.practice.addQuestion(id, dto);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.DELETE)
  @Delete('practice-quizzes/:id/questions/:questionId')
  deletePracticeQuestion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
  ) {
    return this.practice.deleteQuestion(id, questionId);
  }

  // ---- Skill Pathways ----
  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.VIEW)
  @Get('pathways')
  listPathways() {
    return this.pathways.listPathwaysAdmin();
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.CREATE)
  @Post('pathways')
  createPathway(@Req() req: RequestWithSuperAdmin, @Body() dto: CreatePathwayDto) {
    return this.pathways.createPathway(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.PUBLISH)
  @Patch('pathways/:id/status')
  updatePathwayStatus(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: LearningResourceStatus },
  ) {
    return this.pathways.updatePathwayStatus(req.superAdminContext!, id, body.status);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.EDIT)
  @Post('pathways/:id/steps')
  addPathwayStep(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PathwayStepInputDto) {
    return this.pathways.addPathwayStep(id, dto);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.DELETE)
  @Delete('pathways/:id/steps/:stepId')
  deletePathwayStep(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('stepId', ParseUUIDPipe) stepId: string,
  ) {
    return this.pathways.deletePathwayStep(id, stepId);
  }

  // ---- Career Discovery ----
  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.VIEW)
  @Get('career-categories')
  listCareerCategories() {
    return this.pathways.listCareerCategoriesAdmin();
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.CREATE)
  @Post('career-categories')
  createCareerCategory(@Body() dto: UpsertCareerCategoryDto) {
    return this.pathways.createCareerCategory(dto);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.VIEW)
  @Get('careers')
  listCareers() {
    return this.pathways.listCareersAdmin();
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.CREATE)
  @Post('careers')
  createCareer(@Req() req: RequestWithSuperAdmin, @Body() dto: CreateCareerDto) {
    return this.pathways.createCareer(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('learning_hub', AdminPermissionAction.PUBLISH)
  @Patch('careers/:id/status')
  updateCareerStatus(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: LearningResourceStatus },
  ) {
    return this.pathways.updateCareerStatus(req.superAdminContext!, id, body.status);
  }
}
