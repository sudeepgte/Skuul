import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ConversationType,
  PostModerationStatus,
  SchoolStatus,
  StudentStatus,
  VisibilityScope,
} from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { StudentContext } from '../student-context.decorators';

@Injectable()
export class StudentSocialService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ---- Social Feed ----

  async getFeed(
    student: StudentContext,
    scope: 'FOR_YOU' | 'SCHOOL' | 'FOLLOWING' | 'SAVED' = 'FOR_YOU',
  ) {
    let where = {};
    if (scope === 'SCHOOL') {
      where = {
        schoolId: student.school.id,
        visibility: { in: [VisibilityScope.SCHOOL, VisibilityScope.PUBLIC] },
        moderationStatus: PostModerationStatus.ACTIVE,
      };
    } else if (scope === 'FOLLOWING') {
      const follows = await this.prisma.socialFollow.findMany({
        where: { followerId: student.userId },
        select: { followingId: true },
      });
      where = {
        authorId: { in: follows.map((f) => f.followingId) },
        moderationStatus: PostModerationStatus.ACTIVE,
        OR: [
          { visibility: VisibilityScope.PUBLIC },
          { schoolId: student.school.id, visibility: VisibilityScope.SCHOOL },
        ],
      };
    } else if (scope === 'SAVED') {
      const saves = await this.prisma.savedPost.findMany({
        where: { userId: student.userId },
        select: { postId: true },
      });
      where = {
        id: { in: saves.map((s) => s.postId) },
        moderationStatus: PostModerationStatus.ACTIVE,
      };
    } else {
      where = {
        moderationStatus: PostModerationStatus.ACTIVE,
        OR: [
          { visibility: VisibilityScope.PUBLIC },
          { schoolId: student.school.id, visibility: VisibilityScope.SCHOOL },
          { authorId: student.userId },
        ],
      };
    }

    const posts = await this.prisma.socialPost.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        _count: { select: { reactions: true, comments: true, saves: true } },
        reactions: { where: { userId: student.userId }, select: { id: true } },
        saves: { where: { userId: student.userId }, select: { id: true } },
        comments: { orderBy: { createdAt: 'asc' }, take: 5 },
      },
    });

    const authorIds = Array.from(
      new Set([
        ...posts.map((p) => p.authorId),
        ...posts.flatMap((p) => p.comments.map((c) => c.authorId)),
      ]),
    );
    const authors = await this.prisma.user.findMany({
      where: { id: { in: authorIds } },
      select: { id: true, fullName: true, email: true, role: true },
    });
    const authorMap = new Map(authors.map((a) => [a.id, a]));

    return {
      posts: posts.map((p) => ({
        id: p.id,
        authorId: p.authorId,
        authorName: authorMap.get(p.authorId)?.fullName || 'Student',
        isMine: p.authorId === student.userId,
        content: p.content,
        postType: p.postType,
        mediaFileIds: p.mediaFileIds,
        visibility: p.visibility,
        likesCount: p._count.reactions,
        commentsCount: p._count.comments,
        isLiked: p.reactions.length > 0,
        isSaved: p.saves.length > 0,
        createdAt: p.createdAt,
        comments: p.comments.map((c) => ({
          id: c.id,
          authorName: authorMap.get(c.authorId)?.fullName || 'User',
          content: c.content,
          createdAt: c.createdAt,
        })),
      })),
    };
  }

  async createPost(
    student: StudentContext,
    actor: AuthenticatedUser,
    input: {
      content: string;
      postType?: string;
      mediaFileIds?: string[];
      visibility?: VisibilityScope;
    },
  ) {
    const post = await this.prisma.socialPost.create({
      data: {
        schoolId: student.school.id,
        authorId: student.userId,
        content: input.content.trim(),
        postType: input.postType || 'TEXT',
        mediaFileIds: input.mediaFileIds ?? [],
        visibility: input.visibility ?? VisibilityScope.SCHOOL,
      },
    });

    await this.audit.log({
      schoolId: student.school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'SOCIAL_POST_CREATED',
      entityType: 'SocialPost',
      entityId: post.id,
      summary: 'Student created a social feed post',
    });

    return post;
  }

  async updatePost(
    student: StudentContext,
    postId: string,
    input: { content?: string; visibility?: VisibilityScope },
  ) {
    const post = await this.prisma.socialPost.findUnique({ where: { id: postId } });
    if (!post) throw new NotFoundException('Post not found');
    if (post.authorId !== student.userId) {
      throw new ForbiddenException('You can only edit your own posts');
    }

    return this.prisma.socialPost.update({
      where: { id: postId },
      data: {
        ...(input.content !== undefined ? { content: input.content.trim() } : {}),
        ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
      },
    });
  }

  async deletePost(student: StudentContext, postId: string) {
    const post = await this.prisma.socialPost.findUnique({ where: { id: postId } });
    if (!post) throw new NotFoundException('Post not found');
    if (post.authorId !== student.userId) {
      throw new ForbiddenException('You can only delete your own posts');
    }
    await this.prisma.socialPost.delete({ where: { id: postId } });
    return { deleted: true };
  }

  async toggleLike(student: StudentContext, postId: string) {
    const post = await this.prisma.socialPost.findUnique({ where: { id: postId } });
    if (!post) throw new NotFoundException('Post not found');
    const existing = await this.prisma.socialReaction.findUnique({
      where: { postId_userId: { postId, userId: student.userId } },
    });
    if (existing) {
      await this.prisma.socialReaction.delete({ where: { id: existing.id } });
      return { liked: false };
    }
    await this.prisma.socialReaction.create({
      data: { postId, userId: student.userId, reactionType: 'LIKE' },
    });
    return { liked: true };
  }

  async toggleSave(student: StudentContext, postId: string) {
    const existing = await this.prisma.savedPost.findUnique({
      where: { postId_userId: { postId, userId: student.userId } },
    });
    if (existing) {
      await this.prisma.savedPost.delete({ where: { id: existing.id } });
      return { saved: false };
    }
    await this.prisma.savedPost.create({ data: { postId, userId: student.userId } });
    return { saved: true };
  }

  async addComment(student: StudentContext, postId: string, content: string, parentId?: string) {
    const post = await this.prisma.socialPost.findUnique({ where: { id: postId } });
    if (!post) throw new NotFoundException('Post not found');
    return this.prisma.socialComment.create({
      data: {
        postId,
        authorId: student.userId,
        parentId: parentId || null,
        content: content.trim(),
      },
    });
  }

  async toggleFollow(student: StudentContext, targetUserId: string) {
    if (targetUserId === student.userId) return { following: false };
    const existing = await this.prisma.socialFollow.findUnique({
      where: { followerId_followingId: { followerId: student.userId, followingId: targetUserId } },
    });
    if (existing) {
      await this.prisma.socialFollow.delete({ where: { id: existing.id } });
      return { following: false };
    }
    await this.prisma.socialFollow.create({
      data: { followerId: student.userId, followingId: targetUserId },
    });
    return { following: true };
  }

  async reportContent(
    student: StudentContext,
    actor: AuthenticatedUser,
    input: { entityType: string; entityId: string; reason: string },
  ) {
    const report = await this.prisma.contentReport.create({
      data: {
        schoolId: student.school.id,
        reporterId: student.userId,
        entityType: input.entityType,
        entityId: input.entityId,
        reason: input.reason.trim(),
      },
    });

    await this.audit.log({
      schoolId: student.school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CONTENT_REPORTED',
      entityType: input.entityType,
      entityId: input.entityId,
      summary: `Reported ${input.entityType}: ${input.reason.slice(0, 120)}`,
    });

    return report;
  }

  // ---- Explore (Privacy-Safe Discovery: NEVER exposes phone/email/parent data!) ----

  async explore(student: StudentContext, search?: string) {
    const q = search?.trim() || undefined;

    const [students, schools, clubs, projects] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where: {
          status: StudentStatus.APPROVED,
          isActiveInSchool: true,
          NOT: { userId: student.userId },
          OR: [
            { profileVisibility: VisibilityScope.PUBLIC },
            { schoolId: student.school.id, profileVisibility: VisibilityScope.SCHOOL },
          ],
          ...(q
            ? {
                user: { fullName: { contains: q, mode: 'insensitive' } },
              }
            : {}),
        },
        take: 24,
        select: {
          id: true,
          userId: true,
          username: true,
          city: true,
          school: { select: { name: true } },
          user: { select: { fullName: true } },
          interests: { select: { interest: true } },
          skills: { select: { name: true, isVerified: true } },
        },
      }),
      this.prisma.school.findMany({
        where: {
          status: SchoolStatus.APPROVED,
          ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
        },
        take: 20,
        select: { id: true, name: true, city: true, board: true, description: true },
      }),
      this.prisma.schoolClub.findMany({
        where: {
          schoolId: student.school.id,
          status: 'ACTIVE',
          ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
        },
        take: 20,
        include: {
          _count: { select: { memberships: { where: { status: 'APPROVED' } } } },
        },
      }),
      this.prisma.studentProject.findMany({
        where: {
          OR: [
            { visibility: VisibilityScope.PUBLIC },
            { schoolId: student.school.id, visibility: VisibilityScope.SCHOOL },
          ],
          ...(q ? { title: { contains: q, mode: 'insensitive' } } : {}),
        },
        take: 20,
        include: {
          student: {
            select: { user: { select: { fullName: true } }, school: { select: { name: true } } },
          },
        },
      }),
    ]);

    return {
      students: students.map((s) => ({
        id: s.id,
        userId: s.userId,
        displayName: s.user.fullName || s.username || 'Student',
        schoolName: s.school?.name ?? null,
        city: s.city,
        interests: s.interests.map((i) => i.interest),
        skills: s.skills,
      })),
      schools,
      clubs: clubs.map((c) => ({
        id: c.id,
        name: c.name,
        category: c.category,
        description: c.description,
        memberCount: c._count.memberships,
        membershipType: c.membershipType,
      })),
      projects: projects.map((p) => ({
        id: p.id,
        title: p.title,
        category: p.category,
        description: p.description,
        authorName: p.student.user.fullName || 'Student',
        schoolName: p.student.school?.name ?? null,
      })),
    };
  }

  // ---- Safe Relationship-Scoped Messaging ----

  async listConversations(student: StudentContext) {
    const memberships = await this.prisma.conversationMember.findMany({
      where: { userId: student.userId },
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

    return {
      conversations: memberships.map((m) => ({
        id: m.conversation.id,
        type: m.conversation.type,
        title: m.conversation.title,
        memberCount: m.conversation.members.length,
        lastMessage: m.conversation.messages[0] ?? null,
      })),
    };
  }

  async createConversation(
    student: StudentContext,
    input: {
      type: ConversationType;
      title?: string;
      memberUserIds: string[];
      clubId?: string;
      teamId?: string;
    },
  ) {
    const uniqueTargets = Array.from(
      new Set(input.memberUserIds.filter((id) => id !== student.userId)),
    );

    // Child safety rule: students may only message approved peers/teachers in their OWN school.
    if (uniqueTargets.length > 0) {
      const blocks = await this.prisma.userBlock.findMany({
        where: {
          OR: [
            { blockerId: student.userId, blockedId: { in: uniqueTargets } },
            { blockedId: student.userId, blockerId: { in: uniqueTargets } },
          ],
        },
      });
      if (blocks.length > 0) {
        throw new ForbiddenException('Cannot create conversation with blocked user');
      }

      const [schoolStudents, schoolTeachers] = await Promise.all([
        this.prisma.studentProfile.findMany({
          where: {
            schoolId: student.school.id,
            status: StudentStatus.APPROVED,
            userId: { in: uniqueTargets },
          },
          select: { userId: true },
        }),
        this.prisma.teacherProfile.findMany({
          where: {
            schoolId: student.school.id,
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
          'Messaging is restricted to approved peers and teachers within your school',
        );
      }
    }

    const allMembers = [student.userId, ...uniqueTargets];
    return this.prisma.conversation.create({
      data: {
        schoolId: student.school.id,
        type: input.type,
        title: input.title?.trim() || null,
        clubId: input.clubId || null,
        teamId: input.teamId || null,
        createdBy: student.userId,
        members: { createMany: { data: allMembers.map((userId) => ({ userId })) } },
      },
      include: { members: { select: { userId: true } } },
    });
  }

  async getMessages(student: StudentContext, conversationId: string) {
    const member = await this.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId: student.userId } },
    });
    if (!member) {
      throw new ForbiddenException('You are not a member of this conversation');
    }

    const messages = await this.prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });

    await this.prisma.conversationMember.update({
      where: { id: member.id },
      data: { lastReadAt: new Date() },
    });

    return { messages };
  }

  async sendMessage(
    student: StudentContext,
    conversationId: string,
    content: string,
    attachmentFileId?: string,
  ) {
    const member = await this.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId: student.userId } },
    });
    if (!member) {
      throw new ForbiddenException('You are not a member of this conversation');
    }

    return this.prisma.message.create({
      data: {
        conversationId,
        senderId: student.userId,
        content: content.trim(),
        attachmentFileId: attachmentFileId || null,
      },
    });
  }

  async blockUser(student: StudentContext, targetUserId: string) {
    if (targetUserId === student.userId) return { blocked: false };
    await this.prisma.userBlock.upsert({
      where: { blockerId_blockedId: { blockerId: student.userId, blockedId: targetUserId } },
      update: {},
      create: { blockerId: student.userId, blockedId: targetUserId },
    });
    return { blocked: true };
  }
}
