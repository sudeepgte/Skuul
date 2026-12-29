import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { ReviewAchievementDto, ReviewSkillDto } from '../../teacher-portal/dto/teacher-portal.dto';
import { TeacherAchievementsService } from '../../teacher-portal/services/teacher-achievements.service';
import { CurrentTeacher, TeacherContext } from '../../teacher-portal/teacher-context.decorators';
import { TeacherGuard } from '../../teacher-portal/teacher.guard';
import {
  CreateStudentRecommendationDto,
  ReviewCertificateDto,
  ReviewProjectDto,
} from '../dto/skillfolio.dto';
import {
  SkillfolioTeacherService,
  TeacherSkillfolioReportType,
} from '../services/skillfolio-teacher.service';

@ApiTags('Skillfolio - Teacher')
@ApiBearerAuth()
@UseGuards(TeacherGuard)
@Controller('skillfolio/teacher')
export class SkillfolioTeacherController {
  constructor(
    private readonly service: SkillfolioTeacherService,
    private readonly legacyAch: TeacherAchievementsService,
  ) {}

  @Get('students')
  listStudents(
    @CurrentTeacher() teacher: TeacherContext,
    @Query('className') className?: string,
    @Query('section') section?: string,
    @Query('subject') subject?: string,
    @Query('category') category?: string,
    @Query('verificationStatus') verificationStatus?: string,
    @Query('search') search?: string,
  ) {
    return this.service.listStudentPortfolios(teacher, {
      className,
      section,
      subject,
      category,
      verificationStatus,
      search,
    });
  }

  @Get('students/:id')
  getStudentPortfolio(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getStudentPortfolio(teacher, id);
  }

  @Get('reviews')
  getReviewQueues(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('myVerifiedOnly') myVerifiedOnly?: string,
  ) {
    return this.service.getReviewQueues(teacher, user.id, {
      status,
      category,
      myVerifiedOnly: myVerifiedOnly === 'true',
    });
  }

  @Post('projects/:id/review')
  reviewProject(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewProjectDto,
  ) {
    return this.service.reviewProject(teacher, user, id, dto);
  }

  @Post('certificates/:id/review')
  reviewCertificate(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewCertificateDto,
  ) {
    return this.service.reviewCertificate(teacher, user, id, dto);
  }

  @Post('achievements/:id/review')
  reviewAchievement(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewAchievementDto,
  ) {
    return this.legacyAch.review(teacher, user, id, dto);
  }

  @Post('skills/:id/review')
  reviewSkill(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewSkillDto,
  ) {
    return this.legacyAch.reviewSkill(teacher, user, id, dto);
  }

  @Get('recommendations')
  listRecommendations(@CurrentTeacher() teacher: TeacherContext) {
    return this.service.listRecommendations(teacher);
  }

  @Post('recommendations')
  createRecommendation(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateStudentRecommendationDto,
  ) {
    return this.service.createRecommendation(teacher, user, dto);
  }

  @Get('reports/:type')
  generateReport(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('type') type: TeacherSkillfolioReportType,
    @Query('className') className?: string,
    @Query('section') section?: string,
    @Query('status') status?: string,
    @Query('studentId') studentId?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ) {
    return this.service.generateReport(teacher, type, {
      className,
      section,
      status,
      studentId,
      dateFrom,
      dateTo,
    });
  }

  @Get('reports/:type/export')
  async exportReport(
    @CurrentTeacher() teacher: TeacherContext,
    @Param('type') type: TeacherSkillfolioReportType,
    @Query('format') format: 'csv' | 'xlsx' | 'pdf' = 'csv',
    @Query('className') className: string | undefined,
    @Query('section') section: string | undefined,
    @Query('status') status: string | undefined,
    @Query('studentId') studentId: string | undefined,
    @Query('dateFrom') dateFrom: string | undefined,
    @Query('dateTo') dateTo: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const safeFormat = format === 'xlsx' || format === 'pdf' ? format : 'csv';
    const result = await this.service.exportReport(teacher, type, safeFormat, {
      className,
      section,
      status,
      studentId,
      dateFrom,
      dateTo,
    });
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.buffer);
  }
}
