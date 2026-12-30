import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { NotificationGateway, RealtimeNotificationPayload } from './notification.gateway';

export interface CreateNotificationInput {
  schoolId?: string | null;
  recipientId: string;
  type: string;
  title: string;
  message: string;
  entityType?: string | null;
  entityId?: string | null;
  actionUrl?: string | null;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly gateway?: NotificationGateway,
  ) {}

  private toPayload(row: {
    id: string;
    type: string;
    title: string;
    message: string;
    recipientId: string;
    entityType: string | null;
    entityId: string | null;
    actionUrl: string | null;
    isRead: boolean;
    createdAt: Date;
  }): RealtimeNotificationPayload {
    return {
      id: row.id,
      type: row.type,
      title: row.title,
      message: row.message,
      recipientId: row.recipientId,
      entityType: row.entityType,
      entityId: row.entityId,
      actionUrl: row.actionUrl,
      isRead: row.isRead,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async create(input: CreateNotificationInput): Promise<void> {
    const created = await this.prisma.notification.create({
      data: {
        schoolId: input.schoolId ?? null,
        recipientId: input.recipientId,
        type: input.type,
        title: input.title.slice(0, 180),
        message: input.message,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        actionUrl: input.actionUrl ?? null,
      },
    });

    if (this.gateway) {
      const unreadCount = await this.prisma.notification.count({
        where: { recipientId: input.recipientId, isRead: false },
      });
      this.gateway.emitNewNotification(input.recipientId, this.toPayload(created), unreadCount);
    }
  }

  async createMany(inputs: CreateNotificationInput[]): Promise<void> {
    if (inputs.length === 0) return;
    const createdRows = await this.prisma.notification.createManyAndReturn({
      data: inputs.map((input) => ({
        schoolId: input.schoolId ?? null,
        recipientId: input.recipientId,
        type: input.type,
        title: input.title.slice(0, 180),
        message: input.message,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        actionUrl: input.actionUrl ?? null,
      })),
    });

    if (this.gateway && createdRows.length > 0) {
      const recipientIds = Array.from(new Set(createdRows.map((r) => r.recipientId)));
      const groupedCounts = await this.prisma.notification.groupBy({
        by: ['recipientId'],
        where: { recipientId: { in: recipientIds }, isRead: false },
        _count: { _all: true },
      });
      const countMap = new Map<string, number>();
      for (const g of groupedCounts) {
        countMap.set(g.recipientId, g._count._all);
      }
      for (const row of createdRows) {
        this.gateway.emitNewNotification(
          row.recipientId,
          this.toPayload(row),
          countMap.get(row.recipientId),
        );
      }
    }
  }

  async listForUser(
    userId: string,
    params: { page?: number; limit?: number; unreadOnly?: boolean },
  ) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(100, Math.max(1, params.limit ?? 20));
    const where = {
      recipientId: userId,
      ...(params.unreadOnly ? { isRead: false } : {}),
    };

    const [items, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { recipientId: userId, isRead: false } }),
    ]);

    return {
      items,
      unreadCount,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async markRead(userId: string, id: string) {
    const existing = await this.prisma.notification.findFirst({
      where: { id, recipientId: userId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Notification not found');
    }

    const updated = await this.prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
    });

    if (this.gateway) {
      const unreadCount = await this.prisma.notification.count({
        where: { recipientId: userId, isRead: false },
      });
      this.gateway.emitNotificationRead(userId, id, unreadCount);
    }

    return updated;
  }

  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { recipientId: userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    if (this.gateway) {
      this.gateway.emitAllRead(userId);
    }
    return { updated: result.count };
  }

  async clearAll(userId: string) {
    const result = await this.prisma.notification.deleteMany({
      where: { recipientId: userId },
    });
    if (this.gateway) {
      this.gateway.emitAllRead(userId);
    }
    return { deleted: result.count };
  }
}
