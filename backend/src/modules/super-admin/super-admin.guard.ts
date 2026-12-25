import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccountStatus, AdminPermissionAction, UserRole } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { ROOT_SUPER_ADMIN_EMAIL, SUPER_ADMIN_MODULES } from './super-admin.constants';
import {
  RequiredPermissionMeta,
  SUPER_ADMIN_PERMISSION_KEY,
  SUPER_ADMIN_SELF_KEY,
} from './super-admin.decorators';

export interface SuperAdminContext {
  userId: string;
  email: string;
  roleCode: string;
  roleName: string;
  isRoot: boolean;
  allowedModules: string[];
  permissions: { moduleKey: string; action: AdminPermissionAction }[];
}

export interface RequestWithSuperAdmin {
  user?: { id: string; email: string; role: UserRole; status: AccountStatus };
  superAdminContext?: SuperAdminContext;
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
  requestId?: string;
}

@Injectable()
export class SuperAdminGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestWithSuperAdmin>();
    const authUser = req.user;
    if (!authUser) {
      throw new UnauthorizedException('Unauthorized');
    }

    // Only SUPER_ADMIN platform accounts may enter the Super Admin module.
    if (authUser.role !== UserRole.SUPER_ADMIN) {
      await this.recordDenial(
        req,
        authUser.id,
        authUser.email,
        'Non-admin role attempted Super Admin access',
      );
      throw new ForbiddenException('Platform administrator privileges required');
    }

    // Verify account is still ACTIVE in the database (never trust stale JWT status alone).
    const dbUser = await this.prisma.user.findUnique({
      where: { id: authUser.id },
      select: {
        id: true,
        email: true,
        status: true,
        role: true,
        adminAssignment: {
          include: {
            role: {
              include: {
                permissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    });

    if (!dbUser || dbUser.status !== AccountStatus.ACTIVE || dbUser.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Administrator account is not active');
    }

    const assignment = dbUser.adminAssignment;
    const isRoot =
      dbUser.email.toLowerCase() === ROOT_SUPER_ADMIN_EMAIL ||
      (!assignment && dbUser.role === UserRole.SUPER_ADMIN) ||
      (assignment?.isActive === true && assignment.role.code === 'SUPER_ADMIN');

    let saContext: SuperAdminContext;
    if (isRoot) {
      saContext = {
        userId: dbUser.id,
        email: dbUser.email,
        roleCode: 'SUPER_ADMIN',
        roleName: 'Super Admin',
        isRoot: true,
        allowedModules: [...SUPER_ADMIN_MODULES],
        permissions: [], // Root bypasses granular check below
      };
    } else {
      if (!assignment || !assignment.isActive || !assignment.role.isActive) {
        await this.recordDenial(
          req,
          dbUser.id,
          dbUser.email,
          'Inactive admin assignment attempted access',
        );
        throw new ForbiddenException('Administrator role assignment is inactive or revoked');
      }
      const rolePerms = assignment.role.permissions.map((rp) => ({
        moduleKey: rp.permission.moduleKey,
        action: rp.permission.action,
      }));
      const effectiveModules =
        assignment.allowedModules.length > 0
          ? assignment.allowedModules
          : Array.from(new Set(rolePerms.map((p) => p.moduleKey)));

      saContext = {
        userId: dbUser.id,
        email: dbUser.email,
        roleCode: assignment.role.code,
        roleName: assignment.role.name,
        isRoot: false,
        allowedModules: effectiveModules,
        permissions: rolePerms,
      };
    }

    req.superAdminContext = saContext;

    const allowAny = this.reflector.getAllAndOverride<boolean>(SUPER_ADMIN_SELF_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (allowAny || isRoot) {
      return true;
    }

    const required = this.reflector.getAllAndOverride<RequiredPermissionMeta>(
      SUPER_ADMIN_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required) {
      // Fail closed for delegated admins when no explicit permission metadata exists.
      throw new ForbiddenException('Insufficient permissions for this resource');
    }

    const moduleAllowed = saContext.allowedModules.includes(required.moduleKey);
    const actionAllowed = saContext.permissions.some(
      (p) => p.moduleKey === required.moduleKey && p.action === required.action,
    );

    if (!moduleAllowed || !actionAllowed) {
      await this.recordDenial(
        req,
        dbUser.id,
        dbUser.email,
        `Denied ${required.action} on module ${required.moduleKey} for role ${saContext.roleCode}`,
      );
      throw new ForbiddenException(`Missing permission ${required.moduleKey}:${required.action}`);
    }

    return true;
  }

  private async recordDenial(
    req: RequestWithSuperAdmin,
    userId: string,
    email: string,
    description: string,
  ): Promise<void> {
    try {
      await this.prisma.securityEvent.create({
        data: {
          userId,
          email,
          eventType: 'ADMIN_PERMISSION_DENIED',
          severity: 'WARNING',
          description,
          ipAddress: req.ip?.slice(0, 45) ?? null,
          userAgent:
            typeof req.headers['user-agent'] === 'string'
              ? req.headers['user-agent'].slice(0, 512)
              : null,
        },
      });
    } catch {
      // Do not mask the 403 error if security event logging fails transiently.
    }
  }
}
