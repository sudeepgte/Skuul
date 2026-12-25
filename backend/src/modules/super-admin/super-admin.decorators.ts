import { SetMetadata } from '@nestjs/common';
import { AdminPermissionAction } from '@prisma/client';
import type { SuperAdminModuleKey } from './super-admin.constants';

export const SUPER_ADMIN_PERMISSION_KEY = 'super_admin_permission';

export interface RequiredPermissionMeta {
  moduleKey: SuperAdminModuleKey;
  action: AdminPermissionAction;
}

export const RequireSuperAdminPermission = (
  moduleKey: SuperAdminModuleKey,
  action: AdminPermissionAction,
) =>
  SetMetadata(SUPER_ADMIN_PERMISSION_KEY, { moduleKey, action } satisfies RequiredPermissionMeta);

export const SUPER_ADMIN_SELF_KEY = 'super_admin_allow_any_admin';

/** Marks an endpoint accessible to any active platform administrator (e.g. /me context). */
export const AllowAnyPlatformAdmin = () => SetMetadata(SUPER_ADMIN_SELF_KEY, true);
