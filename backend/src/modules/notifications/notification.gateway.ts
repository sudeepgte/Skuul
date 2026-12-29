import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { AccountStatus } from '@prisma/client';
import type { Server, Socket } from 'socket.io';
import type { AccessTokenPayload } from '../auth/types/auth.types';
import { PrismaService } from '../database/prisma.service';

export interface RealtimeNotificationPayload {
  id: string;
  type: string;
  title: string;
  message: string;
  recipientId: string;
  entityType: string | null;
  entityId: string | null;
  actionUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

interface SocketUserData {
  user?: { id: string; email: string; role: string };
}

@WebSocketGateway({
  namespace: '/notifications',
  cors: {
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const raw = process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:5173';
      const allowed = raw
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);
      if (allowed.includes(origin) || allowed.includes('*')) {
        callback(null, true);
      } else {
        callback(new Error('Origin not allowed by WebSocket CORS'));
      }
    },
    credentials: true,
  },
})
export class NotificationGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(NotificationGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  private extractToken(client: Socket): string | null {
    const auth = client.handshake.auth as { token?: unknown } | undefined;
    const authToken = auth?.token;
    if (typeof authToken === 'string' && authToken.trim()) {
      return authToken.replace(/^Bearer\s+/i, '').trim();
    }
    const header = client.handshake.headers?.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
      return header.slice(7).trim();
    }
    return null;
  }

  async handleConnection(client: Socket): Promise<void> {
    const token = this.extractToken(client);
    if (!token) {
      client.disconnect(true);
      return;
    }

    try {
      const secret = this.configService.get<string>('JWT_ACCESS_SECRET');
      const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret,
        algorithms: ['HS256'],
        issuer: this.configService.get<string>('JWT_ISSUER', 'skillskuul-api'),
        audience: this.configService.get<string>('JWT_AUDIENCE', 'skillskuul-client'),
      });

      if (!payload?.sub || !payload?.email || payload.status !== AccountStatus.ACTIVE) {
        client.disconnect(true);
        return;
      }

      const userId = payload.sub;
      (client.data as SocketUserData).user = {
        id: userId,
        email: payload.email,
        role: payload.role,
      };
      await client.join(`user:${userId}`);

      const unreadCount = await this.prisma.notification.count({
        where: { recipientId: userId, isRead: false },
      });

      client.emit('notification:sync', {
        unreadCount,
        connectedAt: new Date().toISOString(),
      });
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    const user = (client.data as SocketUserData | undefined)?.user;
    if (user?.id) {
      this.logger.debug(`Socket disconnected for user ${user.id}`);
    }
  }

  emitNewNotification(
    recipientId: string,
    payload: RealtimeNotificationPayload,
    unreadCount?: number,
  ): void {
    if (!this.server) return;
    this.server.to(`user:${recipientId}`).emit('notification:new', payload);
    if (typeof unreadCount === 'number') {
      this.server.to(`user:${recipientId}`).emit('notification:unread-count', { unreadCount });
    }
  }

  emitUnreadCount(recipientId: string, unreadCount: number): void {
    if (!this.server) return;
    this.server.to(`user:${recipientId}`).emit('notification:unread-count', { unreadCount });
  }

  emitNotificationRead(recipientId: string, notificationId: string, unreadCount: number): void {
    if (!this.server) return;
    this.server.to(`user:${recipientId}`).emit('notification:read', {
      id: notificationId,
      unreadCount,
    });
    this.server.to(`user:${recipientId}`).emit('notification:unread-count', { unreadCount });
  }

  emitAllRead(recipientId: string): void {
    if (!this.server) return;
    this.server.to(`user:${recipientId}`).emit('notification:read-all', { unreadCount: 0 });
    this.server.to(`user:${recipientId}`).emit('notification:unread-count', { unreadCount: 0 });
  }
}
