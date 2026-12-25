import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AchievementStatus,
  NotificationCampaignStatus,
  Prisma,
  SpecialExperienceStatus,
  UserRole,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  AdjustLeaderboardPointsDto,
  CreateCampaignDto,
  UpsertSpecialExperienceDto,
} from '../dto/super-admin.dto';
import type { SuperAdminContext } from '../super-admin.guard';
import { SuperAdminAuditService } from './super-admin-audit.service';

@Injectable()
export class SuperAdminGrowthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SuperAdminAuditService,
  ) {}

  // ---- TALENT PASSPORTS & ACHIEVEMENTS ----
  async listAchievements(params: {
    search?: string;
    schoolId?: string;
    status?: AchievementStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.AchievementWhereInput = {
      ...(params.schoolId ? { schoolId: params.schoolId } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { title: { contains: params.search.trim(), mode: 'insensitive' } },
              {
                student: {
                  user: { fullName: { contains: params.search.trim(), mode: 'insensitive' } },
                },
              },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.achievement.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          school: { select: { id: true, name: true, code: true } },
          student: {
            select: {
              id: true,
              studentClass: true,
              section: true,
              user: { select: { fullName: true, email: true } },
            },
          },
          verifications: { orderBy: { createdAt: 'desc' }, take: 3 },
        },
      }),
      this.prisma.achievement.count({ where }),
    ]);
    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  // ---- LEADERBOARD MANAGEMENT ----
  async getLeaderboardOverview(schoolId?: string) {
    const grouped = await this.prisma.leaderboardPointTransaction.groupBy({
      by: ['studentId', 'schoolId'],
      where: schoolId ? { schoolId } : undefined,
      _sum: { points: true },
      _count: { _all: true },
      orderBy: { _sum: { points: 'desc' } },
      take: 50,
    });

    const studentIds = grouped.map((g) => g.studentId);
    const students = await this.prisma.studentProfile.findMany({
      where: { id: { in: studentIds } },
      select: {
        id: true,
        studentClass: true,
        section: true,
        user: { select: { fullName: true, email: true } },
        school: { select: { id: true, name: true, code: true } },
      },
    });
    const studentMap = new Map(students.map((s) => [s.id, s]));

    const recentTransactions = await this.prisma.leaderboardPointTransaction.findMany({
      where: schoolId ? { schoolId } : undefined,
      take: 30,
      orderBy: { awardedAt: 'desc' },
      include: { student: { select: { user: { select: { fullName: true, email: true } } } } },
    });

    return {
      rankings: grouped.map((g, idx) => ({
        rank: idx + 1,
        studentId: g.studentId,
        points: g._sum.points ?? 0,
        transactionCount: g._count._all,
        student: studentMap.get(g.studentId) ?? null,
      })),
      recentTransactions,
    };
  }

  async adjustPoints(actor: SuperAdminContext, dto: AdjustLeaderboardPointsDto) {
    if (dto.points === 0) throw new BadRequestException('Point adjustment cannot be zero');
    const student = await this.prisma.studentProfile.findUnique({
      where: { id: dto.studentId },
      include: { user: { select: { email: true, fullName: true } } },
    });
    if (!student || !student.schoolId) throw new NotFoundException('Student not found');

    const txRecord = await this.prisma.leaderboardPointTransaction.create({
      data: {
        schoolId: student.schoolId,
        studentId: student.id,
        sourceType: 'ADMIN_ADJUSTMENT',
        sourceId: `${actor.userId}-${Date.now()}`,
        points: dto.points,
        reason: dto.reason.trim(),
      },
    });

    await this.audit.log({
      actor,
      action: 'ADJUST_LEADERBOARD_POINTS',
      moduleKey: 'leaderboards',
      entityType: 'LeaderboardPointTransaction',
      entityId: txRecord.id,
      summary: `Adjusted points for ${student.user.email} by ${dto.points}`,
      reason: dto.reason,
      afterData: { points: dto.points, studentId: student.id },
    });
    return txRecord;
  }

  // ---- SPECIAL EXPERIENCES ----
  async listExperiences() {
    const items = await this.prisma.specialExperience.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { participations: true } } },
    });
    return { items };
  }

  async createExperience(actor: SuperAdminContext, dto: UpsertSpecialExperienceDto) {
    const created = await this.prisma.specialExperience.create({
      data: {
        experienceType: dto.experienceType,
        title: dto.title.trim(),
        category: dto.category.trim(),
        summary: dto.summary.trim(),
        rules: dto.rules?.trim() || null,
        participationType: dto.participationType ?? 'INDIVIDUAL',
        timeLimitMinutes: dto.timeLimitMinutes ?? null,
        submissionDeadline: dto.submissionDeadline ? new Date(dto.submissionDeadline) : null,
        status: dto.status ?? SpecialExperienceStatus.DRAFT,
      },
    });
    await this.audit.log({
      actor,
      action: 'CREATE_SPECIAL_EXPERIENCE',
      moduleKey: 'special_experiences',
      entityType: 'SpecialExperience',
      entityId: created.id,
      summary: `Created special experience "${created.title}" (${created.experienceType})`,
    });
    return created;
  }

  async updateExperienceStatus(
    actor: SuperAdminContext,
    id: string,
    status: SpecialExperienceStatus,
  ) {
    const existing = await this.prisma.specialExperience.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Special experience not found');
    const updated = await this.prisma.specialExperience.update({ where: { id }, data: { status } });
    await this.audit.log({
      actor,
      action: `EXPERIENCE_STATUS_${status}`,
      moduleKey: 'special_experiences',
      entityType: 'SpecialExperience',
      entityId: id,
      summary: `Updated special experience "${existing.title}" status to ${status}`,
    });
    return updated;
  }

  // ---- NOTIFICATION CAMPAIGNS ----
  async listCampaigns() {
    const items = await this.prisma.notificationCampaign.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { items };
  }

  async createCampaign(actor: SuperAdminContext, dto: CreateCampaignDto) {
    const status = dto.sendNow
      ? NotificationCampaignStatus.SENT
      : dto.scheduledAt
        ? NotificationCampaignStatus.SCHEDULED
        : NotificationCampaignStatus.DRAFT;

    let recipientIds: string[] = [];
    if (dto.sendNow) {
      const roleFilter =
        dto.audienceRole && dto.audienceRole !== 'ALL' ? (dto.audienceRole as UserRole) : undefined;
      const recipients = await this.prisma.user.findMany({
        where: {
          status: 'ACTIVE',
          ...(roleFilter ? { role: roleFilter } : {}),
          ...(dto.targetSchoolId
            ? {
                OR: [
                  { schools: { some: { id: dto.targetSchoolId } } },
                  { teacherProfile: { schoolId: dto.targetSchoolId } },
                  { studentProfile: { schoolId: dto.targetSchoolId } },
                ],
              }
            : {}),
        },
        select: { id: true },
        take: 2000,
      });
      recipientIds = recipients.map((r) => r.id);
    }

    const campaign = await this.prisma.$transaction(async (tx) => {
      const c = await tx.notificationCampaign.create({
        data: {
          title: dto.title.trim(),
          message: dto.message.trim(),
          type: dto.type?.trim() || 'SYSTEM_ANNOUNCEMENT',
          audienceRole: dto.audienceRole?.trim() || 'ALL',
          targetSchoolId: dto.targetSchoolId ?? null,
          scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
          sentAt: dto.sendNow ? new Date() : null,
          status,
          recipientCount: recipientIds.length,
          createdById: actor.userId,
        },
      });
      if (recipientIds.length > 0) {
        await tx.notification.createMany({
          data: recipientIds.map((rid) => ({
            schoolId: dto.targetSchoolId ?? null,
            recipientId: rid,
            type: c.type,
            title: c.title,
            message: c.message,
            entityType: 'NotificationCampaign',
            entityId: c.id,
          })),
        });
      }
      return c;
    });

    await this.audit.log({
      actor,
      action: dto.sendNow ? 'SEND_NOTIFICATION_CAMPAIGN' : 'CREATE_NOTIFICATION_CAMPAIGN',
      moduleKey: 'notifications',
      entityType: 'NotificationCampaign',
      entityId: campaign.id,
      summary: `${dto.sendNow ? 'Sent' : 'Created'} campaign "${campaign.title}" (${recipientIds.length} recipients)`,
    });
    return campaign;
  }

  async cancelCampaign(actor: SuperAdminContext, id: string) {
    const existing = await this.prisma.notificationCampaign.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Campaign not found');
    const updated = await this.prisma.notificationCampaign.update({
      where: { id },
      data: { status: NotificationCampaignStatus.CANCELLED },
    });
    await this.audit.log({
      actor,
      action: 'CANCEL_NOTIFICATION_CAMPAIGN',
      moduleKey: 'notifications',
      entityType: 'NotificationCampaign',
      entityId: id,
      summary: `Cancelled notification campaign "${existing.title}"`,
    });
    return updated;
  }
}
