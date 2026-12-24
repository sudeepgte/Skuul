import { randomUUID } from 'crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AccountStatus } from '@prisma/client';
import request from 'supertest';
import { Server } from 'http';
import { PasswordService } from '../src/modules/auth/password.service';
import { PrismaService } from '../src/modules/database/prisma.service';
import { createTestApp, TEST_CORS_ORIGIN, TEST_JWT_SECRET } from './utils/create-test-app';

function extractCookie(setCookieHeader: string[] | string | undefined, name: string): string {
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const match = list.find((cookie) => cookie.startsWith(`${name}=`));
  if (!match) {
    throw new Error(`Expected cookie "${name}" in Set-Cookie header`);
  }
  return match.split(';')[0];
}

describe('Authentication Integration (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordService: PasswordService;
  let httpServer: Server;
  const createdUserIds: string[] = [];

  async function provisionTestUser(
    status: AccountStatus,
    password = 'TestPassword!2026',
  ): Promise<{ id: string; email: string; password: string }> {
    const email = `e2e-${randomUUID()}@example.test`;
    const passwordHash = await passwordService.hash(password);
    const user = await prisma.user.create({
      data: { email, passwordHash, status },
      select: { id: true, email: true },
    });
    createdUserIds.push(user.id);
    return { ...user, password };
  }

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    prisma = ctx.moduleRef.get(PrismaService);
    passwordService = ctx.moduleRef.get(PasswordService);
    httpServer = app.getHttpServer() as Server;
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await app.close();
  });

  it('rejects unauthenticated requests to protected /auth/me with 401', async () => {
    const res = await request(httpServer).get('/api/v1/auth/me').expect(401);
    expect((res.body as { success: boolean }).success).toBe(false);
    expect((res.body as { error: { requestId: string } }).error.requestId).toBeTruthy();
  });

  it('keeps public health endpoints accessible without auth', async () => {
    await request(httpServer).get('/api/v1/health').expect(200);
    await request(httpServer).get('/api/v1/health/live').expect(200);
    const ready = await request(httpServer).get('/api/v1/health/ready').expect(200);
    expect((ready.body as { data: { database: string } }).data.database).toBe('connected');
  });

  it('rejects registration without a valid role (400)', async () => {
    await request(httpServer)
      .post('/api/v1/auth/register')
      .send({ email: 'new@example.test', password: 'Password!123' })
      .expect(400);
  });

  it('rejects invalid login credentials with generic 401', async () => {
    const res = await request(httpServer)
      .post('/api/v1/auth/login')
      .send({ email: `missing-${randomUUID()}@example.test`, password: 'WrongPassword!1' })
      .expect(401);

    expect((res.body as { error: { message: string } }).error.message).toBe('Invalid credentials');
  });

  it('rejects PENDING, SUSPENDED, and DISABLED accounts', async () => {
    for (const status of [AccountStatus.PENDING, AccountStatus.SUSPENDED, AccountStatus.DISABLED]) {
      const user = await provisionTestUser(status);
      const res = await request(httpServer)
        .post('/api/v1/auth/login')
        .send({ email: user.email, password: user.password })
        .expect(401);
      expect((res.body as { error: { message: string } }).error.message).toBe(
        'Invalid credentials',
      );
    }
  });

  it('authenticates ACTIVE account, sets hardened cookie, validates Bearer token, rotates & detects reuse, and logs out', async () => {
    const user = await provisionTestUser(AccountStatus.ACTIVE);

    // 1. Login
    const loginRes = await request(httpServer)
      .post('/api/v1/auth/login')
      .send({ email: user.email.toUpperCase(), password: user.password })
      .expect(200);

    expect(loginRes.headers['cache-control']).toBe('no-store');
    const setCookies = loginRes.headers['set-cookie'] as unknown as string[];
    expect(setCookies.some((c) => c.includes('HttpOnly'))).toBe(true);
    expect(setCookies.some((c) => c.includes('SameSite=Lax'))).toBe(true);
    expect(setCookies.some((c) => c.includes('Path=/api/v1/auth'))).toBe(true);

    const cookie1 = extractCookie(setCookies, 'refresh_token');
    const accessToken1 = (loginRes.body as { data: { accessToken: string } }).data.accessToken;

    // 2. Access protected /auth/me
    const meRes = await request(httpServer)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken1}`)
      .expect(200);

    expect(meRes.headers['cache-control']).toBe('no-store');
    expect((meRes.body as { data: { id: string; email: string } }).data.id).toBe(user.id);

    // 3. Invalid & expired access tokens rejected
    await request(httpServer)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token')
      .expect(401);

    const jwtService = new JwtService();
    const expiredToken = await jwtService.signAsync(
      { sub: user.id, email: user.email, status: AccountStatus.ACTIVE },
      {
        secret: process.env['JWT_ACCESS_SECRET'] ?? TEST_JWT_SECRET,
        algorithm: 'HS256',
        issuer: 'skillskuul-api',
        audience: 'skillskuul-client',
        expiresIn: -30,
      },
    );
    await request(httpServer)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`)
      .expect(401);

    // 4. Refresh rotation succeeds
    const refreshRes = await request(httpServer)
      .post('/api/v1/auth/refresh')
      .set('Origin', TEST_CORS_ORIGIN)
      .set('Cookie', [cookie1])
      .expect(200);

    expect(refreshRes.headers['cache-control']).toBe('no-store');
    const cookie2 = extractCookie(refreshRes.headers['set-cookie'], 'refresh_token');
    expect(cookie2).not.toBe(cookie1);

    // 5. Reusing old rotated token triggers 401 AND revokes entire session family
    await request(httpServer)
      .post('/api/v1/auth/refresh')
      .set('Origin', TEST_CORS_ORIGIN)
      .set('Cookie', [cookie1])
      .expect(401);

    await request(httpServer)
      .post('/api/v1/auth/refresh')
      .set('Origin', TEST_CORS_ORIGIN)
      .set('Cookie', [cookie2])
      .expect(401);

    // 6. Fresh app instance (fresh rate-limit bucket) for logout revocation check
    const logoutCtx = await createTestApp();
    try {
      const logoutServer = logoutCtx.app.getHttpServer() as Server;
      const login2 = await request(logoutServer)
        .post('/api/v1/auth/login')
        .send({ email: user.email, password: user.password })
        .expect(200);
      const cookie3 = extractCookie(login2.headers['set-cookie'], 'refresh_token');

      await request(logoutServer)
        .post('/api/v1/auth/logout')
        .set('Origin', TEST_CORS_ORIGIN)
        .set('Cookie', [cookie3])
        .expect(200);

      await request(logoutServer)
        .post('/api/v1/auth/refresh')
        .set('Origin', TEST_CORS_ORIGIN)
        .set('Cookie', [cookie3])
        .expect(401);
    } finally {
      await logoutCtx.app.close();
    }
  });

  it('rejects missing/malformed cookies and disallowed Origin/Referer headers', async () => {
    await request(httpServer)
      .post('/api/v1/auth/refresh')
      .set('Origin', TEST_CORS_ORIGIN)
      .expect(401);

    await request(httpServer)
      .post('/api/v1/auth/refresh')
      .set('Origin', TEST_CORS_ORIGIN)
      .set('Cookie', ['refresh_token=not-a-real-session-token'])
      .expect(401);

    await request(httpServer)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://evil.example.com')
      .expect(403);

    await request(httpServer)
      .post('/api/v1/auth/logout')
      .set('Referer', 'https://evil.example.com/attack')
      .expect(403);
  });
});
