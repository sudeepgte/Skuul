import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StudentPortalModule } from '../student-portal/student-portal.module';
import { SuperAdminModule } from '../super-admin/super-admin.module';
import { TeacherPortalModule } from '../teacher-portal/teacher-portal.module';
import { SkillfolioAdminController } from './controllers/skillfolio-admin.controller';
import { SkillfolioSchoolController } from './controllers/skillfolio-school.controller';
import { SkillfolioStudentController } from './controllers/skillfolio-student.controller';
import { SkillfolioTeacherController } from './controllers/skillfolio-teacher.controller';
import { SkillfolioAdminService } from './services/skillfolio-admin.service';
import { SkillfolioSchoolService } from './services/skillfolio-school.service';
import { SkillfolioStudentService } from './services/skillfolio-student.service';
import { SkillfolioTaxonomyService } from './services/skillfolio-taxonomy.service';
import { SkillfolioTeacherService } from './services/skillfolio-teacher.service';

@Module({
  imports: [AuthModule, StudentPortalModule, TeacherPortalModule, SuperAdminModule],
  controllers: [
    SkillfolioStudentController,
    SkillfolioTeacherController,
    SkillfolioSchoolController,
    SkillfolioAdminController,
  ],
  providers: [
    SkillfolioTaxonomyService,
    SkillfolioStudentService,
    SkillfolioTeacherService,
    SkillfolioSchoolService,
    SkillfolioAdminService,
  ],
  exports: [SkillfolioTaxonomyService],
})
export class SkillfolioModule {}
