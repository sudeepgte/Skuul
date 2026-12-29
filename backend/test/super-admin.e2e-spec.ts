import { INestApplication } from '@nestjs/common';
import { AccountStatus, SchoolStatus, UserRole } from '@prisma/client';
import { Server } from 'http';
import request, { Response } from 'supertest';
import { PasswordService } from '../src/modules/auth/password.service';
import { TokenService } from '../src/modules/auth/token.service';
import { PrismaService } from '../src/modules/database/prisma.service';
import { createTestApp } from './utils/create-test-app';

function dataOf<T>(res: Response): T {
  return (res.body as { data: T }).data;
}

describe('Super Admin Module E2E & Security (isolated skillskuul_test DB)', () => {
  let app: INestApplication;
  let httpServer: Server;
  let prisma: PrismaService;
  let tokenService: TokenService;
  let passwordService: PasswordService;

  let rootToken: string;
  let schoolAdminToken: string;
  let teacherToken: string;
  let studentToken: string;
  let modToken: string;
  let financeToken: string;
  let modUserId: string;

  beforeAll(async () => {
    const setup = await createTestApp();
    app = setup.app;
    httpServer = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
    tokenService = app.get(TokenService);
    passwordService = app.get(PasswordService);

    await prisma.platformAuditLog.deleteMany({});
    await prisma.securityEvent.deleteMany({});
    await prisma.schoolSubscription.deleteMany({});
    await prisma.subscriptionPlan.deleteMany({ where: { code: 'PRO_YEARLY' } });
    await prisma.supportTicket.deleteMany({});
    await prisma.platformSetting.deleteMany({ where: { key: 'platform_name' } });
    await prisma.user.deleteMany({
      where: {
        email: {
          in: [
            'superadmin@skillskuul.com',
            'sa-e2e@test.com',
            'teacher-e2e@test.com',
            'student-e2e@test.com',
            'mod-e2e@test.com',
            'fin-e2e@test.com',
          ],
        },
      },
    });

    const hash = await passwordService.hash('SecureTest@123');
    const rootUser = await prisma.user.create({
      data: {
        email: 'superadmin@skillskuul.com',
        fullName: 'Root Super Admin',
        passwordHash: hash,
        role: UserRole.SUPER_ADMIN,
        status: AccountStatus.ACTIVE,
      },
    });
    const saUser = await prisma.user.create({
      data: {
        email: 'sa-e2e@test.com',
        fullName: 'School Admin',
        passwordHash: hash,
        role: UserRole.SCHOOL_ADMIN,
        status: AccountStatus.ACTIVE,
      },
    });
    const school = await prisma.school.create({
      data: {
        name: 'E2E Academy',
        code: 'E2E-SA1',
        status: SchoolStatus.APPROVED,
        adminId: saUser.id,
      },
    });
    const teacherUser = await prisma.user.create({
      data: {
        email: 'teacher-e2e@test.com',
        fullName: 'Teacher E2E',
        passwordHash: hash,
        role: UserRole.TEACHER,
        status: AccountStatus.ACTIVE,
      },
    });
    await prisma.teacherProfile.create({
      data: { userId: teacherUser.id, schoolId: school.id, status: 'APPROVED' },
    });
    const studentUser = await prisma.user.create({
      data: {
        email: 'student-e2e@test.com',
        fullName: 'Student E2E',
        passwordHash: hash,
        role: UserRole.USER,
        status: AccountStatus.ACTIVE,
      },
    });
    await prisma.studentProfile.create({
      data: { userId: studentUser.id, schoolId: school.id, status: 'APPROVED' },
    });

    rootToken = await tokenService.signAccessToken({
      id: rootUser.id,
      email: rootUser.email,
      role: rootUser.role,
      status: rootUser.status,
    });
    schoolAdminToken = await tokenService.signAccessToken({
      id: saUser.id,
      email: saUser.email,
      role: saUser.role,
      status: saUser.status,
    });
    teacherToken = await tokenService.signAccessToken({
      id: teacherUser.id,
      email: teacherUser.email,
      role: teacherUser.role,
      status: teacherUser.status,
    });
    studentToken = await tokenService.signAccessToken({
      id: studentUser.id,
      email: studentUser.email,
      role: studentUser.role,
      status: studentUser.status,
    });
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('blocks School Admin, Teacher, and Student from /super-admin/dashboard', async () => {
    for (const token of [schoolAdminToken, teacherToken, studentToken]) {
      const res = await request(httpServer)
        .get('/api/v1/super-admin/dashboard')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(403);
    }
  });

  it('returns live dashboard data and RBAC roles to Root Super Admin', async () => {
    const dash = await request(httpServer)
      .get('/api/v1/super-admin/dashboard')
      .set('Authorization', `Bearer ${rootToken}`);
    expect(dash.status).toBe(200);
    expect(
      dataOf<{ overview: { totalSchools: number } }>(dash).overview.totalSchools,
    ).toBeGreaterThanOrEqual(1);

    const rolesRes = await request(httpServer)
      .get('/api/v1/super-admin/roles')
      .set('Authorization', `Bearer ${rootToken}`);
    expect(rolesRes.status).toBe(200);
    const roles = dataOf<{ roles: { id: string; code: string }[] }>(rolesRes).roles;
    const modRole = roles.find((r) => r.code === 'MODERATOR');
    const finRole = roles.find((r) => r.code === 'FINANCE_ADMIN');
    expect(modRole).toBeDefined();
    expect(finRole).toBeDefined();

    // Create delegated Moderator and Finance Admin
    const createMod = await request(httpServer)
      .post('/api/v1/super-admin/admins')
      .set('Authorization', `Bearer ${rootToken}`)
      .send({
        email: 'mod-e2e@test.com',
        fullName: 'E2E Moderator',
        password: 'Password@123',
        roleId: modRole!.id,
      });
    expect(createMod.status).toBe(201);
    modUserId = dataOf<{ user: { id: string } }>(createMod).user.id;
    modToken = await tokenService.signAccessToken({
      id: modUserId,
      email: 'mod-e2e@test.com',
      role: UserRole.SUPER_ADMIN,
      status: AccountStatus.ACTIVE,
    });

    const createFin = await request(httpServer)
      .post('/api/v1/super-admin/admins')
      .set('Authorization', `Bearer ${rootToken}`)
      .send({
        email: 'fin-e2e@test.com',
        fullName: 'E2E Finance',
        password: 'Password@123',
        roleId: finRole!.id,
      });
    expect(createFin.status).toBe(201);
    financeToken = await tokenService.signAccessToken({
      id: dataOf<{ user: { id: string } }>(createFin).user.id,
      email: 'fin-e2e@test.com',
      role: UserRole.SUPER_ADMIN,
      status: AccountStatus.ACTIVE,
    });
  });

  it('enforces least-privilege RBAC across Moderator and Finance Admin', async () => {
    expect(
      (
        await request(httpServer)
          .get('/api/v1/super-admin/reports')
          .set('Authorization', `Bearer ${modToken}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(httpServer)
          .get('/api/v1/super-admin/payments')
          .set('Authorization', `Bearer ${modToken}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(httpServer)
          .get('/api/v1/super-admin/roles')
          .set('Authorization', `Bearer ${modToken}`)
      ).status,
    ).toBe(403);

    expect(
      (
        await request(httpServer)
          .get('/api/v1/super-admin/payments')
          .set('Authorization', `Bearer ${financeToken}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(httpServer)
          .get('/api/v1/super-admin/subscriptions')
          .set('Authorization', `Bearer ${financeToken}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(httpServer)
          .get('/api/v1/super-admin/reports')
          .set('Authorization', `Bearer ${financeToken}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(httpServer)
          .get('/api/v1/super-admin/social-feed')
          .set('Authorization', `Bearer ${financeToken}`)
      ).status,
    ).toBe(403);

    const selfEsc = await request(httpServer)
      .patch(`/api/v1/super-admin/admins/${modUserId}`)
      .set('Authorization', `Bearer ${modToken}`)
      .send({ isActive: true });
    expect(selfEsc.status).toBe(403);
  });

  it('supports school, content, competition, support, subscription, settings & audit logging', async () => {
    const plan = await request(httpServer)
      .post('/api/v1/super-admin/subscriptions/plans')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({
        code: 'PRO_YEARLY',
        name: 'Pro Yearly',
        priceAmount: 24999,
        currency: 'INR',
        billingCycle: 'YEARLY',
      });
    expect(plan.status).toBe(201);

    const ticket = await request(httpServer)
      .post('/api/v1/super-admin/support')
      .set('Authorization', `Bearer ${rootToken}`)
      .send({
        subject: 'Onboarding question',
        category: 'SCHOOL',
        description: 'Need help uploading CSV.',
      });
    expect(ticket.status).toBe(201);

    const setting = await request(httpServer)
      .post('/api/v1/super-admin/settings')
      .set('Authorization', `Bearer ${rootToken}`)
      .send({
        category: 'GENERAL',
        key: 'platform_name',
        value: 'Skiilskuul',
        description: 'Official brand name',
      });
    expect(setting.status).toBe(201);

    const csv = await request(httpServer)
      .get('/api/v1/super-admin/analytics/export?type=overview&format=csv')
      .set('Authorization', `Bearer ${rootToken}`);
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');

    const auditLogs = await prisma.platformAuditLog.findMany();
    expect(auditLogs.length).toBeGreaterThanOrEqual(5);
  });

  it('supports legacy competition with metadata=null, full 10-step update, and partial update preservation', async () => {
    const legacy = await prisma.competition.create({
      data: {
        organiserName: 'Skiilskuul Platform',
        name: 'National Young Innovators Challenge 2027',
        category: 'Science & Technology',
        participationType: 'BOTH',
        registrationDeadline: new Date('2027-02-15T23:59:59Z'),
        competitionDate: new Date('2027-02-20'),
        status: 'PUBLISHED',
      },
    });

    const getBefore = await request(httpServer)
      .get(`/api/v1/super-admin/competitions/${legacy.id}`)
      .set('Authorization', `Bearer ${rootToken}`)
      .expect(200);
    const beforeData = (getBefore.body as { data: { id: string; metadata: unknown } }).data;
    expect(beforeData.id).toBe(legacy.id);
    expect(beforeData.metadata).toBeNull();

    await request(httpServer)
      .patch(`/api/v1/super-admin/competitions/${legacy.id}`)
      .set('Authorization', `Bearer ${rootToken}`)
      .send({
        description: 'Updated legacy description',
        metadata: {
          bannerUrl: 'https://example.com/banner.png',
          contactPerson: 'Aarav',
          city: 'Bengaluru',
          firstPrize: 'INR 50,000',
        },
      })
      .expect(200);

    await request(httpServer)
      .patch(`/api/v1/super-admin/competitions/${legacy.id}`)
      .set('Authorization', `Bearer ${rootToken}`)
      .send({ status: 'CLOSED' })
      .expect(200);

    const getAfter = await request(httpServer)
      .get(`/api/v1/super-admin/competitions/${legacy.id}`)
      .set('Authorization', `Bearer ${rootToken}`)
      .expect(200);
    const afterData = (
      getAfter.body as {
        data: { status: string; description: string; metadata: Record<string, unknown> };
      }
    ).data;
    expect(afterData.status).toBe('CLOSED');
    expect(afterData.description).toBe('Updated legacy description');
    expect(afterData.metadata.bannerUrl).toBe('https://example.com/banner.png');
    expect(afterData.metadata.city).toBe('Bengaluru');
  });
});
