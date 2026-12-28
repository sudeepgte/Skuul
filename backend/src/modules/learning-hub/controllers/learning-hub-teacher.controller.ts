import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { CurrentTeacher, TeacherContext } from '../../teacher-portal/teacher-context.decorators';
import { TeacherScopeService } from '../../teacher-portal/services/teacher-scope.service';
import { TeacherGuard } from '../../teacher-portal/teacher.guard';
import { SubmitTeacherResourceForReviewDto } from '../dto/learning-hub.dto';
import { LearningHubCatalogService } from '../services/learning-hub-catalog.service';

@ApiTags('Learning Hub - Teacher')
@ApiBearerAuth()
@UseGuards(TeacherGuard)
@Controller('learning-hub/teacher')
export class LearningHubTeacherController {
  constructor(
    private readonly catalog: LearningHubCatalogService,
    private readonly scope: TeacherScopeService,
  ) {}

  @Get('subjects')
  @ApiOperation({ summary: 'List active platform subjects and teacher assigned class-subjects' })
  async listSubjects(@CurrentTeacher() teacher: TeacherContext) {
    const [{ subjects }, assignments] = await Promise.all([
      this.catalog.listSubjects(true),
      this.scope.getActiveAssignments(teacher),
    ]);
    return {
      subjects,
      assignedClasses: assignments.map((a) => ({
        id: a.id,
        className: a.className,
        section: a.section,
        subject: a.subject,
        roleLabel: a.roleLabel,
        academicYear: a.academicYear?.name ?? null,
      })),
    };
  }

  @Get('submissions')
  @ApiOperation({ summary: 'List resources this teacher submitted for platform review' })
  listMySubmissions(@CurrentTeacher() teacher: TeacherContext) {
    return this.catalog.listTeacherSubmittedResources(teacher);
  }

  @Post('submit-for-review')
  @ApiOperation({ summary: 'Submit an owned classroom material for Super Admin platform review' })
  submitForReview(
    @CurrentTeacher() teacher: TeacherContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SubmitTeacherResourceForReviewDto,
  ) {
    return this.catalog.submitTeacherActivityForReview(teacher, user.id, user.email, dto);
  }
}
