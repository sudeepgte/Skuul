import { Global, Module } from '@nestjs/common';
import { SchoolAdminGuard } from './school-admin.guard';

@Global()
@Module({
  providers: [SchoolAdminGuard],
  exports: [SchoolAdminGuard],
})
export class SchoolContextModule {}
