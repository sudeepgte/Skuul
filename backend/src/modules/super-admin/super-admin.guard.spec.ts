import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccountStatus, AdminPermissionAction, UserRole } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { SuperAdminGuard } from './super-admin.guard';

function makeContext(user: { id: string; email: string; role: UserRole; status: AccountStatus }) {
  const req: Record<string, unknown> = { user, headers: {}, ip: '127.0.0.1' };
  const ctx = {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => () => undefined,
    getClass: () => class Dummy {},
  } as unknown as ExecutionContext;
  return { ctx, req };
}

describe('SuperAdminGuard RBAC & Least Privilege', () => {
  it('blocks non-admin roles (USER, TEACHER, SCHOOL_ADMIN) with 403 and logs security event', async () => {
    const createEvent = jest.fn().mockResolvedValue({});
    const prisma = { securityEvent: { create: createEvent } } as unknown as PrismaService;
    const guard = new SuperAdminGuard(new Reflector(), prisma);

    for (const role of [UserRole.USER, UserRole.TEACHER, UserRole.SCHOOL_ADMIN]) {
      const { ctx } = makeContext({
        id: 'u-1',
        email: 'x@test.com',
        role,
        status: AccountStatus.ACTIVE,
      });
      await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(ForbiddenException);
    }
    expect(createEvent).toHaveBeenCalledTimes(3);
  });

  it('allows Moderator on reports:VIEW and blocks Moderator on payments:VIEW', async () => {
    const createEvent = jest.fn().mockResolvedValue({});
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'mod-1',
          email: 'mod@skiilskuul.test',
          role: UserRole.SUPER_ADMIN,
          status: AccountStatus.ACTIVE,
          adminAssignment: {
            isActive: true,
            allowedModules: ['reports', 'safety'],
            role: {
              code: 'MODERATOR',
              name: 'Moderator',
              isActive: true,
              permissions: [
                { permission: { moduleKey: 'reports', action: AdminPermissionAction.VIEW } },
              ],
            },
          },
        }),
      },
      securityEvent: { create: createEvent },
    } as unknown as PrismaService;

    const reflectorAllowed = {
      getAllAndOverride: jest
        .fn()
        .mockImplementation((key: string) =>
          key === 'super_admin_permission'
            ? { moduleKey: 'reports', action: AdminPermissionAction.VIEW }
            : false,
        ),
    } as unknown as Reflector;
    const guardAllow = new SuperAdminGuard(reflectorAllowed, prisma);
    const { ctx: c1 } = makeContext({
      id: 'mod-1',
      email: 'mod@skiilskuul.test',
      role: UserRole.SUPER_ADMIN,
      status: AccountStatus.ACTIVE,
    });
    await expect(guardAllow.canActivate(c1)).resolves.toBe(true);

    const reflectorDenied = {
      getAllAndOverride: jest
        .fn()
        .mockImplementation((key: string) =>
          key === 'super_admin_permission'
            ? { moduleKey: 'payments', action: AdminPermissionAction.VIEW }
            : false,
        ),
    } as unknown as Reflector;
    const guardDeny = new SuperAdminGuard(reflectorDenied, prisma);
    const { ctx: c2 } = makeContext({
      id: 'mod-1',
      email: 'mod@skiilskuul.test',
      role: UserRole.SUPER_ADMIN,
      status: AccountStatus.ACTIVE,
    });
    await expect(guardDeny.canActivate(c2)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks inactive delegated admin assignments', async () => {
    const createEvent = jest.fn().mockResolvedValue({});
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'mod-2',
          email: 'revoked@skiilskuul.test',
          role: UserRole.SUPER_ADMIN,
          status: AccountStatus.ACTIVE,
          adminAssignment: {
            isActive: false,
            allowedModules: ['reports'],
            role: { code: 'MODERATOR', name: 'Moderator', isActive: true, permissions: [] },
          },
        }),
      },
      securityEvent: { create: createEvent },
    } as unknown as PrismaService;
    const guard = new SuperAdminGuard(new Reflector(), prisma);
    const { ctx } = makeContext({
      id: 'mod-2',
      email: 'revoked@skiilskuul.test',
      role: UserRole.SUPER_ADMIN,
      status: AccountStatus.ACTIVE,
    });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
