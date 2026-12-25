import { Injectable, NotFoundException } from '@nestjs/common';
import { ConsentStatus, ConsentType, Prisma, School } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { AuditService } from '../../audit/audit.service';
import { buildCsvBuffer } from '../../../common/utils/spreadsheet.util';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';

// Strictly read + reminders + history: School Admin CANNOT create or edit parental consent.
@Injectable()
export class ConsentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(
    schoolId: string,
    params: { status?: ConsentStatus; consentType?: ConsentType; search?: string },
  ) {
    const where: Prisma.ParentConsentWhereInput = {
      schoolId,
      ...(params.status ? { status: params.status } : {}),
      ...(params.consentType ? { consentType: params.consentType } : {}),
      ...(params.search
        ? {
            OR: [
              { parentName: { contains: params.search, mode: 'insensitive' } },
              { student: { admissionNumber: { contains: params.search, mode: 'insensitive' } } },
              { student: { user: { fullName: { contains: params.search, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };

    const [consents, counts] = await Promise.all([
      this.prisma.parentConsent.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        include: {
          student: {
            select: {
              id: true,
              admissionNumber: true,
              studentClass: true,
              section: true,
              user: { select: { id: true, fullName: true, email: true } },
            },
          },
        },
      }),
      this.prisma.parentConsent.groupBy({
        by: ['status'],
        where: { schoolId },
        _count: { _all: true },
      }),
    ]);

    const summary = { ALL: 0, PENDING: 0, GRANTED: 0, DENIED: 0, WITHDRAWN: 0 };
    for (const c of counts) {
      summary[c.status] = c._count._all;
      summary.ALL += c._count._all;
    }

    return {
      consents: consents.map((c) => ({
        id: c.id,
        student: c.student,
        parentName: c.parentName,
        parentContactMasked: c.parentContact
          ? c.parentContact.length > 4
            ? `${'*'.repeat(c.parentContact.length - 4)}${c.parentContact.slice(-4)}`
            : '****'
          : null,
        consentType: c.consentType,
        status: c.status,
        consentVersion: c.consentVersion,
        consentSource: c.consentSource,
        submittedAt: c.submittedAt,
        withdrawnAt: c.withdrawnAt,
        reminderSentAt: c.reminderSentAt,
        reminderCount: c.reminderCount,
      })),
      summary,
    };
  }

  async getHistory(schoolId: string, consentId: string) {
    const consent = await this.prisma.parentConsent.findFirst({
      where: { id: consentId, schoolId },
      include: { history: { orderBy: { recordedAt: 'desc' } } },
    });
    if (!consent) throw new NotFoundException('Consent record not found');
    return { consentId: consent.id, history: consent.history };
  }

  async sendReminder(school: School, actor: AuthenticatedUser, consentId: string) {
    const consent = await this.prisma.parentConsent.findFirst({
      where: { id: consentId, schoolId: school.id },
      include: { student: { select: { userId: true } } },
    });
    if (!consent) throw new NotFoundException('Consent record not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const c = await tx.parentConsent.update({
        where: { id: consentId },
        data: {
          reminderSentAt: new Date(),
          reminderCount: { increment: 1 },
        },
      });
      await tx.consentHistory.create({
        data: {
          consentId,
          previousStatus: consent.status,
          newStatus: consent.status,
          action: 'REMINDER_SENT',
          actorRole: actor.role,
          actorId: actor.id,
          notes: `Authorised consent reminder sent by ${actor.email}`,
        },
      });
      return c;
    });

    await this.notifications.create({
      schoolId: school.id,
      recipientId: consent.student.userId,
      type: 'CONSENT_REMINDER',
      title: `Parent Consent Reminder (${consent.consentType})`,
      message: `${school.name} sent a reminder to complete ${consent.consentType.replace(/_/g, ' ').toLowerCase()} consent.`,
      entityType: 'ParentConsent',
      entityId: consentId,
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CONSENT_REMINDER_SENT',
      entityType: 'ParentConsent',
      entityId: consentId,
      summary: `Sent reminder for ${consent.consentType} consent`,
    });

    return {
      id: updated.id,
      reminderCount: updated.reminderCount,
      reminderSentAt: updated.reminderSentAt,
    };
  }

  async exportCsv(schoolId: string) {
    const items = await this.prisma.parentConsent.findMany({
      where: { schoolId },
      include: {
        student: {
          select: {
            admissionNumber: true,
            studentClass: true,
            section: true,
            user: { select: { fullName: true } },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const buffer = buildCsvBuffer(
      [
        'studentName',
        'admissionNumber',
        'class',
        'consentType',
        'status',
        'version',
        'submittedAt',
        'withdrawnAt',
      ],
      items.map((c) => ({
        studentName: c.student.user.fullName ?? '',
        admissionNumber: c.student.admissionNumber ?? '',
        class: `${c.student.studentClass ?? ''}${c.student.section ? '-' + c.student.section : ''}`,
        consentType: c.consentType,
        status: c.status,
        version: c.consentVersion,
        submittedAt: c.submittedAt?.toISOString() ?? '',
        withdrawnAt: c.withdrawnAt?.toISOString() ?? '',
      })),
    );

    return { filename: `consent-report-${new Date().toISOString().slice(0, 10)}.csv`, buffer };
  }
}
