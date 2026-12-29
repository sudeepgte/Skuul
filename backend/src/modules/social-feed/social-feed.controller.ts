import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ConversationType, PostModerationStatus, UserRole, VisibilityScope } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { encodeSharedMessage, resolveSharedContentForViewer } from './shared-content.util';

type RelationStatus =
  'SELF' | 'MUTUAL' | 'FOLLOWING' | 'FOLLOW_BACK' | 'INCOMING_REQUEST' | 'REQUESTED' | 'NONE';

interface AuthReq {
  user: {
    id: string;
    role: UserRole;
    schoolId?: string | null;
  };
}

@Controller('social')
export class SocialFeedController {
  constructor(private readonly prisma: PrismaService) {}

  private async getActiveRestrictions(studentId: string): Promise<string[]> {
    const now = new Date();
    const rows = await this.prisma.socialRestriction.findMany({
      where: {
        studentId,
        isActive: true,
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      },
      select: { restrictionType: true },
    });
    return rows.map((r) => r.restrictionType);
  }

  private async assertNotRestricted(studentId: string, actionType: string) {
    const restrictions = await this.getActiveRestrictions(studentId);
    if (restrictions.includes('SUSPEND_ALL') || restrictions.includes(actionType)) {
      throw new ForbiddenException(
        `Your account is currently restricted from ${actionType.toLowerCase().replace(/_/g, ' ')}.`,
      );
    }
  }

  private async getOrCreateSettings() {
    const existing = await this.prisma.socialSettings.findFirst();
    if (existing) return existing;
    return this.prisma.socialSettings.create({ data: {} });
  }

  private async checkRestrictedWords(text: string | undefined | null) {
    if (!text) return;
    const settings = await this.getOrCreateSettings();
    const lower = text.toLowerCase();
    for (const word of settings.restrictedWords) {
      if (word && lower.includes(word.toLowerCase())) {
        throw new BadRequestException(
          'Your content contains restricted language that violates community guidelines.',
        );
      }
    }
  }

  private isUuid(val: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
  }

  private async resolveUserSchoolId(userId: string, role: UserRole): Promise<string | null> {
    if (role === UserRole.USER) {
      const student = await this.prisma.studentProfile.findUnique({
        where: { userId },
        select: { schoolId: true },
      });
      return student?.schoolId ?? null;
    }
    if (role === UserRole.TEACHER) {
      const teacher = await this.prisma.teacherProfile.findUnique({
        where: { userId },
        select: { schoolId: true },
      });
      return teacher?.schoolId ?? null;
    }
    if (role === UserRole.SCHOOL_ADMIN) {
      const school = await this.prisma.school.findFirst({
        where: { adminId: userId },
        select: { id: true },
      });
      return school?.id ?? null;
    }
    return null;
  }

  private async validateOwnedMediaIds(userId: string, ids: string[]): Promise<string[]> {
    if (ids.length === 0) return [];
    const invalid = ids.filter((id) => !this.isUuid(id));
    if (invalid.length > 0) {
      throw new BadRequestException('One or more uploaded media IDs are invalid.');
    }
    const files = await this.prisma.storedFile.findMany({
      where: { id: { in: ids } },
      select: { id: true, uploadedById: true },
    });
    const fileMap = new Map(files.map((f) => [f.id, f]));
    for (const id of ids) {
      const found = fileMap.get(id);
      if (!found) {
        throw new BadRequestException(
          'Uploaded media file was not found. Please re-upload and try again.',
        );
      }
      if (found.uploadedById !== userId) {
        throw new ForbiddenException('You can only attach media files that you uploaded.');
      }
    }
    return ids;
  }

  private async buildMediaMetadataMap(fileIds: string[]) {
    const validIds = Array.from(new Set(fileIds.filter((id) => this.isUuid(id))));
    if (validIds.length === 0)
      return new Map<
        string,
        {
          id: string;
          mimeType: string;
          originalName: string;
          viewUrl: string;
          isVideo: boolean;
          isAudio: boolean;
          isImage: boolean;
        }
      >();
    const files = await this.prisma.storedFile.findMany({
      where: { id: { in: validIds } },
      select: { id: true, mimeType: true, originalName: true },
    });
    return new Map(
      files.map((f) => [
        f.id,
        {
          id: f.id,
          mimeType: f.mimeType,
          originalName: f.originalName,
          viewUrl: `/api/v1/files/${f.id}/view`,
          isVideo: f.mimeType.startsWith('video/'),
          isAudio: f.mimeType.startsWith('audio/'),
          isImage: f.mimeType.startsWith('image/'),
        },
      ]),
    );
  }

  private async notifyUser(params: {
    actorId: string;
    recipientId: string;
    type: string;
    title: string;
    message: string;
    entityType?: string;
    entityId?: string;
    actionUrl?: string;
  }) {
    if (!params.recipientId || params.recipientId === params.actorId) return;
    try {
      const actor = await this.prisma.user.findUnique({
        where: { id: params.actorId },
        select: { fullName: true },
      });
      const actorName = actor?.fullName ?? 'A student';
      await this.prisma.notification.create({
        data: {
          recipientId: params.recipientId,
          type: params.type,
          title: params.title,
          message: `${actorName} ${params.message}`,
          entityType: params.entityType ?? null,
          entityId: params.entityId ?? null,
          actionUrl: params.actionUrl ?? '/student/feed',
        },
      });
    } catch {
      // non-blocking notification creation
    }
  }

  private async getBlockedAndMutedIds(userId: string) {
    const [blocks, mutes] = await Promise.all([
      this.prisma.userBlock.findMany({
        where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
        select: { blockerId: true, blockedId: true },
      }),
      this.prisma.socialMute.findMany({
        where: { muterId: userId },
        select: { mutedId: true, mutePosts: true, muteStories: true },
      }),
    ]);
    const blockedIds = new Set<string>();
    for (const b of blocks) {
      if (b.blockerId !== userId) blockedIds.add(b.blockerId);
      if (b.blockedId !== userId) blockedIds.add(b.blockedId);
    }
    const mutedPostIds = new Set(mutes.filter((m) => m.mutePosts).map((m) => m.mutedId));
    const mutedStoryIds = new Set(mutes.filter((m) => m.muteStories).map((m) => m.mutedId));
    return { blockedIds, mutedPostIds, mutedStoryIds };
  }

  @Get('categories')
  async getCategories() {
    const items = await this.prisma.socialCategory.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return { success: true, data: items };
  }

  private async getRelationStatusMap(viewerId: string, targetIds: string[]) {
    const unique = Array.from(new Set(targetIds.filter((id) => id && id !== viewerId)));
    const map = new Map<
      string,
      {
        status: RelationStatus;
        incomingRequestId: string | null;
        outgoingRequestId: string | null;
        isFollowing: boolean;
        followsMe: boolean;
      }
    >();
    if (unique.length === 0) return map;

    const [iFollow, followMe, outgoingReqs, incomingReqs] = await Promise.all([
      this.prisma.socialFollow.findMany({
        where: { followerId: viewerId, followingId: { in: unique } },
        select: { followingId: true },
      }),
      this.prisma.socialFollow.findMany({
        where: { followerId: { in: unique }, followingId: viewerId },
        select: { followerId: true },
      }),
      this.prisma.socialFollowRequest.findMany({
        where: { requesterId: viewerId, targetId: { in: unique }, status: 'PENDING' },
        select: { id: true, targetId: true },
      }),
      this.prisma.socialFollowRequest.findMany({
        where: { requesterId: { in: unique }, targetId: viewerId, status: 'PENDING' },
        select: { id: true, requesterId: true },
      }),
    ]);

    const iFollowSet = new Set(iFollow.map((r) => r.followingId));
    const followMeSet = new Set(followMe.map((r) => r.followerId));
    const outMap = new Map(outgoingReqs.map((r) => [r.targetId, r.id]));
    const inMap = new Map(incomingReqs.map((r) => [r.requesterId, r.id]));

    for (const id of unique) {
      const isFollowing = iFollowSet.has(id);
      const followsMe = followMeSet.has(id);
      const incomingRequestId = inMap.get(id) ?? null;
      const outgoingRequestId = outMap.get(id) ?? null;
      let status: RelationStatus = 'NONE';
      if (isFollowing && followsMe) status = 'MUTUAL';
      else if (isFollowing) status = 'FOLLOWING';
      else if (incomingRequestId) status = 'INCOMING_REQUEST';
      else if (followsMe) status = 'FOLLOW_BACK';
      else if (outgoingRequestId) status = 'REQUESTED';
      map.set(id, { status, incomingRequestId, outgoingRequestId, isFollowing, followsMe });
    }
    return map;
  }

  private async getActiveStoryAuthorSet(authorIds: string[]): Promise<Set<string>> {
    const unique = Array.from(new Set(authorIds.filter(Boolean)));
    if (unique.length === 0) return new Set();
    const rows = await this.prisma.socialStory.findMany({
      where: {
        authorId: { in: unique },
        moderationStatus: PostModerationStatus.ACTIVE,
        deletedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { authorId: true },
      distinct: ['authorId'],
    });
    return new Set(rows.map((r) => r.authorId));
  }

  private async enrichUsersSummary(viewerId: string, userIds: string[]) {
    const unique = Array.from(new Set(userIds.filter((id) => this.isUuid(id))));
    if (unique.length === 0)
      return new Map<
        string,
        {
          id: string;
          fullName: string;
          username: string | null;
          avatarFileId: string | null;
          schoolId: string | null;
          schoolName: string | null;
          studentClass: string | null;
          isPrivate: boolean;
          hasActiveStory: boolean;
          relationStatus: RelationStatus;
          isFollowing: boolean;
          followsMe: boolean;
          incomingRequestId: string | null;
          outgoingRequestId: string | null;
        }
      >();

    const [users, relMap, storySet] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: unique } },
        select: {
          id: true,
          fullName: true,
          profilePictureFileId: true,
          studentProfile: {
            select: {
              username: true,
              studentClass: true,
              profileVisibility: true,
              schoolId: true,
              school: { select: { name: true } },
            },
          },
        },
      }),
      this.getRelationStatusMap(viewerId, unique),
      this.getActiveStoryAuthorSet(unique),
    ]);

    return new Map(
      users.map((u) => {
        const rel = relMap.get(u.id);
        return [
          u.id,
          {
            id: u.id,
            fullName: u.fullName ?? 'Student',
            username: u.studentProfile?.username ?? null,
            avatarFileId: u.profilePictureFileId ?? null,
            schoolId: u.studentProfile?.schoolId ?? null,
            schoolName: u.studentProfile?.school?.name ?? null,
            studentClass: u.studentProfile?.studentClass ?? null,
            isPrivate: u.studentProfile?.profileVisibility === VisibilityScope.PRIVATE,
            hasActiveStory: storySet.has(u.id),
            relationStatus: u.id === viewerId ? 'SELF' : (rel?.status ?? 'NONE'),
            isFollowing: Boolean(rel?.isFollowing),
            followsMe: Boolean(rel?.followsMe),
            incomingRequestId: rel?.incomingRequestId ?? null,
            outgoingRequestId: rel?.outgoingRequestId ?? null,
          },
        ];
      }),
    );
  }

  @Get('students/search')
  async searchStudents(@Req() req: AuthReq, @Query('q') q = '') {
    const userId = req.user.id;
    const query = q.trim();
    const { blockedIds } = await this.getBlockedAndMutedIds(userId);
    const excluded = [userId, ...Array.from(blockedIds)];
    const students = await this.prisma.user.findMany({
      where: {
        role: UserRole.USER,
        status: 'ACTIVE',
        id: { notIn: excluded },
        ...(query
          ? {
              OR: [
                { fullName: { contains: query, mode: 'insensitive' } },
                { studentProfile: { username: { contains: query, mode: 'insensitive' } } },
                { studentProfile: { school: { name: { contains: query, mode: 'insensitive' } } } },
              ],
            }
          : {}),
      },
      select: { id: true },
      take: 25,
    });
    const summaryMap = await this.enrichUsersSummary(
      userId,
      students.map((s) => s.id),
    );
    return {
      success: true,
      data: students.map((s) => summaryMap.get(s.id)).filter(Boolean),
    };
  }

  @Get('settings')
  async getSettings() {
    const settings = await this.getOrCreateSettings();
    return { success: true, data: settings };
  }

  @Get('posts')
  async getPosts(
    @Req() req: AuthReq,
    @Query('tab') tab = 'FOR_YOU',
    @Query('categoryId') categoryId?: string,
    @Query('search') search?: string,
    @Query('myTab') myTab?: string,
    @Query('page') pageStr = '1',
    @Query('limit') limitStr = '20',
  ) {
    const userId = req.user.id;
    const schoolId = await this.resolveUserSchoolId(userId, req.user.role);
    const page = Math.max(1, Number(pageStr) || 1);
    const limit = Math.min(50, Math.max(1, Number(limitStr) || 20));
    const { blockedIds, mutedPostIds } = await this.getBlockedAndMutedIds(userId);
    const excludedAuthors = Array.from(new Set([...blockedIds, ...mutedPostIds]));

    const followingRows = await this.prisma.socialFollow.findMany({
      where: { followerId: userId },
      select: { followingId: true },
    });
    const followingIds = followingRows.map((f) => f.followingId);

    const where: Record<string, unknown> = {};

    if (myTab) {
      where.authorId = userId;
      if (myTab === 'TAGGED') {
        delete where.authorId;
        where.taggedUserIds = { has: userId };
        where.isDraft = false;
        where.isArchived = false;
        where.deletedAt = null;
        where.moderationStatus = PostModerationStatus.ACTIVE;
      } else if (myTab === 'DRAFTS') {
        where.isDraft = true;
        where.deletedAt = null;
      } else if (myTab === 'PENDING_REVIEW') {
        where.moderationStatus = PostModerationStatus.PENDING_REVIEW;
        where.deletedAt = null;
      } else if (myTab === 'REJECTED') {
        where.moderationStatus = PostModerationStatus.REJECTED;
        where.deletedAt = null;
      } else if (myTab === 'ARCHIVED') {
        where.isArchived = true;
        where.deletedAt = null;
      } else if (myTab === 'DELETED') {
        where.deletedAt = { not: null };
      } else if (myTab === 'PHOTOS') {
        where.postType = { in: ['PHOTO', 'ARTWORK'] };
        where.isDraft = false;
        where.isArchived = false;
        where.deletedAt = null;
      } else if (myTab === 'VIDEOS') {
        where.postType = 'VIDEO';
        where.isDraft = false;
        where.isArchived = false;
        where.deletedAt = null;
      } else {
        where.isDraft = false;
        where.isArchived = false;
        where.deletedAt = null;
      }
    } else {
      where.moderationStatus = PostModerationStatus.ACTIVE;
      where.isDraft = false;
      where.isArchived = false;
      where.deletedAt = null;
      if (excludedAuthors.length > 0) {
        where.authorId = { notIn: excludedAuthors };
      }
      if (tab === 'FOLLOWING') {
        where.authorId = {
          in: followingIds.length > 0 ? followingIds : ['00000000-0000-0000-0000-000000000000'],
        };
      } else if (tab === 'SCHOOL' && schoolId) {
        where.schoolId = schoolId;
      }
    }

    if (categoryId) {
      where.categoryId = categoryId;
    }

    if (search?.trim()) {
      const q = search.trim();
      where.OR = [
        { content: { contains: q, mode: 'insensitive' } },
        { hashtags: { has: q.replace(/^#/, '').toLowerCase() } },
      ];
    }

    const [posts, total] = await Promise.all([
      this.prisma.socialPost.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          comments: {
            where: { isHidden: false },
            orderBy: [{ isPinned: 'desc' }, { createdAt: 'asc' }],
            take: 50,
            include: {
              likes: { select: { userId: true } },
            },
          },
          reactions: { select: { userId: true, reactionType: true } },
          saves: { where: { userId }, select: { id: true } },
        },
      }),
      this.prisma.socialPost.count({ where }),
    ]);

    const authorIds = Array.from(
      new Set([
        ...posts.map((p) => p.authorId),
        ...posts.flatMap((p) => p.comments.map((c) => c.authorId)),
      ]),
    );

    const allMediaIds = posts.flatMap((p) => p.mediaFileIds);
    const [users, schools, categories, mediaMap, relMap, storySet] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: authorIds } },
        select: {
          id: true,
          fullName: true,
          role: true,
          profilePictureFileId: true,
          studentProfile: {
            select: { username: true, studentClass: true, profileVisibility: true },
          },
        },
      }),
      this.prisma.school.findMany({
        where: { id: { in: posts.map((p) => p.schoolId).filter(Boolean) as string[] } },
        select: { id: true, name: true },
      }),
      this.prisma.socialCategory.findMany({ select: { id: true, name: true } }),
      this.buildMediaMetadataMap(allMediaIds),
      this.getRelationStatusMap(
        userId,
        posts.map((p) => p.authorId),
      ),
      this.getActiveStoryAuthorSet(posts.map((p) => p.authorId)),
    ]);

    const userMap = new Map(users.map((u) => [u.id, u]));
    const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
    const catMap = new Map(categories.map((c) => [c.id, c.name]));

    const items = posts.map((p) => {
      const author = userMap.get(p.authorId);
      const rel = relMap.get(p.authorId);
      const mediaFiles = p.mediaFileIds
        .map((id) => mediaMap.get(id))
        .filter((m): m is NonNullable<typeof m> => Boolean(m));
      return {
        id: p.id,
        authorId: p.authorId,
        authorName: author?.fullName ?? 'Student',
        authorUsername: author?.studentProfile?.username ?? null,
        authorAvatarFileId: author?.profilePictureFileId ?? null,
        authorRole: author?.role ?? 'USER',
        authorSchool: p.schoolId ? (schoolMap.get(p.schoolId) ?? null) : null,
        authorIsPrivate: author?.studentProfile?.profileVisibility === VisibilityScope.PRIVATE,
        authorHasActiveStory: storySet.has(p.authorId),
        authorRelationStatus: p.authorId === userId ? 'SELF' : (rel?.status ?? 'NONE'),
        authorIncomingRequestId: rel?.incomingRequestId ?? null,
        authorOutgoingRequestId: rel?.outgoingRequestId ?? null,
        isMine: p.authorId === userId,
        isFollowing: followingIds.includes(p.authorId),
        content: p.content,
        postType: p.postType,
        mediaFileIds: p.mediaFileIds,
        mediaFiles,
        categoryId: p.categoryId,
        categoryName: p.categoryId ? (catMap.get(p.categoryId) ?? null) : null,
        hashtags: p.hashtags,
        altText: p.altText,
        visibility: p.visibility,
        allowComments: p.allowComments,
        allowSharing: p.allowSharing,
        hideLikeCount: p.hideLikeCount,
        isArchived: p.isArchived,
        isDraft: p.isDraft,
        moderationStatus: p.moderationStatus,
        rejectionReason: p.rejectionReason,
        likesCount: p.reactions.length,
        commentsCount: p.comments.length,
        isLiked: p.reactions.some((r) => r.userId === userId),
        isSaved: p.saves.length > 0,
        createdAt: p.createdAt,
        comments: p.comments.map((c) => {
          const cAuthor = userMap.get(c.authorId);
          return {
            id: c.id,
            authorId: c.authorId,
            authorName: cAuthor?.fullName ?? 'Student',
            authorUsername: cAuthor?.studentProfile?.username ?? null,
            parentId: c.parentId,
            content: c.content,
            isPinned: c.isPinned,
            isMine: c.authorId === userId,
            likesCount: c.likes.length,
            isLiked: c.likes.some((l) => l.userId === userId),
            editedAt: c.editedAt,
            createdAt: c.createdAt,
          };
        }),
      };
    });

    return {
      success: true,
      data: { items, total, page, limit },
    };
  }

  @Post('posts')
  async createPost(@Req() req: AuthReq, @Body() body: Record<string, unknown>) {
    const userId = req.user.id;
    await this.assertNotRestricted(userId, 'DISABLE_POST_CREATION');

    const content = typeof body.content === 'string' ? body.content.trim() : '';
    const postType = typeof body.postType === 'string' ? body.postType.toUpperCase() : 'TEXT';
    const rawMediaIds = Array.isArray(body.mediaFileIds)
      ? body.mediaFileIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];
    const isDraft = Boolean(body.isDraft);
    const requiresMedia = ['PHOTO', 'VIDEO', 'ARTWORK', 'AUDIO'].includes(postType);

    if (postType === 'TEXT' && !content && !isDraft) {
      throw new BadRequestException('Caption/content is required for text posts.');
    }
    if (requiresMedia && !isDraft && rawMediaIds.length === 0) {
      throw new BadRequestException(
        `Please upload at least one media file for a ${postType.toLowerCase()} post.`,
      );
    }

    await this.checkRestrictedWords(content);

    const settings = await this.getOrCreateSettings();
    const mediaFileIds = await this.validateOwnedMediaIds(
      userId,
      rawMediaIds.slice(0, settings.maxMediaPerPost),
    );
    const schoolId = await this.resolveUserSchoolId(userId, req.user.role);

    const moderationStatus = isDraft
      ? PostModerationStatus.DRAFT
      : settings.requirePostApproval
        ? PostModerationStatus.PENDING_REVIEW
        : PostModerationStatus.ACTIVE;

    const hashtags = Array.isArray(body.hashtags)
      ? body.hashtags
          .filter((h): h is string => typeof h === 'string')
          .map((h) => h.replace(/^#/, '').trim().toLowerCase())
          .filter(Boolean)
          .slice(0, settings.hashtagLimit)
      : [];

    const created = await this.prisma.socialPost.create({
      data: {
        schoolId,
        authorId: userId,
        content,
        postType,
        mediaFileIds,
        categoryId: typeof body.categoryId === 'string' && body.categoryId ? body.categoryId : null,
        hashtags,
        taggedUserIds: Array.isArray(body.taggedUserIds)
          ? body.taggedUserIds.filter((x): x is string => typeof x === 'string')
          : [],
        relatedProjectId:
          typeof body.relatedProjectId === 'string' && body.relatedProjectId
            ? body.relatedProjectId
            : null,
        altText: typeof body.altText === 'string' ? body.altText : null,
        allowComments: body.allowComments !== false,
        allowSharing: body.allowSharing !== false,
        hideLikeCount: Boolean(body.hideLikeCount),
        isDraft,
        visibility: body.visibility === 'PUBLIC' ? VisibilityScope.PUBLIC : VisibilityScope.SCHOOL,
        moderationStatus,
      },
    });

    return { success: true, data: created };
  }

  @Patch('posts/:id')
  async updatePost(
    @Req() req: AuthReq,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    const post = await this.prisma.socialPost.findUnique({ where: { id } });
    if (!post) throw new NotFoundException('Post not found');
    if (post.authorId !== req.user.id) {
      throw new ForbiddenException('You can only edit your own posts.');
    }

    if (typeof body.content === 'string') {
      await this.checkRestrictedWords(body.content);
    }

    const updated = await this.prisma.socialPost.update({
      where: { id },
      data: {
        ...(typeof body.content === 'string' ? { content: body.content.trim() } : {}),
        ...(typeof body.categoryId === 'string' ? { categoryId: body.categoryId || null } : {}),
        ...(typeof body.allowComments === 'boolean' ? { allowComments: body.allowComments } : {}),
        ...(typeof body.hideLikeCount === 'boolean' ? { hideLikeCount: body.hideLikeCount } : {}),
        ...(typeof body.isArchived === 'boolean' ? { isArchived: body.isArchived } : {}),
        ...(body.restore === true ? { deletedAt: null, isArchived: false } : {}),
      },
    });
    return { success: true, data: updated };
  }

  @Delete('posts/:id')
  async deletePost(@Req() req: AuthReq, @Param('id') id: string) {
    const post = await this.prisma.socialPost.findUnique({ where: { id } });
    if (!post) throw new NotFoundException('Post not found');
    if (post.authorId !== req.user.id && req.user.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('You can only delete your own posts.');
    }

    await this.prisma.socialPost.update({
      where: { id },
      data: { deletedAt: new Date(), moderationStatus: PostModerationStatus.DELETED },
    });
    return { success: true };
  }

  @Post('posts/:id/like')
  async togglePostLike(@Req() req: AuthReq, @Param('id') postId: string) {
    const userId = req.user.id;
    const existing = await this.prisma.socialReaction.findUnique({
      where: { postId_userId: { postId, userId } },
    });
    if (existing) {
      await this.prisma.socialReaction.delete({ where: { id: existing.id } });
      return { success: true, data: { liked: false } };
    }
    await this.prisma.socialReaction.create({
      data: { postId, userId, reactionType: 'LIKE' },
    });
    const post = await this.prisma.socialPost.findUnique({
      where: { id: postId },
      select: { authorId: true },
    });
    if (post) {
      await this.notifyUser({
        actorId: userId,
        recipientId: post.authorId,
        type: 'POST_LIKE',
        title: 'New Like on Your Post',
        message: 'liked your post.',
        entityType: 'POST',
        entityId: postId,
        actionUrl: '/student/feed',
      });
    }
    return { success: true, data: { liked: true } };
  }

  @Post('posts/:id/comments')
  async addComment(
    @Req() req: AuthReq,
    @Param('id') postId: string,
    @Body() body: { content?: string; parentId?: string },
  ) {
    const userId = req.user.id;
    await this.assertNotRestricted(userId, body.parentId ? 'DISABLE_REPLIES' : 'DISABLE_COMMENTS');

    const post = await this.prisma.socialPost.findUnique({ where: { id: postId } });
    if (!post) throw new NotFoundException('Post not found');
    if (!post.allowComments) {
      throw new ForbiddenException('Comments are disabled on this post.');
    }

    const content = body.content?.trim() ?? '';
    if (!content) throw new BadRequestException('Comment cannot be empty.');
    await this.checkRestrictedWords(content);

    const comment = await this.prisma.socialComment.create({
      data: {
        postId,
        authorId: userId,
        parentId: body.parentId ?? null,
        content,
      },
    });
    await this.notifyUser({
      actorId: userId,
      recipientId: post.authorId,
      type: body.parentId ? 'COMMENT_REPLY' : 'POST_COMMENT',
      title: body.parentId ? 'New Reply on Your Post' : 'New Comment on Your Post',
      message: body.parentId
        ? `replied: "${content.slice(0, 60)}"`
        : `commented: "${content.slice(0, 60)}"`,
      entityType: 'POST',
      entityId: postId,
      actionUrl: '/student/feed',
    });
    return { success: true, data: comment };
  }

  @Patch('comments/:id')
  async updateComment(
    @Req() req: AuthReq,
    @Param('id') id: string,
    @Body() body: { content?: string; isPinned?: boolean; isHidden?: boolean },
  ) {
    const comment = await this.prisma.socialComment.findUnique({
      where: { id },
      include: { post: { select: { authorId: true } } },
    });
    if (!comment) throw new NotFoundException('Comment not found');

    const isCommentAuthor = comment.authorId === req.user.id;
    const isPostAuthor = comment.post.authorId === req.user.id;

    if (typeof body.content === 'string') {
      if (!isCommentAuthor) throw new ForbiddenException('You can only edit your own comments.');
      await this.checkRestrictedWords(body.content);
    }
    if (typeof body.isPinned === 'boolean' || typeof body.isHidden === 'boolean') {
      if (!isPostAuthor)
        throw new ForbiddenException('Only the post creator can pin or hide comments.');
    }

    const updated = await this.prisma.socialComment.update({
      where: { id },
      data: {
        ...(typeof body.content === 'string'
          ? { content: body.content.trim(), editedAt: new Date() }
          : {}),
        ...(typeof body.isPinned === 'boolean' ? { isPinned: body.isPinned } : {}),
        ...(typeof body.isHidden === 'boolean' ? { isHidden: body.isHidden } : {}),
      },
    });
    return { success: true, data: updated };
  }

  @Delete('comments/:id')
  async deleteComment(@Req() req: AuthReq, @Param('id') id: string) {
    const comment = await this.prisma.socialComment.findUnique({
      where: { id },
      include: { post: { select: { authorId: true } } },
    });
    if (!comment) throw new NotFoundException('Comment not found');
    if (
      comment.authorId !== req.user.id &&
      comment.post.authorId !== req.user.id &&
      req.user.role !== UserRole.SUPER_ADMIN
    ) {
      throw new ForbiddenException('Not permitted to delete this comment.');
    }
    await this.prisma.socialComment.delete({ where: { id } });
    return { success: true };
  }

  @Post('comments/:id/like')
  async toggleCommentLike(@Req() req: AuthReq, @Param('id') commentId: string) {
    const userId = req.user.id;
    const existing = await this.prisma.socialCommentLike.findUnique({
      where: { commentId_userId: { commentId, userId } },
    });
    if (existing) {
      await this.prisma.socialCommentLike.delete({ where: { id: existing.id } });
      return { success: true, data: { liked: false } };
    }
    await this.prisma.socialCommentLike.create({ data: { commentId, userId } });
    return { success: true, data: { liked: true } };
  }

  // ---- Reels ----
  @Get('reels')
  async getReels(@Req() req: AuthReq) {
    const userId = req.user.id;
    const { blockedIds, mutedPostIds } = await this.getBlockedAndMutedIds(userId);
    const excluded = Array.from(new Set([...blockedIds, ...mutedPostIds]));
    const [reels, followingRows] = await Promise.all([
      this.prisma.socialReel.findMany({
        where: {
          moderationStatus: PostModerationStatus.ACTIVE,
          isArchived: false,
          deletedAt: null,
          ...(excluded.length > 0 ? { authorId: { notIn: excluded } } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: {
          likes: { select: { userId: true } },
          saves: { where: { userId }, select: { id: true } },
          comments: { orderBy: { createdAt: 'asc' }, take: 50 },
        },
      }),
      this.prisma.socialFollow.findMany({
        where: { followerId: userId },
        select: { followingId: true },
      }),
    ]);
    const followingSet = new Set(followingRows.map((f) => f.followingId));
    const authorIds = Array.from(
      new Set([
        ...reels.map((r) => r.authorId),
        ...reels.flatMap((r) => r.comments.map((c) => c.authorId)),
      ]),
    );
    const fileIds = reels.flatMap(
      (r) => [r.videoFileId, r.coverFileId].filter(Boolean) as string[],
    );
    const [users, mediaMap, relMap, storySet] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: authorIds } },
        select: {
          id: true,
          fullName: true,
          profilePictureFileId: true,
          studentProfile: { select: { username: true, profileVisibility: true } },
        },
      }),
      this.buildMediaMetadataMap(fileIds),
      this.getRelationStatusMap(
        userId,
        reels.map((r) => r.authorId),
      ),
      this.getActiveStoryAuthorSet(reels.map((r) => r.authorId)),
    ]);
    const userMap = new Map(users.map((u) => [u.id, u]));
    return {
      success: true,
      data: reels.map((r) => {
        const author = userMap.get(r.authorId);
        const rel = relMap.get(r.authorId);
        const videoMeta = mediaMap.get(r.videoFileId) ?? null;
        const coverMeta = r.coverFileId ? (mediaMap.get(r.coverFileId) ?? null) : null;
        return {
          ...r,
          authorName: author?.fullName ?? 'Student',
          authorUsername: author?.studentProfile?.username ?? null,
          authorAvatarFileId: author?.profilePictureFileId ?? null,
          authorIsPrivate: author?.studentProfile?.profileVisibility === VisibilityScope.PRIVATE,
          authorHasActiveStory: storySet.has(r.authorId),
          authorRelationStatus: r.authorId === userId ? 'SELF' : (rel?.status ?? 'NONE'),
          authorIncomingRequestId: rel?.incomingRequestId ?? null,
          authorOutgoingRequestId: rel?.outgoingRequestId ?? null,
          isMine: r.authorId === userId,
          isFollowing: followingSet.has(r.authorId),
          likesCount: r.likes.length,
          commentsCount: r.comments.length,
          isLiked: r.likes.some((l) => l.userId === userId),
          isSaved: r.saves.length > 0,
          videoViewUrl: videoMeta?.viewUrl ?? null,
          coverViewUrl: coverMeta?.viewUrl ?? null,
          comments: r.comments.map((c) => {
            const cAuthor = userMap.get(c.authorId);
            return {
              id: c.id,
              authorId: c.authorId,
              authorName: cAuthor?.fullName ?? 'Student',
              authorUsername: cAuthor?.studentProfile?.username ?? null,
              parentId: c.parentId,
              content: c.content,
              isMine: c.authorId === userId,
              createdAt: c.createdAt,
            };
          }),
        };
      }),
    };
  }

  @Post('reels/:id/like')
  async toggleReelLike(@Req() req: AuthReq, @Param('id') reelId: string) {
    const userId = req.user.id;
    const existing = await this.prisma.socialReelLike.findUnique({
      where: { reelId_userId: { reelId, userId } },
    });
    if (existing) {
      await this.prisma.socialReelLike.delete({ where: { id: existing.id } });
      return { success: true, data: { liked: false } };
    }
    await this.prisma.socialReelLike.create({ data: { reelId, userId } });
    const reel = await this.prisma.socialReel.findUnique({
      where: { id: reelId },
      select: { authorId: true },
    });
    if (reel) {
      await this.notifyUser({
        actorId: userId,
        recipientId: reel.authorId,
        type: 'REEL_LIKE',
        title: 'New Like on Your Reel',
        message: 'liked your reel.',
        entityType: 'REEL',
        entityId: reelId,
        actionUrl: '/student/feed/reels',
      });
    }
    return { success: true, data: { liked: true } };
  }

  @Post('reels/:id/save')
  async toggleReelSave(@Req() req: AuthReq, @Param('id') reelId: string) {
    const userId = req.user.id;
    const existing = await this.prisma.socialReelSave.findUnique({
      where: { reelId_userId: { reelId, userId } },
    });
    if (existing) {
      await this.prisma.socialReelSave.delete({ where: { id: existing.id } });
      return { success: true, data: { saved: false } };
    }
    await this.prisma.socialReelSave.create({ data: { reelId, userId } });
    return { success: true, data: { saved: true } };
  }

  @Post('reels/:id/comments')
  async addReelComment(
    @Req() req: AuthReq,
    @Param('id') reelId: string,
    @Body() body: { content?: string; parentId?: string },
  ) {
    await this.assertNotRestricted(
      req.user.id,
      body.parentId ? 'DISABLE_REPLIES' : 'DISABLE_COMMENTS',
    );
    const content = body.content?.trim() ?? '';
    if (!content) throw new BadRequestException('Comment cannot be empty.');
    await this.checkRestrictedWords(content);
    const created = await this.prisma.socialReelComment.create({
      data: {
        reelId,
        authorId: req.user.id,
        parentId: body.parentId ?? null,
        content,
      },
    });
    const reel = await this.prisma.socialReel.findUnique({
      where: { id: reelId },
      select: { authorId: true },
    });
    if (reel) {
      await this.notifyUser({
        actorId: req.user.id,
        recipientId: reel.authorId,
        type: body.parentId ? 'COMMENT_REPLY' : 'REEL_COMMENT',
        title: body.parentId ? 'New Reply on Your Reel' : 'New Comment on Your Reel',
        message: `commented on your reel: "${content.slice(0, 60)}"`,
        entityType: 'REEL',
        entityId: reelId,
        actionUrl: '/student/feed/reels',
      });
    }
    return { success: true, data: created };
  }

  @Delete('reels/comments/:id')
  async deleteReelComment(@Req() req: AuthReq, @Param('id') id: string) {
    const comment = await this.prisma.socialReelComment.findUnique({
      where: { id },
      include: { reel: { select: { authorId: true } } },
    });
    if (!comment) throw new NotFoundException('Comment not found.');
    if (
      comment.authorId !== req.user.id &&
      comment.reel.authorId !== req.user.id &&
      req.user.role !== UserRole.SUPER_ADMIN
    ) {
      throw new ForbiddenException('Not permitted to delete this comment.');
    }
    await this.prisma.socialReelComment.delete({ where: { id } });
    return { success: true };
  }

  @Patch('reels/:id')
  async updateReel(
    @Req() req: AuthReq,
    @Param('id') id: string,
    @Body() body: { caption?: string; allowComments?: boolean },
  ) {
    const reel = await this.prisma.socialReel.findUnique({ where: { id } });
    if (!reel) throw new NotFoundException('Reel not found.');
    if (reel.authorId !== req.user.id) {
      throw new ForbiddenException('You can only edit your own reel.');
    }
    if (typeof body.caption === 'string') {
      await this.checkRestrictedWords(body.caption);
    }
    const updated = await this.prisma.socialReel.update({
      where: { id },
      data: {
        ...(typeof body.caption === 'string' ? { caption: body.caption.trim() } : {}),
        ...(typeof body.allowComments === 'boolean' ? { allowComments: body.allowComments } : {}),
      },
    });
    return { success: true, data: updated };
  }

  @Patch('reels/comments/:id')
  async updateReelComment(
    @Req() req: AuthReq,
    @Param('id') id: string,
    @Body() body: { content?: string },
  ) {
    const comment = await this.prisma.socialReelComment.findUnique({ where: { id } });
    if (!comment) throw new NotFoundException('Comment not found.');
    if (comment.authorId !== req.user.id) {
      throw new ForbiddenException('You can only edit your own comment.');
    }
    const content = body.content?.trim() ?? '';
    if (!content) throw new BadRequestException('Comment cannot be empty.');
    await this.checkRestrictedWords(content);
    const updated = await this.prisma.socialReelComment.update({
      where: { id },
      data: { content },
    });
    return { success: true, data: updated };
  }

  @Delete('reels/:id')
  async deleteReel(@Req() req: AuthReq, @Param('id') id: string) {
    const reel = await this.prisma.socialReel.findUnique({ where: { id } });
    if (!reel) throw new NotFoundException('Reel not found.');
    if (reel.authorId !== req.user.id && req.user.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('You can only delete your own reel.');
    }
    await this.prisma.socialReel.update({
      where: { id },
      data: { deletedAt: new Date(), moderationStatus: PostModerationStatus.DELETED },
    });
    return { success: true };
  }

  @Post('reels')
  async createReel(@Req() req: AuthReq, @Body() body: Record<string, unknown>) {
    await this.assertNotRestricted(req.user.id, 'DISABLE_REEL_CREATION');
    const videoFileId = typeof body.videoFileId === 'string' ? body.videoFileId.trim() : '';
    if (!videoFileId) throw new BadRequestException('Please upload a reel video file.');
    await this.validateOwnedMediaIds(req.user.id, [videoFileId]);
    const coverFileId =
      typeof body.coverFileId === 'string' && body.coverFileId.trim()
        ? body.coverFileId.trim()
        : null;
    if (coverFileId) {
      await this.validateOwnedMediaIds(req.user.id, [coverFileId]);
    }
    await this.checkRestrictedWords(typeof body.caption === 'string' ? body.caption : null);
    const schoolId = await this.resolveUserSchoolId(req.user.id, req.user.role);

    const reel = await this.prisma.socialReel.create({
      data: {
        schoolId,
        authorId: req.user.id,
        videoFileId,
        coverFileId,
        caption: typeof body.caption === 'string' ? body.caption.trim() : null,
        categoryId: typeof body.categoryId === 'string' && body.categoryId ? body.categoryId : null,
        audioTitle: typeof body.audioTitle === 'string' ? body.audioTitle : null,
        durationSeconds: Number(body.durationSeconds) || 15,
        showInMainFeed: body.showInMainFeed !== false,
      },
    });
    return { success: true, data: reel };
  }

  // ---- Stories ----
  @Get('stories')
  async getStories(@Req() req: AuthReq) {
    const userId = req.user.id;
    const now = new Date();
    const { blockedIds, mutedStoryIds } = await this.getBlockedAndMutedIds(userId);
    const excluded = Array.from(new Set([...blockedIds, ...mutedStoryIds]));

    const stories = await this.prisma.socialStory.findMany({
      where: {
        moderationStatus: PostModerationStatus.ACTIVE,
        deletedAt: null,
        expiresAt: { gt: now },
        ...(excluded.length > 0 ? { authorId: { notIn: excluded } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        views: { select: { viewerId: true } },
        reactions: { select: { userId: true, emoji: true } },
        comments: { orderBy: { createdAt: 'asc' }, take: 50 },
      },
    });
    const authorIds = Array.from(
      new Set([
        ...stories.map((s) => s.authorId),
        ...stories.flatMap((s) => s.comments.map((c) => c.authorId)),
      ]),
    );
    const fileIds = stories.map((s) => s.mediaFileId).filter(Boolean) as string[];
    const [users, mediaMap] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: authorIds } },
        select: {
          id: true,
          fullName: true,
          profilePictureFileId: true,
          studentProfile: { select: { username: true } },
        },
      }),
      this.buildMediaMetadataMap(fileIds),
    ]);
    const userMap = new Map(users.map((u) => [u.id, u]));
    return {
      success: true,
      data: stories.map((s) => {
        const author = userMap.get(s.authorId);
        const mediaMeta = s.mediaFileId ? (mediaMap.get(s.mediaFileId) ?? null) : null;
        const visibleComments = s.comments.filter(
          (c) => !c.isPrivate || s.authorId === userId || c.authorId === userId,
        );
        return {
          ...s,
          authorName: author?.fullName ?? 'Student',
          authorUsername: author?.studentProfile?.username ?? null,
          authorAvatarFileId: author?.profilePictureFileId ?? null,
          isMine: s.authorId === userId,
          viewsCount: s.views.length,
          views: s.views.filter((v) => v.viewerId === userId),
          mediaViewUrl: mediaMeta?.viewUrl ?? null,
          mediaMimeType: mediaMeta?.mimeType ?? null,
          comments: visibleComments.map((c) => {
            const cAuthor = userMap.get(c.authorId);
            return {
              id: c.id,
              authorId: c.authorId,
              authorName: cAuthor?.fullName ?? 'Student',
              parentId: c.parentId,
              content: c.content,
              isPrivate: c.isPrivate,
              isMine: c.authorId === userId,
              createdAt: c.createdAt,
            };
          }),
        };
      }),
    };
  }

  @Post('stories')
  async createStory(@Req() req: AuthReq, @Body() body: Record<string, unknown>) {
    await this.assertNotRestricted(req.user.id, 'DISABLE_STORY_CREATION');
    const storyType = typeof body.storyType === 'string' ? body.storyType.toUpperCase() : 'TEXT';
    const mediaFileId =
      typeof body.mediaFileId === 'string' && body.mediaFileId.trim()
        ? body.mediaFileId.trim()
        : null;
    if ((storyType === 'PHOTO' || storyType === 'VIDEO') && !mediaFileId) {
      throw new BadRequestException(
        `Please upload a ${storyType.toLowerCase()} file for your story.`,
      );
    }
    if (mediaFileId) {
      await this.validateOwnedMediaIds(req.user.id, [mediaFileId]);
    }
    await this.checkRestrictedWords(typeof body.textContent === 'string' ? body.textContent : null);
    const schoolId = await this.resolveUserSchoolId(req.user.id, req.user.role);

    const settings = await this.getOrCreateSettings();
    const expiresAt = new Date(Date.now() + settings.storyDurationHours * 60 * 60 * 1000);

    const story = await this.prisma.socialStory.create({
      data: {
        schoolId,
        authorId: req.user.id,
        storyType,
        mediaFileId,
        textContent: typeof body.textContent === 'string' ? body.textContent : null,
        textColor: typeof body.textColor === 'string' ? body.textColor : '#FFFFFF',
        backgroundStyle:
          typeof body.backgroundStyle === 'string'
            ? body.backgroundStyle
            : 'linear-gradient(135deg, #0D353C, #DA7B93)',
        expiresAt,
      },
    });
    return { success: true, data: story };
  }

  @Get('suggested-students')
  async getSuggestedStudents(@Req() req: AuthReq) {
    const userId = req.user.id;
    const { blockedIds } = await this.getBlockedAndMutedIds(userId);
    const excluded = [userId, ...Array.from(blockedIds)];

    const students = await this.prisma.user.findMany({
      where: {
        role: UserRole.USER,
        status: 'ACTIVE',
        id: { notIn: excluded },
      },
      select: { id: true },
      take: 8,
    });
    const summaryMap = await this.enrichUsersSummary(
      userId,
      students.map((s) => s.id),
    );
    return {
      success: true,
      data: students.map((s) => summaryMap.get(s.id)).filter(Boolean),
    };
  }

  @Post('stories/:id/view')
  async viewStory(@Req() req: AuthReq, @Param('id') storyId: string) {
    const story = await this.prisma.socialStory.findUnique({ where: { id: storyId } });
    if (!story || story.deletedAt) throw new NotFoundException('Story not found.');
    await this.prisma.socialStoryView.upsert({
      where: { storyId_viewerId: { storyId, viewerId: req.user.id } },
      update: { viewedAt: new Date() },
      create: { storyId, viewerId: req.user.id },
    });
    return { success: true };
  }

  @Post('stories/:id/react')
  async reactToStory(
    @Req() req: AuthReq,
    @Param('id') storyId: string,
    @Body() body: { emoji?: string },
  ) {
    const story = await this.prisma.socialStory.findUnique({ where: { id: storyId } });
    if (!story || story.deletedAt) throw new NotFoundException('Story not found.');
    const emoji = (body.emoji ?? '').trim().slice(0, 16);
    if (!emoji) throw new BadRequestException('Reaction emoji is required.');
    const existing = await this.prisma.socialStoryReaction.findUnique({
      where: { storyId_userId: { storyId, userId: req.user.id } },
    });
    if (existing && existing.emoji === emoji) {
      await this.prisma.socialStoryReaction.delete({ where: { id: existing.id } });
      return { success: true, data: { emoji: null } };
    }
    await this.prisma.socialStoryReaction.upsert({
      where: { storyId_userId: { storyId, userId: req.user.id } },
      update: { emoji },
      create: { storyId, userId: req.user.id, emoji },
    });
    return { success: true, data: { emoji } };
  }

  @Post('stories/:id/comments')
  async addStoryComment(
    @Req() req: AuthReq,
    @Param('id') storyId: string,
    @Body() body: { content?: string; parentId?: string; isPrivate?: boolean },
  ) {
    await this.assertNotRestricted(
      req.user.id,
      body.parentId ? 'DISABLE_REPLIES' : 'DISABLE_COMMENTS',
    );
    const story = await this.prisma.socialStory.findUnique({ where: { id: storyId } });
    if (!story || story.deletedAt) throw new NotFoundException('Story not found.');
    const content = body.content?.trim() ?? '';
    if (!content) throw new BadRequestException('Message cannot be empty.');
    await this.checkRestrictedWords(content);
    const created = await this.prisma.socialStoryComment.create({
      data: {
        storyId,
        authorId: req.user.id,
        parentId: body.parentId ?? null,
        content,
        isPrivate: Boolean(body.isPrivate),
      },
    });
    return { success: true, data: created };
  }

  @Delete('stories/comments/:id')
  async deleteStoryComment(@Req() req: AuthReq, @Param('id') id: string) {
    const comment = await this.prisma.socialStoryComment.findUnique({
      where: { id },
      include: { story: { select: { authorId: true } } },
    });
    if (!comment) throw new NotFoundException('Comment not found.');
    if (
      comment.authorId !== req.user.id &&
      comment.story.authorId !== req.user.id &&
      req.user.role !== UserRole.SUPER_ADMIN
    ) {
      throw new ForbiddenException('Not permitted to delete this comment.');
    }
    await this.prisma.socialStoryComment.delete({ where: { id } });
    return { success: true };
  }

  @Delete('stories/:id')
  async deleteStory(@Req() req: AuthReq, @Param('id') storyId: string) {
    const story = await this.prisma.socialStory.findUnique({ where: { id: storyId } });
    if (!story) throw new NotFoundException('Story not found.');
    if (story.authorId !== req.user.id && req.user.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('You can only delete your own story.');
    }
    await this.prisma.socialStory.update({
      where: { id: storyId },
      data: { deletedAt: new Date(), moderationStatus: PostModerationStatus.DELETED },
    });
    return { success: true };
  }

  @Get('highlights')
  async getHighlights(@Req() req: AuthReq) {
    const items = await this.prisma.socialHighlight.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data: items };
  }

  @Post('highlights')
  async createHighlight(
    @Req() req: AuthReq,
    @Body() body: { title?: string; storyIds?: string[] },
  ) {
    const title = body.title?.trim();
    if (!title) throw new BadRequestException('Highlight title is required.');
    const item = await this.prisma.socialHighlight.create({
      data: {
        userId: req.user.id,
        title,
        storyIds: Array.isArray(body.storyIds) ? body.storyIds : [],
      },
    });
    return { success: true, data: item };
  }

  @Delete('highlights/:id')
  async deleteHighlight(@Req() req: AuthReq, @Param('id') id: string) {
    const existing = await this.prisma.socialHighlight.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Highlight not found.');
    if (existing.userId !== req.user.id) throw new ForbiddenException('Not permitted.');
    await this.prisma.socialHighlight.delete({ where: { id } });
    return { success: true };
  }

  @Get('profile')
  async getMyProfile(@Req() req: AuthReq) {
    const userId = req.user.id;
    const [
      user,
      postsCount,
      reelsCount,
      activeStoriesCount,
      taggedCount,
      followersCount,
      followingCount,
      pendingRequestsCount,
      unreadNotificationsCount,
      highlights,
    ] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          fullName: true,
          profilePictureFileId: true,
          studentProfile: {
            select: {
              username: true,
              bio: true,
              studentClass: true,
              schoolId: true,
              profileVisibility: true,
            },
          },
        },
      }),
      this.prisma.socialPost.count({
        where: { authorId: userId, isDraft: false, isArchived: false, deletedAt: null },
      }),
      this.prisma.socialReel.count({
        where: { authorId: userId, isArchived: false, deletedAt: null },
      }),
      this.prisma.socialStory.count({
        where: {
          authorId: userId,
          moderationStatus: PostModerationStatus.ACTIVE,
          deletedAt: null,
          expiresAt: { gt: new Date() },
        },
      }),
      this.prisma.socialPost.count({
        where: {
          taggedUserIds: { has: userId },
          moderationStatus: PostModerationStatus.ACTIVE,
          isDraft: false,
          isArchived: false,
          deletedAt: null,
        },
      }),
      this.prisma.socialFollow.count({ where: { followingId: userId } }),
      this.prisma.socialFollow.count({ where: { followerId: userId } }),
      this.prisma.socialFollowRequest.count({ where: { targetId: userId, status: 'PENDING' } }),
      this.prisma.notification.count({ where: { recipientId: userId, isRead: false } }),
      this.prisma.socialHighlight.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const school = user?.studentProfile?.schoolId
      ? await this.prisma.school.findUnique({
          where: { id: user.studentProfile.schoolId },
          select: { name: true },
        })
      : null;
    return {
      success: true,
      data: {
        id: userId,
        fullName: user?.fullName ?? 'Student',
        username: user?.studentProfile?.username ?? null,
        bio: user?.studentProfile?.bio ?? null,
        avatarFileId: user?.profilePictureFileId ?? null,
        studentClass: user?.studentProfile?.studentClass ?? null,
        schoolName: school?.name ?? 'Verified School',
        profileVisibility: user?.studentProfile?.profileVisibility ?? VisibilityScope.SCHOOL,
        isPrivate: user?.studentProfile?.profileVisibility === VisibilityScope.PRIVATE,
        postsCount,
        reelsCount,
        activeStoriesCount,
        taggedCount,
        followersCount,
        followingCount,
        pendingRequestsCount,
        unreadNotificationsCount,
        highlights,
      },
    };
  }

  @Patch('profile')
  async updateMyProfile(
    @Req() req: AuthReq,
    @Body() body: { fullName?: string; username?: string; bio?: string; isPrivate?: boolean },
  ) {
    const userId = req.user.id;
    if (typeof body.fullName === 'string' && body.fullName.trim()) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { fullName: body.fullName.trim() },
      });
    }
    if (
      typeof body.username === 'string' ||
      typeof body.bio === 'string' ||
      typeof body.isPrivate === 'boolean'
    ) {
      await this.prisma.studentProfile.updateMany({
        where: { userId },
        data: {
          ...(typeof body.username === 'string' ? { username: body.username.trim() || null } : {}),
          ...(typeof body.bio === 'string' ? { bio: body.bio.trim() || null } : {}),
          ...(typeof body.isPrivate === 'boolean'
            ? {
                profileVisibility: body.isPrivate
                  ? VisibilityScope.PRIVATE
                  : VisibilityScope.SCHOOL,
              }
            : {}),
        },
      });
    }
    return this.getMyProfile(req);
  }

  @Get('profile/:targetId')
  async getStudentProfile(@Req() req: AuthReq, @Param('targetId') targetId: string) {
    const userId = req.user.id;
    if (!this.isUuid(targetId)) {
      throw new BadRequestException('Invalid student ID.');
    }
    const isSelf = targetId === userId;
    if (!isSelf) {
      const blocked = await this.prisma.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: userId, blockedId: targetId },
            { blockerId: targetId, blockedId: userId },
          ],
        },
      });
      if (blocked) throw new ForbiddenException('This profile is unavailable.');
    }

    const viewerSchoolId = await this.resolveUserSchoolId(userId, req.user.role);
    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        fullName: true,
        status: true,
        role: true,
        profilePictureFileId: true,
        studentProfile: {
          select: {
            username: true,
            bio: true,
            studentClass: true,
            schoolId: true,
            profileVisibility: true,
            school: { select: { name: true } },
          },
        },
      },
    });
    if (!target || target.status !== 'ACTIVE') {
      throw new NotFoundException('Student profile not found.');
    }

    const [relMap, followersCount, followingCount, postsCount, reelsCount] = await Promise.all([
      this.getRelationStatusMap(userId, [targetId]),
      this.prisma.socialFollow.count({ where: { followingId: targetId } }),
      this.prisma.socialFollow.count({ where: { followerId: targetId } }),
      this.prisma.socialPost.count({
        where: {
          authorId: targetId,
          moderationStatus: PostModerationStatus.ACTIVE,
          isDraft: false,
          isArchived: false,
          deletedAt: null,
        },
      }),
      this.prisma.socialReel.count({
        where: {
          authorId: targetId,
          moderationStatus: PostModerationStatus.ACTIVE,
          isArchived: false,
          deletedAt: null,
        },
      }),
    ]);

    const rel = relMap.get(targetId);
    const isPrivate = target.studentProfile?.profileVisibility === VisibilityScope.PRIVATE;
    const isFollowing = Boolean(rel?.isFollowing);
    const canViewContent = isSelf || !isPrivate || isFollowing;
    const sameSchool = Boolean(
      viewerSchoolId &&
      target.studentProfile?.schoolId &&
      viewerSchoolId === target.studentProfile.schoolId,
    );

    let posts: unknown[] = [];
    let reels: unknown[] = [];
    let stories: unknown[] = [];
    let taggedPosts: unknown[] = [];

    if (canViewContent) {
      const [postRows, reelRows, storyRows, taggedRows] = await Promise.all([
        this.prisma.socialPost.findMany({
          where: {
            authorId: targetId,
            moderationStatus: PostModerationStatus.ACTIVE,
            isDraft: false,
            isArchived: false,
            deletedAt: null,
          },
          orderBy: { createdAt: 'desc' },
          take: 30,
          include: {
            _count: { select: { reactions: true, comments: true } },
          },
        }),
        this.prisma.socialReel.findMany({
          where: {
            authorId: targetId,
            moderationStatus: PostModerationStatus.ACTIVE,
            isArchived: false,
            deletedAt: null,
          },
          orderBy: { createdAt: 'desc' },
          take: 24,
          include: {
            _count: { select: { likes: true, comments: true } },
          },
        }),
        this.prisma.socialStory.findMany({
          where: {
            authorId: targetId,
            moderationStatus: PostModerationStatus.ACTIVE,
            deletedAt: null,
            expiresAt: { gt: new Date() },
          },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.socialPost.findMany({
          where: {
            taggedUserIds: { has: targetId },
            moderationStatus: PostModerationStatus.ACTIVE,
            isDraft: false,
            isArchived: false,
            deletedAt: null,
          },
          orderBy: { createdAt: 'desc' },
          take: 24,
          include: {
            _count: { select: { reactions: true, comments: true } },
          },
        }),
      ]);

      const allFileIds = [
        ...postRows.flatMap((p) => p.mediaFileIds),
        ...taggedRows.flatMap((p) => p.mediaFileIds),
        ...reelRows.flatMap((r) => [r.videoFileId, r.coverFileId].filter(Boolean) as string[]),
        ...(storyRows.map((s) => s.mediaFileId).filter(Boolean) as string[]),
      ];
      const mediaMap = await this.buildMediaMetadataMap(allFileIds);

      posts = postRows.map((p) => ({
        id: p.id,
        postType: p.postType,
        content: p.content,
        mediaFileIds: p.mediaFileIds,
        mediaFiles: p.mediaFileIds.map((fid) => mediaMap.get(fid)).filter(Boolean),
        likesCount: p._count.reactions,
        commentsCount: p._count.comments,
        createdAt: p.createdAt,
      }));
      taggedPosts = taggedRows.map((p) => ({
        id: p.id,
        postType: p.postType,
        content: p.content,
        mediaFileIds: p.mediaFileIds,
        mediaFiles: p.mediaFileIds.map((fid) => mediaMap.get(fid)).filter(Boolean),
        likesCount: p._count.reactions,
        commentsCount: p._count.comments,
        createdAt: p.createdAt,
      }));
      reels = reelRows.map((r) => ({
        id: r.id,
        videoFileId: r.videoFileId,
        coverFileId: r.coverFileId,
        caption: r.caption,
        likesCount: r._count.likes,
        commentsCount: r._count.comments,
        createdAt: r.createdAt,
      }));
      stories = storyRows.map((s) => ({
        id: s.id,
        authorId: s.authorId,
        authorName: target.fullName ?? 'Student',
        storyType: s.storyType,
        mediaFileId: s.mediaFileId,
        textContent: s.textContent,
        textColor: s.textColor,
        backgroundStyle: s.backgroundStyle,
        expiresAt: s.expiresAt,
        createdAt: s.createdAt,
        mediaMimeType: s.mediaFileId ? (mediaMap.get(s.mediaFileId)?.mimeType ?? null) : null,
      }));
    }

    return {
      success: true,
      data: {
        id: target.id,
        fullName: target.fullName ?? 'Student',
        username: target.studentProfile?.username ?? null,
        bio: target.studentProfile?.bio ?? null,
        avatarFileId: target.profilePictureFileId ?? null,
        schoolName: target.studentProfile?.school?.name ?? 'Verified School',
        studentClass: target.studentProfile?.studentClass ?? null,
        isPrivate,
        isSelf,
        canViewContent,
        canMessage: !isSelf && sameSchool,
        hasActiveStory: stories.length > 0,
        relationStatus: isSelf ? 'SELF' : (rel?.status ?? 'NONE'),
        isFollowing,
        followsMe: Boolean(rel?.followsMe),
        incomingRequestId: rel?.incomingRequestId ?? null,
        outgoingRequestId: rel?.outgoingRequestId ?? null,
        postsCount,
        reelsCount,
        followersCount,
        followingCount,
        posts,
        reels,
        stories,
        taggedPosts,
      },
    };
  }

  // ---- Connections ----
  @Get('connections')
  async getConnections(@Req() req: AuthReq) {
    const userId = req.user.id;
    const [followerRows, followingRows, incomingRows, outgoingRows, blockedRows, mutedRows] =
      await Promise.all([
        this.prisma.socialFollow.findMany({
          where: { followingId: userId },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.socialFollow.findMany({
          where: { followerId: userId },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.socialFollowRequest.findMany({
          where: { targetId: userId, status: 'PENDING' },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.socialFollowRequest.findMany({
          where: { requesterId: userId, status: 'PENDING' },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.userBlock.findMany({
          where: { blockerId: userId },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.socialMute.findMany({
          where: { muterId: userId },
          orderBy: { createdAt: 'desc' },
        }),
      ]);

    const allIds = [
      ...followerRows.map((r) => r.followerId),
      ...followingRows.map((r) => r.followingId),
      ...incomingRows.map((r) => r.requesterId),
      ...outgoingRows.map((r) => r.targetId),
      ...blockedRows.map((r) => r.blockedId),
      ...mutedRows.map((r) => r.mutedId),
    ];
    const userMap = await this.enrichUsersSummary(userId, allIds);

    const followers = followerRows.map((r) => ({
      ...(userMap.get(r.followerId) ?? {
        fullName: 'Student',
        username: null,
        avatarFileId: null,
        schoolName: null,
        relationStatus: 'FOLLOW_BACK',
      }),
      id: r.id,
      userId: r.followerId,
      createdAt: r.createdAt,
    }));
    const following = followingRows.map((r) => ({
      ...(userMap.get(r.followingId) ?? {
        fullName: 'Student',
        username: null,
        avatarFileId: null,
        schoolName: null,
        relationStatus: 'FOLLOWING',
      }),
      id: r.id,
      userId: r.followingId,
      createdAt: r.createdAt,
    }));
    const incomingRequests = incomingRows.map((r) => ({
      ...(userMap.get(r.requesterId) ?? {
        fullName: 'Student',
        username: null,
        avatarFileId: null,
        schoolName: null,
        relationStatus: 'INCOMING_REQUEST',
      }),
      id: r.id,
      requestId: r.id,
      userId: r.requesterId,
      createdAt: r.createdAt,
      status: r.status,
    }));
    const outgoingRequests = outgoingRows.map((r) => ({
      ...(userMap.get(r.targetId) ?? {
        fullName: 'Student',
        username: null,
        avatarFileId: null,
        schoolName: null,
        relationStatus: 'REQUESTED',
      }),
      id: r.id,
      requestId: r.id,
      userId: r.targetId,
      createdAt: r.createdAt,
      status: r.status,
    }));
    const blocked = blockedRows.map((r) => ({
      ...(userMap.get(r.blockedId) ?? {
        fullName: 'Student',
        username: null,
        avatarFileId: null,
        schoolName: null,
      }),
      id: r.id,
      userId: r.blockedId,
      createdAt: r.createdAt,
    }));
    const muted = mutedRows.map((r) => ({
      ...(userMap.get(r.mutedId) ?? {
        fullName: 'Student',
        username: null,
        avatarFileId: null,
        schoolName: null,
      }),
      id: r.id,
      userId: r.mutedId,
      createdAt: r.createdAt,
    }));

    return {
      success: true,
      data: {
        followers,
        following,
        incomingRequests,
        outgoingRequests,
        requests: incomingRequests,
        blocked,
        muted,
      },
    };
  }

  @Post('follow/:targetId')
  async toggleFollow(@Req() req: AuthReq, @Param('targetId') targetId: string) {
    const userId = req.user.id;
    if (!this.isUuid(targetId)) throw new BadRequestException('Invalid target user ID.');
    if (userId === targetId) throw new BadRequestException('Cannot follow yourself.');
    await this.assertNotRestricted(userId, 'DISABLE_FOLLOW_REQUESTS');

    const blocked = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: userId, blockedId: targetId },
          { blockerId: targetId, blockedId: userId },
        ],
      },
    });
    if (blocked) throw new ForbiddenException('Cannot follow this account.');

    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        status: true,
        studentProfile: { select: { profileVisibility: true } },
      },
    });
    if (!target || target.status !== 'ACTIVE') {
      throw new NotFoundException('Account not found or unavailable.');
    }

    const existing = await this.prisma.socialFollow.findUnique({
      where: { followerId_followingId: { followerId: userId, followingId: targetId } },
    });
    if (existing) {
      await this.prisma.socialFollow.delete({ where: { id: existing.id } });
      const reverse = await this.prisma.socialFollow.findUnique({
        where: { followerId_followingId: { followerId: targetId, followingId: userId } },
        select: { id: true },
      });
      return {
        success: true,
        data: {
          following: false,
          requested: false,
          relationStatus: reverse ? 'FOLLOW_BACK' : 'NONE',
        },
      };
    }

    const existingReq = await this.prisma.socialFollowRequest.findUnique({
      where: { requesterId_targetId: { requesterId: userId, targetId } },
    });
    if (existingReq && existingReq.status === 'PENDING') {
      await this.prisma.socialFollowRequest.delete({ where: { id: existingReq.id } });
      return {
        success: true,
        data: { following: false, requested: false, relationStatus: 'NONE' },
      };
    }

    const isPrivate = target.studentProfile?.profileVisibility === VisibilityScope.PRIVATE;
    if (isPrivate) {
      const reqRow = await this.prisma.socialFollowRequest.upsert({
        where: { requesterId_targetId: { requesterId: userId, targetId } },
        update: { status: 'PENDING' },
        create: { requesterId: userId, targetId, status: 'PENDING' },
      });
      await this.notifyUser({
        actorId: userId,
        recipientId: targetId,
        type: 'FOLLOW_REQUEST',
        title: 'Follow Request',
        message: 'requested to follow you.',
        entityType: 'FOLLOW_REQUEST',
        entityId: reqRow.id,
        actionUrl: '/student/feed/activity',
      });
      return {
        success: true,
        data: {
          following: false,
          requested: true,
          requestId: reqRow.id,
          relationStatus: 'REQUESTED',
        },
      };
    }

    await this.prisma.socialFollow.create({
      data: { followerId: userId, followingId: targetId },
    });
    const reverse = await this.prisma.socialFollow.findUnique({
      where: { followerId_followingId: { followerId: targetId, followingId: userId } },
      select: { id: true },
    });
    await this.notifyUser({
      actorId: userId,
      recipientId: targetId,
      type: reverse ? 'FOLLOW_BACK' : 'NEW_FOLLOW',
      title: reverse ? 'Followed You Back' : 'New Follower',
      message: reverse ? 'followed you back!' : 'started following you.',
      entityType: 'USER',
      entityId: userId,
      actionUrl: '/student/feed',
    });
    return {
      success: true,
      data: {
        following: true,
        requested: false,
        relationStatus: reverse ? 'MUTUAL' : 'FOLLOWING',
      },
    };
  }

  @Post('follow-requests/:id/respond')
  async respondFollowRequest(
    @Req() req: AuthReq,
    @Param('id') id: string,
    @Body() body: { action?: 'ACCEPT' | 'REJECT' },
  ) {
    const userId = req.user.id;
    const action = body.action === 'ACCEPT' ? 'ACCEPT' : body.action === 'REJECT' ? 'REJECT' : null;
    if (!action) throw new BadRequestException('Action must be ACCEPT or REJECT.');

    const followReq = await this.prisma.socialFollowRequest.findUnique({ where: { id } });
    if (!followReq || followReq.targetId !== userId || followReq.status !== 'PENDING') {
      throw new NotFoundException('Follow request not found.');
    }

    if (action === 'ACCEPT') {
      await this.prisma.$transaction([
        this.prisma.socialFollowRequest.update({
          where: { id },
          data: { status: 'ACCEPTED' },
        }),
        this.prisma.socialFollow.upsert({
          where: {
            followerId_followingId: {
              followerId: followReq.requesterId,
              followingId: userId,
            },
          },
          update: {},
          create: { followerId: followReq.requesterId, followingId: userId },
        }),
      ]);
      const iFollowBack = await this.prisma.socialFollow.findUnique({
        where: {
          followerId_followingId: {
            followerId: userId,
            followingId: followReq.requesterId,
          },
        },
        select: { id: true },
      });
      await this.notifyUser({
        actorId: userId,
        recipientId: followReq.requesterId,
        type: 'FOLLOW_REQUEST_ACCEPTED',
        title: 'Follow Request Accepted',
        message: 'accepted your follow request.',
        entityType: 'USER',
        entityId: userId,
        actionUrl: '/student/feed',
      });
      return {
        success: true,
        data: {
          accepted: true,
          relationStatus: iFollowBack ? 'MUTUAL' : 'FOLLOW_BACK',
        },
      };
    }

    await this.prisma.socialFollowRequest.delete({ where: { id } });
    return { success: true, data: { accepted: false, rejected: true, relationStatus: 'NONE' } };
  }

  @Delete('follow-requests/:id')
  async cancelFollowRequest(@Req() req: AuthReq, @Param('id') id: string) {
    const userId = req.user.id;
    const followReq = await this.prisma.socialFollowRequest.findUnique({ where: { id } });
    if (!followReq || followReq.requesterId !== userId) {
      throw new NotFoundException('Follow request not found.');
    }
    await this.prisma.socialFollowRequest.delete({ where: { id } });
    return { success: true, data: { cancelled: true, relationStatus: 'NONE' } };
  }

  @Delete('followers/:followerId')
  async removeFollower(@Req() req: AuthReq, @Param('followerId') followerId: string) {
    const userId = req.user.id;
    const existing = await this.prisma.socialFollow.findUnique({
      where: { followerId_followingId: { followerId, followingId: userId } },
    });
    if (!existing) throw new NotFoundException('Follower relationship not found.');
    await this.prisma.socialFollow.delete({ where: { id: existing.id } });
    return { success: true, data: { removed: true } };
  }

  // ---- Private Content Sharing via Existing Messages Module ----
  @Get('share/recipients')
  async getShareRecipients(@Req() req: AuthReq, @Query('q') q = '') {
    const userId = req.user.id;
    const query = q.trim().toLowerCase();
    const mySchoolId = await this.resolveUserSchoolId(userId, req.user.role);
    const { blockedIds } = await this.getBlockedAndMutedIds(userId);
    const excluded = [userId, ...Array.from(blockedIds)];

    const [memberships, followersRows, followingRows, eligibleUsers] = await Promise.all([
      this.prisma.conversationMember.findMany({
        where: { userId, conversation: { type: ConversationType.DIRECT } },
        include: {
          conversation: {
            include: { members: { select: { userId: true } } },
          },
        },
        orderBy: { joinedAt: 'desc' },
        take: 20,
      }),
      this.prisma.socialFollow.findMany({
        where: { followingId: userId },
        select: { followerId: true },
      }),
      this.prisma.socialFollow.findMany({
        where: { followerId: userId },
        select: { followingId: true },
      }),
      this.prisma.user.findMany({
        where: {
          role: UserRole.USER,
          status: 'ACTIVE',
          id: { notIn: excluded },
        },
        select: { id: true },
        take: 40,
      }),
    ]);

    const recentUserIds = Array.from(
      new Set(
        memberships.flatMap((m) =>
          m.conversation.members
            .map((mb) => mb.userId)
            .filter((id) => id !== userId && !blockedIds.has(id)),
        ),
      ),
    );
    const followerIds = followersRows.map((r) => r.followerId).filter((id) => !blockedIds.has(id));
    const followingIds = followingRows
      .map((r) => r.followingId)
      .filter((id) => !blockedIds.has(id));
    const allIds = Array.from(
      new Set([
        ...recentUserIds,
        ...followerIds,
        ...followingIds,
        ...eligibleUsers.map((u) => u.id),
      ]),
    );

    const summaryMap = await this.enrichUsersSummary(userId, allIds);
    const format = (id: string) => {
      const u = summaryMap.get(id);
      if (!u) return null;
      const canMessage = Boolean(!mySchoolId || !u.schoolId || u.schoolId === mySchoolId);
      if (query) {
        const hay = `${u.fullName} ${u.username ?? ''} ${u.schoolName ?? ''}`.toLowerCase();
        if (!hay.includes(query)) return null;
      }
      return { ...u, canMessage };
    };

    const used = new Set<string>();
    const pick = (ids: string[]) => {
      const out: NonNullable<ReturnType<typeof format>>[] = [];
      for (const id of ids) {
        if (used.has(id)) continue;
        const item = format(id);
        if (item) {
          used.add(id);
          out.push(item);
        }
      }
      return out;
    };

    return {
      success: true,
      data: {
        recentConversations: pick(recentUserIds),
        following: pick(followingIds),
        followers: pick(followerIds),
        otherStudents: pick(eligibleUsers.map((u) => u.id)),
      },
    };
  }

  @Post('share')
  async shareContent(
    @Req() req: AuthReq,
    @Body()
    body: {
      entityType?: string;
      entityId?: string;
      recipientIds?: string[];
      message?: string;
    },
  ) {
    const userId = req.user.id;
    const entityType =
      body.entityType === 'POST' || body.entityType === 'REEL' || body.entityType === 'STORY'
        ? body.entityType
        : null;
    const entityId = typeof body.entityId === 'string' ? body.entityId.trim() : '';
    const recipientIds = Array.isArray(body.recipientIds)
      ? Array.from(
          new Set(
            body.recipientIds.filter(
              (id): id is string => typeof id === 'string' && this.isUuid(id) && id !== userId,
            ),
          ),
        ).slice(0, 20)
      : [];
    const note = typeof body.message === 'string' ? body.message.trim().slice(0, 500) : '';

    if (!entityType || !this.isUuid(entityId)) {
      throw new BadRequestException(
        'Valid entityType (POST/REEL/STORY) and entityId are required.',
      );
    }
    if (recipientIds.length === 0) {
      throw new BadRequestException('Select at least one student to share with.');
    }
    if (note) {
      await this.checkRestrictedWords(note);
    }

    const mySchoolId = await this.resolveUserSchoolId(userId, req.user.role);

    // Verify source content exists and permits sharing
    if (entityType === 'POST') {
      const post = await this.prisma.socialPost.findUnique({ where: { id: entityId } });
      if (
        !post ||
        post.deletedAt ||
        post.isArchived ||
        post.isDraft ||
        post.moderationStatus !== PostModerationStatus.ACTIVE
      ) {
        throw new NotFoundException('This post is no longer available to share.');
      }
      if (!post.allowSharing) {
        throw new ForbiddenException('The creator has disabled sharing for this post.');
      }
    } else if (entityType === 'REEL') {
      const reel = await this.prisma.socialReel.findUnique({ where: { id: entityId } });
      if (
        !reel ||
        reel.deletedAt ||
        reel.isArchived ||
        reel.moderationStatus !== PostModerationStatus.ACTIVE
      ) {
        throw new NotFoundException('This reel is no longer available to share.');
      }
      if (!reel.allowSharing) {
        throw new ForbiddenException('The creator has disabled sharing for this reel.');
      }
    } else {
      const story = await this.prisma.socialStory.findUnique({ where: { id: entityId } });
      if (
        !story ||
        story.deletedAt ||
        story.isArchived ||
        story.moderationStatus !== PostModerationStatus.ACTIVE ||
        story.expiresAt <= new Date()
      ) {
        throw new NotFoundException('This story has expired or is no longer available.');
      }
    }

    const encoded = encodeSharedMessage({ entityType, entityId, note: note || undefined });
    const conversationIds: string[] = [];
    const failed: { recipientId: string; reason: string }[] = [];

    for (const recipientId of recipientIds) {
      const blocked = await this.prisma.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: userId, blockedId: recipientId },
            { blockerId: recipientId, blockedId: userId },
          ],
        },
      });
      if (blocked) {
        failed.push({ recipientId, reason: 'Recipient unavailable.' });
        continue;
      }

      const recipient = await this.prisma.user.findUnique({
        where: { id: recipientId },
        select: {
          id: true,
          status: true,
          studentProfile: { select: { schoolId: true, status: true } },
        },
      });
      if (!recipient || recipient.status !== 'ACTIVE') {
        failed.push({ recipientId, reason: 'Recipient account is not active.' });
        continue;
      }

      const recipientSchoolId = recipient.studentProfile?.schoolId ?? null;
      if (mySchoolId && recipientSchoolId && mySchoolId !== recipientSchoolId) {
        failed.push({ recipientId, reason: 'Messaging is restricted to peers in your school.' });
        continue;
      }

      const targetCheck = await resolveSharedContentForViewer(
        this.prisma,
        recipientId,
        recipientSchoolId,
        {
          entityType,
          entityId,
        },
      );
      if (!targetCheck.available) {
        failed.push({
          recipientId,
          reason: 'Recipient does not have permission to view this content.',
        });
        continue;
      }

      let conv = await this.prisma.conversation.findFirst({
        where: {
          ...(mySchoolId ? { schoolId: mySchoolId } : {}),
          type: ConversationType.DIRECT,
          AND: [{ members: { some: { userId } } }, { members: { some: { userId: recipientId } } }],
        },
        include: { members: { select: { userId: true } } },
      });
      if (conv && conv.members.length !== 2) {
        conv = null;
      }
      if (!conv) {
        conv = await this.prisma.conversation.create({
          data: {
            schoolId: mySchoolId ?? recipientSchoolId,
            type: ConversationType.DIRECT,
            createdBy: userId,
            members: { createMany: { data: [{ userId }, { userId: recipientId }] } },
          },
          include: { members: { select: { userId: true } } },
        });
      }

      await this.prisma.message.create({
        data: {
          conversationId: conv.id,
          senderId: userId,
          content: encoded,
        },
      });
      await this.prisma.conversationMember.updateMany({
        where: { conversationId: conv.id, userId },
        data: { lastReadAt: new Date() },
      });
      conversationIds.push(conv.id);

      const typeLabel = entityType === 'REEL' ? 'reel' : entityType === 'STORY' ? 'story' : 'post';
      await this.notifyUser({
        actorId: userId,
        recipientId,
        type: `SHARED_${entityType}`,
        title: `Shared a ${typeLabel}`,
        message: `shared a ${typeLabel} with you in Messages.`,
        entityType: 'Conversation',
        entityId: conv.id,
        actionUrl: '/student/messages',
      });
    }

    if (conversationIds.length === 0 && failed.length > 0) {
      throw new ForbiddenException(failed[0].reason);
    }

    return {
      success: true,
      data: {
        sentCount: conversationIds.length,
        failed,
        conversationIds,
      },
    };
  }

  @Get('shared-content/:entityType/:entityId')
  async getSharedContent(
    @Req() req: AuthReq,
    @Param('entityType') rawType: string,
    @Param('entityId') entityId: string,
  ) {
    const entityType = rawType.toUpperCase();
    if (entityType !== 'POST' && entityType !== 'REEL' && entityType !== 'STORY') {
      throw new BadRequestException('Invalid content type.');
    }
    if (!this.isUuid(entityId)) {
      throw new BadRequestException('Invalid content ID.');
    }
    const viewerSchoolId = await this.resolveUserSchoolId(req.user.id, req.user.role);
    const data = await resolveSharedContentForViewer(this.prisma, req.user.id, viewerSchoolId, {
      entityType: entityType,
      entityId,
    });
    return { success: true, data };
  }

  @Post('block/:targetId')
  async toggleBlock(@Req() req: AuthReq, @Param('targetId') targetId: string) {
    const userId = req.user.id;
    if (userId === targetId) throw new BadRequestException('Cannot block yourself.');
    const existing = await this.prisma.userBlock.findFirst({
      where: { blockerId: userId, blockedId: targetId },
    });
    if (existing) {
      await this.prisma.userBlock.delete({ where: { id: existing.id } });
      return { success: true, data: { blocked: false } };
    }
    await this.prisma.userBlock.create({ data: { blockerId: userId, blockedId: targetId } });
    return { success: true, data: { blocked: true } };
  }

  @Post('mute/:targetId')
  async toggleMute(@Req() req: AuthReq, @Param('targetId') targetId: string) {
    const userId = req.user.id;
    const existing = await this.prisma.socialMute.findUnique({
      where: { muterId_mutedId: { muterId: userId, mutedId: targetId } },
    });
    if (existing) {
      await this.prisma.socialMute.delete({ where: { id: existing.id } });
      return { success: true, data: { muted: false } };
    }
    await this.prisma.socialMute.create({ data: { muterId: userId, mutedId: targetId } });
    return { success: true, data: { muted: true } };
  }

  // ---- Saved & Collections ----
  @Get('saved')
  async getSaved(@Req() req: AuthReq) {
    const saves = await this.prisma.savedPost.findMany({
      where: { userId: req.user.id },
      include: { post: true },
      orderBy: { createdAt: 'desc' },
    });
    const allSavedMediaIds = saves.flatMap((s) => s.post?.mediaFileIds ?? []);
    const savedMediaMap = await this.buildMediaMetadataMap(allSavedMediaIds);
    const enrichedSaves = saves.map((s) => ({
      ...s,
      post: s.post
        ? {
            ...s.post,
            mediaFiles: (s.post.mediaFileIds ?? [])
              .map((id) => savedMediaMap.get(id))
              .filter((m): m is NonNullable<typeof m> => Boolean(m)),
          }
        : s.post,
    }));
    const [collections, savedReels] = await Promise.all([
      this.prisma.socialCollection.findMany({
        where: { userId: req.user.id },
        include: { items: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.socialReelSave.findMany({
        where: { userId: req.user.id },
        include: { reel: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return { success: true, data: { saves: enrichedSaves, savedReels, collections } };
  }

  @Post('saved/:postId')
  async toggleSave(@Req() req: AuthReq, @Param('postId') postId: string) {
    const userId = req.user.id;
    const existing = await this.prisma.savedPost.findUnique({
      where: { postId_userId: { postId, userId } },
    });
    if (existing) {
      await this.prisma.savedPost.delete({ where: { id: existing.id } });
      return { success: true, data: { saved: false } };
    }
    await this.prisma.savedPost.create({ data: { postId, userId } });
    return { success: true, data: { saved: true } };
  }

  @Post('collections')
  async createCollection(@Req() req: AuthReq, @Body() body: { name?: string }) {
    const name = body.name?.trim();
    if (!name) throw new BadRequestException('Collection name is required.');
    const col = await this.prisma.socialCollection.create({
      data: { userId: req.user.id, name },
    });
    return { success: true, data: col };
  }

  @Patch('notifications/:id/read')
  async setNotificationRead(
    @Req() req: AuthReq,
    @Param('id') id: string,
    @Body() body: { isRead?: boolean },
  ) {
    const existing = await this.prisma.notification.findUnique({ where: { id } });
    if (!existing || existing.recipientId !== req.user.id) {
      throw new NotFoundException('Notification not found.');
    }
    const isRead = body.isRead !== false;
    const updated = await this.prisma.notification.update({
      where: { id },
      data: { isRead, readAt: isRead ? new Date() : null },
    });
    return { success: true, data: updated };
  }

  @Delete('notifications/:id')
  async dismissNotification(@Req() req: AuthReq, @Param('id') id: string) {
    const existing = await this.prisma.notification.findUnique({ where: { id } });
    if (!existing || existing.recipientId !== req.user.id) {
      throw new NotFoundException('Notification not found.');
    }
    await this.prisma.notification.delete({ where: { id } });
    return { success: true };
  }

  // ---- Reports ----
  @Post('report')
  async reportContent(
    @Req() req: AuthReq,
    @Body() body: { entityType?: string; entityId?: string; category?: string; reason?: string },
  ) {
    if (!body.entityType || !body.entityId || !body.reason?.trim()) {
      throw new BadRequestException('entityType, entityId, and reason are required.');
    }
    const schoolId = await this.resolveUserSchoolId(req.user.id, req.user.role);
    const report = await this.prisma.contentReport.create({
      data: {
        schoolId,
        reporterId: req.user.id,
        entityType: body.entityType,
        entityId: body.entityId,
        category: body.category ?? 'GENERAL',
        reason: body.reason.trim(),
      },
    });
    return { success: true, data: report };
  }

  // ---- Super Admin Moderation ----
  private assertSuperAdmin(req: AuthReq) {
    if (req.user.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Super Admin access required.');
    }
  }

  @Get('admin/overview')
  async adminOverview(@Req() req: AuthReq) {
    this.assertSuperAdmin(req);
    const [
      totalPosts,
      totalReels,
      activeStories,
      pendingPosts,
      removedPosts,
      restrictedStudents,
      pendingReports,
      resolvedReports,
    ] = await Promise.all([
      this.prisma.socialPost.count({ where: { deletedAt: null } }),
      this.prisma.socialReel.count({ where: { deletedAt: null } }),
      this.prisma.socialStory.count({ where: { expiresAt: { gt: new Date() }, deletedAt: null } }),
      this.prisma.socialPost.count({
        where: { moderationStatus: PostModerationStatus.PENDING_REVIEW },
      }),
      this.prisma.socialPost.count({ where: { moderationStatus: PostModerationStatus.REMOVED } }),
      this.prisma.socialRestriction.count({ where: { isActive: true } }),
      this.prisma.contentReport.count({ where: { status: 'OPEN' } }),
      this.prisma.contentReport.count({ where: { status: 'RESOLVED' } }),
    ]);

    return {
      success: true,
      data: {
        totalPosts,
        totalReels,
        activeStories,
        pendingPosts,
        removedPosts,
        restrictedStudents,
        pendingReports,
        resolvedReports,
      },
    };
  }

  @Get('admin/categories')
  async adminListCategories(@Req() req: AuthReq) {
    this.assertSuperAdmin(req);
    const items = await this.prisma.socialCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return { success: true, data: items };
  }

  @Post('admin/categories')
  async adminCreateCategory(
    @Req() req: AuthReq,
    @Body() body: { name?: string; description?: string; sortOrder?: number },
  ) {
    this.assertSuperAdmin(req);
    const name = body.name?.trim();
    if (!name) throw new BadRequestException('Category name is required.');
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const cat = await this.prisma.socialCategory.create({
      data: {
        name,
        slug,
        description: body.description?.trim() ?? null,
        sortOrder: typeof body.sortOrder === 'number' ? body.sortOrder : 0,
      },
    });
    return { success: true, data: cat };
  }

  @Patch('admin/categories/:id')
  async adminUpdateCategory(
    @Req() req: AuthReq,
    @Param('id') id: string,
    @Body() body: { name?: string; description?: string; isActive?: boolean; sortOrder?: number },
  ) {
    this.assertSuperAdmin(req);
    const cat = await this.prisma.socialCategory.update({
      where: { id },
      data: {
        ...(typeof body.name === 'string' && body.name.trim()
          ? {
              name: body.name.trim(),
              slug: body.name
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/(^-|-$)/g, ''),
            }
          : {}),
        ...(typeof body.description === 'string'
          ? { description: body.description.trim() || null }
          : {}),
        ...(typeof body.isActive === 'boolean' ? { isActive: body.isActive } : {}),
        ...(typeof body.sortOrder === 'number' ? { sortOrder: body.sortOrder } : {}),
      },
    });
    return { success: true, data: cat };
  }

  @Delete('admin/categories/:id')
  async adminDeleteCategory(@Req() req: AuthReq, @Param('id') id: string) {
    this.assertSuperAdmin(req);
    const usedCount = await this.prisma.socialPost.count({ where: { categoryId: id } });
    if (usedCount > 0) {
      throw new BadRequestException(
        'Cannot delete category that is used by existing posts. Deactivate it instead.',
      );
    }
    await this.prisma.socialCategory.delete({ where: { id } });
    return { success: true };
  }

  @Patch('admin/posts/:id/moderate')
  async adminModeratePost(
    @Req() req: AuthReq,
    @Param('id') id: string,
    @Body() body: { status: PostModerationStatus; reason?: string },
  ) {
    this.assertSuperAdmin(req);
    const updated = await this.prisma.socialPost.update({
      where: { id },
      data: {
        moderationStatus: body.status,
        rejectionReason: body.reason ?? null,
      },
    });
    return { success: true, data: updated };
  }

  @Get('admin/restrictions')
  async adminListRestrictions(@Req() req: AuthReq) {
    this.assertSuperAdmin(req);
    const items = await this.prisma.socialRestriction.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { success: true, data: items };
  }

  @Post('admin/restrictions')
  async adminCreateRestriction(
    @Req() req: AuthReq,
    @Body()
    body: {
      studentId: string;
      schoolId?: string;
      restrictionType: string;
      reason: string;
      durationHours?: number;
      adminRemarks?: string;
    },
  ) {
    this.assertSuperAdmin(req);
    const endsAt = body.durationHours
      ? new Date(Date.now() + body.durationHours * 60 * 60 * 1000)
      : null;
    const item = await this.prisma.socialRestriction.create({
      data: {
        studentId: body.studentId,
        schoolId: body.schoolId ?? null,
        restrictionType: body.restrictionType,
        reason: body.reason,
        adminRemarks: body.adminRemarks ?? null,
        endsAt,
        createdById: req.user.id,
      },
    });
    return { success: true, data: item };
  }

  @Patch('admin/restrictions/:id/revoke')
  async adminRevokeRestriction(@Req() req: AuthReq, @Param('id') id: string) {
    this.assertSuperAdmin(req);
    const item = await this.prisma.socialRestriction.update({
      where: { id },
      data: { isActive: false },
    });
    return { success: true, data: item };
  }

  @Patch('admin/settings')
  async adminUpdateSettings(@Req() req: AuthReq, @Body() body: Record<string, unknown>) {
    this.assertSuperAdmin(req);
    const current = await this.getOrCreateSettings();
    const updated = await this.prisma.socialSettings.update({
      where: { id: current.id },
      data: {
        ...(typeof body.maxImageSizeMb === 'number' ? { maxImageSizeMb: body.maxImageSizeMb } : {}),
        ...(typeof body.maxVideoSizeMb === 'number' ? { maxVideoSizeMb: body.maxVideoSizeMb } : {}),
        ...(typeof body.maxMediaPerPost === 'number'
          ? { maxMediaPerPost: body.maxMediaPerPost }
          : {}),
        ...(typeof body.minReelDurationSec === 'number'
          ? { minReelDurationSec: body.minReelDurationSec }
          : {}),
        ...(typeof body.maxReelDurationSec === 'number'
          ? { maxReelDurationSec: body.maxReelDurationSec }
          : {}),
        ...(typeof body.storyDurationHours === 'number'
          ? { storyDurationHours: body.storyDurationHours }
          : {}),
        ...(typeof body.captionCharLimit === 'number'
          ? { captionCharLimit: body.captionCharLimit }
          : {}),
        ...(typeof body.commentCharLimit === 'number'
          ? { commentCharLimit: body.commentCharLimit }
          : {}),
        ...(typeof body.hashtagLimit === 'number' ? { hashtagLimit: body.hashtagLimit } : {}),
        ...(Array.isArray(body.restrictedWords)
          ? {
              restrictedWords: body.restrictedWords.filter(
                (w): w is string => typeof w === 'string',
              ),
            }
          : {}),
        ...(typeof body.allowCrossSchool === 'boolean'
          ? { allowCrossSchool: body.allowCrossSchool }
          : {}),
        ...(typeof body.requirePostApproval === 'boolean'
          ? { requirePostApproval: body.requirePostApproval }
          : {}),
      },
    });
    return { success: true, data: updated };
  }
}
