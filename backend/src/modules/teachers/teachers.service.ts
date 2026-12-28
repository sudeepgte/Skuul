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

  async getAssignmentOptions(schoolId: string) {
    const [approvedTeachers, academicYears, studentClasses, existingAssignments, refStudents, platformSubjects] =
      await Promise.all([
        this.prisma.teacherProfile.findMany({
          where: { schoolId, status: TeacherStatus.APPROVED, isActiveInSchool: true },
          select: {
            id: true,
            subject: true,
            department: true,
            employeeId: true,
            user: { select: { fullName: true, email: true } },
          },
          orderBy: { user: { fullName: 'asc' } },
        }),
        this.prisma.academicYear.findMany({
          where: { schoolId, isArchived: false },
          orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
          select: { id: true, name: true, isCurrent: true },
        }),
        this.prisma.studentProfile.findMany({
          where: { schoolId, studentClass: { not: null } },
          select: { studentClass: true, section: true },
          distinct: ['studentClass', 'section'],
        }),
        this.prisma.teacherSchoolAssignment.findMany({
          where: { schoolId },
          select: { className: true, section: true, subject: true },
        }),
        this.prisma.schoolReferenceStudent.findMany({
          where: { schoolId, studentClass: { not: null } },
          select: { studentClass: true, section: true },
          distinct: ['studentClass', 'section'],
        }),
        this.prisma.learningSubject.findMany({
          where: { isActive: true },
          select: { name: true },
          orderBy: { name: 'asc' },
        }),
      ]);

    const sectionsByClass: Record<string, Set<string>> = {};
    const addClassSection = (cls: string | null | undefined, sec: string | null | undefined) => {
      const c = cls?.trim();
      if (!c) return;
      if (!sectionsByClass[c]) sectionsByClass[c] = new Set<string>();
      const s = sec?.trim();
      if (s) sectionsByClass[c].add(s);
    };

    for (const row of studentClasses) addClassSection(row.studentClass, row.section);
    for (const row of refStudents) addClassSection(row.studentClass, row.section);
    for (const row of existingAssignments) addClassSection(row.className, row.section);

    const subjectSet = new Set<string>();
    for (const s of platformSubjects) if (s.name.trim()) subjectSet.add(s.name.trim());
    for (const a of existingAssignments) if (a.subject.trim()) subjectSet.add(a.subject.trim());
    for (const t of approvedTeachers) if (t.subject?.trim()) subjectSet.add(t.subject.trim());

    return {
      teachers: approvedTeachers,
      academicYears,
      classes: Object.keys(sectionsByClass).sort(),
      sectionsByClass: Object.fromEntries(
        Object.entries(sectionsByClass).map(([k, v]) => [k, Array.from(v).sort()]),
      ),
      subjects: Array.from(subjectSet).sort(),
    };
  }

  async getAssignmentHistory(schoolId: string, teacherId?: string) {
    const [logs, inactiveAssignments] = await Promise.all([
      this.prisma.schoolAuditLog.findMany({
        where: { schoolId, entityType: 'TeacherSchoolAssignment' },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.teacherSchoolAssignment.findMany({
        where: { schoolId, isActive: false, ...(teacherId ? { teacherId } : {}) },
        orderBy: { updatedAt: 'desc' },
        include: {
          teacher: { include: { user: { select: { fullName: true, email: true } } } },
          academicYear: { select: { id: true, name: true } },
        },
      }),
    ]);
    return { logs, inactiveAssignments };
  }

  async createAssignment(school: School, actor: AuthenticatedUser, dto: TeacherAssignmentDto) {
    if (!dto.teacherId) {
      throw new BadRequestException('teacherId is required');
    }
    const teacher = await this.prisma.teacherProfile.findFirst({
      where: {
        id: dto.teacherId,
        schoolId: school.id,
        status: TeacherStatus.APPROVED,
        isActiveInSchool: true,
      },
      include: { user: { select: { id: true, email: true } } },
    });
    if (!teacher) {
      throw new NotFoundException('Approved active teacher not found in your school');
    }

    if (dto.academicYearId) {
      const ay = await this.prisma.academicYear.findFirst({
        where: { id: dto.academicYearId, schoolId: school.id },
        select: { id: true },
      });
      if (!ay) {
        throw new BadRequestException('Academic year not found in your school');
      }
    }

    const subjectList = Array.from(
      new Set(
        [...(dto.subjects ?? []), ...(dto.subject ? [dto.subject] : [])]
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    );
    if (subjectList.length === 0) {
      throw new BadRequestException('At least one subject is required');
    }

    const className = dto.className.trim();
    const section = dto.section?.trim() || null;

    // Prevent duplicate active assignments for this teacher/class/section/subject/year.
    for (const subj of subjectList) {
      const dup = await this.prisma.teacherSchoolAssignment.findFirst({
        where: {
          schoolId: school.id,
          teacherId: dto.teacherId,
          className: { equals: className, mode: 'insensitive' },
          section: section ? { equals: section, mode: 'insensitive' } : null,
          subject: { equals: subj, mode: 'insensitive' },
          academicYearId: dto.academicYearId ?? null,
          isActive: true,
        },
        select: { id: true },
      });
      if (dup) {
        throw new BadRequestException(
          `Active assignment already exists for ${className}${section ? '-' + section : ''} (${subj})`,
        );
      }
    }

    const createdList = await this.prisma.$transaction(
      subjectList.map((subj) =>
        this.prisma.teacherSchoolAssignment.create({
          data: {
            schoolId: school.id,
            teacherId: dto.teacherId!,
            academicYearId: dto.academicYearId ?? null,
            className,
            section,
            subject: subj,
            roleLabel: dto.roleLabel?.trim() || 'SUBJECT_TEACHER',
          },
          include: {
            teacher: { include: { user: { select: { fullName: true, email: true } } } },
            academicYear: { select: { id: true, name: true } },
          },
        }),
      ),
    );

    const primary = createdList[0];
    const assignmentLabel = `${className}${section ? `-${section}` : ''} (${subjectList.join(', ')})`;
    const teacherDisplay = primary.teacher.user.fullName?.trim() || teacher.user.email;

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_ASSIGNMENT_CREATED',
      entityType: 'TeacherSchoolAssignment',
      entityId: primary.id,
      summary: `Assigned ${teacher.user.email} to ${assignmentLabel}`,
    });

    await Promise.allSettled([
      this.notifications.create({
        schoolId: school.id,
        recipientId: teacher.userId,
        type: 'CLASS_ASSIGNED',
        title: 'New Class & Subject Assigned',
        message: `You have been assigned to ${assignmentLabel} at ${school.name}.`,
        entityType: 'TeacherSchoolAssignment',
        entityId: primary.id,
        actionUrl: '/teacher/classes',
      }),
      this.inbox.create({
        idempotencyKey: `teacher-assign-inbox:${primary.id}`,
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
        relatedEntityId: primary.id,
      }),
      this.emailService.queueAndSend({
        idempotencyKey: `teacher-assign-email:${primary.id}`,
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

    return createdList.length === 1 ? primary : { assignments: createdList, count: createdList.length };
  }

  async deactivateAssignment(school: School, actor: AuthenticatedUser, assignmentId: string) {
    const existing = await this.prisma.teacherSchoolAssignment.findFirst({
      where: { id: assignmentId, schoolId: school.id },
      include: { teacher: { select: { userId: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Teacher assignment not found in your school');
    }
    const updated = await this.prisma.teacherSchoolAssignment.update({
      where: { id: assignmentId },
      data: { isActive: false },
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
      action: 'TEACHER_ASSIGNMENT_DEACTIVATED',
      entityType: 'TeacherSchoolAssignment',
      entityId: assignmentId,
      summary: `Deactivated assignment ${existing.className}${existing.section ? '-' + existing.section : ''} (${existing.subject})`,
    });
    await this.notifications.create({
      schoolId: school.id,
      recipientId: existing.teacher.userId,
      type: 'CLASS_UNASSIGNED',
      title: 'Class Assignment Updated',
      message: `Your assignment to ${existing.className}${existing.section ? '-' + existing.section : ''} (${existing.subject}) has been deactivated by School Admin.`,
      entityType: 'TeacherSchoolAssignment',
      entityId: assignmentId,
    });
    return updated;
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

    if (dto.academicYearId) {
      const ay = await this.prisma.academicYear.findFirst({
        where: { id: dto.academicYearId, schoolId: school.id },
        select: { id: true },
      });
      if (!ay) {
        throw new BadRequestException('Academic year not found in your school');
      }
    }

    const nextClassName = dto.className !== undefined ? dto.className.trim() : existing.className;
    const nextSection = dto.section !== undefined ? dto.section?.trim() || null : existing.section;
    const nextSubject = dto.subject !== undefined ? dto.subject.trim() : existing.subject;
    const nextAcademicYearId =
      dto.academicYearId !== undefined ? dto.academicYearId || null : existing.academicYearId;
    const nextIsActive = dto.isActive !== undefined ? dto.isActive : existing.isActive;

    if (nextIsActive) {
      const dup = await this.prisma.teacherSchoolAssignment.findFirst({
        where: {
          id: { not: assignmentId },
          schoolId: school.id,
          teacherId: existing.teacherId,
          className: { equals: nextClassName, mode: 'insensitive' },
          section: nextSection ? { equals: nextSection, mode: 'insensitive' } : null,
          subject: { equals: nextSubject, mode: 'insensitive' },
          academicYearId: nextAcademicYearId,
          isActive: true,
        },
        select: { id: true },
      });
      if (dup) {
        throw new BadRequestException(
          `Active assignment already exists for ${nextClassName}${nextSection ? '-' + nextSection : ''} (${nextSubject})`,
        );
      }
    }

    const updated = await this.prisma.teacherSchoolAssignment.update({
      where: { id: assignmentId },
      data: {
        ...(dto.academicYearId !== undefined ? { academicYearId: dto.academicYearId || null } : {}),
        ...(dto.className !== undefined ? { className: nextClassName } : {}),
        ...(dto.section !== undefined ? { section: nextSection } : {}),
        ...(dto.subject !== undefined ? { subject: nextSubject } : {}),
        ...(dto.roleLabel !== undefined ? { roleLabel: dto.roleLabel.trim() } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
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
      action: 'TEACHER_ASSIGNMENT_UPDATED',
      entityType: 'TeacherSchoolAssignment',
      entityId: assignmentId,
      summary: `Updated teacher assignment ${updated.className}${updated.section ? '-' + updated.section : ''} (${updated.subject})`,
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
