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
import { School } from '@prisma/client';
import type { Response } from 'express';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { SchoolAdminGuard } from '../../school-context/school-admin.guard';
import { CurrentSchool } from '../../school-context/school-context.decorators';
import { ReviewCertificateDto, ReviewProjectDto } from '../dto/skillfolio.dto';
import {
  SchoolSkillfolioReportType,
  SkillfolioSchoolService,
} from '../services/skillfolio-school.service';

@ApiTags('Skillfolio - School Admin')
@ApiBearerAuth()
@UseGuards(SchoolAdminGuard)
@Controller('skillfolio/school')
export class SkillfolioSchoolController {
  constructor(private readonly service: SkillfolioSchoolService) {}

  @Get('overview')
  getOverview(@CurrentSchool() school: School) {
    return this.service.getOverview(school.id);
  }

  @Get('students')
  listStudentPortfolios(
    @CurrentSchool() school: School,
    @Query('studentClass') studentClass?: string,
    @Query('section') section?: string,
    @Query('visibility') visibility?: string,
    @Query('search') search?: string,
  ) {
    return this.service.listStudentPortfolios(school.id, {
      studentClass,
      section,
      visibility,
      search,
    });
  }

  @Get('students/:id')
  getStudentPortfolioDetail(
    @CurrentSchool() school: School,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getStudentPortfolioDetail(school.id, id);
  }

  @Get('verification-queue')
  getVerificationQueue(
    @CurrentSchool() school: School,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.service.getVerificationQueue(school.id, { status, search });
  }

  @Post('projects/:id/review')
  reviewProject(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewProjectDto,
  ) {
    return this.service.reviewProject(school, user, id, dto);
  }

  @Post('skills/:id/review')
  reviewSkill(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { action: 'VERIFIED' | 'REJECTED'; remarks?: string },
  ) {
    return this.service.reviewSkill(school, user, id, body);
  }

  @Post('certificates/:id/review')
  reviewCertificate(
    @CurrentSchool() school: School,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewCertificateDto,
  ) {
    return this.service.reviewCertificate(school, user, id, dto);
  }

  @Get('reports/:type')
  generateReport(
    @CurrentSchool() school: School,
    @Param('type') type: SchoolSkillfolioReportType,
    @Query('studentClass') studentClass?: string,
    @Query('section') section?: string,
    @Query('status') status?: string,
  ) {
    return this.service.generateReport(school.id, type, { studentClass, section, status });
  }

  @Get('reports/:type/export')
  async exportReport(
    @CurrentSchool() school: School,
    @Param('type') type: SchoolSkillfolioReportType,
    @Query('format') format: 'csv' | 'xlsx' | 'pdf' = 'csv',
    @Query('studentClass') studentClass: string | undefined,
    @Query('section') section: string | undefined,
    @Query('status') status: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const safeFormat = format === 'xlsx' || format === 'pdf' ? format : 'csv';
    const result = await this.service.exportReport(school.id, type, safeFormat, {
      studentClass,
      section,
      status,
    });
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.buffer);
  }
}
