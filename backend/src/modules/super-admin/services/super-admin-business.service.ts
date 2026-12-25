import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PaymentStatus, Prisma, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  AssignSchoolSubscriptionDto,
  CreateSubscriptionPlanDto,
  UpdatePaymentNoteDto,
  UpdateSubscriptionStatusDto,
  UpsertPlatformSettingDto,
} from '../dto/super-admin.dto';
import type { SuperAdminContext } from '../super-admin.guard';
import { SuperAdminAuditService } from './super-admin-audit.service';

@Injectable()
export class SuperAdminBusinessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SuperAdminAuditService,
  ) {}

  // ---- SUBSCRIPTIONS ----
  async listSubscriptions() {
    const [plans, subscriptions] = await Promise.all([
      this.prisma.subscriptionPlan.findMany({
        orderBy: { priceAmount: 'asc' },
        include: { _count: { select: { subscriptions: true } } },
      }),
      this.prisma.schoolSubscription.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          school: { select: { id: true, name: true, code: true, status: true } },
          plan: {
            select: {
              id: true,
              code: true,
              name: true,
              priceAmount: true,
              currency: true,
              billingCycle: true,
            },
          },
        },
      }),
    ]);
    return { plans, subscriptions };
  }

  async createPlan(actor: SuperAdminContext, dto: CreateSubscriptionPlanDto) {
    const code = dto.code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '_');
    const exists = await this.prisma.subscriptionPlan.findUnique({ where: { code } });
    if (exists) throw new ConflictException('Subscription plan code already exists');
    const created = await this.prisma.subscriptionPlan.create({
      data: {
        code,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        priceAmount: new Prisma.Decimal(dto.priceAmount),
        currency: dto.currency?.trim().toUpperCase() || 'INR',
        billingCycle: dto.billingCycle?.trim().toUpperCase() || 'YEARLY',
        features: dto.features ?? [],
        maxStudents: dto.maxStudents ?? null,
        maxTeachers: dto.maxTeachers ?? null,
        isActive: true,
      },
    });
    await this.audit.log({
      actor,
      action: 'CREATE_SUBSCRIPTION_PLAN',
      moduleKey: 'subscriptions',
      entityType: 'SubscriptionPlan',
      entityId: created.id,
      summary: `Created subscription plan ${created.name} (${created.code})`,
    });
    return created;
  }

  async assignSubscription(actor: SuperAdminContext, dto: AssignSchoolSubscriptionDto) {
    const [school, plan] = await Promise.all([
      this.prisma.school.findUnique({ where: { id: dto.schoolId } }),
      this.prisma.subscriptionPlan.findUnique({ where: { id: dto.planId } }),
    ]);
    if (!school) throw new NotFoundException('School not found');
    if (!plan) throw new NotFoundException('Subscription plan not found');

    const created = await this.prisma.schoolSubscription.create({
      data: {
        schoolId: school.id,
        planId: plan.id,
        status: dto.status ?? SubscriptionStatus.ACTIVE,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        autoRenew: dto.autoRenew ?? false,
      },
    });
    await this.audit.log({
      actor,
      action: 'ASSIGN_SCHOOL_SUBSCRIPTION',
      moduleKey: 'subscriptions',
      entityType: 'SchoolSubscription',
      entityId: created.id,
      summary: `Assigned plan ${plan.name} to school ${school.name}`,
    });
    return created;
  }

  async updateSubscriptionStatus(
    actor: SuperAdminContext,
    id: string,
    dto: UpdateSubscriptionStatusDto,
  ) {
    const existing = await this.prisma.schoolSubscription.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Subscription not found');
    const updated = await this.prisma.schoolSubscription.update({
      where: { id },
      data: {
        status: dto.status,
        ...(dto.status === SubscriptionStatus.CANCELLED ? { cancelledAt: new Date() } : {}),
      },
    });
    await this.audit.log({
      actor,
      action: `SUBSCRIPTION_STATUS_${dto.status}`,
      moduleKey: 'subscriptions',
      entityType: 'SchoolSubscription',
      entityId: id,
      summary: `Updated subscription status from ${existing.status} to ${dto.status}`,
      reason: dto.reason,
      beforeData: { status: existing.status },
      afterData: { status: dto.status },
    });
    return updated;
  }

  // ---- PAYMENTS (Strictly read/note — never mark unverified gateway payments successful from frontend) ----
  async listPayments(params: {
    status?: PaymentStatus;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.PaymentTransactionWhereInput = {
      ...(params.status ? { status: params.status } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { transactionRef: { contains: params.search.trim(), mode: 'insensitive' } },
              { gatewayRef: { contains: params.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total, totals] = await Promise.all([
      this.prisma.paymentTransaction.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          school: { select: { id: true, name: true, code: true } },
          user: { select: { id: true, email: true, fullName: true } },
          subscription: { include: { plan: { select: { name: true, code: true } } } },
        },
      }),
      this.prisma.paymentTransaction.count({ where }),
      this.prisma.paymentTransaction.groupBy({
        by: ['status'],
        _count: { _all: true },
        _sum: { amount: true },
      }),
    ]);

    const verifiedRevenueAgg = await this.prisma.paymentTransaction.aggregate({
      where: { status: PaymentStatus.SUCCESSFUL, verifiedByGateway: true },
      _sum: { amount: true },
    });

    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      summary: {
        verifiedRevenue: Number(verifiedRevenueAgg._sum.amount ?? 0),
        byStatus: totals.map((t) => ({
          status: t.status,
          count: t._count._all,
          amount: Number(t._sum.amount ?? 0),
        })),
      },
    };
  }

  async addPaymentNote(actor: SuperAdminContext, id: string, dto: UpdatePaymentNoteDto) {
    const existing = await this.prisma.paymentTransaction.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Transaction not found');
    const updated = await this.prisma.paymentTransaction.update({
      where: { id },
      data: {
        ...(dto.notes !== undefined ? { notes: dto.notes.trim() || null } : {}),
      },
    });
    await this.audit.log({
      actor,
      action: 'UPDATE_PAYMENT_NOTE',
      moduleKey: 'payments',
      entityType: 'PaymentTransaction',
      entityId: id,
      summary: `Updated internal finance note on transaction ${existing.transactionRef}`,
    });
    return updated;
  }

  // ---- ANALYTICS & EXPORTS ----
  async getAnalyticsReport(category: string, schoolId?: string) {
    const [
      roleBreakdown,
      schoolBreakdown,
      activityBreakdown,
      achievementBreakdown,
      competitionCount,
      eventCount,
      revenueAgg,
    ] = await Promise.all([
      this.prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
      this.prisma.school.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.learningActivity.groupBy({
        by: ['activityType'],
        where: schoolId ? { schoolId } : undefined,
        _count: { _all: true },
      }),
      this.prisma.achievement.groupBy({
        by: ['status'],
        where: schoolId ? { schoolId } : undefined,
        _count: { _all: true },
      }),
      this.prisma.competition.count(),
      this.prisma.schoolEvent.count({ where: schoolId ? { schoolId } : undefined }),
      this.prisma.paymentTransaction.aggregate({
        where: {
          status: PaymentStatus.SUCCESSFUL,
          verifiedByGateway: true,
          ...(schoolId ? { schoolId } : {}),
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
    ]);

    return {
      category,
      generatedAt: new Date().toISOString(),
      roleBreakdown: roleBreakdown.map((r) => ({ label: r.role, value: r._count._all })),
      schoolBreakdown: schoolBreakdown.map((s) => ({ label: s.status, value: s._count._all })),
      activityBreakdown: activityBreakdown.map((a) => ({
        label: a.activityType,
        value: a._count._all,
      })),
      achievementBreakdown: achievementBreakdown.map((a) => ({
        label: a.status,
        value: a._count._all,
      })),
      competitions: competitionCount,
      events: eventCount,
      verifiedRevenue: Number(revenueAgg._sum.amount ?? 0),
      verifiedTransactions: revenueAgg._count._all,
    };
  }

  async exportReport(actor: SuperAdminContext, type: string, format: 'csv' | 'pdf') {
    const report = await this.getAnalyticsReport(type);
    await this.audit.log({
      actor,
      action: 'EXPORT_PLATFORM_REPORT',
      moduleKey: 'analytics',
      entityType: 'AnalyticsReport',
      summary: `Exported ${type} report as ${format.toUpperCase()}`,
    });

    if (type === 'schools') {
      const schools = await this.prisma.school.findMany({
        orderBy: { createdAt: 'desc' },
        include: { _count: { select: { students: true, teachers: true } } },
      });
      const columns = ['Name', 'Code', 'Status', 'City', 'Students', 'Teachers'];
      const rows = schools.map((s) => ({
        Name: s.name,
        Code: s.code,
        Status: s.status,
        City: s.city ?? '',
        Students: s._count.students,
        Teachers: s._count.teachers,
      }));
      if (format === 'pdf') {
        return {
          filename: 'skiilskuul-schools-report.pdf',
          mimeType: 'application/pdf',
          buffer: this.audit.buildPdfBuffer(
            'Skiilskuul Platform Schools Report',
            `Generated: ${report.generatedAt}`,
            rows.map(
              (r) =>
                `${r.Name} (${r.Code}) | ${r.Status} | Students: ${r.Students} | Teachers: ${r.Teachers}`,
            ),
          ),
        };
      }
      return {
        filename: 'skiilskuul-schools-report.csv',
        mimeType: 'text/csv',
        buffer: this.audit.buildCsv(columns, rows),
      };
    }

    const columns = ['Metric', 'Value'];
    const rows = [
      ...report.roleBreakdown.map((r) => ({ Metric: `Users - ${r.label}`, Value: r.value })),
      ...report.schoolBreakdown.map((s) => ({ Metric: `Schools - ${s.label}`, Value: s.value })),
      ...report.activityBreakdown.map((a) => ({ Metric: `Learning - ${a.label}`, Value: a.value })),
      ...report.achievementBreakdown.map((a) => ({
        Metric: `Achievements - ${a.label}`,
        Value: a.value,
      })),
      { Metric: 'Competitions', Value: report.competitions },
      { Metric: 'Events', Value: report.events },
      { Metric: 'Verified Revenue (INR)', Value: report.verifiedRevenue },
    ];
    if (format === 'pdf') {
      return {
        filename: `skiilskuul-${type}-analytics.pdf`,
        mimeType: 'application/pdf',
        buffer: this.audit.buildPdfBuffer(
          `Skiilskuul Platform Analytics — ${type.toUpperCase()}`,
          `Generated: ${report.generatedAt}`,
          rows.map((r) => `${r.Metric}: ${r.Value}`),
        ),
      };
    }
    return {
      filename: `skiilskuul-${type}-analytics.csv`,
      mimeType: 'text/csv',
      buffer: this.audit.buildCsv(columns, rows),
    };
  }

  // ---- PLATFORM SETTINGS ----
  async listSettings() {
    const items = await this.prisma.platformSetting.findMany({
      orderBy: [{ category: 'asc' }, { key: 'asc' }],
    });
    return {
      items: items.map((s) => ({
        ...s,
        value: s.isSensitive ? '[REDACTED]' : s.value,
      })),
    };
  }

  async upsertSetting(actor: SuperAdminContext, dto: UpsertPlatformSettingDto) {
    const key = dto.key.trim().toLowerCase();
    const existing = await this.prisma.platformSetting.findUnique({ where: { key } });
    const value = dto.value as Prisma.InputJsonValue;

    const saved = await this.prisma.platformSetting.upsert({
      where: { key },
      create: {
        category: dto.category.trim().toUpperCase(),
        key,
        value,
        description: dto.description?.trim() || null,
        isSensitive: dto.isSensitive ?? false,
        updatedById: actor.userId,
      },
      update: {
        category: dto.category.trim().toUpperCase(),
        value,
        description: dto.description?.trim() || existing?.description || null,
        updatedById: actor.userId,
      },
    });

    await this.audit.log({
      actor,
      action: 'UPDATE_PLATFORM_SETTING',
      moduleKey: 'settings',
      entityType: 'PlatformSetting',
      entityId: saved.id,
      summary: `Updated platform setting ${saved.category}.${saved.key}`,
      beforeData: existing && !existing.isSensitive ? { value: existing.value } : undefined,
      afterData: !saved.isSensitive ? { value: saved.value } : { redacted: true },
    });
    return saved;
  }
}
