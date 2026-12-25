import { createHash, randomBytes } from 'crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AccountStatus,
  BulkImportEntityType,
  BulkImportRowStatus,
  BulkImportStatus,
  FileCategory,
  InboxMessageCategory,
  InvitationStatus,
  Prisma,
  ReferenceMatchStatus,
  School,
  TeacherStatus,
  UserRole,
} from '@prisma/client';
import { AuthenticatedUser } from '../auth/types/auth.types';
import { AuditService } from '../audit/audit.service';
import { buildCsvBuffer, parseSpreadsheetBuffer } from '../../common/utils/spreadsheet.util';
import { PrismaService } from '../database/prisma.service';
import { EmailService } from '../email/email.service';
import { InboxService } from '../notifications/inbox.service';
import { NotificationsService } from '../notifications/notifications.service';
import { StorageService } from '../storage/storage.service';
import {
  CreateTeacherInvitationDto,
  TeacherAssignmentDto,
  UpdateTeacherAssignmentDto,
  UpdateTeacherStatusDto,
} from './dto/teachers.dto';

export interface TeacherListQuery {
  status?: TeacherStatus;
  department?: string;
  subject?: string;
  search?: string;
  page?: number;
  limit?: number;
}

@Injectable()
export class TeachersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly inbox: InboxService,
    private readonly emailService: EmailService,
    private readonly storage: StorageService,
  ) {}

  async listForSchool(schoolId: string, query: TeacherListQuery) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));

    const where: Prisma.TeacherProfileWhereInput = {
      schoolId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.department
        ? { department: { contains: query.department, mode: 'insensitive' } }
        : {}),
      ...(query.subject ? { subject: { contains: query.subject, mode: 'insensitive' } } : {}),
      ...(query.search
        ? {
            OR: [
              { employeeId: { contains: query.search, mode: 'insensitive' } },
              { department: { contains: query.search, mode: 'insensitive' } },
              { subject: { contains: query.search, mode: 'insensitive' } },
              { user: { fullName: { contains: query.search, mode: 'insensitive' } } },
              { user: { email: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [teachers, total, statusCounts] = await Promise.all([
      this.prisma.teacherProfile.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: {
            select: { id: true, email: true, fullName: true, status: true, createdAt: true },
          },
          assignments: {
            where: { isActive: true },
            orderBy: { createdAt: 'desc' },
          },
        },
      }),
      this.prisma.teacherProfile.count({ where }),
      this.prisma.teacherProfile.groupBy({
        by: ['status'],
        where: { schoolId },
        _count: { _all: true },
      }),
    ]);

    const summary = { ALL: 0, PENDING: 0, APPROVED: 0, REJECTED: 0 };
    for (const row of statusCounts) {
      summary[row.status] = row._count._all;
      summary.ALL += row._count._all;
    }

    return {
      teachers,
      summary,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async getById(schoolId: string, teacherId: string) {
    const teacher = await this.prisma.teacherProfile.findFirst({
      where: { id: teacherId, schoolId },
      include: {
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
            city: true,
            state: true,
            board: true,
            status: true,
          },
        },
        assignments: {
          orderBy: { createdAt: 'desc' },
          include: { academicYear: { select: { id: true, name: true } } },
        },
        coordinatedClubs: { select: { id: true, name: true, category: true, status: true } },
        matchedReferences: {
          select: {
            id: true,
            employeeId: true,
            fullName: true,
            email: true,
            department: true,
            matchStatus: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            learningActivities: true,
            coordinatedClubs: true,
            assignments: true,
          },
        },
      },
    });
    if (!teacher) {
      throw new NotFoundException('Teacher not found in your school');
    }

    const [reviewer, activityHistory] = await Promise.all([
      teacher.reviewedById
        ? this.prisma.user.findUnique({
            where: { id: teacher.reviewedById },
            select: { id: true, fullName: true, email: true, role: true },
          })
        : Promise.resolve(null),
      this.prisma.schoolAuditLog.findMany({
        where: {
          schoolId,
          entityId: teacher.id,
          entityType: { in: ['TeacherProfile', 'Teacher'] },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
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

    const { sessions, ...safeUser } = teacher.user;
    return {
      ...teacher,
      user: safeUser,
      lastLoginAt: sessions[0]?.createdAt ?? null,
      reviewer,
      activityHistory,
    };
  }

  async updateTeacherStatus(
    school: School,
    actor: AuthenticatedUser,
    teacherId: string,
    dto: UpdateTeacherStatusDto,
  ) {
    const teacher = await this.prisma.teacherProfile.findFirst({
      where: { id: teacherId, schoolId: school.id },
      include: { user: { select: { id: true, email: true, fullName: true } } },
    });

    if (!teacher) {
      throw new NotFoundException('Teacher registration not found for your school');
    }

    if (dto.status === TeacherStatus.REJECTED && !dto.rejectionReason?.trim()) {
      throw new BadRequestException('A rejection reason is mandatory when rejecting a teacher');
    }

    const nextAccountStatus =
      dto.status === TeacherStatus.APPROVED
        ? AccountStatus.ACTIVE
        : dto.status === TeacherStatus.REJECTED
          ? AccountStatus.DISABLED
          : AccountStatus.PENDING;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: teacher.userId },
        data: { status: nextAccountStatus },
      });

      const prof = await tx.teacherProfile.update({
        where: { id: teacherId },
        data: {
          status: dto.status,
          rejectionReason:
            dto.status === TeacherStatus.REJECTED ? dto.rejectionReason?.trim() : null,
          infoRequestNote: dto.infoRequestNote?.trim() || null,
          reviewedById: actor.id,
          reviewedAt: new Date(),
        },
        include: {
          user: { select: { id: true, email: true, fullName: true, status: true } },
        },
      });

      if (dto.status === TeacherStatus.APPROVED) {
        await tx.schoolReferenceTeacher.updateMany({
          where: { schoolId: school.id, matchedTeacherId: teacherId },
          data: { matchStatus: ReferenceMatchStatus.APPROVED },
        });
      }

      return prof;
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `TEACHER_${dto.status}`,
      entityType: 'TeacherProfile',
      entityId: teacherId,
      summary: `Set teacher ${teacher.user.email} status to ${dto.status}`,
      metadata: {
        rejectionReason: dto.rejectionReason ?? null,
        infoRequestNote: dto.infoRequestNote ?? null,
      },
    });

    const title =
      dto.status === TeacherStatus.APPROVED
        ? 'Teacher Registration Approved'
        : dto.status === TeacherStatus.REJECTED
          ? 'Teacher Registration Rejected'
          : 'Additional Information Requested';

    const message =
      dto.status === TeacherStatus.APPROVED
        ? `Your teacher registration at ${school.name} has been approved. You can now sign in.`
        : dto.status === TeacherStatus.REJECTED
          ? `Your teacher registration at ${school.name} was rejected. Reason: ${dto.rejectionReason?.trim()}`
          : `Additional information requested by ${school.name}: ${dto.infoRequestNote?.trim() || 'Please contact your school admin.'}`;

    await this.notifications.create({
      schoolId: school.id,
      recipientId: teacher.userId,
      type: `TEACHER_${dto.status}`,
      title,
      message,
      entityType: 'TeacherProfile',
      entityId: teacherId,
      actionUrl: '/teacher/inbox',
    });

    const teacherName = teacher.user.fullName?.trim() || teacher.user.email;
    const reviewedStamp = updated.reviewedAt ? updated.reviewedAt.toISOString() : Date.now();
    const inboxSubject =
      dto.status === TeacherStatus.APPROVED
        ? 'Congratulations! Your Skiilskuul Teacher Account Is Approved'
        : dto.status === TeacherStatus.REJECTED
          ? 'Update Regarding Your Skiilskuul Teacher Registration'
          : `Action Required: Additional Information for ${school.name}`;
    const inboxBody =
      dto.status === TeacherStatus.APPROVED
        ? [
            `Congratulations ${teacherName}!`,
            '',
            `Your teacher registration at ${school.name} has been approved.`,
            '',
            'You can now log in to your Skiilskuul Teacher Dashboard and access the features available to your account.',
            '',
            'Welcome to Skiilskuul!',
          ].join('\n')
        : dto.status === TeacherStatus.REJECTED
          ? [
              `Hello ${teacherName},`,
              '',
              `Your teacher registration at ${school.name} has been reviewed and was not approved at this time.`,
              dto.rejectionReason?.trim() ? `\nReason: ${dto.rejectionReason.trim()}` : '',
              '',
              'Please contact your school administration if you need clarification.',
            ].join('\n')
          : message;

    await Promise.allSettled([
      this.inbox.create({
        idempotencyKey: `teacher-status-inbox:${teacherId}:${dto.status}:${reviewedStamp}`,
        schoolId: school.id,
        recipientId: teacher.userId,
        senderId: actor.id,
        senderName: school.name,
        senderEmail: actor.email,
        category: InboxMessageCategory.REGISTRATION,
        subject: inboxSubject,
        body: inboxBody,
        actionLabel: dto.status === TeacherStatus.APPROVED ? 'Open Dashboard' : undefined,
        actionTarget: dto.status === TeacherStatus.APPROVED ? 'dashboard' : undefined,
        relatedEntityType: 'TeacherProfile',
        relatedEntityId: teacherId,
        isImportant: true,
      }),
      ...(dto.status === TeacherStatus.APPROVED
        ? [
            this.emailService.queueAndSend({
              idempotencyKey: `teacher-approved-email:${teacherId}:${reviewedStamp}`,
              recipientEmail: teacher.user.email,
              recipientUserId: teacher.userId,
              schoolId: school.id,
              template: 'TEACHER_APPROVED',
              payload: {
                applicantName: teacherName,
                schoolName: school.name,
                schoolCode: school.code,
              },
            }),
          ]
        : dto.status === TeacherStatus.REJECTED
          ? [
              this.emailService.queueAndSend({
                idempotencyKey: `teacher-rejected-email:${teacherId}:${reviewedStamp}`,
                recipientEmail: teacher.user.email,
                recipientUserId: teacher.userId,
                schoolId: school.id,
                template: 'TEACHER_REJECTED',
                payload: {
                  applicantName: teacherName,
                  schoolName: school.name,
                  schoolCode: school.code,
                  reason: dto.rejectionReason?.trim(),
                },
              }),
            ]
          : []),
    ]);

    return updated;
  }

  async bulkApprove(school: School, actor: AuthenticatedUser, teacherIds: string[]) {
    const teachers = await this.prisma.teacherProfile.findMany({
      where: {
        id: { in: teacherIds },
        schoolId: school.id,
        status: TeacherStatus.PENDING,
      },
      include: { user: { select: { id: true, email: true } } },
    });

    if (teachers.length === 0) {
      throw new BadRequestException('No eligible pending teachers found in selection');
    }

    await this.prisma.$transaction(async (tx) => {
      for (const t of teachers) {
        await tx.user.update({
          where: { id: t.userId },
          data: { status: AccountStatus.ACTIVE },
        });
        await tx.teacherProfile.update({
          where: { id: t.id },
          data: {
            status: TeacherStatus.APPROVED,
            reviewedById: actor.id,
            reviewedAt: new Date(),
            rejectionReason: null,
          },
        });
        await tx.schoolReferenceTeacher.updateMany({
          where: { schoolId: school.id, matchedTeacherId: t.id },
          data: { matchStatus: ReferenceMatchStatus.APPROVED },
        });
      }
    });

    await this.notifications.createMany(
      teachers.map((t) => ({
        schoolId: school.id,
        recipientId: t.userId,
        type: 'TEACHER_APPROVED',
        title: 'Teacher Registration Approved',
        message: `Your teacher registration at ${school.name} has been approved.`,
        entityType: 'TeacherProfile',
        entityId: t.id,
      })),
    );

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_BULK_APPROVED',
      entityType: 'TeacherProfile',
      summary: `Bulk approved ${teachers.length} teacher registrations`,
      metadata: { teacherIds: teachers.map((t) => t.id) },
    });

    return { approvedCount: teachers.length };
  }

  async toggleActivation(
    school: School,
    actor: AuthenticatedUser,
    teacherId: string,
    isActiveInSchool: boolean,
  ) {
    const teacher = await this.prisma.teacherProfile.findFirst({
      where: { id: teacherId, schoolId: school.id },
      include: { user: { select: { id: true, email: true } } },
    });
    if (!teacher) {
      throw new NotFoundException('Teacher not found in your school');
    }

    const updated = await this.prisma.teacherProfile.update({
      where: { id: teacherId },
      data: {
        isActiveInSchool,
        deactivatedAt: isActiveInSchool ? null : new Date(),
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: isActiveInSchool ? 'TEACHER_REACTIVATED' : 'TEACHER_DEACTIVATED',
      entityType: 'TeacherProfile',
      entityId: teacherId,
      summary: `${isActiveInSchool ? 'Reactivated' : 'Deactivated'} teacher ${teacher.user.email} in school`,
    });

    return updated;
  }

  // ---- Assignments ----

  async listAssignments(schoolId: string, teacherId?: string) {
    const assignments = await this.prisma.teacherSchoolAssignment.findMany({
      where: { schoolId, ...(teacherId ? { teacherId } : {}) },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
      include: {
        teacher: {
          include: { user: { select: { id: true, fullName: true, email: true } } },
        },
        academicYear: { select: { id: true, name: true } },
      },
    });
    return { assignments };
  }

  async createAssignment(school: School, actor: AuthenticatedUser, dto: TeacherAssignmentDto) {
    if (!dto.teacherId) {
      throw new BadRequestException('teacherId is required');
    }
    const teacher = await this.prisma.teacherProfile.findFirst({
      where: { id: dto.teacherId, schoolId: school.id },
      include: { user: { select: { id: true, email: true } } },
    });
    if (!teacher) {
      throw new NotFoundException('Teacher not found in your school');
    }

    const created = await this.prisma.teacherSchoolAssignment.create({
      data: {
        schoolId: school.id,
        teacherId: dto.teacherId,
        academicYearId: dto.academicYearId ?? null,
        className: dto.className.trim(),
        section: dto.section?.trim() || null,
        subject: dto.subject.trim(),
        roleLabel: dto.roleLabel?.trim() || 'SUBJECT_TEACHER',
      },
      include: {
        teacher: { include: { user: { select: { fullName: true, email: true } } } },
        academicYear: { select: { id: true, name: true } },
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_ASSIGNMENT_CREATED',
      entityType: 'TeacherSchoolAssignment',
      entityId: created.id,
      summary: `Assigned ${teacher.user.email} to ${dto.className}${dto.section ? '-' + dto.section : ''} (${dto.subject})`,
    });

    const assignmentLabel = `${dto.className.trim()}${dto.section?.trim() ? `-${dto.section.trim()}` : ''} (${dto.subject.trim()})`;
    const teacherDisplay =
      created.teacher.user.fullName?.trim() || teacher.user.email;

    await Promise.allSettled([
      this.notifications.create({
        schoolId: school.id,
        recipientId: teacher.userId,
        type: 'CLASS_ASSIGNED',
        title: 'New Class & Subject Assigned',
        message: `You have been assigned to ${assignmentLabel} at ${school.name}.`,
        entityType: 'TeacherSchoolAssignment',
        entityId: created.id,
        actionUrl: '/teacher/classes',
      }),
      this.inbox.create({
        idempotencyKey: `teacher-assign-inbox:${created.id}`,
        schoolId: school.id,
        recipientId: teacher.userId,
        senderId: actor.id,
        senderName: school.name,
        senderEmail: actor.email,
        category: InboxMessageCategory.ASSIGNMENT,
        subject: `New Class Assignment: ${assignmentLabel}`,
        body: `Hello ${teacherDisplay},\n\nYou have been assigned to ${assignmentLabel} at ${school.name}.\n\nOpen My Classes in your Teacher Dashboard to view your students and start publishing content.`,
        actionLabel: 'View My Classes',
        actionTarget: 'classes',
        relatedEntityType: 'TeacherSchoolAssignment',
        relatedEntityId: created.id,
      }),
      this.emailService.queueAndSend({
        idempotencyKey: `teacher-assign-email:${created.id}`,
        recipientEmail: teacher.user.email,
        recipientUserId: teacher.userId,
        schoolId: school.id,
        template: 'TEACHER_CLASS_ASSIGNED',
        payload: {
          applicantName: teacherDisplay,
          schoolName: school.name,
          schoolCode: school.code,
          assignedSummary: assignmentLabel,
        },
      }),
    ]);

    return created;
  }

  async updateAssignment(
    school: School,
    actor: AuthenticatedUser,
    assignmentId: string,
    dto: UpdateTeacherAssignmentDto,
  ) {
    const existing = await this.prisma.teacherSchoolAssignment.findFirst({
      where: { id: assignmentId, schoolId: school.id },
    });
    if (!existing) {
      throw new NotFoundException('Teacher assignment not found in your school');
    }

    const updated = await this.prisma.teacherSchoolAssignment.update({
      where: { id: assignmentId },
      data: {
        ...(dto.academicYearId !== undefined ? { academicYearId: dto.academicYearId } : {}),
        ...(dto.className !== undefined ? { className: dto.className.trim() } : {}),
        ...(dto.section !== undefined ? { section: dto.section?.trim() || null } : {}),
        ...(dto.subject !== undefined ? { subject: dto.subject.trim() } : {}),
        ...(dto.roleLabel !== undefined ? { roleLabel: dto.roleLabel.trim() } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_ASSIGNMENT_UPDATED',
      entityType: 'TeacherSchoolAssignment',
      entityId: assignmentId,
      summary: `Updated teacher assignment ${updated.className} (${updated.subject})`,
    });

    return updated;
  }

  async deleteAssignment(school: School, actor: AuthenticatedUser, assignmentId: string) {
    const existing = await this.prisma.teacherSchoolAssignment.findFirst({
      where: { id: assignmentId, schoolId: school.id },
    });
    if (!existing) {
      throw new NotFoundException('Teacher assignment not found in your school');
    }

    await this.prisma.teacherSchoolAssignment.delete({ where: { id: assignmentId } });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_ASSIGNMENT_DELETED',
      entityType: 'TeacherSchoolAssignment',
      entityId: assignmentId,
      summary: `Removed assignment ${existing.className} (${existing.subject})`,
    });

    return { deleted: true };
  }

  // ---- Invitations ----

  async listInvitations(schoolId: string) {
    const invitations = await this.prisma.schoolInvitation.findMany({
      where: { schoolId, role: UserRole.TEACHER },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        fullName: true,
        employeeId: true,
        department: true,
        subject: true,
        status: true,
        expiresAt: true,
        acceptedAt: true,
        createdAt: true,
      },
    });
    return { invitations };
  }

  async createInvitation(
    school: School,
    actor: AuthenticatedUser,
    dto: CreateTeacherInvitationDto,
  ) {
    const email = dto.email.trim().toLowerCase();
    const tokenRaw = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(tokenRaw).digest('hex');
    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    const invitation = await this.prisma.schoolInvitation.create({
      data: {
        schoolId: school.id,
        invitedById: actor.id,
        role: UserRole.TEACHER,
        email,
        fullName: dto.fullName?.trim() || null,
        employeeId: dto.employeeId?.trim() || null,
        department: dto.department?.trim() || null,
        subject: dto.subject?.trim() || null,
        tokenHash,
        expiresAt,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        employeeId: true,
        department: true,
        subject: true,
        status: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_INVITED',
      entityType: 'SchoolInvitation',
      entityId: invitation.id,
      summary: `Invited teacher ${email} to ${school.name}`,
    });

    return { invitation, schoolCode: school.code };
  }

  async bulkInvite(school: School, actor: AuthenticatedUser, items: CreateTeacherInvitationDto[]) {
    const results = [];
    for (const item of items) {
      results.push(await this.createInvitation(school, actor, item));
    }
    return { createdCount: results.length, invitations: results.map((r) => r.invitation) };
  }

  async revokeInvitation(school: School, actor: AuthenticatedUser, id: string) {
    const existing = await this.prisma.schoolInvitation.findFirst({
      where: { id, schoolId: school.id, role: UserRole.TEACHER },
    });
    if (!existing) {
      throw new NotFoundException('Invitation not found');
    }

    const updated = await this.prisma.schoolInvitation.update({
      where: { id },
      data: { status: InvitationStatus.REVOKED },
      select: { id: true, email: true, status: true },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_INVITATION_REVOKED',
      entityType: 'SchoolInvitation',
      entityId: id,
      summary: `Revoked teacher invitation for ${existing.email}`,
    });

    return updated;
  }

  // ---- Bulk Import & Reference Matching ----

  async listImportJobs(schoolId: string) {
    const jobs = await this.prisma.bulkImportJob.findMany({
      where: { schoolId, entityType: BulkImportEntityType.TEACHER },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return { jobs };
  }

  async listReferences(schoolId: string) {
    const references = await this.prisma.schoolReferenceTeacher.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
      include: {
        matchedTeacher: {
          include: { user: { select: { id: true, email: true, fullName: true } } },
        },
      },
    });
    return { references };
  }

  async previewImport(school: School, actor: AuthenticatedUser, file: Express.Multer.File) {
    const stored = await this.storage.savePrivateFile({
      file,
      schoolId: school.id,
      uploadedById: actor.id,
      category: FileCategory.BULK_IMPORT,
      allowedExtensions: new Set(['.csv', '.xlsx']),
    });

    const parsedRows = await parseSpreadsheetBuffer(file.buffer, file.originalname);
    const existingRefs = await this.prisma.schoolReferenceTeacher.findMany({
      where: { schoolId: school.id },
      select: { employeeId: true, email: true },
    });
    const existingEmpIds = new Set(existingRefs.map((r) => r.employeeId.toUpperCase()));
    const existingEmails = new Set(existingRefs.map((r) => r.email.toLowerCase()));

    const existingTeachers = await this.prisma.teacherProfile.findMany({
      where: { schoolId: school.id },
      include: { user: { select: { email: true } } },
    });
    const teacherByEmp = new Map(
      existingTeachers.filter((t) => t.employeeId).map((t) => [t.employeeId!.toUpperCase(), t]),
    );
    const teacherByEmail = new Map(existingTeachers.map((t) => [t.user.email.toLowerCase(), t]));

    const seenEmpIds = new Set<string>();
    const seenEmails = new Set<string>();

    let validRows = 0;
    let invalidRows = 0;
    let duplicateRows = 0;
    let matchedRows = 0;

    const rowsToCreate: Prisma.BulkImportRowCreateManyJobInput[] = parsedRows.map((raw, idx) => {
      const employeeId = (raw.employee_id || raw.emp_id || '').trim().toUpperCase();
      const email = (raw.email || '').trim().toLowerCase();
      const fullName = (raw.full_name || raw.name || '').trim();
      const errors: string[] = [];

      if (!employeeId) errors.push('employee_id is required');
      if (!email || !email.includes('@')) errors.push('valid email is required');
      if (!fullName) errors.push('full_name is required');

      let status: BulkImportRowStatus = BulkImportRowStatus.VALID;
      if (errors.length > 0) {
        status = BulkImportRowStatus.INVALID;
        invalidRows++;
      } else if (
        existingEmpIds.has(employeeId) ||
        seenEmpIds.has(employeeId) ||
        existingEmails.has(email) ||
        seenEmails.has(email)
      ) {
        status = BulkImportRowStatus.DUPLICATE;
        errors.push('Duplicate employee_id or email detected');
        duplicateRows++;
      } else {
        seenEmpIds.add(employeeId);
        seenEmails.add(email);
        validRows++;
      }

      const matched =
        (employeeId && teacherByEmp.get(employeeId)) || (email && teacherByEmail.get(email));
      let matchNote: string | null = null;
      if (matched) {
        matchNote = `Matches registered teacher (${matched.status})`;
        if (status === BulkImportRowStatus.VALID) matchedRows++;
      }

      return {
        rowNumber: idx + 2,
        rawData: raw,
        normalizedData: {
          employeeId,
          email,
          fullName,
          mobileNumber: raw.mobile_number || raw.phone || null,
          department: raw.department || null,
          subject: raw.subject || null,
          qualification: raw.qualification || null,
          designation: raw.designation || null,
          experience: raw.experience || null,
        },
        status,
        errors,
        matchNote,
      };
    });

    const job = await this.prisma.bulkImportJob.create({
      data: {
        schoolId: school.id,
        uploadedById: actor.id,
        entityType: BulkImportEntityType.TEACHER,
        fileName: stored.originalName,
        fileId: stored.id,
        status: BulkImportStatus.PREVIEW,
        totalRows: parsedRows.length,
        validRows,
        invalidRows,
        duplicateRows,
        matchedRows,
        rows: { createMany: { data: rowsToCreate } },
      },
      include: { rows: { orderBy: { rowNumber: 'asc' }, take: 200 } },
    });

    return job;
  }

  async confirmImport(school: School, actor: AuthenticatedUser, jobId: string) {
    const job = await this.prisma.bulkImportJob.findFirst({
      where: { id: jobId, schoolId: school.id, entityType: BulkImportEntityType.TEACHER },
      include: { rows: { orderBy: { rowNumber: 'asc' } } },
    });
    if (!job) {
      throw new NotFoundException('Import job not found');
    }
    if (job.status !== BulkImportStatus.PREVIEW) {
      throw new BadRequestException('Import job has already been processed');
    }

    const existingTeachers = await this.prisma.teacherProfile.findMany({
      where: { schoolId: school.id },
      include: { user: { select: { email: true } } },
    });
    const teacherByEmp = new Map(
      existingTeachers.filter((t) => t.employeeId).map((t) => [t.employeeId!.toUpperCase(), t]),
    );
    const teacherByEmail = new Map(existingTeachers.map((t) => [t.user.email.toLowerCase(), t]));

    let importedRows = 0;

    await this.prisma.$transaction(async (tx) => {
      for (const row of job.rows) {
        if (row.status !== BulkImportRowStatus.VALID || !row.normalizedData) continue;
        const data = row.normalizedData as Record<string, string | null>;
        const employeeId = (data.employeeId ?? '').toUpperCase();
        const email = (data.email ?? '').toLowerCase();
        const matched = teacherByEmp.get(employeeId) ?? teacherByEmail.get(email) ?? null;

        await tx.schoolReferenceTeacher.create({
          data: {
            schoolId: school.id,
            importJobId: job.id,
            employeeId,
            email,
            fullName: data.fullName ?? '',
            mobileNumber: data.mobileNumber ?? null,
            department: data.department ?? null,
            subject: data.subject ?? null,
            qualification: data.qualification ?? null,
            designation: data.designation ?? null,
            experience: data.experience ?? null,
            matchedTeacherId: matched?.id ?? null,
            matchStatus: matched
              ? matched.status === TeacherStatus.APPROVED
                ? ReferenceMatchStatus.APPROVED
                : ReferenceMatchStatus.MATCHED
              : ReferenceMatchStatus.UNMATCHED,
          },
        });

        await tx.bulkImportRow.update({
          where: { id: row.id },
          data: { status: BulkImportRowStatus.IMPORTED },
        });
        importedRows++;
      }

      await tx.bulkImportJob.update({
        where: { id: job.id },
        data: {
          status: BulkImportStatus.COMPLETED,
          importedRows,
          confirmedAt: new Date(),
        },
      });
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_BULK_IMPORT_CONFIRMED',
      entityType: 'BulkImportJob',
      entityId: job.id,
      summary: `Imported ${importedRows} teacher reference records from ${job.fileName}`,
    });

    return { jobId: job.id, importedRows, status: BulkImportStatus.COMPLETED };
  }

  async getImportErrorCsv(
    schoolId: string,
    jobId: string,
  ): Promise<{ filename: string; buffer: Buffer }> {
    const job = await this.prisma.bulkImportJob.findFirst({
      where: { id: jobId, schoolId, entityType: BulkImportEntityType.TEACHER },
      include: {
        rows: {
          where: {
            status: {
              in: [
                BulkImportRowStatus.INVALID,
                BulkImportRowStatus.DUPLICATE,
                BulkImportRowStatus.FAILED,
              ],
            },
          },
          orderBy: { rowNumber: 'asc' },
        },
      },
    });
    if (!job) {
      throw new NotFoundException('Import job not found');
    }

    const buffer = buildCsvBuffer(
      ['rowNumber', 'status', 'errors', 'rawData'],
      job.rows.map((r) => ({
        rowNumber: r.rowNumber,
        status: r.status,
        errors: r.errors.join('; '),
        rawData: JSON.stringify(r.rawData),
      })),
    );
    return { filename: `teacher-import-errors-${job.id.slice(0, 8)}.csv`, buffer };
  }
}
