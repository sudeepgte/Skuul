import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountStatus,
  ConsentStatus,
  Prisma,
  SchoolStatus,
  StudentStatus,
  TeacherStatus,
  UserRole,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { PasswordService } from '../../auth/password.service';
import { PrismaService } from '../../database/prisma.service';
import { EmailService } from '../../email/email.service';
import { NotificationsService } from '../../notifications/notifications.service';
import {
  CreateSchoolAdminDto,
  CreateSchoolDto,
  CreateUserDto,
  UpdateSchoolDto,
  UpdateUserDto,
} from '../dto/super-admin.dto';
import { ROOT_SUPER_ADMIN_EMAIL } from '../super-admin.constants';
import type { SuperAdminContext } from '../super-admin.guard';
import { SuperAdminAuditService } from './super-admin-audit.service';

@Injectable()
export class SuperAdminCoreService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly notifications: NotificationsService,
    private readonly emailService: EmailService,
    private readonly audit: SuperAdminAuditService,
  ) {}

  async getDashboard(rangeDays = 30) {
    const safeDays = Math.min(Math.max(Number(rangeDays) || 30, 7), 365);
    const now = new Date();
    const since = new Date(now.getTime() - safeDays * 86400_000);
    const dayAgo = new Date(now.getTime() - 86400_000);
    const monthAgo = new Date(now.getTime() - 30 * 86400_000);

    const [
      totalSchools,
      activeSchools,
      pendingSchools,
      totalUsers,
      activeUsers,
      totalStudents,
      totalTeachers,
      totalSchoolAdmins,
      parentConsentGroups,
      pendingTeachers,
      pendingAchievements,
      openReports,
      flaggedPosts,
      unresolvedSecurity,
      openTickets,
      activeActivities,
      publishedCompetitions,
      publishedEvents,
      publishedContents,
      totalPosts,
      recentSessionsDay,
      recentSessionsMonth,
      newRegistrations,
      successfulPayments,
      pendingPayments,
      failedPayments,
      activeSubscriptions,
      expiredSubscriptions,
      recentAudit,
      recentSchools,
      usersInRange,
      schoolsInRange,
    ] = await Promise.all([
      this.prisma.school.count(),
      this.prisma.school.count({ where: { status: SchoolStatus.APPROVED } }),
      this.prisma.school.count({ where: { status: SchoolStatus.PENDING_APPROVAL } }),
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: AccountStatus.ACTIVE } }),
      this.prisma.studentProfile.count(),
      this.prisma.teacherProfile.count(),
      this.prisma.user.count({ where: { role: UserRole.SCHOOL_ADMIN } }),
      this.prisma.parentConsent.groupBy({ by: ['studentId'] }),
      this.prisma.teacherProfile.count({ where: { status: TeacherStatus.PENDING } }),
      this.prisma.achievement.count({ where: { status: 'PENDING' } }),
      this.prisma.contentReport.count({ where: { status: { in: ['OPEN', 'REVIEWED'] } } }),
      this.prisma.socialPost.count({
        where: { moderationStatus: { in: ['UNDER_REVIEW', 'HIDDEN'] } },
      }),
      this.prisma.securityEvent.count({ where: { isResolved: false } }),
      this.prisma.supportTicket.count({
        where: { status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_FOR_USER'] } },
      }),
      this.prisma.learningActivity.count({
        where: { status: { in: ['PUBLISHED', 'ACTIVE', 'SCHEDULED'] } },
      }),
      this.prisma.competition.count({ where: { status: 'PUBLISHED' } }),
      this.prisma.schoolEvent.count({ where: { status: 'PUBLISHED' } }),
      this.prisma.platformContent.count({ where: { status: 'PUBLISHED' } }),
      this.prisma.socialPost.count({ where: { moderationStatus: 'ACTIVE' } }),
      this.prisma.refreshSession.groupBy({ by: ['userId'], where: { createdAt: { gte: dayAgo } } }),
      this.prisma.refreshSession.groupBy({
        by: ['userId'],
        where: { createdAt: { gte: monthAgo } },
      }),
      this.prisma.user.count({ where: { createdAt: { gte: since } } }),
      this.prisma.paymentTransaction.aggregate({
        where: { status: 'SUCCESSFUL', verifiedByGateway: true },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      this.prisma.paymentTransaction.count({ where: { status: 'PENDING' } }),
      this.prisma.paymentTransaction.count({ where: { status: 'FAILED' } }),
      this.prisma.schoolSubscription.count({ where: { status: 'ACTIVE' } }),
      this.prisma.schoolSubscription.count({ where: { status: 'EXPIRED' } }),
      this.prisma.platformAuditLog.findMany({ take: 8, orderBy: { createdAt: 'desc' } }),
      this.prisma.school.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, code: true, status: true, createdAt: true },
      }),
      this.prisma.user.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true, role: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.school.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const regByDate = new Map<
      string,
      { date: string; total: number; students: number; teachers: number }
    >();
    for (const u of usersInRange) {
      const key = u.createdAt.toISOString().slice(0, 10);
      const curr = regByDate.get(key) ?? { date: key, total: 0, students: 0, teachers: 0 };
      curr.total += 1;
      if (u.role === UserRole.USER) curr.students += 1;
      if (u.role === UserRole.TEACHER) curr.teachers += 1;
      regByDate.set(key, curr);
    }

    const schoolByDate = new Map<string, number>();
    for (const s of schoolsInRange) {
      const key = s.createdAt.toISOString().slice(0, 10);
      schoolByDate.set(key, (schoolByDate.get(key) ?? 0) + 1);
    }

    return {
      rangeDays: safeDays,
      overview: {
        totalSchools,
        activeSchools,
        totalUsers,
        totalStudents,
        totalTeachers,
        totalParents: parentConsentGroups.length,
        totalSchoolAdmins,
        activeUsers,
      },
      activity: {
        dailyActiveUsers: recentSessionsDay.length,
        monthlyActiveUsers: recentSessionsMonth.length,
        newRegistrations,
        activeLearningActivities: activeActivities,
        competitions: publishedCompetitions,
        events: publishedEvents,
        communityPosts: totalPosts,
        contentPublished: publishedContents,
      },
      financial: {
        totalRevenue: Number(successfulPayments._sum.amount ?? 0),
        subscriptionRevenue: Number(successfulPayments._sum.amount ?? 0),
        successfulPayments: successfulPayments._count._all,
        pendingPayments,
        failedPayments,
        activeSubscriptions,
        expiredSubscriptions,
      },
      approvals: {
        pendingSchools,
        pendingTeachers,
        pendingAchievements,
        pendingChangeRequests: await this.prisma.schoolProfileChangeRequest.count({
          where: { status: 'PENDING' },
        }),
      },
      safety: {
        pendingReports: openReports,
        flaggedContent: flaggedPosts,
        securityAlerts: unresolvedSecurity,
        openSupportTickets: openTickets,
        suspendedUsers: await this.prisma.user.count({
          where: { status: AccountStatus.SUSPENDED },
        }),
      },
      trends: {
        registrations: Array.from(regByDate.values()),
        schools: Array.from(schoolByDate.entries()).map(([date, count]) => ({ date, count })),
      },
      recentActivity: recentAudit,
      recentSchools,
    };
  }

  async globalSearch(actor: SuperAdminContext, query: string) {
    const q = query.trim();
    if (q.length < 2)
      return {
        schools: [],
        users: [],
        competitions: [],
        events: [],
        tickets: [],
        transactions: [],
      };
    const can = (mod: string) => actor.isRoot || actor.allowedModules.includes(mod);

    const [schools, users, competitions, events, tickets, transactions] = await Promise.all([
      can('schools')
        ? this.prisma.school.findMany({
            where: {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { code: { contains: q, mode: 'insensitive' } },
              ],
            },
            take: 6,
            select: { id: true, name: true, code: true, status: true },
          })
        : [],
      can('users')
        ? this.prisma.user.findMany({
            where: {
              OR: [
                { email: { contains: q, mode: 'insensitive' } },
                { fullName: { contains: q, mode: 'insensitive' } },
              ],
            },
            take: 6,
            select: { id: true, email: true, fullName: true, role: true, status: true },
          })
        : [],
      can('competitions')
        ? this.prisma.competition.findMany({
            where: { name: { contains: q, mode: 'insensitive' } },
            take: 5,
            select: { id: true, name: true, status: true, organiserName: true },
          })
        : [],
      can('events')
        ? this.prisma.schoolEvent.findMany({
            where: { name: { contains: q, mode: 'insensitive' } },
            take: 5,
            select: { id: true, name: true, status: true, category: true },
          })
        : [],
      can('support')
        ? this.prisma.supportTicket.findMany({
            where: {
              OR: [
                { ticketNumber: { contains: q, mode: 'insensitive' } },
                { subject: { contains: q, mode: 'insensitive' } },
              ],
            },
            take: 5,
            select: { id: true, ticketNumber: true, subject: true, status: true },
          })
        : [],
      can('payments')
        ? this.prisma.paymentTransaction.findMany({
            where: { transactionRef: { contains: q, mode: 'insensitive' } },
            take: 5,
            select: { id: true, transactionRef: true, amount: true, status: true },
          })
        : [],
    ]);

    return { schools, users, competitions, events, tickets, transactions };
  }

  // ---- SCHOOL MANAGEMENT ----
  async listSchools(params: {
    search?: string;
    status?: SchoolStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.SchoolWhereInput = {
      ...(params.status ? { status: params.status } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { name: { contains: params.search.trim(), mode: 'insensitive' } },
              { code: { contains: params.search.trim(), mode: 'insensitive' } },
              { contactEmail: { contains: params.search.trim(), mode: 'insensitive' } },
              { city: { contains: params.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.school.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          admin: { select: { id: true, email: true, fullName: true, status: true } },
          _count: { select: { students: true, teachers: true, clubs: true, events: true } },
          subscriptions: {
            take: 1,
            orderBy: { createdAt: 'desc' },
            include: { plan: { select: { name: true, code: true } } },
          },
        },
      }),
      this.prisma.school.count({ where }),
    ]);

    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async getSchoolDetail(id: string) {
    const [school, platformLogs] = await Promise.all([
      this.prisma.school.findUnique({
        where: { id },
        include: {
          admin: {
            select: {
              id: true,
              email: true,
              fullName: true,
              mobileNumber: true,
              status: true,
              createdAt: true,
            },
          },
          _count: {
            select: {
              teachers: true,
              students: true,
              parentConsents: true,
              clubs: true,
              events: true,
              competitionEntries: true,
              learningActivities: true,
              subscriptions: true,
              auditLogs: true,
            },
          },
          teachers: {
            take: 100,
            orderBy: { createdAt: 'desc' },
            include: {
              user: { select: { id: true, fullName: true, email: true, status: true } },
              assignments: {
                where: { isActive: true },
                select: { id: true, className: true, section: true, subject: true },
              },
            },
          },
          students: {
            take: 100,
            orderBy: { createdAt: 'desc' },
            include: { user: { select: { id: true, fullName: true, email: true, status: true } } },
          },
          clubs: {
            take: 100,
            orderBy: { createdAt: 'desc' },
            include: {
              coordinator: { include: { user: { select: { fullName: true, email: true } } } },
              _count: { select: { memberships: true } },
            },
          },
          events: {
            take: 100,
            orderBy: { startDate: 'desc' },
            include: { _count: { select: { registrations: true } } },
          },
          competitionEntries: {
            take: 100,
            orderBy: { createdAt: 'desc' },
            include: {
              competition: {
                select: {
                  id: true,
                  name: true,
                  category: true,
                  organiserName: true,
                  registrationDeadline: true,
                  competitionDate: true,
                  status: true,
                  isResultPublished: true,
                },
              },
              _count: { select: { teams: true } },
            },
          },
          learningActivities: {
            take: 100,
            orderBy: { createdAt: 'desc' },
            include: {
              teacher: { include: { user: { select: { fullName: true, email: true } } } },
            },
          },
          parentConsents: {
            take: 100,
            orderBy: { createdAt: 'desc' },
            include: {
              student: {
                select: {
                  studentClass: true,
                  section: true,
                  user: { select: { fullName: true, email: true } },
                },
              },
            },
          },
          subscriptions: {
            include: {
              plan: true,
              transactions: {
                take: 20,
                orderBy: { createdAt: 'desc' },
                select: {
                  id: true,
                  transactionRef: true,
                  amount: true,
                  currency: true,
                  status: true,
                  verifiedByGateway: true,
                  paidAt: true,
                  createdAt: true,
                },
              },
            },
            orderBy: { createdAt: 'desc' },
          },
          auditLogs: { take: 60, orderBy: { createdAt: 'desc' } },
        },
      }),
      this.prisma.platformAuditLog.findMany({
        where: { entityType: 'School', entityId: id },
        take: 40,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          actorEmail: true,
          actorRole: true,
          action: true,
          summary: true,
          createdAt: true,
        },
      }),
    ]);

    if (!school) throw new NotFoundException('School not found');
    const mergedHistory = [
      ...school.auditLogs.map((a) => ({
        id: a.id,
        actorEmail: a.actorEmail,
        actorRole: a.actorRole,
        action: a.action,
        summary: a.summary,
        createdAt: a.createdAt,
        source: 'SCHOOL' as const,
      })),
      ...platformLogs.map((p) => ({
        id: p.id,
        actorEmail: p.actorEmail,
        actorRole: p.actorRole,
        action: p.action,
        summary: p.summary,
        createdAt: p.createdAt,
        source: 'PLATFORM' as const,
      })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return { ...school, activityHistory: mergedHistory };
  }

  async createSchool(actor: SuperAdminContext, dto: CreateSchoolDto) {
    const normalizedEmail = dto.adminEmail.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) throw new ConflictException('Admin email is already registered');

    const code = `SKL-${randomBytes(3).toString('hex').toUpperCase()}`;
    const passwordHash = await this.passwordService.hash(dto.adminPassword);
    const status = dto.status ?? SchoolStatus.APPROVED;

    const result = await this.prisma.$transaction(async (tx) => {
      const admin = await tx.user.create({
        data: {
          email: normalizedEmail,
          fullName: dto.adminFullName.trim(),
          passwordHash,
          role: UserRole.SCHOOL_ADMIN,
          status: AccountStatus.ACTIVE,
        },
        select: { id: true, email: true, fullName: true, status: true },
      });
      const school = await tx.school.create({
        data: {
          name: dto.name.trim(),
          code,
          schoolType: dto.schoolType?.trim() || null,
          board: dto.board?.trim() || null,
          contactEmail: dto.contactEmail?.trim().toLowerCase() || normalizedEmail,
          contactNumber: dto.contactNumber?.trim() || null,
          city: dto.city?.trim() || null,
          state: dto.state?.trim() || null,
          principalName: dto.principalName?.trim() || null,
          status,
          approvedAt: status === SchoolStatus.APPROVED ? new Date() : null,
          adminId: admin.id,
        },
      });
      return { school, admin };
    });

    await this.audit.log({
      actor,
      action: 'CREATE_SCHOOL',
      moduleKey: 'schools',
      entityType: 'School',
      entityId: result.school.id,
      summary: `Created school ${result.school.name} (${result.school.code})`,
      afterData: { name: result.school.name, code: result.school.code, status },
    });
    return result.school;
  }

  async updateSchool(actor: SuperAdminContext, id: string, dto: UpdateSchoolDto) {
    const existing = await this.prisma.school.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('School not found');
    const updated = await this.prisma.school.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.schoolType !== undefined ? { schoolType: dto.schoolType.trim() || null } : {}),
        ...(dto.board !== undefined ? { board: dto.board.trim() || null } : {}),
        ...(dto.contactEmail !== undefined
          ? { contactEmail: dto.contactEmail.trim().toLowerCase() || null }
          : {}),
        ...(dto.contactNumber !== undefined
          ? { contactNumber: dto.contactNumber.trim() || null }
          : {}),
        ...(dto.city !== undefined ? { city: dto.city.trim() || null } : {}),
        ...(dto.state !== undefined ? { state: dto.state.trim() || null } : {}),
        ...(dto.principalName !== undefined
          ? { principalName: dto.principalName.trim() || null }
          : {}),
        ...(dto.website !== undefined ? { website: dto.website.trim() || null } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.platformRemarks !== undefined
          ? { platformRemarks: dto.platformRemarks.trim() || null }
          : {}),
      },
    });
    await this.audit.log({
      actor,
      action: 'UPDATE_SCHOOL',
      moduleKey: 'schools',
      entityType: 'School',
      entityId: id,
      summary: `Updated school profile ${updated.name}`,
      beforeData: { name: existing.name, city: existing.city },
      afterData: { name: updated.name, city: updated.city },
    });
    return updated;
  }

  async updateSchoolStatus(
    actor: SuperAdminContext,
    id: string,
    status: SchoolStatus,
    reason?: string,
  ) {
    const existing = await this.prisma.school.findUnique({
      where: { id },
      include: { admin: { select: { email: true, fullName: true } } },
    });
    if (!existing) throw new NotFoundException('School not found');
    const updated = await this.prisma.school.update({
      where: { id },
      data: {
        status,
        ...(reason !== undefined ? { platformRemarks: reason.trim() || null } : {}),
        ...(status === SchoolStatus.APPROVED && !existing.approvedAt
          ? { approvedAt: new Date() }
          : {}),
      },
    });

    if (existing.status !== status) {
      await this.notifications.create({
        schoolId: id,
        recipientId: existing.adminId,
        type: 'SCHOOL_STATUS_UPDATED',
        title: `School status updated to ${status}`,
        message: reason?.trim()
          ? `${existing.name} is now ${status}. Reason: ${reason.trim()}`
          : `${existing.name} is now ${status}.`,
        entityType: 'School',
        entityId: id,
        actionUrl: 'profile',
      });

      const recipientEmail = existing.admin.email || existing.contactEmail;
      if (
        recipientEmail &&
        (status === SchoolStatus.APPROVED || status === SchoolStatus.REJECTED)
      ) {
        await this.emailService.queueAndSend({
          idempotencyKey: `school:${id}:status:${status}:${updated.updatedAt.toISOString()}`,
          recipientEmail,
          recipientUserId: existing.adminId,
          schoolId: id,
          template: status === SchoolStatus.APPROVED ? 'SCHOOL_APPROVED' : 'SCHOOL_REJECTED',
          payload: {
            schoolName: existing.name,
            schoolCode: existing.code,
            applicantName: existing.admin.fullName ?? undefined,
            reason: reason?.trim() || undefined,
          },
        });
      }
    }

    await this.audit.log({
      actor,
      action: `SCHOOL_STATUS_${status}`,
      moduleKey: 'schools',
      entityType: 'School',
      entityId: id,
      summary: `Changed school ${existing.name} status from ${existing.status} to ${status}`,
      reason,
      beforeData: { status: existing.status },
      afterData: { status },
    });
    return updated;
  }

  // ---- USERS ----
  async listUsers(params: {
    search?: string;
    role?: UserRole;
    status?: AccountStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.UserWhereInput = {
      ...(params.role ? { role: params.role } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { email: { contains: params.search.trim(), mode: 'insensitive' } },
              { fullName: { contains: params.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          fullName: true,
          mobileNumber: true,
          role: true,
          status: true,
          createdAt: true,
          schools: { take: 1, select: { id: true, name: true, code: true } },
          teacherProfile: {
            select: { id: true, status: true, school: { select: { id: true, name: true } } },
          },
          studentProfile: {
            select: { id: true, status: true, school: { select: { id: true, name: true } } },
          },
          sessions: { take: 1, orderBy: { createdAt: 'desc' }, select: { createdAt: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async createUser(actor: SuperAdminContext, dto: CreateUserDto) {
    const email = dto.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new ConflictException('Email is already registered');
    if (dto.role === UserRole.SUPER_ADMIN && !actor.isRoot) {
      throw new ForbiddenException('Only a root Super Admin can create platform admin users');
    }
    const passwordHash = await this.passwordService.hash(dto.password);
    const created = await this.prisma.user.create({
      data: {
        email,
        fullName: dto.fullName.trim(),
        mobileNumber: dto.mobileNumber?.trim() || null,
        passwordHash,
        role: dto.role,
        status: dto.status ?? AccountStatus.ACTIVE,
      },
      select: { id: true, email: true, fullName: true, role: true, status: true, createdAt: true },
    });

    await this.audit.log({
      actor,
      action: 'CREATE_USER',
      moduleKey: 'users',
      entityType: 'User',
      entityId: created.id,
      summary: `Created user ${created.email} (${created.role})`,
      afterData: { email: created.email, role: created.role, status: created.status },
    });
    return created;
  }

  async updateUser(actor: SuperAdminContext, id: string, dto: UpdateUserDto) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('User not found');
    if (
      existing.email.toLowerCase() === ROOT_SUPER_ADMIN_EMAIL &&
      dto.status &&
      dto.status !== AccountStatus.ACTIVE
    ) {
      throw new ForbiddenException('The root Super Admin account cannot be suspended or disabled');
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id },
        data: {
          ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
          ...(dto.mobileNumber !== undefined
            ? { mobileNumber: dto.mobileNumber.trim() || null }
            : {}),
          ...(dto.status ? { status: dto.status } : {}),
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          status: true,
          mobileNumber: true,
        },
      });
      if (dto.status === AccountStatus.SUSPENDED || dto.status === AccountStatus.DISABLED) {
        await tx.refreshSession.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return u;
    });

    await this.audit.log({
      actor,
      action: dto.status ? `USER_STATUS_${dto.status}` : 'UPDATE_USER',
      moduleKey: 'users',
      entityType: 'User',
      entityId: id,
      summary: `Updated user ${existing.email} (status: ${updated.status})`,
      reason: dto.reason,
      beforeData: { status: existing.status, fullName: existing.fullName },
      afterData: { status: updated.status, fullName: updated.fullName },
    });
    return updated;
  }

  async getUserDetail(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        fullName: true,
        mobileNumber: true,
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        schools: { select: { id: true, name: true, code: true, status: true } },
        teacherProfile: {
          include: { school: { select: { id: true, name: true, code: true } }, assignments: true },
        },
        studentProfile: {
          include: {
            school: { select: { id: true, name: true, code: true } },
            achievements: { take: 20, orderBy: { createdAt: 'desc' } },
            skills: true,
            projects: { take: 10 },
          },
        },
        sessions: {
          take: 15,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            ipAddress: true,
            userAgent: true,
            createdAt: true,
            revokedAt: true,
            expiresAt: true,
          },
        },
        platformAuditLogs: { take: 20, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  // ---- STUDENTS ----
  async listStudents(params: {
    search?: string;
    schoolId?: string;
    status?: StudentStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.StudentProfileWhereInput = {
      ...(params.schoolId ? { schoolId: params.schoolId } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { admissionNumber: { contains: params.search.trim(), mode: 'insensitive' } },
              { studentId: { contains: params.search.trim(), mode: 'insensitive' } },
              { user: { email: { contains: params.search.trim(), mode: 'insensitive' } } },
              { user: { fullName: { contains: params.search.trim(), mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { id: true, email: true, fullName: true, status: true, createdAt: true },
          },
          school: { select: { id: true, name: true, code: true } },
          _count: {
            select: { achievements: true, learningSubmissions: true, clubMemberships: true },
          },
        },
      }),
      this.prisma.studentProfile.count({ where }),
    ]);
    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async getStudentDetail(id: string) {
    const student = await this.prisma.studentProfile.findUnique({
      where: { id },
      select: {
        id: true,
        admissionNumber: true,
        studentId: true,
        dateOfBirth: true,
        mobileNumber: true,
        studentClass: true,
        section: true,
        academicYear: true,
        city: true,
        username: true,
        bio: true,
        parentName: true,
        parentContact: true,
        consentAccepted: true,
        status: true,
        rejectionReason: true,
        infoRequestNote: true,
        isActiveInSchool: true,
        deactivatedAt: true,
        reviewedById: true,
        reviewedAt: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            mobileNumber: true,
            profilePictureFileId: true,
            status: true,
            createdAt: true,
            updatedAt: true,
            sessions: {
              take: 1,
              orderBy: { createdAt: 'desc' },
              select: { createdAt: true },
            },
          },
        },
        school: {
          select: {
            id: true,
            name: true,
            code: true,
            registrationNumber: true,
            board: true,
            schoolType: true,
            city: true,
            state: true,
            status: true,
            approvedAt: true,
          },
        },
        consents: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            parentName: true,
            parentContact: true,
            consentType: true,
            status: true,
            consentVersion: true,
            consentSource: true,
            submittedAt: true,
            withdrawnAt: true,
            createdAt: true,
            updatedAt: true,
            history: {
              orderBy: { recordedAt: 'desc' },
              take: 10,
              select: {
                id: true,
                previousStatus: true,
                newStatus: true,
                action: true,
                actorRole: true,
                notes: true,
                recordedAt: true,
              },
            },
          },
        },
        _count: {
          select: {
            achievements: true,
            learningSubmissions: true,
            quizAttempts: true,
            clubMemberships: true,
            eventRegistrations: true,
            projects: true,
          },
        },
      },
    });
    if (!student) throw new NotFoundException('Student not found');

    const [reviewer, auditLogs] = await Promise.all([
      student.reviewedById
        ? this.prisma.user.findUnique({
            where: { id: student.reviewedById },
            select: { id: true, fullName: true, email: true, role: true },
          })
        : Promise.resolve(null),
      this.prisma.schoolAuditLog.findMany({
        where: {
          entityId: student.id,
          entityType: { in: ['StudentProfile', 'Student'] },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          actorEmail: true,
          actorRole: true,
          action: true,
          summary: true,
          createdAt: true,
        },
      }),
    ]);

    const { sessions, ...safeUser } = student.user;
    return {
      ...student,
      user: safeUser,
      lastLoginAt: sessions[0]?.createdAt ?? null,
      reviewer,
      registrationHistory: auditLogs,
    };
  }

  // ---- TEACHERS ----
  async listTeachers(params: {
    search?: string;
    schoolId?: string;
    status?: TeacherStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.TeacherProfileWhereInput = {
      ...(params.schoolId ? { schoolId: params.schoolId } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { employeeId: { contains: params.search.trim(), mode: 'insensitive' } },
              { subject: { contains: params.search.trim(), mode: 'insensitive' } },
              { user: { email: { contains: params.search.trim(), mode: 'insensitive' } } },
              { user: { fullName: { contains: params.search.trim(), mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.teacherProfile.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { id: true, email: true, fullName: true, status: true, createdAt: true },
          },
          school: { select: { id: true, name: true, code: true } },
          assignments: {
            where: { isActive: true },
            select: { id: true, className: true, section: true, subject: true },
          },
          _count: { select: { learningActivities: true, coordinatedClubs: true } },
        },
      }),
      this.prisma.teacherProfile.count({ where }),
    ]);
    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async reviewTeacher(
    actor: SuperAdminContext,
    teacherId: string,
    status: TeacherStatus,
    reason?: string,
  ) {
    const existing = await this.prisma.teacherProfile.findUnique({
      where: { id: teacherId },
      include: { user: true },
    });
    if (!existing) throw new NotFoundException('Teacher profile not found');
    const updated = await this.prisma.teacherProfile.update({
      where: { id: teacherId },
      data: {
        status,
        rejectionReason: status === TeacherStatus.REJECTED ? reason?.trim() || null : null,
        reviewedById: actor.userId,
        reviewedAt: new Date(),
      },
    });
    await this.audit.log({
      actor,
      action: `TEACHER_REVIEW_${status}`,
      moduleKey: 'teachers',
      entityType: 'TeacherProfile',
      entityId: teacherId,
      summary: `Reviewed teacher ${existing.user.email} -> ${status}`,
      reason,
      beforeData: { status: existing.status },
      afterData: { status },
    });
    return updated;
  }

  // ---- PARENTS (Backed by existing ParentConsent records) ----
  async listParents(params: {
    search?: string;
    schoolId?: string;
    status?: ConsentStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.ParentConsentWhereInput = {
      ...(params.schoolId ? { schoolId: params.schoolId } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { parentName: { contains: params.search.trim(), mode: 'insensitive' } },
              { parentContact: { contains: params.search.trim(), mode: 'insensitive' } },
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
      this.prisma.parentConsent.findMany({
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
          history: { take: 5, orderBy: { recordedAt: 'desc' } },
        },
      }),
      this.prisma.parentConsent.count({ where }),
    ]);
    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  // ---- SCHOOL ADMINS ----
  async listSchoolAdmins(params: { search?: string; page?: number; limit?: number }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.UserWhereInput = {
      role: UserRole.SCHOOL_ADMIN,
      ...(params.search?.trim()
        ? {
            OR: [
              { email: { contains: params.search.trim(), mode: 'insensitive' } },
              { fullName: { contains: params.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          fullName: true,
          mobileNumber: true,
          status: true,
          createdAt: true,
          schools: { select: { id: true, name: true, code: true, status: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async createSchoolAdmin(actor: SuperAdminContext, dto: CreateSchoolAdminDto) {
    const school = await this.prisma.school.findUnique({ where: { id: dto.schoolId } });
    if (!school) throw new NotFoundException('School not found');
    const email = dto.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new ConflictException('Email is already registered');

    const passwordHash = await this.passwordService.hash(dto.password);
    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          fullName: dto.fullName.trim(),
          mobileNumber: dto.mobileNumber?.trim() || null,
          passwordHash,
          role: UserRole.SCHOOL_ADMIN,
          status: AccountStatus.ACTIVE,
        },
        select: { id: true, email: true, fullName: true, status: true, role: true },
      });
      await tx.school.update({ where: { id: school.id }, data: { adminId: user.id } });
      return user;
    });

    await this.audit.log({
      actor,
      action: 'CREATE_AND_ASSIGN_SCHOOL_ADMIN',
      moduleKey: 'school_admins',
      entityType: 'School',
      entityId: school.id,
      summary: `Assigned new School Admin ${created.email} to ${school.name}`,
      beforeData: { previousAdminId: school.adminId },
      afterData: { adminId: created.id, email: created.email },
    });
    return created;
  }

  async reviewSchoolChangeRequest(
    actor: SuperAdminContext,
    id: string,
    status: 'APPROVED' | 'REJECTED',
    remarks?: string,
  ) {
    const req = await this.prisma.schoolProfileChangeRequest.findUnique({ where: { id } });
    if (!req) throw new NotFoundException('Change request not found');
    if (req.status !== 'PENDING') throw new BadRequestException('Change request already reviewed');
    const updated = await this.prisma.schoolProfileChangeRequest.update({
      where: { id },
      data: {
        status,
        reviewedById: actor.userId,
        reviewerRemarks: remarks?.trim() || null,
        reviewedAt: new Date(),
      },
    });
    await this.audit.log({
      actor,
      action: `CHANGE_REQUEST_${status}`,
      moduleKey: 'schools',
      entityType: 'SchoolProfileChangeRequest',
      entityId: id,
      summary: `${status} school profile change request`,
      reason: remarks,
    });
    return updated;
  }
}
