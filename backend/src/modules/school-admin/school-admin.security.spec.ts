import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccountStatus, SchoolStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { SchoolAdminGuard } from '../school-context/school-admin.guard';
import { AchievementsService } from './services/achievements.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';

describe('SchoolAdminGuard & security boundaries', () => {
  const createContext = (user?: {
    id: string;
    email: string;
    role: UserRole;
    status: AccountStatus;
  }) => {
    const req: Record<string, unknown> = { user };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => req }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;
    return { ctx, req };
  };

  it('rejects unauthenticated requests', async () => {
    const guard = new SchoolAdminGuard(new Reflector(), {} as PrismaService);
    const { ctx } = createContext(undefined);
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects non-SCHOOL_ADMIN roles', async () => {
    const guard = new SchoolAdminGuard(new Reflector(), {} as PrismaService);
    const { ctx } = createContext({
      id: 'u1',
      email: 'teacher@test.com',
      role: UserRole.TEACHER,
      status: AccountStatus.ACTIVE,
    });
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('rejects unapproved schools unless @AllowUnapprovedSchool is set', async () => {
    const prisma = {
      school: {
        findFirst: jest.fn().mockResolvedValue({
          id: 's1',
          adminId: 'a1',
          status: SchoolStatus.PENDING_APPROVAL,
        }),
      },
    } as unknown as PrismaService;
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
    } as unknown as Reflector;
    const guard = new SchoolAdminGuard(reflector, prisma);
    const { ctx } = createContext({
      id: 'a1',
      email: 'admin@school.com',
      role: UserRole.SCHOOL_ADMIN,
      status: AccountStatus.ACTIVE,
    });
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('attaches trusted school from DB when approved', async () => {
    const school = { id: 's1', adminId: 'a1', status: SchoolStatus.APPROVED, name: 'Test High' };
    const prisma = {
      school: { findFirst: jest.fn().mockResolvedValue(school) },
    } as unknown as PrismaService;
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
    } as unknown as Reflector;
    const guard = new SchoolAdminGuard(reflector, prisma);
    const { ctx, req } = createContext({
      id: 'a1',
      email: 'admin@school.com',
      role: UserRole.SCHOOL_ADMIN,
      status: AccountStatus.ACTIVE,
    });
    const allowed = await guard.canActivate(ctx);
    expect(allowed).toBe(true);
    expect(req.school).toEqual(school);
  });

  it('prevents School Admin from self-verifying EXTERNAL_ORGANISER achievements', async () => {
    const prisma = {
      achievement: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'ach1',
          schoolId: 's1',
          verificationLevel: 'EXTERNAL_ORGANISER',
          title: 'National Olympiad',
          student: { userId: 'u-stu' },
        }),
      },
    } as unknown as PrismaService;
    const svc = new AchievementsService(prisma, {} as AuditService, {} as NotificationsService);
    await expect(
      svc.verify(
        { id: 's1' } as never,
        { id: 'a1', email: 'a@s.com', role: UserRole.SCHOOL_ADMIN, status: AccountStatus.ACTIVE },
        'ach1',
        'VERIFIED',
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
