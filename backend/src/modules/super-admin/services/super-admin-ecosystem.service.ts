import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ClubStatus,
  CompetitionStatus,
  EventStatus,
  PlatformContentStatus,
  PostModerationStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { dispatchEventLifecycleNotifications } from '../../school-admin/services/event-notifications.util';
import {
  CreatePlatformCompetitionDto,
  ModeratePostDto,
  UpdatePlatformCompetitionDto,
  UpsertPlatformContentDto,
} from '../dto/super-admin.dto';
import type { SuperAdminContext } from '../super-admin.guard';
import { SuperAdminAuditService } from './super-admin-audit.service';

@Injectable()
export class SuperAdminEcosystemService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SuperAdminAuditService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---- PLATFORM CONTENT ----
  async listContent(params: {
    search?: string;
    status?: PlatformContentStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.PlatformContentWhereInput = {
      ...(params.status ? { status: params.status } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { title: { contains: params.search.trim(), mode: 'insensitive' } },
              { category: { contains: params.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.platformContent.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.platformContent.count({ where }),
    ]);
    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async createContent(actor: SuperAdminContext, dto: UpsertPlatformContentDto) {
    const status = dto.status ?? PlatformContentStatus.DRAFT;
    const created = await this.prisma.platformContent.create({
      data: {
        title: dto.title.trim(),
        contentType: dto.contentType.trim(),
        category: dto.category.trim(),
        summary: dto.summary?.trim() || null,
        body: dto.body,
        mediaUrl: dto.mediaUrl?.trim() || null,
        visibility: dto.visibility ?? 'PUBLIC',
        status,
        authorId: actor.userId,
        publishedAt: status === PlatformContentStatus.PUBLISHED ? new Date() : null,
      },
    });
    await this.audit.log({
      actor,
      action: 'CREATE_PLATFORM_CONTENT',
      moduleKey: 'content',
      entityType: 'PlatformContent',
      entityId: created.id,
      summary: `Created platform content "${created.title}" (${created.status})`,
    });
    return created;
  }

  async updateContentStatus(actor: SuperAdminContext, id: string, status: PlatformContentStatus) {
    const existing = await this.prisma.platformContent.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Content item not found');
    const updated = await this.prisma.platformContent.update({
      where: { id },
      data: {
        status,
        ...(status === PlatformContentStatus.PUBLISHED
          ? { publishedAt: new Date(), approvedById: actor.userId }
          : {}),
      },
    });
    await this.audit.log({
      actor,
      action: `CONTENT_STATUS_${status}`,
      moduleKey: 'content',
      entityType: 'PlatformContent',
      entityId: id,
      summary: `Changed content "${existing.title}" status to ${status}`,
      beforeData: { status: existing.status },
      afterData: { status },
    });
    return updated;
  }

  // ---- SOCIAL FEED MODERATION ----
  async listSocialPosts(params: {
    search?: string;
    status?: PostModerationStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.SocialPostWhereInput = {
      ...(params.status ? { moderationStatus: params.status } : {}),
      ...(params.search?.trim()
        ? { content: { contains: params.search.trim(), mode: 'insensitive' } }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.socialPost.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { _count: { select: { comments: true, reactions: true } } },
      }),
      this.prisma.socialPost.count({ where }),
    ]);
    const authorIds = Array.from(new Set(items.map((p) => p.authorId)));
    const allMediaIds = Array.from(new Set(items.flatMap((p) => p.mediaFileIds)));
    const postIds = items.map((p) => p.id);

    const [authors, files, reportGroups] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: authorIds } },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          studentProfile: { select: { school: { select: { name: true } } } },
          teacherProfile: { select: { school: { select: { name: true } } } },
        },
      }),
      allMediaIds.length > 0
        ? this.prisma.storedFile.findMany({
            where: { id: { in: allMediaIds } },
            select: {
              id: true,
              originalName: true,
              mimeType: true,
              sizeBytes: true,
              category: true,
            },
          })
        : Promise.resolve([]),
      postIds.length > 0
        ? this.prisma.contentReport.groupBy({
            by: ['entityId'],
            where: { entityType: 'SocialPost', entityId: { in: postIds } },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);

    const authorMap = new Map(authors.map((a) => [a.id, a]));
    const fileMap = new Map(files.map((f) => [f.id, f]));
    const reportCountMap = new Map(reportGroups.map((r) => [r.entityId, r._count._all]));

    return {
      items: items.map((p) => {
        const author = authorMap.get(p.authorId) ?? null;
        const schoolName =
          author?.studentProfile?.school?.name ?? author?.teacherProfile?.school?.name ?? null;
        const media = p.mediaFileIds.map((id, order) => {
          const f = fileMap.get(id);
          return f
            ? {
                id: f.id,
                originalName: f.originalName,
                mimeType: f.mimeType,
                sizeBytes: f.sizeBytes,
                category: f.category,
                mediaType: f.mimeType.startsWith('video/') ? 'VIDEO' : 'IMAGE',
                order,
                available: true,
              }
            : {
                id,
                originalName: 'Unavailable media',
                mimeType: 'application/octet-stream',
                sizeBytes: 0,
                category: 'UNKNOWN',
                mediaType: 'MISSING',
                order,
                available: false,
              };
        });
        return {
          ...p,
          author: author
            ? {
                id: author.id,
                fullName: author.fullName,
                email: author.email,
                role: author.role,
                schoolName,
              }
            : null,
          media,
          reportCount: reportCountMap.get(p.id) ?? 0,
        };
      }),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async getSocialPostDetail(postId: string) {
    const post = await this.prisma.socialPost.findUnique({
      where: { id: postId },
      include: { _count: { select: { comments: true, reactions: true, saves: true } } },
    });
    if (!post) throw new NotFoundException('Social post not found');

    const [author, files, reports, moderationHistory] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: post.authorId },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          studentProfile: {
            select: {
              studentClass: true,
              section: true,
              school: { select: { name: true, code: true } },
            },
          },
          teacherProfile: {
            select: {
              department: true,
              subject: true,
              school: { select: { name: true, code: true } },
            },
          },
        },
      }),
      post.mediaFileIds.length > 0
        ? this.prisma.storedFile.findMany({
            where: { id: { in: post.mediaFileIds } },
            select: {
              id: true,
              originalName: true,
              mimeType: true,
              sizeBytes: true,
              category: true,
              createdAt: true,
            },
          })
        : Promise.resolve([]),
      this.prisma.contentReport.findMany({
        where: { entityType: 'SocialPost', entityId: postId },
        orderBy: { createdAt: 'desc' },
        select: { id: true, category: true, reason: true, status: true, createdAt: true },
      }),
      this.prisma.platformAuditLog.findMany({
        where: { entityType: 'SocialPost', entityId: postId },
        orderBy: { createdAt: 'desc' },
        take: 25,
        select: {
          id: true,
          actorEmail: true,
          action: true,
          summary: true,
          reason: true,
          createdAt: true,
        },
      }),
    ]);

    const fileMap = new Map(files.map((f) => [f.id, f]));
    const media = post.mediaFileIds.map((id, order) => {
      const f = fileMap.get(id);
      return f
        ? {
            id: f.id,
            originalName: f.originalName,
            mimeType: f.mimeType,
            sizeBytes: f.sizeBytes,
            category: f.category,
            mediaType: f.mimeType.startsWith('video/') ? 'VIDEO' : 'IMAGE',
            order,
            available: true,
          }
        : {
            id,
            originalName: 'Unavailable media',
            mimeType: 'application/octet-stream',
            sizeBytes: 0,
            category: 'UNKNOWN',
            mediaType: 'MISSING',
            order,
            available: false,
          };
    });

    const hashtags = Array.from(
      new Set((post.content.match(/#([a-zA-Z0-9_]{2,40})/g) ?? []).map((t) => t.toLowerCase())),
    );
    const schoolName =
      author?.studentProfile?.school?.name ?? author?.teacherProfile?.school?.name ?? null;

    return {
      ...post,
      hashtags,
      author: author
        ? {
            id: author.id,
            fullName: author.fullName,
            email: author.email,
            role: author.role,
            schoolName,
          }
        : null,
      media,
      reports,
      moderationHistory,
    };
  }

  async moderatePost(actor: SuperAdminContext, postId: string, dto: ModeratePostDto) {
    const existing = await this.prisma.socialPost.findUnique({ where: { id: postId } });
    if (!existing) throw new NotFoundException('Social post not found');
    const updated = await this.prisma.socialPost.update({
      where: { id: postId },
      data: { moderationStatus: dto.status },
    });
    await this.audit.log({
      actor,
      action: `MODERATE_POST_${dto.status}`,
      moduleKey: 'social_feed',
      entityType: 'SocialPost',
      entityId: postId,
      summary: `Moderated social post from ${existing.moderationStatus} to ${dto.status}`,
      reason: dto.reason,
      beforeData: { moderationStatus: existing.moderationStatus },
      afterData: { moderationStatus: dto.status },
    });
    return updated;
  }

  // ---- COMMUNITIES & CLUBS (Shared SchoolClub model) ----
  async listClubs(params: {
    search?: string;
    schoolId?: string;
    status?: ClubStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.SchoolClubWhereInput = {
      ...(params.schoolId ? { schoolId: params.schoolId } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { name: { contains: params.search.trim(), mode: 'insensitive' } },
              { category: { contains: params.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.schoolClub.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          school: { select: { id: true, name: true, code: true } },
          coordinator: { include: { user: { select: { fullName: true, email: true } } } },
          _count: { select: { memberships: true, activities: true } },
        },
      }),
      this.prisma.schoolClub.count({ where }),
    ]);
    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async updateClubStatus(
    actor: SuperAdminContext,
    clubId: string,
    status: ClubStatus,
    reason?: string,
  ) {
    const existing = await this.prisma.schoolClub.findUnique({ where: { id: clubId } });
    if (!existing) throw new NotFoundException('Club not found');
    const updated = await this.prisma.schoolClub.update({
      where: { id: clubId },
      data: { status },
    });
    await this.audit.log({
      actor,
      action: `CLUB_STATUS_${status}`,
      moduleKey: 'clubs',
      entityType: 'SchoolClub',
      entityId: clubId,
      summary: `Changed club "${existing.name}" status to ${status}`,
      reason,
      beforeData: { status: existing.status },
      afterData: { status },
    });
    return updated;
  }

  // ---- LEARNING HUB OVERVIEW (Read-only governance — preserves teacher grading integrity) ----
  async listLearningActivities(params: {
    search?: string;
    schoolId?: string;
    activityType?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.LearningActivityWhereInput = {
      ...(params.schoolId ? { schoolId: params.schoolId } : {}),
      ...(params.activityType ? { activityType: params.activityType as never } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { title: { contains: params.search.trim(), mode: 'insensitive' } },
              { subject: { contains: params.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.learningActivity.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          school: { select: { id: true, name: true, code: true } },
          teacher: { include: { user: { select: { fullName: true, email: true } } } },
          _count: { select: { submissions: true, quizAttempts: true } },
        },
      }),
      this.prisma.learningActivity.count({ where }),
    ]);
    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  // ---- COMPETITIONS ----
  async listCompetitions(params: {
    search?: string;
    status?: CompetitionStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.CompetitionWhereInput = {
      ...(params.status ? { status: params.status } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { name: { contains: params.search.trim(), mode: 'insensitive' } },
              { organiserName: { contains: params.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.competition.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { _count: { select: { participations: true, results: true } } },
      }),
      this.prisma.competition.count({ where }),
    ]);
    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async createCompetition(actor: SuperAdminContext, dto: CreatePlatformCompetitionDto) {
    const created = await this.prisma.competition.create({
      data: {
        organiserName: dto.organiserName.trim(),
        name: dto.name.trim(),
        category: dto.category.trim(),
        description: dto.description?.trim() || null,
        rules: dto.rules?.trim() || null,
        eligibility: dto.eligibility?.trim() || null,
        participationType: dto.participationType ?? 'BOTH',
        registrationDeadline: new Date(dto.registrationDeadline),
        competitionDate: new Date(dto.competitionDate),
        venueOrLink: dto.venueOrLink?.trim() || null,
        maxTeamSize: dto.maxTeamSize ?? null,
        prizes: dto.prizes?.trim() || null,
        metadata: (dto.metadata as Prisma.InputJsonValue | undefined) ?? undefined,
        status: dto.status ?? CompetitionStatus.PUBLISHED,
      },
    });
    await this.audit.log({
      actor,
      action: 'CREATE_COMPETITION',
      moduleKey: 'competitions',
      entityType: 'Competition',
      entityId: created.id,
      summary: `Created competition "${created.name}"`,
    });
    return created;
  }

  async getCompetition(id: string) {
    const competition = await this.prisma.competition.findUnique({
      where: { id },
      include: {
        _count: { select: { participations: true, results: true } },
      },
    });
    if (!competition) throw new NotFoundException('Competition not found');
    return competition;
  }

  async updateCompetition(actor: SuperAdminContext, id: string, dto: UpdatePlatformCompetitionDto) {
    const existing = await this.prisma.competition.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Competition not found');
    const existingMeta =
      existing.metadata &&
      typeof existing.metadata === 'object' &&
      !Array.isArray(existing.metadata)
        ? (existing.metadata as Record<string, unknown>)
        : {};
    const mergedMeta =
      dto.metadata !== undefined ? { ...existingMeta, ...dto.metadata } : undefined;
    const updated = await this.prisma.competition.update({
      where: { id },
      data: {
        ...(dto.organiserName ? { organiserName: dto.organiserName.trim() } : {}),
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.category ? { category: dto.category.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.rules !== undefined ? { rules: dto.rules.trim() || null } : {}),
        ...(dto.eligibility !== undefined ? { eligibility: dto.eligibility.trim() || null } : {}),
        ...(dto.participationType ? { participationType: dto.participationType } : {}),
        ...(dto.registrationDeadline
          ? { registrationDeadline: new Date(dto.registrationDeadline) }
          : {}),
        ...(dto.competitionDate ? { competitionDate: new Date(dto.competitionDate) } : {}),
        ...(dto.venueOrLink !== undefined ? { venueOrLink: dto.venueOrLink.trim() || null } : {}),
        ...(dto.maxTeamSize !== undefined ? { maxTeamSize: dto.maxTeamSize ?? null } : {}),
        ...(dto.prizes !== undefined ? { prizes: dto.prizes.trim() || null } : {}),
        ...(mergedMeta !== undefined ? { metadata: mergedMeta as Prisma.InputJsonValue } : {}),
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.isResultPublished !== undefined
          ? { isResultPublished: dto.isResultPublished }
          : {}),
      },
    });
    await this.audit.log({
      actor,
      action: 'UPDATE_COMPETITION',
      moduleKey: 'competitions',
      entityType: 'Competition',
      entityId: id,
      summary: `Updated competition "${existing.name}" (status: ${updated.status})`,
      beforeData: { status: existing.status, isResultPublished: existing.isResultPublished },
      afterData: { status: updated.status, isResultPublished: updated.isResultPublished },
    });
    return updated;
  }

  // ---- EVENTS ----
  async listEvents(params: {
    search?: string;
    schoolId?: string;
    status?: EventStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.SchoolEventWhereInput = {
      ...(params.schoolId ? { schoolId: params.schoolId } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { name: { contains: params.search.trim(), mode: 'insensitive' } },
              { category: { contains: params.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.schoolEvent.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { startDate: 'desc' },
        include: {
          school: { select: { id: true, name: true, code: true } },
          _count: { select: { registrations: true, invitations: true } },
        },
      }),
      this.prisma.schoolEvent.count({ where }),
    ]);
    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async updateEventStatus(
    actor: SuperAdminContext,
    eventId: string,
    status: EventStatus,
    reason?: string,
  ) {
    const existing = await this.prisma.schoolEvent.findUnique({
      where: { id: eventId },
      include: { school: { select: { id: true, name: true, adminId: true } } },
    });
    if (!existing) throw new NotFoundException('Event not found');

    const approvalPatch =
      status === EventStatus.PUBLISHED
        ? {
            approvalStatus: 'APPROVED' as const,
            approvalRemarks: reason?.trim() || null,
            reviewedById: actor.userId,
            reviewedAt: new Date(),
          }
        : status === EventStatus.REJECTED
          ? {
              approvalStatus: 'REJECTED' as const,
              approvalRemarks: reason?.trim() || null,
              reviewedById: actor.userId,
              reviewedAt: new Date(),
            }
          : {};

    const updated = await this.prisma.schoolEvent.update({
      where: { id: eventId },
      data: { status, ...approvalPatch },
    });

    await this.prisma.eventAuditLog.create({
      data: {
        eventId,
        actorId: actor.userId,
        action: `SUPER_ADMIN_STATUS_${status}`,
        details: { from: existing.status, to: status, reason: reason ?? null },
      },
    });

    if (existing.school?.adminId) {
      await this.prisma.notification.create({
        data: {
          schoolId: existing.school.id,
          recipientId: existing.school.adminId,
          type: `EVENT_${status}`,
          title: `Event ${status === EventStatus.PUBLISHED ? 'Approved & Published' : status}: ${existing.name}`,
          message:
            status === EventStatus.REJECTED
              ? `Your event "${existing.name}" was rejected${reason ? `: ${reason}` : '.'}`
              : `Super Admin updated "${existing.name}" status to ${status}.`,
          entityType: 'SchoolEvent',
          entityId: eventId,
          actionUrl: '/school-admin/events',
        },
      });
    }

    if (existing.school && existing.status !== status) {
      await dispatchEventLifecycleNotifications(this.prisma, this.notifications, {
        event: updated,
        school: { id: existing.school.id, name: existing.school.name },
        previousStatus: existing.status,
        nextStatus: status,
      });
    }

    await this.audit.log({
      actor,
      action: `EVENT_STATUS_${status}`,
      moduleKey: 'events',
      entityType: 'SchoolEvent',
      entityId: eventId,
      summary: `Changed event "${existing.name}" status to ${status}`,
      reason,
      beforeData: { status: existing.status },
      afterData: { status },
    });
    return updated;
  }

  async getEventPolicy() {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: 'events.require_approval' },
    });
    const val = setting?.value as { requireApproval?: boolean } | boolean | null;
    const requireApproval =
      typeof val === 'boolean'
        ? val
        : Boolean(val && typeof val === 'object' && val.requireApproval);
    return { requireApproval };
  }

  async updateEventPolicy(actor: SuperAdminContext, requireApproval: boolean) {
    await this.prisma.platformSetting.upsert({
      where: { key: 'events.require_approval' },
      update: {
        value: { requireApproval },
        updatedById: actor.userId,
      },
      create: {
        category: 'events',
        key: 'events.require_approval',
        value: { requireApproval },
        description: 'Require Super Admin approval before schools can publish events',
        updatedById: actor.userId,
      },
    });
    await this.audit.log({
      actor,
      action: 'EVENT_POLICY_UPDATED',
      moduleKey: 'events',
      entityType: 'PlatformSetting',
      entityId: 'events.require_approval',
      summary: `Set requireApproval for events to ${requireApproval}`,
      afterData: { requireApproval },
    });
    return { requireApproval };
  }

  async listGlobalEventCategories() {
    const categories = await this.prisma.eventCategory.findMany({
      where: { schoolId: null },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
    return { categories };
  }

  async createGlobalEventCategory(actor: SuperAdminContext, rawName: string) {
    const name = rawName.trim();
    if (name.length < 2 || name.length > 80) {
      throw new BadRequestException('Category name must be between 2 and 80 characters');
    }
    const existing = await this.prisma.eventCategory.findFirst({
      where: { schoolId: null, name: { equals: name, mode: 'insensitive' } },
    });
    if (existing) {
      throw new BadRequestException(`Global category "${existing.name}" already exists`);
    }
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 90);
    const category = await this.prisma.eventCategory.create({
      data: {
        name,
        slug,
        schoolId: null,
        createdById: actor.userId,
        isDefault: false,
        isActive: true,
      },
    });
    await this.audit.log({
      actor,
      action: 'GLOBAL_EVENT_CATEGORY_CREATED',
      moduleKey: 'events',
      entityType: 'EventCategory',
      entityId: category.id,
      summary: `Created global event category "${category.name}"`,
    });
    return { category };
  }

  async toggleGlobalEventCategory(actor: SuperAdminContext, id: string, isActive: boolean) {
    const cat = await this.prisma.eventCategory.findFirst({ where: { id, schoolId: null } });
    if (!cat) throw new NotFoundException('Global category not found');
    const updated = await this.prisma.eventCategory.update({
      where: { id },
      data: { isActive },
    });
    await this.audit.log({
      actor,
      action: 'GLOBAL_EVENT_CATEGORY_UPDATED',
      moduleKey: 'events',
      entityType: 'EventCategory',
      entityId: id,
      summary: `${isActive ? 'Enabled' : 'Disabled'} global event category "${cat.name}"`,
    });
    return { category: updated };
  }

  async listOrganisers(status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED') {
    const organisers = await this.prisma.competitionOrganiser.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { competitions: true } } },
    });
    return { organisers };
  }

  async createOrganiser(
    ctx: SuperAdminContext,
    input: {
      name: string;
      type?: string;
      contactPerson?: string;
      email: string;
      phone?: string;
      registrationInfo?: string;
    },
  ) {
    const organiser = await this.prisma.competitionOrganiser.create({
      data: {
        name: input.name.trim(),
        type: input.type?.trim() || 'EXTERNAL',
        contactPerson: input.contactPerson?.trim() || null,
        email: input.email.trim().toLowerCase(),
        phone: input.phone?.trim() || null,
        registrationInfo: input.registrationInfo?.trim() || null,
      },
    });
    await this.audit.log({
      actor: ctx,
      action: 'ORGANISER_CREATED',
      moduleKey: 'competitions',
      summary: `Created competition organiser "${organiser.name}"`,
      entityType: 'CompetitionOrganiser',
      entityId: organiser.id,
      afterData: { name: organiser.name, status: organiser.status },
    });
    return organiser;
  }

  async updateOrganiserStatus(
    ctx: SuperAdminContext,
    id: string,
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED',
    reason?: string,
  ) {
    const existing = await this.prisma.competitionOrganiser.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Competition organiser not found');
    const updated = await this.prisma.competitionOrganiser.update({
      where: { id },
      data: {
        status,
        rejectionReason:
          status === 'REJECTED' || status === 'SUSPENDED' ? reason?.trim() || null : null,
        verifiedById: status === 'APPROVED' ? ctx.userId : existing.verifiedById,
        verifiedAt: status === 'APPROVED' ? new Date() : existing.verifiedAt,
      },
    });
    await this.audit.log({
      actor: ctx,
      action: `ORGANISER_${status}`,
      moduleKey: 'competitions',
      summary: `Updated organiser "${existing.name}" status to ${status}`,
      entityType: 'CompetitionOrganiser',
      entityId: id,
      beforeData: { status: existing.status },
      afterData: { status, reason: reason ?? null },
    });
    return updated;
  }

  async listCompetitionJudges(competitionId: string) {
    const judges = await this.prisma.competitionJudge.findMany({
      where: { competitionId },
      orderBy: { createdAt: 'desc' },
    });
    return { judges };
  }

  async assignCompetitionJudge(ctx: SuperAdminContext, competitionId: string, userId: string) {
    const judge = await this.prisma.competitionJudge.upsert({
      where: { competitionId_userId: { competitionId, userId } },
      update: { isActive: true },
      create: { competitionId, userId, assignedById: ctx.userId },
    });
    await this.audit.log({
      actor: ctx,
      action: 'JUDGE_ASSIGNED',
      moduleKey: 'competitions',
      summary: `Assigned judge ${userId} to competition ${competitionId}`,
      entityType: 'CompetitionJudge',
      entityId: judge.id,
      afterData: { competitionId, userId },
    });
    return judge;
  }

  async listCompetitionCriteria(competitionId: string) {
    const criteria = await this.prisma.competitionEvaluationCriteria.findMany({
      where: { competitionId },
      orderBy: { orderIndex: 'asc' },
    });
    return { criteria };
  }

  async createCompetitionCriteria(
    ctx: SuperAdminContext,
    competitionId: string,
    input: {
      name: string;
      description?: string;
      maxMarks: number;
      weightage?: number;
      orderIndex?: number;
    },
  ) {
    if (input.maxMarks <= 0) throw new BadRequestException('maxMarks must be greater than 0');
    const created = await this.prisma.competitionEvaluationCriteria.create({
      data: {
        competitionId,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        maxMarks: input.maxMarks,
        weightage: input.weightage ?? null,
        orderIndex: input.orderIndex ?? 0,
      },
    });
    await this.audit.log({
      actor: ctx,
      action: 'CRITERIA_CREATED',
      moduleKey: 'competitions',
      summary: `Created scoring criteria "${created.name}" for competition ${competitionId}`,
      entityType: 'CompetitionEvaluationCriteria',
      entityId: created.id,
    });
    return created;
  }

  async getEvaluationProgress(competitionId: string) {
    const evaluations = await this.prisma.competitionEvaluation.findMany({
      where: { competitionId },
      include: { scores: true },
    });
    const submitted = evaluations.filter((e) => e.status === 'SUBMITTED');
    const avgScore =
      submitted.length > 0
        ? Number(
            (submitted.reduce((acc, e) => acc + (e.totalScore ?? 0), 0) / submitted.length).toFixed(
              2,
            ),
          )
        : null;
    return {
      total: evaluations.length,
      submitted: submitted.length,
      inProgress: evaluations.filter((e) => e.status === 'IN_PROGRESS').length,
      averageScore: avgScore,
      evaluations,
    };
  }
}
