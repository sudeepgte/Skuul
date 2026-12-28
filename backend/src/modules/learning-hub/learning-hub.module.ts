import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StudentGuard } from '../student-portal/student.guard';
import { SuperAdminModule } from '../super-admin/super-admin.module';
import { SuperAdminGuard } from '../super-admin/super-admin.guard';
import { TeacherScopeService } from '../teacher-portal/services/teacher-scope.service';
import { TeacherGuard } from '../teacher-portal/teacher.guard';
import { LearningHubAdminController } from './controllers/learning-hub-admin.controller';
import { LearningHubStudentController } from './controllers/learning-hub-student.controller';
import { LearningHubTeacherController } from './controllers/learning-hub-teacher.controller';
import { LearningHubCatalogService } from './services/learning-hub-catalog.service';
import { LearningHubPathwaysService } from './services/learning-hub-pathways.service';
import { LearningHubPracticeService } from './services/learning-hub-practice.service';

@Module({
  imports: [AuthModule, SuperAdminModule],
  controllers: [
    LearningHubStudentController,
    LearningHubTeacherController,
    LearningHubAdminController,
  ],
  providers: [
    StudentGuard,
    TeacherGuard,
    TeacherScopeService,
    SuperAdminGuard,
    LearningHubCatalogService,
    LearningHubPracticeService,
    LearningHubPathwaysService,
  ],
  exports: [LearningHubCatalogService, LearningHubPracticeService, LearningHubPathwaysService],
})
export class LearningHubModule {}
