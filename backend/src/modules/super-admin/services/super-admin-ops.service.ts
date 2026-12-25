import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ReportStatus, SupportTicketStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import {
  AddModerationNoteDto,
  AddSupportMessageDto,
  CreateSupportTicketDto,
  UpdateReportDto,
  UpdateSupportTicketDto,
} from '../dto/super-admin.dto';
import type { SuperAdminContext } from '../super-admin.guard';
import { SuperAdminAuditService } from './super-admin-audit.service';

@Injectable()
export class SuperAdminOpsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SuperAdminAuditService,
  ) {}

  // ---- REPORTS & MODERATION ----
  async listReports(params: {
    status?: ReportStatus;
    priority?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.ContentReportWhereInput = {
      ...(params.status ? { status: params.status } : {}),
      ...(params.priority ? { priority: params.priority } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.contentReport.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { notes: { orderBy: { createdAt: 'desc' } } },
      }),
      this.prisma.contentReport.count({ where }),
    ]);
    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async updateReport(actor: SuperAdminContext, reportId: string, dto: UpdateReportDto) {
    const existing = await this.prisma.contentReport.findUnique({ where: { id: reportId } });
    if (!existing) throw new NotFoundException('Report not found');
    const updated = await this.prisma.contentReport.update({
      where: { id: reportId },
      data: {
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.priority ? { priority: dto.priority } : {}),
        ...(dto.assignedToId !== undefined ? { assignedToId: dto.assignedToId || null } : {}),
        ...(dto.actionTaken !== undefined ? { actionTaken: dto.actionTaken.trim() || null } : {}),
        ...(dto.resolutionNote !== undefined
          ? { resolutionNote: dto.resolutionNote.trim() || null }
          : {}),
        ...(dto.status === ReportStatus.RESOLVED || dto.status === ReportStatus.DISMISSED
          ? { resolvedAt: new Date() }
          : {}),
      },
      include: { notes: { orderBy: { createdAt: 'desc' } } },
    });
    await this.audit.log({
      actor,
      action: `REPORT_UPDATED_${updated.status}`,
      moduleKey: 'reports',
      entityType: 'ContentReport',
      entityId: reportId,
      summary: `Updated moderation report ${reportId.slice(0, 8)} -> ${updated.status}`,
      reason: dto.resolutionNote,
      beforeData: { status: existing.status, priority: existing.priority },
      afterData: {
        status: updated.status,
        priority: updated.priority,
        actionTaken: updated.actionTaken,
      },
    });
    return updated;
  }

  async addModerationNote(actor: SuperAdminContext, reportId: string, dto: AddModerationNoteDto) {
    const existing = await this.prisma.contentReport.findUnique({ where: { id: reportId } });
    if (!existing) throw new NotFoundException('Report not found');
    return this.prisma.moderationNote.create({
      data: {
        reportId,
        authorId: actor.userId,
        note: dto.note.trim(),
        isInternal: dto.isInternal ?? true,
      },
    });
  }

  // ---- SAFETY & SECURITY ----
  async getSecurityOverview(params: {
    severity?: string;
    resolved?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 25, 1), 100);
    const where: Prisma.SecurityEventWhereInput = {
      ...(params.severity ? { severity: params.severity } : {}),
      ...(params.resolved === 'true'
        ? { isResolved: true }
        : params.resolved === 'false'
          ? { isResolved: false }
          : {}),
    };
    const [events, total, activeSessions, auditLogs] = await Promise.all([
      this.prisma.securityEvent.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.securityEvent.count({ where }),
      this.prisma.refreshSession.findMany({
        where: { revokedAt: null, expiresAt: { gt: new Date() } },
        take: 25,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true,
          expiresAt: true,
          user: { select: { id: true, email: true, fullName: true, role: true } },
        },
      }),
      this.prisma.platformAuditLog.findMany({ take: 30, orderBy: { createdAt: 'desc' } }),
    ]);

    return {
      events,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      activeSessions,
      auditLogs,
    };
  }

  async resolveSecurityEvent(actor: SuperAdminContext, eventId: string) {
    const existing = await this.prisma.securityEvent.findUnique({ where: { id: eventId } });
    if (!existing) throw new NotFoundException('Security event not found');
    const updated = await this.prisma.securityEvent.update({
      where: { id: eventId },
      data: { isResolved: true, resolvedById: actor.userId, resolvedAt: new Date() },
    });
    await this.audit.log({
      actor,
      action: 'RESOLVE_SECURITY_EVENT',
      moduleKey: 'safety',
      entityType: 'SecurityEvent',
      entityId: eventId,
      summary: `Resolved security event ${existing.eventType}`,
    });
    return updated;
  }

  async revokeSession(actor: SuperAdminContext, sessionId: string) {
    const session = await this.prisma.refreshSession.findUnique({
      where: { id: sessionId },
      include: { user: { select: { email: true } } },
    });
    if (!session) throw new NotFoundException('Session not found');
    await this.prisma.refreshSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
    await this.audit.log({
      actor,
      action: 'REVOKE_USER_SESSION',
      moduleKey: 'safety',
      entityType: 'RefreshSession',
      entityId: sessionId,
      summary: `Revoked active refresh session for ${session.user.email}`,
    });
    return { sessionId, revoked: true };
  }

  // ---- SUPPORT TICKETS ----
  async listTickets(params: {
    status?: SupportTicketStatus;
    priority?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.SupportTicketWhereInput = {
      ...(params.status ? { status: params.status } : {}),
      ...(params.priority ? { priority: params.priority } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { ticketNumber: { contains: params.search.trim(), mode: 'insensitive' } },
              { subject: { contains: params.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, email: true, fullName: true } },
          school: { select: { id: true, name: true, code: true } },
          messages: { orderBy: { createdAt: 'asc' } },
        },
      }),
      this.prisma.supportTicket.count({ where }),
    ]);
    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async createTicket(actor: SuperAdminContext, dto: CreateSupportTicketDto) {
    const ticketNumber = `SUP-${randomBytes(3).toString('hex').toUpperCase()}`;
    const created = await this.prisma.supportTicket.create({
      data: {
        ticketNumber,
        subject: dto.subject.trim(),
        category: dto.category.trim(),
        description: dto.description.trim(),
        priority: dto.priority ?? 'MEDIUM',
        status: SupportTicketStatus.OPEN,
        schoolId: dto.schoolId ?? null,
        userId: dto.userId ?? actor.userId,
      },
    });
    await this.audit.log({
      actor,
      action: 'CREATE_SUPPORT_TICKET',
      moduleKey: 'support',
      entityType: 'SupportTicket',
      entityId: created.id,
      summary: `Created support ticket ${ticketNumber}: ${created.subject}`,
    });
    return created;
  }

  async updateTicket(actor: SuperAdminContext, ticketId: string, dto: UpdateSupportTicketDto) {
    const existing = await this.prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!existing) throw new NotFoundException('Support ticket not found');
    const updated = await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.priority ? { priority: dto.priority } : {}),
        ...(dto.assignedToId !== undefined ? { assignedToId: dto.assignedToId || null } : {}),
        ...(dto.status === SupportTicketStatus.RESOLVED || dto.status === SupportTicketStatus.CLOSED
          ? { resolvedAt: new Date() }
          : {}),
      },
    });
    await this.audit.log({
      actor,
      action: `TICKET_STATUS_${updated.status}`,
      moduleKey: 'support',
      entityType: 'SupportTicket',
      entityId: ticketId,
      summary: `Updated ticket ${existing.ticketNumber} -> ${updated.status}`,
    });
    return updated;
  }

  async addTicketMessage(actor: SuperAdminContext, ticketId: string, dto: AddSupportMessageDto) {
    const existing = await this.prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!existing) throw new NotFoundException('Support ticket not found');
    return this.prisma.supportTicketMessage.create({
      data: {
        ticketId,
        senderId: actor.userId,
        message: dto.message.trim(),
        isInternal: dto.isInternal ?? false,
      },
    });
  }
}
