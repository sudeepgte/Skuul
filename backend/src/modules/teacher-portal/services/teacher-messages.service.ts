import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConversationType, StudentStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { TeacherContext } from '../teacher-context.decorators';

@Injectable()
export class TeacherMessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async listEligibleRecipients(teacher: TeacherContext, search?: string) {
    const q = search?.trim();
    const [students, colleagues] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where: {
          schoolId: teacher.school.id,
          status: StudentStatus.APPROVED,
          isActiveInSchool: true,
          ...(q ? { user: { fullName: { contains: q, mode: 'insensitive' } } } : {}),
        },
        take: 60,
        select: {
          userId: true,
          studentClass: true,
          section: true,
          user: { select: { fullName: true } },
        },
      }),
      this.prisma.teacherProfile.findMany({
        where: {
          schoolId: teacher.school.id,
          status: 'APPROVED',
          isActiveInSchool: true,
          NOT: { userId: teacher.userId },
          ...(q ? { user: { fullName: { contains: q, mode: 'insensitive' } } } : {}),
        },
        take: 40,
        select: {
          userId: true,
          subject: true,
          department: true,
          user: { select: { fullName: true } },
        },
      }),
    ]);

    return {
      recipients: [
        ...students.map((s) => ({
          userId: s.userId,
          fullName: s.user.fullName || 'Student',
          role: 'STUDENT' as const,
          subtitle: s.studentClass
            ? `Class ${s.studentClass}${s.section ? `-${s.section}` : ''}`
            : 'Approved Student',
          schoolName: teacher.school.name,
        })),
        ...colleagues.map((t) => ({
          userId: t.userId,
          fullName: t.user.fullName || 'Teacher',
          role: 'TEACHER' as const,
          subtitle: [t.subject, t.department].filter(Boolean).join(' · ') || 'Colleague',
          schoolName: teacher.school.name,
        })),
      ],
    };
  }

  async listConversations(teacher: TeacherContext, search?: string) {
    const memberships = await this.prisma.conversationMember.findMany({
      where: { userId: teacher.userId },
      include: {
        conversation: {
          include: {
            members: { select: { userId: true } },
            messages: { orderBy: { createdAt: 'desc' }, take: 1 },
          },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });

    const userIds = Array.from(
      new Set(memberships.flatMap((m) => m.conversation.members.map((mb) => mb.userId))),
    );
    const users =
      userIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, fullName: true, role: true },
          })
        : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    const unreadCounts = await Promise.all(
      memberships.map((m) =>
        this.prisma.message.count({
          where: {
            conversationId: m.conversation.id,
            senderId: { not: teacher.userId },
            ...(m.lastReadAt ? { createdAt: { gt: m.lastReadAt } } : {}),
          },
        }),
      ),
    );

    const q = search?.trim().toLowerCase();
    const conversations = memberships
      .map((m, idx) => {
        const participants = m.conversation.members.map((mb) => {
          const u = userMap.get(mb.userId);
          return {
            userId: mb.userId,
            fullName: u?.fullName || 'Member',
            role: u?.role === 'TEACHER' ? 'TEACHER' : 'STUDENT',
            isMe: mb.userId === teacher.userId,
          };
        });
        const others = participants.filter((p) => !p.isMe);
        const displayTitle =
          m.conversation.title ||
          others.map((o) => o.fullName).join(', ') ||
          m.conversation.type;
        const lastMsg = m.conversation.messages[0] ?? null;
        return {
          id: m.conversation.id,
          type: m.conversation.type,
          title: m.conversation.title,
          displayTitle,
          schoolName: teacher.school.name,
          memberCount: m.conversation.members.length,
          participants,
          unreadCount: unreadCounts[idx],
          lastMessage: lastMsg
            ? {
                id: lastMsg.id,
                senderId: lastMsg.senderId,
                content: lastMsg.content,
                createdAt: lastMsg.createdAt,
              }
            : null,
        };
      })
      .filter((c) => {
        if (!q) return true;
        return (
          c.displayTitle.toLowerCase().includes(q) ||
          (c.lastMessage?.content.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        const at = a.lastMessage ? new Date(a.lastMessage.createdAt).getTime() : 0;
        const bt = b.lastMessage ? new Date(b.lastMessage.createdAt).getTime() : 0;
        return bt - at;
      });

    const totalUnread = conversations.reduce((sum, c) => sum + c.unreadCount, 0);
    return { conversations, totalUnread };
  }

  async createConversation(
    teacher: TeacherContext,
    input: { type: ConversationType; title?: string; memberUserIds: string[] },
  ) {
    const uniqueTargets = Array.from(
      new Set(input.memberUserIds.filter((id) => id !== teacher.userId)),
    );
    if (uniqueTargets.length === 0) {
      throw new ForbiddenException('Please select at least one recipient');
    }

    const [schoolStudents, schoolTeachers] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where: {
          schoolId: teacher.school.id,
          status: StudentStatus.APPROVED,
          userId: { in: uniqueTargets },
        },
        select: { userId: true },
      }),
      this.prisma.teacherProfile.findMany({
        where: {
          schoolId: teacher.school.id,
          status: 'APPROVED',
          userId: { in: uniqueTargets },
        },
        select: { userId: true },
      }),
    ]);
    const allowedSet = new Set([
      ...schoolStudents.map((s) => s.userId),
      ...schoolTeachers.map((t) => t.userId),
    ]);
    if (uniqueTargets.some((id) => !allowedSet.has(id))) {
      throw new ForbiddenException(
        'Teachers may only message approved students and colleagues in their own school',
      );
    }

    if (input.type === ConversationType.DIRECT && uniqueTargets.length === 1) {
      const otherId = uniqueTargets[0];
      const existing = await this.prisma.conversation.findFirst({
        where: {
          schoolId: teacher.school.id,
          type: ConversationType.DIRECT,
          AND: [
            { members: { some: { userId: teacher.userId } } },
            { members: { some: { userId: otherId } } },
          ],
        },
        include: { members: { select: { userId: true } } },
      });
      if (existing && existing.members.length === 2) return existing;
    }

    return this.prisma.conversation.create({
      data: {
        schoolId: teacher.school.id,
        type: input.type,
        title: input.title?.trim() || null,
        createdBy: teacher.userId,
        members: {
          createMany: { data: [teacher.userId, ...uniqueTargets].map((userId) => ({ userId })) },
        },
      },
      include: { members: { select: { userId: true } } },
    });
  }

  async getMessages(teacher: TeacherContext, conversationId: string) {
    const member = await this.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId: teacher.userId } },
    });
    if (!member) {
      throw new ForbiddenException('You are not a member of this conversation');
    }

    const [conversation, messages] = await Promise.all([
      this.prisma.conversation.findUnique({
        where: { id: conversationId },
        include: { members: { select: { userId: true } } },
      }),
      this.prisma.message.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'asc' },
        take: 150,
      }),
    ]);

    const userIds = Array.from(
      new Set([
        ...(conversation?.members.map((m) => m.userId) ?? []),
        ...messages.map((m) => m.senderId),
      ]),
    );
    const users =
      userIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, fullName: true, role: true },
          })
        : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    await this.prisma.conversationMember.update({
      where: { id: member.id },
      data: { lastReadAt: new Date() },
    });

    return {
      conversation: conversation
        ? {
            id: conversation.id,
            type: conversation.type,
            title: conversation.title,
            schoolName: teacher.school.name,
            participants: conversation.members.map((mb) => {
              const u = userMap.get(mb.userId);
              return {
                userId: mb.userId,
                fullName: u?.fullName || 'Member',
                role: u?.role === 'TEACHER' ? 'TEACHER' : 'STUDENT',
                isMe: mb.userId === teacher.userId,
              };
            }),
          }
        : null,
      messages: messages.map((m) => {
        const sender = userMap.get(m.senderId);
        return {
          id: m.id,
          senderId: m.senderId,
          senderName: sender?.fullName || 'Member',
          senderRole: sender?.role === 'TEACHER' ? 'TEACHER' : 'STUDENT',
          isMine: m.senderId === teacher.userId,
          content: m.content,
          attachmentFileId: m.attachmentFileId,
          createdAt: m.createdAt,
        };
      }),
    };
  }

  async sendMessage(
    teacher: TeacherContext,
    conversationId: string,
    content: string,
    attachmentFileId?: string,
  ) {
    const member = await this.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId: teacher.userId } },
    });
    if (!member) {
      throw new ForbiddenException('You are not a member of this conversation');
    }

    const msg = await this.prisma.message.create({
      data: {
        conversationId,
        senderId: teacher.userId,
        content: content.trim(),
        attachmentFileId: attachmentFileId || null,
      },
    });

    await this.prisma.conversationMember.update({
      where: { id: member.id },
      data: { lastReadAt: new Date() },
    });

    const others = await this.prisma.conversationMember.findMany({
      where: { conversationId, NOT: { userId: teacher.userId } },
      select: { userId: true },
    });
    if (others.length > 0) {
      void this.notifications
        .createMany(
          others.map((o) => ({
            schoolId: teacher.school.id,
            recipientId: o.userId,
            type: 'NEW_MESSAGE',
            title: 'New Message from Teacher',
            message: 'You received a new message in Skiilskuul Messages.',
            entityType: 'Conversation',
            entityId: conversationId,
          })),
        )
        .catch(() => undefined);
    }

    return msg;
  }

  async deleteMessage(teacher: TeacherContext, messageId: string) {
    const existing = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!existing) throw new NotFoundException('Message not found');
    if (existing.senderId !== teacher.userId) {
      throw new ForbiddenException('You can only delete your own messages');
    }
    await this.prisma.message.delete({ where: { id: messageId } });
    return { deleted: true };
  }
}
