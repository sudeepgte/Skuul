import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SuperAdminBusinessController } from './controllers/super-admin-business.controller';
import { SuperAdminCoreController } from './controllers/super-admin-core.controller';
import { SuperAdminEcosystemController } from './controllers/super-admin-ecosystem.controller';
import { SuperAdminAuditService } from './services/super-admin-audit.service';
import { SuperAdminBusinessService } from './services/super-admin-business.service';
import { SuperAdminCoreService } from './services/super-admin-core.service';
import { SuperAdminEcosystemService } from './services/super-admin-ecosystem.service';
import { SuperAdminGrowthService } from './services/super-admin-growth.service';
import { SuperAdminOpsService } from './services/super-admin-ops.service';
import { SuperAdminRbacService } from './services/super-admin-rbac.service';
import { SuperAdminGuard } from './super-admin.guard';

@Module({
  imports: [AuthModule],
  controllers: [
    SuperAdminCoreController,
    SuperAdminEcosystemController,
    SuperAdminBusinessController,
  ],
  providers: [
    SuperAdminGuard,
    SuperAdminAuditService,
    SuperAdminRbacService,
    SuperAdminCoreService,
    SuperAdminEcosystemService,
    SuperAdminGrowthService,
    SuperAdminOpsService,
    SuperAdminBusinessService,
  ],
  exports: [SuperAdminGuard, SuperAdminAuditService, SuperAdminRbacService],
})
export class SuperAdminModule {}
