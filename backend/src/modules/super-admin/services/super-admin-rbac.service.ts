import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { AccountStatus, UserRole } from '@prisma/client';
import { PasswordService } from '../../auth/password.service';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateAdminRoleDto,
  CreateDelegatedAdminDto,
  UpdateAdminAssignmentDto,
} from '../dto/super-admin.dto';
import {
  ALL_PERMISSION_ACTIONS,
  DEFAULT_ADMIN_ROLES,
  ROOT_SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_MODULES,
} from '../super-admin.constants';
import type { SuperAdminContext } from '../super-admin.guard';
import { SuperAdminAuditService } from './super-admin-audit.service';

@Injectable()
export class SuperAdminRbacService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly audit: SuperAdminAuditService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.ensureDefaultRbac();
    } catch {
      // Allow startup even if migrations are being applied in an offline CLI context.
    }
  }

  /** Idempotently ensures all 26 module permissions and 10 default administrative roles exist. */
  async ensureDefaultRbac(): Promise<void> {
    const existingPerms = await this.prisma.adminPermission.findMany();
    const permMap = new Map(existingPerms.map((p) => [`${p.moduleKey}:${p.action}`, p.id]));

    for (const moduleKey of SUPER_ADMIN_MODULES) {
      for (const action of ALL_PERMISSION_ACTIONS) {
        const key = `${moduleKey}:${action}`;
        if (!permMap.has(key)) {
          const created = await this.prisma.adminPermission.create({
            data: { moduleKey, action, description: `${action} access on ${moduleKey}` },
          });
          permMap.set(key, created.id);
        }
      }
    }

    for (const roleSpec of DEFAULT_ADMIN_ROLES) {
      let role = await this.prisma.adminRole.findUnique({ where: { code: roleSpec.code } });
      if (!role) {
        role = await this.prisma.adminRole.create({
          data: {
            code: roleSpec.code,
            name: roleSpec.name,
            description: roleSpec.description,
            isSystem: true,
            isActive: true,
          },
        });
        const links: { roleId: string; permissionId: string }[] = [];
        for (const m of roleSpec.modules) {
          for (const a of roleSpec.actions) {
            const pid = permMap.get(`${m}:${a}`);
            if (pid) links.push({ roleId: role.id, permissionId: pid });
          }
        }
        if (links.length > 0) {
          await this.prisma.adminRolePermission.createMany({ data: links, skipDuplicates: true });
        }
      }
    }
  }

  getMeContext(actor: SuperAdminContext) {
    return {
      userId: actor.userId,
      email: actor.email,
      roleCode: actor.roleCode,
      roleName: actor.roleName,
      isRoot: actor.isRoot,
      allowedModules: actor.allowedModules,
      permissions: actor.isRoot
        ? SUPER_ADMIN_MODULES.flatMap((moduleKey) =>
            ALL_PERMISSION_ACTIONS.map((action) => ({ moduleKey, action })),
          )
        : actor.permissions,
    };
  }

  async listRolesAndPermissions() {
    await this.ensureDefaultRbac();
    const [roles, permissions, admins] = await Promise.all([
      this.prisma.adminRole.findMany({
        orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
        include: {
          permissions: { include: { permission: true } },
          _count: { select: { assignments: true } },
        },
      }),
      this.prisma.adminPermission.findMany({
        orderBy: [{ moduleKey: 'asc' }, { action: 'asc' }],
      }),
      this.prisma.user.findMany({
        where: { role: UserRole.SUPER_ADMIN },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          email: true,
          fullName: true,
          status: true,
          createdAt: true,
          adminAssignment: {
            include: { role: { select: { id: true, code: true, name: true } } },
          },
        },
      }),
    ]);

    return {
      modules: SUPER_ADMIN_MODULES,
      actions: ALL_PERMISSION_ACTIONS,
      roles: roles.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        isSystem: r.isSystem,
        isActive: r.isActive,
        assignedCount: r._count.assignments,
        permissionIds: r.permissions.map((rp) => rp.permissionId),
      })),
      permissions,
      admins: admins.map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        status: u.status,
        createdAt: u.createdAt,
        isRoot: u.email.toLowerCase() === ROOT_SUPER_ADMIN_EMAIL && !u.adminAssignment,
        assignment: u.adminAssignment
          ? {
              id: u.adminAssignment.id,
              roleId: u.adminAssignment.roleId,
              roleCode: u.adminAssignment.role.code,
              roleName: u.adminAssignment.role.name,
              allowedModules: u.adminAssignment.allowedModules,
              isActive: u.adminAssignment.isActive,
            }
          : null,
      })),
    };
  }

  async createRole(actor: SuperAdminContext, dto: CreateAdminRoleDto) {
    const code = dto.code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '_');
    const existing = await this.prisma.adminRole.findUnique({ where: { code } });
    if (existing) throw new ConflictException('A role with this code already exists');

    const role = await this.prisma.$transaction(async (tx) => {
      const created = await tx.adminRole.create({
        data: {
          code,
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          isSystem: false,
          isActive: true,
        },
      });
      if (dto.permissionIds?.length) {
        const validPerms = await tx.adminPermission.findMany({
          where: { id: { in: dto.permissionIds } },
          select: { id: true },
        });
        await tx.adminRolePermission.createMany({
          data: validPerms.map((p) => ({ roleId: created.id, permissionId: p.id })),
          skipDuplicates: true,
        });
      }
      return created;
    });

    await this.audit.log({
      actor,
      action: 'CREATE_ADMIN_ROLE',
      moduleKey: 'roles',
      entityType: 'AdminRole',
      entityId: role.id,
      summary: `Created administrative role ${role.name} (${role.code})`,
      afterData: { code: role.code, name: role.name },
    });
    return role;
  }

  async updateRolePermissions(actor: SuperAdminContext, roleId: string, permissionIds: string[]) {
    const role = await this.prisma.adminRole.findUnique({
      where: { id: roleId },
      include: { permissions: true },
    });
    if (!role) throw new NotFoundException('Role not found');
    if (role.code === 'SUPER_ADMIN') {
      throw new ForbiddenException('Root SUPER_ADMIN role permissions cannot be restricted');
    }

    const validPerms = await this.prisma.adminPermission.findMany({
      where: { id: { in: permissionIds } },
      select: { id: true, moduleKey: true, action: true },
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.adminRolePermission.deleteMany({ where: { roleId } });
      if (validPerms.length > 0) {
        await tx.adminRolePermission.createMany({
          data: validPerms.map((p) => ({ roleId, permissionId: p.id })),
          skipDuplicates: true,
        });
      }
    });

    await this.audit.log({
      actor,
      action: 'UPDATE_ROLE_PERMISSIONS',
      moduleKey: 'roles',
      entityType: 'AdminRole',
      entityId: roleId,
      summary: `Updated permissions for role ${role.name} (${validPerms.length} granted)`,
      beforeData: { permissionCount: role.permissions.length },
      afterData: { permissionCount: validPerms.length },
    });
    return { roleId, grantedCount: validPerms.length };
  }

  async createDelegatedAdmin(actor: SuperAdminContext, dto: CreateDelegatedAdminDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingUser) throw new ConflictException('Email is already registered');

    const role = await this.prisma.adminRole.findUnique({ where: { id: dto.roleId } });
    if (!role || !role.isActive)
      throw new NotFoundException('Active administrative role not found');
    if (role.code === 'SUPER_ADMIN' && !actor.isRoot) {
      throw new ForbiddenException('Only a root Super Admin can assign the SUPER_ADMIN role');
    }

    const passwordHash = await this.passwordService.hash(dto.password);
    const validModules = (dto.allowedModules ?? []).filter((m) =>
      (SUPER_ADMIN_MODULES as readonly string[]).includes(m),
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: normalizedEmail,
          fullName: dto.fullName.trim(),
          passwordHash,
          role: UserRole.SUPER_ADMIN,
          status: AccountStatus.ACTIVE,
        },
        select: { id: true, email: true, fullName: true, status: true, role: true },
      });
      const assignment = await tx.adminUserAssignment.create({
        data: {
          userId: user.id,
          roleId: role.id,
          allowedModules: validModules,
          isActive: true,
          assignedById: actor.userId,
        },
      });
      return { user, assignment };
    });

    await this.audit.log({
      actor,
      action: 'CREATE_PLATFORM_ADMIN',
      moduleKey: 'roles',
      entityType: 'User',
      entityId: created.user.id,
      summary: `Created delegated admin ${created.user.email} with role ${role.code}`,
      afterData: { email: created.user.email, roleCode: role.code, allowedModules: validModules },
    });
    return created;
  }

  async updateAdminAssignment(
    actor: SuperAdminContext,
    targetUserId: string,
    dto: UpdateAdminAssignmentDto,
  ) {
    // Prevent self-escalation / self-lockout
    if (targetUserId === actor.userId) {
      throw new ForbiddenException('Administrators cannot modify their own role or permissions');
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: { adminAssignment: { include: { role: true } } },
    });
    if (!target || target.role !== UserRole.SUPER_ADMIN) {
      throw new NotFoundException('Platform administrator not found');
    }
    if (target.email.toLowerCase() === ROOT_SUPER_ADMIN_EMAIL) {
      throw new ForbiddenException('The root Super Admin account cannot be modified');
    }

    if (dto.roleId) {
      const role = await this.prisma.adminRole.findUnique({ where: { id: dto.roleId } });
      if (!role || !role.isActive)
        throw new BadRequestException('Selected role is inactive or missing');
      if (role.code === 'SUPER_ADMIN' && !actor.isRoot) {
        throw new ForbiddenException('Only a root Super Admin can elevate to SUPER_ADMIN');
      }
    }

    const before = target.adminAssignment
      ? {
          roleCode: target.adminAssignment.role.code,
          allowedModules: target.adminAssignment.allowedModules,
          isActive: target.adminAssignment.isActive,
        }
      : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      const assignment = await tx.adminUserAssignment.upsert({
        where: { userId: targetUserId },
        create: {
          userId: targetUserId,
          roleId:
            dto.roleId ??
            (await this.prisma.adminRole.findUniqueOrThrow({ where: { code: 'ANALYTICS_VIEWER' } }))
              .id,
          allowedModules: dto.allowedModules ?? [],
          isActive: dto.isActive ?? true,
          assignedById: actor.userId,
        },
        update: {
          ...(dto.roleId ? { roleId: dto.roleId } : {}),
          ...(dto.allowedModules !== undefined ? { allowedModules: dto.allowedModules } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
        include: { role: { select: { id: true, code: true, name: true } } },
      });

      if (dto.isActive === false) {
        await tx.refreshSession.updateMany({
          where: { userId: targetUserId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return assignment;
    });

    await this.audit.log({
      actor,
      action: 'UPDATE_ADMIN_ASSIGNMENT',
      moduleKey: 'roles',
      entityType: 'AdminUserAssignment',
      entityId: updated.id,
      summary: `Updated assignment for ${target.email} -> ${updated.role.code} (active: ${updated.isActive})`,
      reason: dto.reason,
      beforeData: before,
      afterData: {
        roleCode: updated.role.code,
        allowedModules: updated.allowedModules,
        isActive: updated.isActive,
      },
    });
    return updated;
  }
}
