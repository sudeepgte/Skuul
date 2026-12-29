import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StudentActivitiesService } from './services/student-activities.service';
import { StudentHomeService } from './services/student-home.service';
import { StudentLearningService } from './services/student-learning.service';
import { StudentProfileService } from './services/student-profile.service';
import { StudentSocialService } from './services/student-social.service';
import { StudentGuard } from './student.guard';
import { PublicPassportController } from './public-passport.controller';
import { StudentPortalController } from './student-portal.controller';

@Module({
  imports: [AuthModule],
  controllers: [StudentPortalController, PublicPassportController],
  providers: [
    StudentGuard,
    StudentHomeService,
    StudentProfileService,
    StudentSocialService,
    StudentActivitiesService,
    StudentLearningService,
  ],
  exports: [StudentGuard, StudentProfileService, StudentSocialService],
})
export class StudentPortalModule {}
