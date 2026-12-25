import { Injectable, NotFoundException } from '@nestjs/common';
import { ChangeRequestStatus, Prisma, SchoolStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class SchoolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly emailService: EmailService,
  ) {}

  async findByCode(code: string) {
    const school = await this.prisma.school.findUnique({
      where: { code: code.trim().toUpperCase() },
      select: { id: true, name: true, code: true, status: true },
    });
    if (!school) {
      throw new NotFoundException('School not found');
    }
    return school;
  }

  async listSchools(status?: SchoolStatus) {
    const [schools, counts] = await Promise.all([
      this.prisma.school.findMany({
        where: status ? { status } : undefined,
        orderBy: { createdAt: 'desc' },
        include: {
          admin: {
            select: {
              id: true,
              email: true,
              fullName: true,
              status: true,
            },
          },
        },
      }),
      this.prisma.school.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    const summary = {
      ALL: 0,
      PENDING_APPROVAL: 0,
      APPROVED: 0,
      REJECTED: 0,
      SUSPENDED: 0,
      INACTIVE: 0,
    };

    for (const row of counts) {
      summary[row.status] = row._count._all;
      summary.ALL += row._count._all;
    }

    return { schools, summary };
  }

  async updateSchoolStatus(id: string, status: SchoolStatus, platformRemarks?: string) {
    const existing = await this.prisma.school.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        code: true,
        status: true,
        adminId: true,
        approvedAt: true,
        contactEmail: true,
        admin: { select: { email: true, fullName: true } },
      },
    });

    if (!existing) {
      throw new NotFoundException('School not found');
    }

    const updated = await this.prisma.school.update({
      where: { id },
      data: {
        status,
        ...(platformRemarks !== undefined
          ? { platformRemarks: platformRemarks.trim() || null }
          : {}),
        ...(status === SchoolStatus.APPROVED && !existing.approvedAt
          ? { approvedAt: new Date() }
          : {}),
      },
      include: {
        admin: {
          select: {
            id: true,
            email: true,
            fullName: true,
            status: true,
          },
        },
      },
    });

    // Guard duplicate notifications/emails when status did not actually change.
    if (existing.status !== status) {
      await this.notifications.create({
        schoolId: existing.id,
        recipientId: existing.adminId,
        type: 'SCHOOL_STATUS_UPDATED',
        title: `School status updated to ${status}`,
        message: platformRemarks?.trim()
          ? `${existing.name} is now ${status}. Remarks: ${platformRemarks.trim()}`
          : `${existing.name} is now ${status}.`,
        entityType: 'School',
        entityId: existing.id,
        actionUrl: 'profile',
      });

      const recipientEmail = existing.admin.email || existing.contactEmail;
      if (
        recipientEmail &&
        (status === SchoolStatus.APPROVED || status === SchoolStatus.REJECTED)
      ) {
        const template = status === SchoolStatus.APPROVED ? 'SCHOOL_APPROVED' : 'SCHOOL_REJECTED';
        await this.emailService.queueAndSend({
          idempotencyKey: `school:${existing.id}:status:${status}:${updated.updatedAt.toISOString()}`,
          recipientEmail,
          recipientUserId: existing.adminId,
          schoolId: existing.id,
          template,
          payload: {
            schoolName: existing.name,
            schoolCode: existing.code,
            applicantName: existing.admin.fullName ?? undefined,
            reason: platformRemarks?.trim() || undefined,
          },
        });
      }
    }

    return updated;
  }

  async listChangeRequests(status?: ChangeRequestStatus) {
    const requests = await this.prisma.schoolProfileChangeRequest.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'desc' },
      include: {
        school: { select: { id: true, name: true, code: true, status: true } },
        requestedBy: { select: { id: true, email: true, fullName: true } },
      },
    });
    return { requests };
  }

  async reviewChangeRequest(
    requestId: string,
    reviewerId: string,
    status: ChangeRequestStatus,
    reviewerRemarks?: string,
  ) {
    const req = await this.prisma.schoolProfileChangeRequest.findUnique({
      where: { id: requestId },
      include: { school: { select: { id: true, name: true, adminId: true } } },
    });
    if (!req) {
      throw new NotFoundException('Change request not found');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (status === ChangeRequestStatus.APPROVED && req.requestedChanges) {
        const changes = req.requestedChanges as Record<string, unknown>;
        const allowedUpdate: Prisma.SchoolUpdateInput = {};
        if (typeof changes.name === 'string') allowedUpdate.name = changes.name.trim();
        if (typeof changes.registrationNumber === 'string')
          allowedUpdate.registrationNumber = changes.registrationNumber.trim();
        if (typeof changes.board === 'string') allowedUpdate.board = changes.board.trim();
        if (typeof changes.schoolType === 'string')
          allowedUpdate.schoolType = changes.schoolType.trim();

        if (Object.keys(allowedUpdate).length > 0) {
          await tx.school.update({
            where: { id: req.schoolId },
            data: allowedUpdate,
          });
        }
      }

      return tx.schoolProfileChangeRequest.update({
        where: { id: requestId },
        data: {
          status,
          reviewedById: reviewerId,
          reviewerRemarks: reviewerRemarks?.trim() || null,
          reviewedAt: new Date(),
        },
      });
    });

    await this.notifications.create({
      schoolId: req.schoolId,
      recipientId: req.requestedById,
      type: 'PROFILE_CHANGE_REVIEWED',
      title: `Profile change request ${status}`,
      message: reviewerRemarks?.trim()
        ? `Your profile change request for ${req.school.name} was ${status}. Remarks: ${reviewerRemarks.trim()}`
        : `Your profile change request for ${req.school.name} was ${status}.`,
      entityType: 'SchoolProfileChangeRequest',
      entityId: req.id,
    });

    return updated;
  }
}
