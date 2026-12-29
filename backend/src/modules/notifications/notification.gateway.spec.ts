import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AccountStatus, UserRole } from '@prisma/client';
import { NotificationGateway } from './notification.gateway';
import { NotificationsService } from './notifications.service';

describe('NotificationGateway & NotificationsService', () => {
  const mockPrisma = {
    notification: {
      count: jest.fn(),
      create: jest.fn(),
      createManyAndReturn: jest.fn(),
      groupBy: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  const mockJwt = {
    verifyAsync: jest.fn(),
  };

  const mockConfig = {
    get: jest.fn((key: string, fallback?: string) => {
      if (key === 'JWT_ACCESS_SECRET') return 'test-secret-with-at-least-32-characters-long';
      if (key === 'JWT_ISSUER') return 'skillskuul-api';
      if (key === 'JWT_AUDIENCE') return 'skillskuul-client';
      return fallback;
    }),
  };

  let gateway: NotificationGateway;
  let service: NotificationsService;
  let toMock: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    gateway = new NotificationGateway(
      mockJwt as unknown as JwtService,
      mockConfig as unknown as ConfigService,
      mockPrisma as never,
    );
    toMock = jest.fn().mockReturnValue({ emit: jest.fn() });
    gateway.server = {
      to: toMock,
    } as never;
    service = new NotificationsService(mockPrisma as never, gateway);
  });

  it('rejects WebSocket connection without token', async () => {
    const client = {
      handshake: { auth: {}, headers: {} },
      data: {},
      join: jest.fn(),
      emit: jest.fn(),
      disconnect: jest.fn(),
    };
    await gateway.handleConnection(client as never);
    expect(client.disconnect).toHaveBeenCalledWith(true);
    expect(client.join).not.toHaveBeenCalled();
  });

  it('rejects WebSocket connection with invalid or expired token', async () => {
    mockJwt.verifyAsync.mockRejectedValueOnce(new Error('jwt expired'));
    const client = {
      handshake: { auth: { token: 'expired.jwt' }, headers: {} },
      data: {},
      join: jest.fn(),
      emit: jest.fn(),
      disconnect: jest.fn(),
    };
    await gateway.handleConnection(client as never);
    expect(client.disconnect).toHaveBeenCalledWith(true);
    expect(client.join).not.toHaveBeenCalled();
  });

  it('joins user:{authenticatedUserId} room and emits notification:sync on valid JWT', async () => {
    mockJwt.verifyAsync.mockResolvedValueOnce({
      sub: 'user-123',
      email: 'student@skillskuul.test',
      role: UserRole.USER,
      status: AccountStatus.ACTIVE,
    });
    mockPrisma.notification.count.mockResolvedValueOnce(3);

    const client = {
      handshake: { auth: { token: 'valid.jwt', userId: 'attacker-999' }, headers: {} },
      data: {},
      join: jest.fn(),
      emit: jest.fn(),
      disconnect: jest.fn(),
    };

    await gateway.handleConnection(client as never);
    expect(client.disconnect).not.toHaveBeenCalled();
    expect(client.join).toHaveBeenCalledWith('user:user-123');
    expect(client.join).not.toHaveBeenCalledWith('user:attacker-999');
    expect(client.emit).toHaveBeenCalledWith(
      'notification:sync',
      expect.objectContaining({ unreadCount: 3 }),
    );
  });

  it('persists notification to DB before emitting real-time event', async () => {
    const now = new Date();
    mockPrisma.notification.create.mockResolvedValueOnce({
      id: 'notif-1',
      type: 'EVENT_PUBLISHED',
      title: 'New Event',
      message: 'Details',
      recipientId: 'user-123',
      entityType: 'SchoolEvent',
      entityId: 'ev-1',
      actionUrl: '/student/events',
      isRead: false,
      createdAt: now,
    });
    mockPrisma.notification.count.mockResolvedValueOnce(1);

    await service.create({
      recipientId: 'user-123',
      type: 'EVENT_PUBLISHED',
      title: 'New Event',
      message: 'Details',
      entityType: 'SchoolEvent',
      entityId: 'ev-1',
      actionUrl: '/student/events',
    });

    expect(mockPrisma.notification.create).toHaveBeenCalledTimes(1);
    expect(toMock).toHaveBeenCalledWith('user:user-123');
  });

  it('enforces recipient ownership on markRead', async () => {
    mockPrisma.notification.findFirst.mockResolvedValueOnce(null);
    await expect(service.markRead('user-123', 'notif-other')).rejects.toThrow(NotFoundException);
    expect(mockPrisma.notification.update).not.toHaveBeenCalled();
  });
});
