import { Injectable, NotFoundException } from '@nestjs/common';
import { InboxMessageCategory, Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

export interface CreateInboxMessageInput {
  idempotencyKey?: string;
  schoolId?: string | null;
  recipientId: string;
  senderId?: string | null;
  senderName?: string;
  senderEmail?: string | null;
  category?: InboxMessageCategory;
  subject: string;
  body: string;
  actionLabel?: string | null;
  actionTarget?: string | null;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
  isImportant?: boolean;
}

export type InboxFolder =
  'all' | 'unread' | 'registration' | 'announcements' | 'important' | 'archived';

@Injectable()
export class InboxService {
  constructor(private readonly prisma: PrismaService) {}

  /** Idempotent creation — prevents duplicate inbox messages when approval/rejection events are retried. */
  async create(input: CreateInboxMessageInput) {
    if (input.idempotencyKey) {
      const existing = await this.prisma.inboxMessage.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing) return existing;
    }

    return this.prisma.inboxMessage.create({
      data: {
        idempotencyKey: input.idempotencyKey?.slice(0, 180) ?? null,
        schoolId: input.schoolId ?? null,
        recipientId: input.recipientId,
        senderId: input.senderId ?? null,
        senderName: (input.senderName ?? 'Skiilskuul').slice(0, 150),
        senderEmail: input.senderEmail ?? null,
        category: input.category ?? InboxMessageCategory.SYSTEM,
        subject: input.subject.slice(0, 220),
        body: input.body,
        actionLabel: input.actionLabel?.slice(0, 80) ?? null,
        actionTarget: input.actionTarget?.slice(0, 120) ?? null,
        relatedEntityType: input.relatedEntityType?.slice(0, 80) ?? null,
        relatedEntityId: input.relatedEntityId?.slice(0, 80) ?? null,
        isImportant: input.isImportant ?? false,
      },
    });
  }

  async listForUser(
    userId: string,
    params: {
      folder?: InboxFolder;
      search?: string;
      category?: InboxMessageCategory;
      page?: number;
      limit?: number;
    },
  ) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(100, Math.max(1, params.limit ?? 30));
    const folder = params.folder ?? 'all';
    const search = params.search?.trim();

    const where: Prisma.InboxMessageWhereInput = {
      recipientId: userId,
      ...(folder === 'archived' ? { isArchived: true } : { isArchived: false }),
      ...(folder === 'unread' ? { isRead: false } : {}),
      ...(folder === 'registration' ? { category: InboxMessageCategory.REGISTRATION } : {}),
      ...(folder === 'announcements' ? { category: InboxMessageCategory.ANNOUNCEMENT } : {}),
      ...(folder === 'important'
        ? { OR: [{ isImportant: true }, { category: InboxMessageCategory.IMPORTANT }] }
        : {}),
      ...(params.category ? { category: params.category } : {}),
      ...(search
        ? {
            AND: [
              {
                OR: [
                  { subject: { contains: search, mode: 'insensitive' } },
                  { body: { contains: search, mode: 'insensitive' } },
                  { senderName: { contains: search, mode: 'insensitive' } },
                ],
              },
            ],
          }
        : {}),
    };

    const [
      items,
      total,
      allCount,
      unreadCount,
      registrationCount,
      announcementsCount,
      importantCount,
      archivedCount,
    ] = await Promise.all([
      this.prisma.inboxMessage.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.inboxMessage.count({ where }),
      this.prisma.inboxMessage.count({ where: { recipientId: userId, isArchived: false } }),
      this.prisma.inboxMessage.count({
        where: { recipientId: userId, isArchived: false, isRead: false },
      }),
      this.prisma.inboxMessage.count({
        where: {
          recipientId: userId,
          isArchived: false,
          category: InboxMessageCategory.REGISTRATION,
        },
      }),
      this.prisma.inboxMessage.count({
        where: {
          recipientId: userId,
          isArchived: false,
          category: InboxMessageCategory.ANNOUNCEMENT,
        },
      }),
      this.prisma.inboxMessage.count({
        where: {
          recipientId: userId,
          isArchived: false,
          OR: [{ isImportant: true }, { category: InboxMessageCategory.IMPORTANT }],
        },
      }),
      this.prisma.inboxMessage.count({ where: { recipientId: userId, isArchived: true } }),
    ]);

    return {
      items,
      counts: {
        all: allCount,
        unread: unreadCount,
        registration: registrationCount,
        announcements: announcementsCount,
        important: importantCount,
        archived: archivedCount,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getById(userId: string, id: string) {
    const msg = await this.prisma.inboxMessage.findFirst({
      where: { id, recipientId: userId },
    });
    if (!msg) throw new NotFoundException('Message not found');
    return msg;
  }

  async update(
    userId: string,
    id: string,
    data: { isRead?: boolean; isImportant?: boolean; isArchived?: boolean },
  ) {
    const existing = await this.prisma.inboxMessage.findFirst({
      where: { id, recipientId: userId },
      select: { id: true, isRead: true },
    });
    if (!existing) throw new NotFoundException('Message not found');

    return this.prisma.inboxMessage.update({
      where: { id },
      data: {
        ...(data.isRead !== undefined
          ? { isRead: data.isRead, readAt: data.isRead ? new Date() : null }
          : {}),
        ...(data.isImportant !== undefined ? { isImportant: data.isImportant } : {}),
        ...(data.isArchived !== undefined ? { isArchived: data.isArchived } : {}),
      },
    });
  }

  async markAllRead(userId: string) {
    const res = await this.prisma.inboxMessage.updateMany({
      where: { recipientId: userId, isArchived: false, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return { updated: res.count };
  }

  async delete(userId: string, id: string) {
    const existing = await this.prisma.inboxMessage.findFirst({
      where: { id, recipientId: userId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Message not found');
    await this.prisma.inboxMessage.delete({ where: { id } });
    return { deleted: true };
  }
}
