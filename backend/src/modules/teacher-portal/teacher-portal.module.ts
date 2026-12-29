import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TeacherAchievementsService } from './services/teacher-achievements.service';
import { TeacherAnnouncementsService } from './services/teacher-announcements.service';
import { TeacherAssignmentsService } from './services/teacher-assignments.service';
import { TeacherClassesService } from './services/teacher-classes.service';
import { TeacherEventsService } from './services/teacher-events.service';
import { TeacherClubsService } from './services/teacher-clubs.service';
import { TeacherCompetitionsService } from './services/teacher-competitions.service';
import { TeacherDashboardService } from './services/teacher-dashboard.service';
import { TeacherLearningContentService } from './services/teacher-learning-content.service';
import { TeacherMessagesService } from './services/teacher-messages.service';
import { TeacherProgressService } from './services/teacher-progress.service';
import { TeacherQuizzesService } from './services/teacher-quizzes.service';
import { TeacherReportsService } from './services/teacher-reports.service';
import { TeacherScopeService } from './services/teacher-scope.service';
import { TeacherSettingsService } from './services/teacher-settings.service';
import { TeacherPortalController } from './teacher-portal.controller';
import { TeacherGuard } from './teacher.guard';

@Module({
  imports: [AuthModule],
  controllers: [TeacherPortalController],
  providers: [
    TeacherGuard,
    TeacherScopeService,
    TeacherDashboardService,
    TeacherClassesService,
    TeacherAnnouncementsService,
    TeacherLearningContentService,
    TeacherAssignmentsService,
    TeacherQuizzesService,
    TeacherClubsService,
    TeacherEventsService,
    TeacherCompetitionsService,
    TeacherProgressService,
    TeacherAchievementsService,
    TeacherReportsService,
    TeacherSettingsService,
    TeacherMessagesService,
  ],
  exports: [TeacherGuard, TeacherScopeService, TeacherAchievementsService],
})
export class TeacherPortalModule {}
