import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SchoolAdminController } from './school-admin.controller';
import { AchievementsService } from './services/achievements.service';
import { AnnouncementsService } from './services/announcements.service';
import { ClubsService } from './services/clubs.service';
import { CompetitionsService } from './services/competitions.service';
import { ConsentsService } from './services/consents.service';
import { EventsService } from './services/events.service';
import { LearningActivitiesService } from './services/learning-activities.service';
import { ReportsService } from './services/reports.service';
import { SchoolDashboardService } from './services/school-dashboard.service';
import { SchoolProfileService } from './services/school-profile.service';
import { SchoolSettingsService } from './services/school-settings.service';

@Module({
  imports: [AuthModule],
  controllers: [SchoolAdminController],
  providers: [
    SchoolDashboardService,
    SchoolProfileService,
    ClubsService,
    EventsService,
    CompetitionsService,
    AnnouncementsService,
    LearningActivitiesService,
    AchievementsService,
    ReportsService,
    ConsentsService,
    SchoolSettingsService,
  ],
})
export class SchoolAdminModule {}
