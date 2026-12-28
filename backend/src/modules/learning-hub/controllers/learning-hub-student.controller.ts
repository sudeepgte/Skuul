import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { LearningResourceType } from '@prisma/client';
import { CurrentStudent, StudentContext } from '../../student-portal/student-context.decorators';
import { StudentGuard } from '../../student-portal/student.guard';
import {
  CompletePathwayStepDto,
  SubmitPracticeQuizDto,
  UpdateResourceProgressDto,
} from '../dto/learning-hub.dto';
import { LearningHubCatalogService } from '../services/learning-hub-catalog.service';
import { LearningHubPathwaysService } from '../services/learning-hub-pathways.service';
import { LearningHubPracticeService } from '../services/learning-hub-practice.service';

@ApiTags('Learning Hub - Student')
@ApiBearerAuth()
@UseGuards(StudentGuard)
@Controller('learning-hub/student')
export class LearningHubStudentController {
  constructor(
    private readonly catalog: LearningHubCatalogService,
    private readonly practice: LearningHubPracticeService,
    private readonly pathways: LearningHubPathwaysService,
  ) {}

  @Get('categories')
  @ApiOperation({ summary: 'List active Learning Hub categories' })
  listCategories() {
    return this.catalog.listCategories(true);
  }

  @Get('subjects')
  @ApiOperation({ summary: 'List active Learning Hub subjects' })
  listSubjects() {
    return this.catalog.listSubjects(true);
  }

  @Get('recommendations')
  @ApiOperation({ summary: 'Transparent rule-based learning recommendations for student' })
  getRecommendations(@CurrentStudent() student: StudentContext) {
    return this.catalog.getRecommendationsForStudent(student);
  }

  @Get('resources')
  @ApiOperation({ summary: 'List eligible published platform learning resources' })
  listResources(
    @CurrentStudent() student: StudentContext,
    @Query('resourceType') resourceType?: LearningResourceType,
    @Query('subject') subject?: string,
    @Query('topic') topic?: string,
    @Query('search') search?: string,
    @Query('bookmarked') bookmarked?: string,
  ) {
    return this.catalog.listResourcesForStudent(student, {
      resourceType,
      subject,
      topic,
      search,
      onlyBookmarked: bookmarked === 'true',
    });
  }

  @Get('resources/:id')
  @ApiOperation({ summary: 'Open resource detail and record access history' })
  getResource(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.catalog.getResourceDetailForStudent(student, id);
  }

  @Post('resources/:id/progress')
  @ApiOperation({ summary: 'Update video position or explicit resource completion' })
  updateProgress(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateResourceProgressDto,
  ) {
    return this.catalog.updateResourceProgress(student, id, dto);
  }

  @Post('resources/:id/bookmark')
  @ApiOperation({ summary: 'Bookmark a published learning resource' })
  saveResource(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.catalog.toggleResourceBookmark(student, id, true);
  }

  @Delete('resources/:id/bookmark')
  @ApiOperation({ summary: 'Remove bookmark from a learning resource' })
  unsaveResource(
    @CurrentStudent() student: StudentContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.catalog.toggleResourceBookmark(student, id, false);
  }

  // ---- Courses ----
  @Get('courses')
  @ApiOperation({ summary: 'List eligible published courses with student enrollment progress' })
  listCourses(@CurrentStudent() student: StudentContext) {
    return this.catalog.listCoursesForStudent(student);
  }

  @Get('courses/:courseId')
  @ApiOperation({ summary: 'Get course modules, lessons, and enrollment progress' })
  getCourse(
    @CurrentStudent() student: StudentContext,
    @Param('courseId', ParseUUIDPipe) courseId: string,
  ) {
    return this.catalog.getCourseDetailForStudent(student, courseId);
  }

  @Post('courses/:courseId/enroll')
  @ApiOperation({ summary: 'Enroll in a published course' })
  enrollCourse(
    @CurrentStudent() student: StudentContext,
    @Param('courseId', ParseUUIDPipe) courseId: string,
  ) {
    return this.catalog.enrollCourse(student, courseId);
  }

  @Post('courses/:courseId/lessons/:lessonId/complete')
  @ApiOperation({ summary: 'Mark a course lesson as completed' })
  completeCourseLesson(
    @CurrentStudent() student: StudentContext,
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Param('lessonId', ParseUUIDPipe) lessonId: string,
  ) {
    return this.catalog.completeCourseLesson(student, courseId, lessonId);
  }

  // ---- Separate Practice Quizzes ----
  @Get('practice-quizzes')
  @ApiOperation({ summary: 'List published platform practice quizzes (separate from formal quizzes)' })
  listPracticeQuizzes(
    @CurrentStudent() student: StudentContext,
    @Query('subject') subject?: string,
    @Query('search') search?: string,
  ) {
    return this.practice.listForStudent(student, { subject, search });
  }

  @Post('practice-quizzes/:quizId/start')
  @ApiOperation({ summary: 'Start a timed practice quiz attempt (answer keys withheld)' })
  startPracticeQuiz(
    @CurrentStudent() student: StudentContext,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ) {
    return this.practice.startAttempt(student, quizId);
  }

  @Post('practice-quizzes/:quizId/submit')
  @ApiOperation({ summary: 'Submit practice quiz answers and receive score + explanations' })
  submitPracticeQuiz(
    @CurrentStudent() student: StudentContext,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @Body() dto: SubmitPracticeQuizDto,
  ) {
    return this.practice.submitAttempt(student, quizId, dto);
  }

  // ---- Skill Pathways ----
  @Get('pathways')
  @ApiOperation({ summary: 'List eligible published skill pathways with student progress' })
  listPathways(@CurrentStudent() student: StudentContext) {
    return this.pathways.listPathwaysForStudent(student);
  }

  @Post('pathways/:pathwayId/start')
  @ApiOperation({ summary: 'Enroll/start a skill pathway' })
  startPathway(
    @CurrentStudent() student: StudentContext,
    @Param('pathwayId', ParseUUIDPipe) pathwayId: string,
  ) {
    return this.pathways.startPathway(student, pathwayId);
  }

  @Post('pathways/:pathwayId/steps/:stepId/complete')
  @ApiOperation({ summary: 'Explicitly mark a pathway step complete (server-validated)' })
  completeStep(
    @CurrentStudent() student: StudentContext,
    @Param('pathwayId', ParseUUIDPipe) pathwayId: string,
    @Param('stepId', ParseUUIDPipe) stepId: string,
    @Body() dto: CompletePathwayStepDto,
  ) {
    return this.pathways.completePathwayStep(student, pathwayId, stepId, dto);
  }

  // ---- Career Discovery ----
  @Get('careers')
  @ApiOperation({ summary: 'Browse published career discovery records' })
  listCareers(
    @CurrentStudent() student: StudentContext,
    @Query('category') category?: string,
    @Query('search') search?: string,
  ) {
    return this.pathways.listCareersForStudent(student, { category, search });
  }

  @Post('careers/:careerId/bookmark')
  @ApiOperation({ summary: 'Save a career to bookmarks' })
  saveCareer(
    @CurrentStudent() student: StudentContext,
    @Param('careerId', ParseUUIDPipe) careerId: string,
  ) {
    return this.pathways.toggleCareerBookmark(student, careerId, true);
  }

  @Delete('careers/:careerId/bookmark')
  @ApiOperation({ summary: 'Remove a career bookmark' })
  unsaveCareer(
    @CurrentStudent() student: StudentContext,
    @Param('careerId', ParseUUIDPipe) careerId: string,
  ) {
    return this.pathways.toggleCareerBookmark(student, careerId, false);
  }
}
