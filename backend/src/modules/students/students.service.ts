import { createHash, randomBytes } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountStatus,
  BulkImportEntityType,
  BulkImportRowStatus,
  BulkImportStatus,
  FileCategory,
  InvitationStatus,
  Prisma,
  ReferenceMatchStatus,
  School,
  StudentStatus,
  UserRole,
} from '@prisma/client';
import { AuthenticatedUser } from '../auth/types/auth.types';
import { AuditService } from '../audit/audit.service';
import { buildCsvBuffer, parseSpreadsheetBuffer } from '../../common/utils/spreadsheet.util';
import { PrismaService } from '../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { StorageService } from '../storage/storage.service';
import {
  CreateStudentInvitationDto,
  UpdateStudentAcademicDto,
  UpdateStudentStatusDto,
} from './dto/students.dto';

export interface StudentListQuery {
  status?: StudentStatus;
  studentClass?: string;
  section?: string;
  academicYear?: string;
  search?: string;
  page?: number;
  limit?: number;
}

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
  ) {}

  async listForSchool(schoolId: string, query: StudentListQuery) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));

    const where: Prisma.StudentProfileWhereInput = {
      schoolId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.studentClass
        ? { studentClass: { equals: query.studentClass, mode: 'insensitive' } }
        : {}),
      ...(query.section ? { section: { equals: query.section, mode: 'insensitive' } } : {}),
      ...(query.academicYear ? { academicYear: query.academicYear } : {}),
      ...(query.search
        ? {
            OR: [
              { admissionNumber: { contains: query.search, mode: 'insensitive' } },
              { studentId: { contains: query.search, mode: 'insensitive' } },
              { user: { fullName: { contains: query.search, mode: 'insensitive' } } },
              { user: { email: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [students, total, statusCounts] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: {
            select: { id: true, email: true, fullName: true, status: true, createdAt: true },
          },
          consents: {
            select: { id: true, consentType: true, status: true, submittedAt: true },
          },
        },
      }),
      this.prisma.studentProfile.count({ where }),
      this.prisma.studentProfile.groupBy({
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
      students,
      summary,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async getById(schoolId: string, studentId: string) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: studentId, schoolId },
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
            registrationNumber: true,
            board: true,
            city: true,
            state: true,
            status: true,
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
        clubMemberships: {
          include: { club: { select: { id: true, name: true, category: true } } },
        },
        achievements: {
          orderBy: { achievementDate: 'desc' },
          select: { id: true, title: true, category: true, status: true, achievementDate: true },
        },
      },
    });
    if (!student) {
      throw new NotFoundException('Student not found in your school');
    }

    const [reviewer, activityHistory] = await Promise.all([
      student.reviewedById
        ? this.prisma.user.findUnique({
            where: { id: student.reviewedById },
            select: { id: true, fullName: true, email: true, role: true },
          })
        : Promise.resolve(null),
      this.prisma.schoolAuditLog.findMany({
        where: {
          schoolId,
          entityId: student.id,
          entityType: { in: ['StudentProfile', 'Student'] },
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

    const { sessions, ...safeUser } = student.user;
    return {
      ...student,
      user: safeUser,
      lastLoginAt: sessions[0]?.createdAt ?? null,
      reviewer,
      activityHistory,
    };
  }

  async updateStudentStatus(
    school: School,
    actor: AuthenticatedUser,
    studentId: string,
    dto: UpdateStudentStatusDto,
  ) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: studentId, schoolId: school.id },
      include: { user: { select: { id: true, email: true } } },
    });

    if (!student) {
      throw new NotFoundException('Student registration not found for your school');
    }

    if (dto.status === StudentStatus.REJECTED && !dto.rejectionReason?.trim()) {
      throw new BadRequestException('A rejection reason is mandatory when rejecting a student');
    }

    const nextAccountStatus =
      dto.status === StudentStatus.APPROVED
        ? AccountStatus.ACTIVE
        : dto.status === StudentStatus.REJECTED
          ? AccountStatus.DISABLED
          : AccountStatus.PENDING;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: student.userId },
        data: { status: nextAccountStatus },
      });

      const prof = await tx.studentProfile.update({
        where: { id: studentId },
        data: {
          status: dto.status,
          rejectionReason:
            dto.status === StudentStatus.REJECTED ? dto.rejectionReason?.trim() : null,
          infoRequestNote: dto.infoRequestNote?.trim() || null,
          reviewedById: actor.id,
          reviewedAt: new Date(),
        },
        include: {
          user: { select: { id: true, email: true, fullName: true, status: true } },
        },
      });

      if (dto.status === StudentStatus.APPROVED) {
        await tx.schoolReferenceStudent.updateMany({
          where: { schoolId: school.id, matchedStudentId: studentId },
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
      action: `STUDENT_${dto.status}`,
      entityType: 'StudentProfile',
      entityId: studentId,
      summary: `Set student ${student.user.email} status to ${dto.status}`,
      metadata: {
        rejectionReason: dto.rejectionReason ?? null,
        infoRequestNote: dto.infoRequestNote ?? null,
      },
    });

    await this.notifications.create({
      schoolId: school.id,
      recipientId: student.userId,
      type: `STUDENT_${dto.status}`,
      title:
        dto.status === StudentStatus.APPROVED
          ? 'Student Registration Approved'
          : dto.status === StudentStatus.REJECTED
            ? 'Student Registration Rejected'
            : 'Additional Information Requested',
      message:
        dto.status === StudentStatus.APPROVED
          ? `Your student registration at ${school.name} has been approved.`
          : dto.status === StudentStatus.REJECTED
            ? `Your student registration at ${school.name} was rejected. Reason: ${dto.rejectionReason?.trim()}`
            : `Additional information requested by ${school.name}: ${dto.infoRequestNote?.trim() || 'Please contact your school admin.'}`,
      entityType: 'StudentProfile',
      entityId: studentId,
    });

    return updated;
  }

  async bulkApprove(school: School, actor: AuthenticatedUser, studentIds: string[]) {
    const students = await this.prisma.studentProfile.findMany({
      where: {
        id: { in: studentIds },
        schoolId: school.id,
        status: StudentStatus.PENDING,
      },
      include: { user: { select: { id: true, email: true } } },
    });

    if (students.length === 0) {
      throw new BadRequestException('No eligible pending students found in selection');
    }

    await this.prisma.$transaction(async (tx) => {
      for (const s of students) {
        await tx.user.update({
          where: { id: s.userId },
          data: { status: AccountStatus.ACTIVE },
        });
        await tx.studentProfile.update({
          where: { id: s.id },
          data: {
            status: StudentStatus.APPROVED,
            reviewedById: actor.id,
            reviewedAt: new Date(),
            rejectionReason: null,
          },
        });
        await tx.schoolReferenceStudent.updateMany({
          where: { schoolId: school.id, matchedStudentId: s.id },
          data: { matchStatus: ReferenceMatchStatus.APPROVED },
        });
      }
    });

    await this.notifications.createMany(
      students.map((s) => ({
        schoolId: school.id,
        recipientId: s.userId,
        type: 'STUDENT_APPROVED',
        title: 'Student Registration Approved',
        message: `Your student registration at ${school.name} has been approved.`,
        entityType: 'StudentProfile',
        entityId: s.id,
      })),
    );

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'STUDENT_BULK_APPROVED',
      entityType: 'StudentProfile',
      summary: `Bulk approved ${students.length} student registrations`,
    });

    return { approvedCount: students.length };
  }

  async updateAcademic(
    school: School,
    actor: AuthenticatedUser,
    studentId: string,
    dto: UpdateStudentAcademicDto,
  ) {
    const existing = await this.prisma.studentProfile.findFirst({
      where: { id: studentId, schoolId: school.id },
      include: { user: { select: { email: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Student not found in your school');
    }

    const nextAdmission = dto.admissionNumber?.trim() ?? existing.admissionNumber;
    const nextYear = dto.academicYear?.trim() ?? existing.academicYear;

    if (nextAdmission && nextYear && (dto.admissionNumber || dto.academicYear)) {
      const duplicate = await this.prisma.studentProfile.findFirst({
        where: {
          schoolId: school.id,
          admissionNumber: nextAdmission,
          academicYear: nextYear,
          NOT: { id: studentId },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException(
          `Admission number "${nextAdmission}" is already assigned in academic year "${nextYear}"`,
        );
      }
    }

    const updated = await this.prisma.studentProfile.update({
      where: { id: studentId },
      data: {
        ...(dto.studentClass !== undefined ? { studentClass: dto.studentClass.trim() } : {}),
        ...(dto.section !== undefined ? { section: dto.section.trim() } : {}),
        ...(dto.academicYear !== undefined ? { academicYear: dto.academicYear.trim() } : {}),
        ...(dto.admissionNumber !== undefined
          ? { admissionNumber: dto.admissionNumber.trim() }
          : {}),
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'STUDENT_ACADEMIC_UPDATED',
      entityType: 'StudentProfile',
      entityId: studentId,
      summary: `Updated academic grouping for ${existing.user.email} (${updated.studentClass ?? '-'}/${updated.section ?? '-'})`,
    });

    return updated;
  }

  async toggleActivation(
    school: School,
    actor: AuthenticatedUser,
    studentId: string,
    isActiveInSchool: boolean,
  ) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: studentId, schoolId: school.id },
      include: { user: { select: { email: true } } },
    });
    if (!student) {
      throw new NotFoundException('Student not found in your school');
    }

    const updated = await this.prisma.studentProfile.update({
      where: { id: studentId },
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
      action: isActiveInSchool ? 'STUDENT_REACTIVATED' : 'STUDENT_DEACTIVATED',
      entityType: 'StudentProfile',
      entityId: studentId,
      summary: `${isActiveInSchool ? 'Reactivated' : 'Deactivated'} student ${student.user.email}`,
    });

    return updated;
  }

  // ---- Invitations ----

  async listInvitations(schoolId: string) {
    const invitations = await this.prisma.schoolInvitation.findMany({
      where: { schoolId, role: UserRole.USER },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        fullName: true,
        admissionNumber: true,
        studentClass: true,
        section: true,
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
    dto: CreateStudentInvitationDto,
  ) {
    const email = dto.email.trim().toLowerCase();
    const tokenRaw = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(tokenRaw).digest('hex');
    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    const invitation = await this.prisma.schoolInvitation.create({
      data: {
        schoolId: school.id,
        invitedById: actor.id,
        role: UserRole.USER,
        email,
        fullName: dto.fullName?.trim() || null,
        admissionNumber: dto.admissionNumber?.trim() || null,
        studentClass: dto.studentClass?.trim() || null,
        section: dto.section?.trim() || null,
        tokenHash,
        expiresAt,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        admissionNumber: true,
        studentClass: true,
        section: true,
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
      action: 'STUDENT_INVITED',
      entityType: 'SchoolInvitation',
      entityId: invitation.id,
      summary: `Invited student ${email} to ${school.name}`,
    });

    return { invitation, schoolCode: school.code };
  }

  async bulkInvite(school: School, actor: AuthenticatedUser, items: CreateStudentInvitationDto[]) {
    const results = [];
    for (const item of items) {
      results.push(await this.createInvitation(school, actor, item));
    }
    return { createdCount: results.length, invitations: results.map((r) => r.invitation) };
  }

  async revokeInvitation(school: School, actor: AuthenticatedUser, id: string) {
    const existing = await this.prisma.schoolInvitation.findFirst({
      where: { id, schoolId: school.id, role: UserRole.USER },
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
      action: 'STUDENT_INVITATION_REVOKED',
      entityType: 'SchoolInvitation',
      entityId: id,
      summary: `Revoked student invitation for ${existing.email}`,
    });

    return updated;
  }

  // ---- Bulk Import & Reference Matching ----

  async listImportJobs(schoolId: string) {
    const jobs = await this.prisma.bulkImportJob.findMany({
      where: { schoolId, entityType: BulkImportEntityType.STUDENT },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return { jobs };
  }

  async listReferences(schoolId: string) {
    const references = await this.prisma.schoolReferenceStudent.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
      include: {
        matchedStudent: {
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
    const existingRefs = await this.prisma.schoolReferenceStudent.findMany({
      where: { schoolId: school.id },
      select: { admissionNumber: true, academicYear: true },
    });
    const existingKeys = new Set(
      existingRefs.map((r) => `${r.admissionNumber.toUpperCase()}::${r.academicYear}`),
    );

    const existingStudents = await this.prisma.studentProfile.findMany({
      where: { schoolId: school.id },
      include: { user: { select: { email: true } } },
    });
    const studentByAdm = new Map(
      existingStudents
        .filter((s) => s.admissionNumber)
        .map((s) => [s.admissionNumber!.toUpperCase(), s]),
    );
    const studentByEmail = new Map(existingStudents.map((s) => [s.user.email.toLowerCase(), s]));

    const seenKeys = new Set<string>();
    let validRows = 0;
    let invalidRows = 0;
    let duplicateRows = 0;
    let matchedRows = 0;

    const rowsToCreate: Prisma.BulkImportRowCreateManyJobInput[] = parsedRows.map((raw, idx) => {
      const admissionNumber = (raw.admission_number || raw.adm_no || '').trim().toUpperCase();
      const academicYear = (raw.academic_year || '2026-2027').trim();
      const fullName = (raw.full_name || raw.name || '').trim();
      const email = (raw.email || '').trim().toLowerCase() || null;
      const errors: string[] = [];

      if (!admissionNumber) errors.push('admission_number is required');
      if (!fullName) errors.push('full_name is required');
      if (!academicYear) errors.push('academic_year is required');

      const key = `${admissionNumber}::${academicYear}`;
      let status: BulkImportRowStatus = BulkImportRowStatus.VALID;
      if (errors.length > 0) {
        status = BulkImportRowStatus.INVALID;
        invalidRows++;
      } else if (existingKeys.has(key) || seenKeys.has(key)) {
        status = BulkImportRowStatus.DUPLICATE;
        errors.push('Duplicate admission_number for this academic_year');
        duplicateRows++;
      } else {
        seenKeys.add(key);
        validRows++;
      }

      const matched =
        (admissionNumber && studentByAdm.get(admissionNumber)) ||
        (email && studentByEmail.get(email));
      let matchNote: string | null = null;
      if (matched) {
        matchNote = `Matches registered student (${matched.status})`;
        if (status === BulkImportRowStatus.VALID) matchedRows++;
      }

      return {
        rowNumber: idx + 2,
        rawData: raw,
        normalizedData: {
          admissionNumber,
          academicYear,
          fullName,
          email,
          mobileNumber: raw.mobile_number || raw.phone || null,
          dateOfBirth: raw.date_of_birth || raw.dob || null,
          studentClass: raw.student_class || raw.class || null,
          section: raw.section || null,
          parentName: raw.parent_name || null,
          parentContact: raw.parent_contact || null,
        },
        status,
        errors,
        matchNote,
      };
    });

    return this.prisma.bulkImportJob.create({
      data: {
        schoolId: school.id,
        uploadedById: actor.id,
        entityType: BulkImportEntityType.STUDENT,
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
  }

  async confirmImport(school: School, actor: AuthenticatedUser, jobId: string) {
    const job = await this.prisma.bulkImportJob.findFirst({
      where: { id: jobId, schoolId: school.id, entityType: BulkImportEntityType.STUDENT },
      include: { rows: { orderBy: { rowNumber: 'asc' } } },
    });
    if (!job) {
      throw new NotFoundException('Import job not found');
    }
    if (job.status !== BulkImportStatus.PREVIEW) {
      throw new BadRequestException('Import job has already been processed');
    }

    const existingStudents = await this.prisma.studentProfile.findMany({
      where: { schoolId: school.id },
      include: { user: { select: { email: true } } },
    });
    const studentByAdm = new Map(
      existingStudents
        .filter((s) => s.admissionNumber)
        .map((s) => [s.admissionNumber!.toUpperCase(), s]),
    );
    const studentByEmail = new Map(existingStudents.map((s) => [s.user.email.toLowerCase(), s]));

    let importedRows = 0;

    await this.prisma.$transaction(async (tx) => {
      for (const row of job.rows) {
        if (row.status !== BulkImportRowStatus.VALID || !row.normalizedData) continue;
        const data = row.normalizedData as Record<string, string | null>;
        const admissionNumber = (data.admissionNumber ?? '').toUpperCase();
        const email = data.email ? data.email.toLowerCase() : null;
        const matched =
          studentByAdm.get(admissionNumber) ?? (email ? studentByEmail.get(email) : null) ?? null;

        await tx.schoolReferenceStudent.create({
          data: {
            schoolId: school.id,
            importJobId: job.id,
            admissionNumber,
            academicYear: data.academicYear ?? '2026-2027',
            email,
            fullName: data.fullName ?? '',
            mobileNumber: data.mobileNumber ?? null,
            dateOfBirth: data.dateOfBirth ?? null,
            studentClass: data.studentClass ?? null,
            section: data.section ?? null,
            parentName: data.parentName ?? null,
            parentContact: data.parentContact ?? null,
            matchedStudentId: matched?.id ?? null,
            matchStatus: matched
              ? matched.status === StudentStatus.APPROVED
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
      action: 'STUDENT_BULK_IMPORT_CONFIRMED',
      entityType: 'BulkImportJob',
      entityId: job.id,
      summary: `Imported ${importedRows} student reference records from ${job.fileName}`,
    });

    return { jobId: job.id, importedRows, status: BulkImportStatus.COMPLETED };
  }

  async getImportErrorCsv(
    schoolId: string,
    jobId: string,
  ): Promise<{ filename: string; buffer: Buffer }> {
    const job = await this.prisma.bulkImportJob.findFirst({
      where: { id: jobId, schoolId, entityType: BulkImportEntityType.STUDENT },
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
    return { filename: `student-import-errors-${job.id.slice(0, 8)}.csv`, buffer };
  }
}
