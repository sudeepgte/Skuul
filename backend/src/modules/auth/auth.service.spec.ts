import { UnauthorizedException } from '@nestjs/common';
import { AccountStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { EmailService } from '../email/email.service';
import { InboxService } from '../notifications/inbox.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';

describe('AuthService', () => {
  let service: AuthService;
  let userFindUnique: jest.Mock;
  let sessionCreate: jest.Mock;
  let sessionFindUnique: jest.Mock;
  let sessionUpdateMany: jest.Mock;
  let transactionMock: jest.Mock;
  let passwordVerify: jest.Mock;
  let passwordVerifyDummy: jest.Mock;
  let signAccessToken: jest.Mock;

  beforeEach(() => {
    userFindUnique = jest.fn();
    sessionCreate = jest.fn();
    sessionFindUnique = jest.fn();
    sessionUpdateMany = jest.fn();

    const tx = {
      refreshSession: {
        findUnique: sessionFindUnique,
        updateMany: sessionUpdateMany,
        create: sessionCreate,
      },
    };

    transactionMock = jest.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx));

    const prismaMock = {
      user: { findUnique: userFindUnique },
      refreshSession: {
        create: sessionCreate,
        updateMany: sessionUpdateMany,
      },
      $transaction: transactionMock,
    } as unknown as PrismaService;

    passwordVerify = jest.fn();
    passwordVerifyDummy = jest.fn().mockResolvedValue(undefined);
    const passwordMock = {
      verify: passwordVerify,
      verifyDummy: passwordVerifyDummy,
    } as unknown as PasswordService;

    signAccessToken = jest.fn().mockResolvedValue('signed-access-jwt');
    let counter = 0;
    const tokenMock = {
      signAccessToken,
      generateRefreshToken: jest.fn(() => `raw-refresh-${++counter}`),
      hashRefreshToken: jest.fn((raw: string) => `hash-${raw}`.padEnd(64, '0')),
      getRefreshTokenExpiry: jest.fn(() => new Date(Date.now() + 86_400_000)),
    } as unknown as TokenService;

    const emailMock = {
      queueAndSend: jest.fn().mockResolvedValue(undefined),
    } as unknown as EmailService;
    const notificationsMock = {
      create: jest.fn().mockResolvedValue(undefined),
    } as unknown as NotificationsService;
    const inboxMock = { create: jest.fn().mockResolvedValue(undefined) } as unknown as InboxService;

    service = new AuthService(
      prismaMock,
      passwordMock,
      tokenMock,
      emailMock,
      notificationsMock,
      inboxMock,
    );
  });

  it('should authenticate an ACTIVE user and create a hashed refresh session', async () => {
    userFindUnique.mockResolvedValue({
      id: 'u-1',
      email: 'user@example.com',
      passwordHash: '$argon2id$mock',
      status: AccountStatus.ACTIVE,
    });
    passwordVerify.mockResolvedValue(true);

    const result = await service.login('User@Example.com', 'ValidPassword!1', {
      userAgent: 'jest',
      ipAddress: '127.0.0.1',
    });

    expect(result.accessToken).toBe('signed-access-jwt');
    expect(result.refreshToken).toBe('raw-refresh-1');
    expect(result.user.email).toBe('user@example.com');
    expect(sessionCreate).toHaveBeenCalledTimes(1);
  });

  it('should return generic error and run dummy verify when user does not exist', async () => {
    userFindUnique.mockResolvedValue(null);

    await expect(service.login('missing@example.com', 'Password!123', {})).rejects.toThrow(
      new UnauthorizedException('Invalid credentials'),
    );
    expect(passwordVerifyDummy).toHaveBeenCalledTimes(1);
  });

  it('should reject PENDING accounts with generic invalid credentials error', async () => {
    userFindUnique.mockResolvedValue({
      id: 'u-pending',
      email: 'pending@example.com',
      passwordHash: '$argon2id$mock',
      status: AccountStatus.PENDING,
    });
    passwordVerify.mockResolvedValue(true);

    await expect(service.login('pending@example.com', 'ValidPassword!1', {})).rejects.toThrow(
      new UnauthorizedException('Invalid credentials'),
    );
    expect(sessionCreate).not.toHaveBeenCalled();
  });

  it('should reject SUSPENDED accounts with generic invalid credentials error', async () => {
    userFindUnique.mockResolvedValue({
      id: 'u-suspended',
      email: 'suspended@example.com',
      passwordHash: '$argon2id$mock',
      status: AccountStatus.SUSPENDED,
    });
    passwordVerify.mockResolvedValue(true);

    await expect(service.login('suspended@example.com', 'ValidPassword!1', {})).rejects.toThrow(
      new UnauthorizedException('Invalid credentials'),
    );
    expect(sessionCreate).not.toHaveBeenCalled();
  });

  it('should rotate a valid refresh token atomically', async () => {
    sessionFindUnique.mockResolvedValue({
      id: 's-1',
      userId: 'u-1',
      familyId: 'fam-1',
      tokenHash: 'hash-old',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      user: { id: 'u-1', email: 'user@example.com', status: AccountStatus.ACTIVE },
    });
    sessionUpdateMany.mockResolvedValue({ count: 1 });

    const result = await service.refresh('old-token', {});

    expect(result.accessToken).toBe('signed-access-jwt');
    expect(result.refreshToken).toBe('raw-refresh-1');
    expect(sessionUpdateMany).toHaveBeenCalledTimes(1);
    expect(sessionCreate).toHaveBeenCalledTimes(1);
  });

  it('should revoke entire token family when a revoked refresh token is reused', async () => {
    sessionFindUnique.mockResolvedValue({
      id: 's-old',
      userId: 'u-1',
      familyId: 'fam-compromised',
      tokenHash: 'hash-reused',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(Date.now() - 5_000),
      user: { id: 'u-1', email: 'user@example.com', status: AccountStatus.ACTIVE },
    });
    sessionUpdateMany.mockResolvedValue({ count: 2 });

    await expect(service.refresh('reused-token', {})).rejects.toThrow(UnauthorizedException);
    expect(sessionUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { familyId: 'fam-compromised', revokedAt: null },
      }),
    );
    expect(sessionCreate).not.toHaveBeenCalled();
  });

  it('should handle concurrent refresh race by revoking token family', async () => {
    sessionFindUnique.mockResolvedValue({
      id: 's-race',
      userId: 'u-1',
      familyId: 'fam-race',
      tokenHash: 'hash-race',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      user: { id: 'u-1', email: 'user@example.com', status: AccountStatus.ACTIVE },
    });
    sessionUpdateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });

    await expect(service.refresh('race-token', {})).rejects.toThrow(UnauthorizedException);
    expect(sessionUpdateMany).toHaveBeenCalledTimes(2);
    expect(sessionCreate).not.toHaveBeenCalled();
  });

  it('should revoke matching session on logout and all user sessions on logoutAll', async () => {
    sessionUpdateMany.mockResolvedValue({ count: 1 });

    await service.logout('my-token');
    expect(sessionUpdateMany).toHaveBeenCalledTimes(1);

    await service.logoutAll('u-1');
    expect(sessionUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'u-1', revokedAt: null },
      }),
    );
  });
});
