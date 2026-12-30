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
import { NotificationsService } from '../../notifications/notifications.service';
import { StudentContext } from '../student-context.decorators';
import {
  formatSharedPreviewLabel,
  parseSharedMessage,
  resolveSharedContentForViewer,
} from '../../social-feed/shared-content.util';

const HASHTAG_RE = /#([a-zA-Z0-9_]{2,40})/g;

function extractHashtags(text: string): string[] {
  const tags = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = HASHTAG_RE.exec(text)) !== null) {
    tags.add(match[1].toLowerCase());
  }
  return Array.from(tags);
}

@Injectable()
export class StudentSocialService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---- Social Feed ----

  async getFeed(
    student: StudentContext,
    scope: 'FOR_YOU' | 'SCHOOL' | 'FOLLOWING' | 'SAVED' = 'FOR_YOU',
    opts?: { search?: string; postType?: string },
  ) {
    const search = opts?.search?.trim();
    const postType = opts?.postType?.trim();
    const follows = await this.prisma.socialFollow.findMany({
      where: { followerId: student.userId },
      select: { followingId: true },
    });
    const followingIds = new Set(follows.map((f) => f.followingId));

    let scopeWhere: Record<string, unknown> = {};
    if (scope === 'SCHOOL') {
      scopeWhere = {
        schoolId: student.school.id,
        visibility: { in: [VisibilityScope.SCHOOL, VisibilityScope.PUBLIC] },
        moderationStatus: PostModerationStatus.ACTIVE,
      };
    } else if (scope === 'FOLLOWING') {
      scopeWhere = {
        authorId: { in: Array.from(followingIds) },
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
      scopeWhere = {
        id: { in: saves.map((s) => s.postId) },
        moderationStatus: PostModerationStatus.ACTIVE,
      };
    } else {
      scopeWhere = {
        moderationStatus: PostModerationStatus.ACTIVE,
        OR: [
          { visibility: VisibilityScope.PUBLIC },
          { schoolId: student.school.id, visibility: VisibilityScope.SCHOOL },
          { authorId: student.userId },
        ],
      };
    }

    const where = {
      ...scopeWhere,
      ...(postType && postType !== 'ALL' ? { postType } : {}),
      ...(search ? { content: { contains: search, mode: 'insensitive' as const } } : {}),
    };

    const [
      posts,
      meUser,
      followersCount,
      myPostsCount,
      savedPostsCount,
      achievementsCount,
      clubsCount,
      suggestedStudents,
      upcomingEvents,
    ] = await Promise.all([
      this.prisma.socialPost.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 40,
        include: {
          _count: { select: { reactions: true, comments: true, saves: true } },
          reactions: { where: { userId: student.userId }, select: { id: true } },
          saves: { where: { userId: student.userId }, select: { id: true } },
          comments: { orderBy: { createdAt: 'asc' }, take: 25 },
        },
      }),
      this.prisma.user.findUnique({
        where: { id: student.userId },
        select: { fullName: true },
      }),
      this.prisma.socialFollow.count({ where: { followingId: student.userId } }),
      this.prisma.socialPost.count({
        where: { authorId: student.userId, moderationStatus: PostModerationStatus.ACTIVE },
      }),
      this.prisma.savedPost.count({ where: { userId: student.userId } }),
      this.prisma.achievement.count({ where: { studentId: student.id } }),
      this.prisma.clubMembership.count({ where: { studentId: student.id } }),
      this.prisma.studentProfile.findMany({
        where: {
          status: StudentStatus.APPROVED,
          isActiveInSchool: true,
          NOT: { userId: { in: [student.userId, ...Array.from(followingIds)] } },
          OR: [{ schoolId: student.school.id }, { profileVisibility: VisibilityScope.PUBLIC }],
        },
        take: 6,
        select: {
          userId: true,
          studentClass: true,
          section: true,
          school: { select: { name: true } },
          user: { select: { fullName: true } },
          interests: { take: 2, select: { interest: true } },
        },
      }),
      this.prisma.schoolEvent.findMany({
        where: {
          schoolId: student.school.id,
          startDate: { gte: new Date() },
        },
        orderBy: { startDate: 'asc' },
        take: 3,
        select: { id: true, name: true, category: true, startDate: true },
      }),
    ]);

    const authorIds = Array.from(
      new Set([
        ...posts.map((p) => p.authorId),
        ...posts.flatMap((p) => p.comments.map((c) => c.authorId)),
      ]),
    );
    const authors = await this.prisma.user.findMany({
      where: { id: { in: authorIds } },
      select: {
        id: true,
        fullName: true,
        role: true,
        studentProfile: {
          select: { studentClass: true, section: true, school: { select: { name: true } } },
        },
        teacherProfile: {
          select: { subject: true, school: { select: { name: true } } },
        },
      },
    });
    const authorMap = new Map(authors.map((a) => [a.id, a]));

    // Derive real trending hashtags from visible posts
    const tagCounts = new Map<string, number>();
    for (const p of posts) {
      for (const tag of extractHashtags(p.content)) {
        tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
      }
    }
    const trendingTags = Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag, count]) => ({ tag, count }));

    return {
      me: {
        fullName: meUser?.fullName || 'Student',
        schoolName: student.school.name,
        studentClass: student.studentClass,
        section: student.section,
        followersCount,
        followingCount: followingIds.size,
        myPostsCount,
        savedPostsCount,
        achievementsCount,
        clubsCount,
      },
      trendingTags,
      suggestedUsers: suggestedStudents.map((s) => ({
        userId: s.userId,
        fullName: s.user.fullName || 'Student',
        schoolName: s.school?.name || student.school.name,
        classLabel: s.studentClass ? `${s.studentClass}${s.section ? `-${s.section}` : ''}` : null,
        interests: s.interests.map((i) => i.interest),
        isFollowing: followingIds.has(s.userId),
      })),
      upcomingEvents,
      posts: posts.map((p) => {
        const author = authorMap.get(p.authorId);
        const schoolName =
          author?.studentProfile?.school?.name || author?.teacherProfile?.school?.name || null;
        return {
          id: p.id,
          authorId: p.authorId,
          authorName: author?.fullName || 'Student',
          authorRole: author?.role === 'TEACHER' ? 'TEACHER' : 'STUDENT',
          authorSchool: schoolName,
          isMine: p.authorId === student.userId,
          isFollowing: followingIds.has(p.authorId),
          content: p.content,
          hashtags: extractHashtags(p.content),
          postType: p.postType,
          mediaFileIds: p.mediaFileIds,
          visibility: p.visibility,
          likesCount: p._count.reactions,
          commentsCount: p._count.comments,
          savesCount: p._count.saves,
          isLiked: p.reactions.length > 0,
          isSaved: p.saves.length > 0,
          createdAt: p.createdAt,
          comments: p.comments.map((c) => {
            const cAuthor = authorMap.get(c.authorId);
            return {
              id: c.id,
              authorId: c.authorId,
              authorName: cAuthor?.fullName || 'User',
              parentId: c.parentId,
              content: c.content,
              isMine: c.authorId === student.userId,
              createdAt: c.createdAt,
            };
          }),
        };
      }),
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
    if (post.authorId !== student.userId) {
      void this.notifications
        .create({
          schoolId: student.school.id,
          recipientId: post.authorId,
          type: 'SOCIAL_LIKE',
          title: 'New Like on Your Post',
          message: 'A peer liked your post in the Skiilskuul Social Feed.',
          entityType: 'SocialPost',
          entityId: postId,
        })
        .catch(() => undefined);
    }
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
    const created = await this.prisma.socialComment.create({
      data: {
        postId,
        authorId: student.userId,
        parentId: parentId || null,
        content: content.trim(),
      },
    });
    if (post.authorId !== student.userId) {
      void this.notifications
        .create({
          schoolId: student.school.id,
          recipientId: post.authorId,
          type: parentId ? 'SOCIAL_REPLY' : 'SOCIAL_COMMENT',
          title: parentId ? 'New Reply on Your Post' : 'New Comment on Your Post',
          message: created.content.slice(0, 120),
          entityType: 'SocialPost',
          entityId: postId,
        })
        .catch(() => undefined);
    }
    return created;
  }

  async updateComment(student: StudentContext, commentId: string, content: string) {
    const existing = await this.prisma.socialComment.findUnique({ where: { id: commentId } });
    if (!existing) throw new NotFoundException('Comment not found');
    if (existing.authorId !== student.userId) {
      throw new ForbiddenException('You can only edit your own comments');
    }
    return this.prisma.socialComment.update({
      where: { id: commentId },
      data: { content: content.trim() },
    });
  }

  async deleteComment(student: StudentContext, commentId: string) {
    const existing = await this.prisma.socialComment.findUnique({ where: { id: commentId } });
    if (!existing) throw new NotFoundException('Comment not found');
    if (existing.authorId !== student.userId) {
      throw new ForbiddenException('You can only delete your own comments');
    }
    await this.prisma.socialComment.delete({ where: { id: commentId } });
    return { deleted: true };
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
    void this.notifications
      .create({
        schoolId: student.school.id,
        recipientId: targetUserId,
        type: 'SOCIAL_FOLLOW',
        title: 'New Follower',
        message: 'A student started following you on Skiilskuul.',
        entityType: 'User',
        entityId: student.userId,
      })
      .catch(() => undefined);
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

  // ---- Explore (Privacy-Safe Discovery: NEVER exposes phone/email/DOB/parent data!) ----

  async explore(student: StudentContext, search?: string) {
    const q = search?.trim() || undefined;

    const [
      myInterestsRows,
      myFollows,
      myClubMemberships,
      students,
      schools,
      clubs,
      passportProjects,
      feedProjects,
    ] = await Promise.all([
      this.prisma.studentInterest.findMany({
        where: { studentId: student.id },
        select: { interest: true },
      }),
      this.prisma.socialFollow.findMany({
        where: { followerId: student.userId },
        select: { followingId: true },
      }),
      this.prisma.clubMembership.findMany({
        where: { studentId: student.id },
        select: { clubId: true, status: true },
      }),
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
                AND: [
                  {
                    OR: [
                      { user: { fullName: { contains: q, mode: 'insensitive' } } },
                      { city: { contains: q, mode: 'insensitive' } },
                      { bio: { contains: q, mode: 'insensitive' } },
                      { interests: { some: { interest: { contains: q, mode: 'insensitive' } } } },
                    ],
                  },
                ],
              }
            : {}),
        },
        take: 30,
        select: {
          id: true,
          userId: true,
          username: true,
          bio: true,
          city: true,
          studentClass: true,
          section: true,
          school: { select: { name: true } },
          user: { select: { fullName: true } },
          interests: { select: { interest: true } },
          skills: { where: { isVerified: true }, select: { name: true } },
          _count: { select: { achievements: { where: { status: 'VERIFIED' } } } },
        },
      }),
      this.prisma.school.findMany({
        where: {
          status: SchoolStatus.APPROVED,
          ...(q
            ? {
                OR: [
                  { name: { contains: q, mode: 'insensitive' } },
                  { city: { contains: q, mode: 'insensitive' } },
                  { board: { contains: q, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        take: 24,
        select: {
          id: true,
          name: true,
          city: true,
          state: true,
          board: true,
          schoolType: true,
          description: true,
          _count: {
            select: {
              clubs: { where: { status: 'ACTIVE' } },
              events: { where: { status: 'PUBLISHED' } },
            },
          },
        },
      }),
      this.prisma.schoolClub.findMany({
        where: {
          schoolId: student.school.id,
          status: 'ACTIVE',
          ...(q
            ? {
                OR: [
                  { name: { contains: q, mode: 'insensitive' } },
                  { category: { contains: q, mode: 'insensitive' } },
                  { description: { contains: q, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        take: 24,
        include: {
          school: { select: { name: true } },
          coordinator: { select: { user: { select: { fullName: true } } } },
          _count: {
            select: {
              memberships: { where: { status: 'APPROVED' } },
              activities: true,
            },
          },
        },
      }),
      this.prisma.studentProject.findMany({
        where: {
          OR: [
            { visibility: VisibilityScope.PUBLIC },
            { schoolId: student.school.id, visibility: VisibilityScope.SCHOOL },
          ],
          ...(q
            ? {
                AND: [
                  {
                    OR: [
                      { title: { contains: q, mode: 'insensitive' } },
                      { category: { contains: q, mode: 'insensitive' } },
                      { description: { contains: q, mode: 'insensitive' } },
                    ],
                  },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: {
          student: {
            select: {
              userId: true,
              user: { select: { fullName: true } },
              school: { select: { name: true } },
            },
          },
        },
      }),
      this.prisma.socialPost.findMany({
        where: {
          postType: 'PROJECT',
          moderationStatus: PostModerationStatus.ACTIVE,
          OR: [
            { visibility: VisibilityScope.PUBLIC },
            { schoolId: student.school.id, visibility: VisibilityScope.SCHOOL },
          ],
          ...(q ? { content: { contains: q, mode: 'insensitive' } } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: {
          _count: { select: { reactions: true, comments: true, saves: true } },
          reactions: { where: { userId: student.userId }, select: { id: true } },
          saves: { where: { userId: student.userId }, select: { id: true } },
        },
      }),
    ]);

    const feedAuthorIds = Array.from(new Set(feedProjects.map((p) => p.authorId)));
    const feedAuthors =
      feedAuthorIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: feedAuthorIds } },
            select: {
              id: true,
              fullName: true,
              studentProfile: { select: { school: { select: { name: true } } } },
              teacherProfile: { select: { school: { select: { name: true } } } },
            },
          })
        : [];
    const feedAuthorMap = new Map(feedAuthors.map((a) => [a.id, a]));

    const myInterests = myInterestsRows.map((i) => i.interest);
    const myInterestSet = new Set(myInterests.map((i) => i.toLowerCase()));
    const followingSet = new Set(myFollows.map((f) => f.followingId));
    const clubStatusMap = new Map(myClubMemberships.map((m) => [m.clubId, m.status]));

    const mappedStudents = students.map((s) => {
      const interests = s.interests.map((i) => i.interest);
      const sharedInterests = interests.filter((i) => myInterestSet.has(i.toLowerCase()));
      return {
        id: s.id,
        userId: s.userId,
        displayName: s.user.fullName || s.username || 'Student',
        schoolName: s.school?.name ?? null,
        studentClass: s.studentClass,
        section: s.section,
        city: s.city,
        bio: s.bio,
        interests,
        verifiedSkills: s.skills.map((sk) => sk.name),
        achievementCount: s._count.achievements,
        isFollowing: followingSet.has(s.userId),
        sharedInterests,
      };
    });

    const mappedSchools = schools.map((sc) => ({
      id: sc.id,
      name: sc.name,
      city: sc.city,
      state: sc.state,
      board: sc.board,
      schoolType: sc.schoolType,
      description: sc.description,
      clubCount: sc._count.clubs,
      eventCount: sc._count.events,
    }));

    const mappedClubs = clubs.map((c) => ({
      id: c.id,
      name: c.name,
      category: c.category,
      description: c.description,
      schoolName: c.school.name,
      coordinatorName: c.coordinator?.user.fullName ?? null,
      memberCount: c._count.memberships,
      activityCount: c._count.activities,
      membershipType: c.membershipType,
      myStatus: clubStatusMap.get(c.id) ?? 'NONE',
    }));

    const mappedProjects = [
      ...feedProjects.map((fp) => {
        const author = feedAuthorMap.get(fp.authorId);
        const firstLine = fp.content.split('\n')[0].slice(0, 72);
        return {
          id: fp.id,
          source: 'FEED' as const,
          title: firstLine || 'Project Showcase',
          category: 'PROJECT',
          description: fp.content,
          authorId: fp.authorId,
          authorName: author?.fullName || 'Student',
          schoolName:
            author?.studentProfile?.school?.name ?? author?.teacherProfile?.school?.name ?? null,
          externalUrl: null,
          mediaFileIds: fp.mediaFileIds,
          likesCount: fp._count.reactions,
          commentsCount: fp._count.comments,
          isLiked: fp.reactions.length > 0,
          isSaved: fp.saves.length > 0,
          createdAt: fp.createdAt,
        };
      }),
      ...passportProjects.map((pp) => ({
        id: pp.id,
        source: 'PASSPORT' as const,
        title: pp.title,
        shortDescription: pp.shortDescription ?? null,
        category: pp.category,
        description: pp.description ?? '',
        authorId: pp.student.userId,
        authorName: pp.student.user.fullName || 'Student',
        schoolName: pp.student.school?.name ?? null,
        projectStage: pp.projectStage,
        verificationStatus: pp.verificationStatus,
        projectSource: pp.projectSource,
        relatedActivityName: pp.relatedActivityName ?? null,
        startDate: pp.startDate,
        completedAt: pp.completedAt,
        isTeamProject: pp.isTeamProject,
        teamMembers: pp.teamMembers ?? [],
        roleInProject: pp.roleInProject ?? null,
        problemStatement: pp.problemStatement ?? null,
        objective: pp.objective ?? null,
        methodology: pp.methodology ?? null,
        outcome: pp.outcome ?? null,
        skillsUsed: pp.skillsUsed ?? [],
        toolsTechnologies: pp.toolsTechnologies ?? [],
        relatedSubjects: pp.relatedSubjects ?? [],
        learningOutcomes: pp.learningOutcomes ?? [],
        thumbnailFileId: pp.thumbnailFileId ?? null,
        mediaFileIds: Array.from(
          new Set([
            ...(pp.thumbnailFileId ? [pp.thumbnailFileId] : []),
            ...(pp.mediaFileIds ?? []),
          ]),
        ),
        projectMediaFileIds: pp.mediaFileIds ?? [],
        demoFileIds: pp.demoFileIds ?? [],
        docFileIds: pp.docFileIds ?? [],
        presentationFileIds: pp.presentationFileIds ?? [],
        videoUrl: pp.videoUrl ?? null,
        externalUrl: pp.externalUrl,
        githubUrl: pp.githubUrl ?? null,
        verifiedByRole: pp.verifiedByRole ?? null,
        verifiedAt: pp.verifiedAt ?? null,
        reviewerRemarks: pp.reviewerRemarks ?? null,
        verificationScope: pp.verificationScope ?? null,
        evidenceReviewed: pp.evidenceReviewed ?? false,
        isFeatured: pp.isFeatured ?? false,
        projectStatus: pp.status,
        visibility: pp.visibility,
        updatedAt: pp.updatedAt,
        likesCount: 0,
        commentsCount: 0,
        isLiked: false,
        isSaved: false,
        createdAt: pp.createdAt,
      })),
    ];

    const teachers = await this.prisma.teacherProfile.findMany({
      where: {
        status: 'APPROVED',
        ...(q
          ? {
              OR: [
                { user: { fullName: { contains: q, mode: 'insensitive' } } },
                { school: { name: { contains: q, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      take: 40,
      select: {
        id: true,
        userId: true,
        school: { select: { name: true } },
        user: { select: { fullName: true } },
      },
    });
    const teacherUserIds = teachers.map((t) => t.userId);
    const teacherFollowReqs =
      teacherUserIds.length > 0
        ? await this.prisma.socialFollowRequest.findMany({
            where: {
              requesterId: student.userId,
              targetId: { in: teacherUserIds },
            },
            select: { targetId: true, status: true },
          })
        : [];
    const teacherReqMap = new Map(teacherFollowReqs.map((r) => [r.targetId, r.status]));
    const mappedTeachers = teachers.map((t) => ({
      id: t.id,
      userId: t.userId,
      displayName: t.user.fullName || 'Teacher',
      schoolName: t.school?.name ?? null,
      followStatus: followingSet.has(t.userId)
        ? 'ACCEPTED'
        : (teacherReqMap.get(t.userId) ?? 'NONE'),
    }));

    return {
      myInterests,
      students: mappedStudents,
      teachers: mappedTeachers,
      schools: mappedSchools,
      clubs: mappedClubs,
      projects: mappedProjects,
      filters: {
        boards: Array.from(new Set(mappedSchools.map((s) => s.board).filter(Boolean) as string[])),
        clubCategories: Array.from(new Set(mappedClubs.map((c) => c.category))),
        projectCategories: Array.from(new Set(mappedProjects.map((p) => p.category))),
        interests: Array.from(new Set(mappedStudents.flatMap((s) => s.interests))),
      },
    };
  }

  async requestFollowTeacher(student: StudentContext, teacherUserId: string) {
    const teacher = await this.prisma.teacherProfile.findFirst({
      where: { userId: teacherUserId, status: 'APPROVED' },
      select: { id: true, userId: true, schoolId: true, user: { select: { fullName: true } } },
    });
    if (!teacher) {
      throw new NotFoundException('Teacher not found');
    }

    const existing = await this.prisma.socialFollowRequest.findUnique({
      where: {
        requesterId_targetId: {
          requesterId: student.userId,
          targetId: teacherUserId,
        },
      },
    });
    if (existing && existing.status === 'ACCEPTED') {
      return { status: 'ACCEPTED' };
    }
    if (existing && existing.status === 'PENDING') {
      return { status: 'PENDING' };
    }

    const req = await this.prisma.socialFollowRequest.upsert({
      where: {
        requesterId_targetId: {
          requesterId: student.userId,
          targetId: teacherUserId,
        },
      },
      update: { status: 'PENDING' },
      create: {
        requesterId: student.userId,
        targetId: teacherUserId,
        status: 'PENDING',
      },
    });

    await this.notifications
      .create({
        schoolId: teacher.schoolId,
        recipientId: teacher.userId,
        type: 'TEACHER_FOLLOW_REQUEST',
        title: 'New Student Follow Request',
        message: 'A student sent you a follow request on Skiilskuul.',
        entityType: 'SocialFollowRequest',
        entityId: req.id,
        actionUrl: '/teacher/dashboard',
      })
      .catch(() => undefined);

    return { status: 'PENDING' };
  }

  async getTeacherProfileForStudent(student: StudentContext, teacherUserId: string) {
    const accepted = await this.prisma.socialFollowRequest.findFirst({
      where: {
        requesterId: student.userId,
        targetId: teacherUserId,
        status: 'ACCEPTED',
      },
    });
    const directFollow = await this.prisma.socialFollow.findUnique({
      where: {
        followerId_followingId: {
          followerId: student.userId,
          followingId: teacherUserId,
        },
      },
    });
    if (!accepted && !directFollow) {
      throw new ForbiddenException(
        'Follow request must be accepted by the teacher before viewing their profile.',
      );
    }

    const teacher = await this.prisma.teacherProfile.findFirst({
      where: { userId: teacherUserId, status: 'APPROVED' },
      select: {
        id: true,
        userId: true,
        designation: true,
        subject: true,
        bio: true,
        school: { select: { name: true, city: true, board: true } },
        user: { select: { fullName: true } },
      },
    });
    if (!teacher) {
      throw new NotFoundException('Teacher profile not found');
    }

    return {
      id: teacher.id,
      userId: teacher.userId,
      displayName: teacher.user.fullName || 'Teacher',
      schoolName: teacher.school?.name ?? null,
      city: teacher.school?.city ?? null,
      board: teacher.school?.board ?? null,
      designation: teacher.designation ?? null,
      subjects: teacher.subject ? [teacher.subject] : [],
      bio: teacher.bio ?? null,
    };
  }

  async getStudentSkillfolio(viewer: StudentContext, targetStudentId: string) {
    const target = await this.prisma.studentProfile.findFirst({
      where: {
        id: targetStudentId,
        status: StudentStatus.APPROVED,
        isActiveInSchool: true,
        OR: [
          { profileVisibility: VisibilityScope.PUBLIC },
          { schoolId: viewer.school.id, profileVisibility: VisibilityScope.SCHOOL },
          { id: viewer.id },
        ],
      },
      select: {
        id: true,
        userId: true,
        username: true,
        bio: true,
        city: true,
        studentClass: true,
        section: true,
        schoolId: true,
        school: { select: { name: true } },
        user: { select: { fullName: true } },
        interests: { select: { interest: true }, orderBy: { interest: 'asc' } },
      },
    });

    if (!target) {
      throw new NotFoundException('Student Skillfolio not found or not visible to you');
    }

    const visibilityWhere =
      target.id === viewer.id
        ? {}
        : {
            OR: [
              { visibility: VisibilityScope.PUBLIC },
              ...(target.schoolId === viewer.school.id
                ? [{ visibility: VisibilityScope.SCHOOL }]
                : []),
            ],
          };

    const [skills, projects, certificates, achievements, badges] = await Promise.all([
      this.prisma.studentSkill.findMany({
        where: { studentId: target.id },
        orderBy: [{ isVerified: 'desc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          category: true,
          description: true,
          isVerified: true,
          verifiedAt: true,
        },
      }),
      this.prisma.studentProject.findMany({
        where: { studentId: target.id, ...visibilityWhere },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.studentCertificate.findMany({
        where: { studentId: target.id, ...visibilityWhere },
        orderBy: { issueDate: 'desc' },
        select: {
          id: true,
          title: true,
          category: true,
          issuingOrganization: true,
          issuerName: true,
          credentialId: true,
          issueDate: true,
          expiryDate: true,
          certificateLevel: true,
          certificateFileId: true,
          credentialUrl: true,
          description: true,
          visibility: true,
          status: true,
        },
      }),
      this.prisma.achievement.findMany({
        where: { studentId: target.id, NOT: { title: { startsWith: '[CERTIFICATE] ' } } },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          category: true,
          description: true,
          status: true,
          achievementDate: true,
          evidenceFileId: true,
        },
      }),
      this.prisma.studentBadgeAward.findMany({
        where: { studentId: target.id },
        orderBy: { issuedAt: 'desc' },
        include: {
          badge: {
            select: {
              id: true,
              name: true,
              category: true,
              description: true,
              icon: true,
            },
          },
        },
      }),
    ]);

    return {
      student: {
        id: target.id,
        userId: target.userId,
        displayName: target.user.fullName || target.username || 'Student',
        schoolName: target.school?.name ?? null,
        studentClass: target.studentClass,
        section: target.section,
        city: target.city,
        bio: target.bio,
        interests: target.interests.map((i) => i.interest),
      },
      skills: skills.map((sk) => ({ ...sk, proficiency: null, verifiedByRole: null })),
      projects: projects.map((pp) => ({
        id: pp.id,
        source: 'PASSPORT' as const,
        title: pp.title,
        shortDescription: pp.shortDescription ?? null,
        category: pp.category,
        description: pp.description ?? '',
        authorId: target.userId,
        authorName: target.user.fullName || 'Student',
        schoolName: target.school?.name ?? null,
        projectStage: pp.projectStage,
        verificationStatus: pp.verificationStatus,
        projectSource: pp.projectSource,
        relatedActivityName: pp.relatedActivityName ?? null,
        startDate: pp.startDate,
        completedAt: pp.completedAt,
        isTeamProject: pp.isTeamProject,
        teamMembers: pp.teamMembers ?? [],
        roleInProject: pp.roleInProject ?? null,
        problemStatement: pp.problemStatement ?? null,
        objective: pp.objective ?? null,
        methodology: pp.methodology ?? null,
        outcome: pp.outcome ?? null,
        skillsUsed: pp.skillsUsed ?? [],
        toolsTechnologies: pp.toolsTechnologies ?? [],
        relatedSubjects: pp.relatedSubjects ?? [],
        learningOutcomes: pp.learningOutcomes ?? [],
        thumbnailFileId: pp.thumbnailFileId ?? null,
        mediaFileIds: Array.from(
          new Set([
            ...(pp.thumbnailFileId ? [pp.thumbnailFileId] : []),
            ...(pp.mediaFileIds ?? []),
          ]),
        ),
        projectMediaFileIds: pp.mediaFileIds ?? [],
        demoFileIds: pp.demoFileIds ?? [],
        docFileIds: pp.docFileIds ?? [],
        presentationFileIds: pp.presentationFileIds ?? [],
        videoUrl: pp.videoUrl ?? null,
        externalUrl: pp.externalUrl,
        githubUrl: pp.githubUrl ?? null,
        verifiedByRole: pp.verifiedByRole ?? null,
        verifiedAt: pp.verifiedAt ?? null,
        reviewerRemarks: pp.reviewerRemarks ?? null,
        verificationScope: pp.verificationScope ?? null,
        evidenceReviewed: pp.evidenceReviewed ?? false,
        isFeatured: pp.isFeatured ?? false,
        projectStatus: pp.status,
        visibility: pp.visibility,
        createdAt: pp.createdAt,
        updatedAt: pp.updatedAt,
        likesCount: 0,
        commentsCount: 0,
        isLiked: false,
        isSaved: false,
      })),
      certificates,
      achievements: achievements.map((a) => ({
        id: a.id,
        title: a.title,
        category: a.category,
        description: a.description,
        status: a.status,
        achievedAt: a.achievementDate,
        evidenceFileIds: a.evidenceFileId ? [a.evidenceFileId] : [],
        externalUrl: null,
      })),
      badges: badges.map((b) => ({
        id: b.id,
        name: b.badge.name,
        category: b.badge.category,
        description: b.badge.description,
        icon: b.badge.icon,
        awardedAt: b.issuedAt,
      })),
    };
  }

  // ---- Safe Relationship-Scoped Messaging ----

  async listEligibleRecipients(student: StudentContext, search?: string) {
    const q = search?.trim();
    const blocks = await this.prisma.userBlock.findMany({
      where: {
        OR: [{ blockerId: student.userId }, { blockedId: student.userId }],
      },
      select: { blockerId: true, blockedId: true },
    });
    const blockedIds = new Set(
      blocks.flatMap((b) => [b.blockerId, b.blockedId]).filter((id) => id !== student.userId),
    );

    const [peers, teachers] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where: {
          schoolId: student.school.id,
          status: StudentStatus.APPROVED,
          isActiveInSchool: true,
          NOT: { userId: { in: [student.userId, ...Array.from(blockedIds)] } },
          ...(q ? { user: { fullName: { contains: q, mode: 'insensitive' } } } : {}),
        },
        take: 40,
        select: {
          userId: true,
          studentClass: true,
          section: true,
          user: { select: { fullName: true } },
        },
      }),
      this.prisma.teacherProfile.findMany({
        where: {
          schoolId: student.school.id,
          status: 'APPROVED',
          isActiveInSchool: true,
          NOT: { userId: { in: [student.userId, ...Array.from(blockedIds)] } },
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
        ...teachers.map((t) => ({
          userId: t.userId,
          fullName: t.user.fullName || 'Teacher',
          role: 'TEACHER' as const,
          subtitle: [t.subject, t.department].filter(Boolean).join(' · ') || 'Approved Teacher',
          schoolName: student.school.name,
        })),
        ...peers.map((p) => ({
          userId: p.userId,
          fullName: p.user.fullName || 'Student',
          role: 'STUDENT' as const,
          subtitle: p.studentClass
            ? `Class ${p.studentClass}${p.section ? `-${p.section}` : ''}`
            : 'Approved Peer',
          schoolName: student.school.name,
        })),
      ],
    };
  }

  async listConversations(student: StudentContext, search?: string) {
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

    const allUserIds = Array.from(
      new Set(memberships.flatMap((m) => m.conversation.members.map((mb) => mb.userId))),
    );
    const users =
      allUserIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: allUserIds } },
            select: { id: true, fullName: true, role: true },
          })
        : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    const unreadCounts = await Promise.all(
      memberships.map((m) =>
        this.prisma.message.count({
          where: {
            conversationId: m.conversation.id,
            senderId: { not: student.userId },
            ...(m.lastReadAt ? { createdAt: { gt: m.lastReadAt } } : {}),
          },
        }),
      ),
    );

    const q = search?.trim().toLowerCase();
    const mapped = memberships
      .map((m, idx) => {
        const participants = m.conversation.members.map((mb) => {
          const u = userMap.get(mb.userId);
          return {
            userId: mb.userId,
            fullName: u?.fullName || 'Member',
            role: u?.role === 'TEACHER' ? 'TEACHER' : 'STUDENT',
            isMe: mb.userId === student.userId,
          };
        });
        const others = participants.filter((p) => !p.isMe);
        const displayTitle =
          m.conversation.title || others.map((o) => o.fullName).join(', ') || m.conversation.type;
        const lastMsg = m.conversation.messages[0] ?? null;
        return {
          id: m.conversation.id,
          type: m.conversation.type,
          title: m.conversation.title,
          displayTitle,
          schoolName: student.school.name,
          memberCount: m.conversation.members.length,
          participants,
          unreadCount: unreadCounts[idx],
          lastMessage: lastMsg
            ? (() => {
                const parsed = parseSharedMessage(lastMsg.content);
                return {
                  id: lastMsg.id,
                  senderId: lastMsg.senderId,
                  content: parsed ? formatSharedPreviewLabel(parsed) : lastMsg.content,
                  createdAt: lastMsg.createdAt,
                };
              })()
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

    return { conversations: mapped };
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

    // Deduplicate 1-to-1 DIRECT conversations so users always reopen their existing chat
    if (input.type === ConversationType.DIRECT && uniqueTargets.length === 1) {
      const otherId = uniqueTargets[0];
      const existing = await this.prisma.conversation.findFirst({
        where: {
          schoolId: student.school.id,
          type: ConversationType.DIRECT,
          AND: [
            { members: { some: { userId: student.userId } } },
            { members: { some: { userId: otherId } } },
          ],
        },
        include: { members: { select: { userId: true } } },
      });
      if (existing && existing.members.length === 2) {
        return existing;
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

    const resolvedMessages = await Promise.all(
      messages.map(async (m) => {
        const sender = userMap.get(m.senderId);
        const parsed = parseSharedMessage(m.content);
        const sharedContent = parsed
          ? await resolveSharedContentForViewer(
              this.prisma,
              student.userId,
              student.school.id,
              parsed,
            )
          : null;
        return {
          id: m.id,
          senderId: m.senderId,
          senderName: sender?.fullName || 'Member',
          senderRole: sender?.role === 'TEACHER' ? 'TEACHER' : 'STUDENT',
          isMine: m.senderId === student.userId,
          content: parsed ? (parsed.note ?? '') : m.content,
          attachmentFileId: m.attachmentFileId,
          sharedContent,
          createdAt: m.createdAt,
        };
      }),
    );

    return {
      conversation: conversation
        ? {
            id: conversation.id,
            type: conversation.type,
            title: conversation.title,
            schoolName: student.school.name,
            participants: conversation.members.map((mb) => {
              const u = userMap.get(mb.userId);
              return {
                userId: mb.userId,
                fullName: u?.fullName || 'Member',
                role: u?.role === 'TEACHER' ? 'TEACHER' : 'STUDENT',
                isMe: mb.userId === student.userId,
              };
            }),
          }
        : null,
      messages: resolvedMessages,
    };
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

    const msg = await this.prisma.message.create({
      data: {
        conversationId,
        senderId: student.userId,
        content: content.trim(),
        attachmentFileId: attachmentFileId || null,
      },
    });

    await this.prisma.conversationMember.update({
      where: { id: member.id },
      data: { lastReadAt: new Date() },
    });

    // Notify other conversation members (never self)
    const others = await this.prisma.conversationMember.findMany({
      where: { conversationId, NOT: { userId: student.userId } },
      select: { userId: true },
    });
    if (others.length > 0) {
      void this.notifications
        .createMany(
          others.map((o) => ({
            schoolId: student.school.id,
            recipientId: o.userId,
            type: 'NEW_MESSAGE',
            title: 'New Message',
            message: 'You received a new school-scoped message in Messages.',
            entityType: 'Conversation',
            entityId: conversationId,
          })),
        )
        .catch(() => undefined);
    }

    return msg;
  }

  async deleteMessage(student: StudentContext, messageId: string) {
    const existing = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!existing) throw new NotFoundException('Message not found');
    if (existing.senderId !== student.userId) {
      throw new ForbiddenException('You can only delete your own messages');
    }
    await this.prisma.message.delete({ where: { id: messageId } });
    return { deleted: true };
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
