import { Injectable, NotFoundException } from '@nestjs/common';
import {
  ClubStatus,
  CompetitionStatus,
  EventStatus,
  PlatformContentStatus,
  PostModerationStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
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
    const authors = await this.prisma.user.findMany({
      where: { id: { in: authorIds } },
      select: { id: true, fullName: true, email: true, role: true },
    });
    const authorMap = new Map(authors.map((a) => [a.id, a]));
    return {
      items: items.map((p) => ({ ...p, author: authorMap.get(p.authorId) ?? null })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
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

  async updateCompetition(actor: SuperAdminContext, id: string, dto: UpdatePlatformCompetitionDto) {
    const existing = await this.prisma.competition.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Competition not found');
    const updated = await this.prisma.competition.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.category ? { category: dto.category.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.rules !== undefined ? { rules: dto.rules.trim() || null } : {}),
        ...(dto.eligibility !== undefined ? { eligibility: dto.eligibility.trim() || null } : {}),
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
    const existing = await this.prisma.schoolEvent.findUnique({ where: { id: eventId } });
    if (!existing) throw new NotFoundException('Event not found');
    const updated = await this.prisma.schoolEvent.update({
      where: { id: eventId },
      data: { status },
    });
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
}
