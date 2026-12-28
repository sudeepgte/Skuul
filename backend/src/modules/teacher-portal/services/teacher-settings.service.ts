import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InboxMessageCategory } from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { PasswordService } from '../../auth/password.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { InboxService } from '../../notifications/inbox.service';
import { NotificationsService } from '../../notifications/notifications.service';
import {
  ChangeTeacherPasswordDto,
  RequestOfficialProfileUpdateDto,
  UpdateTeacherProfileDto,
  UpdateTeacherSettingsDto,
} from '../dto/teacher-portal.dto';
import { TeacherContext } from '../teacher-context.decorators';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class TeacherSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly inbox: InboxService,
  ) {}

  async getMyProfile(teacher: TeacherContext) {
    const [fullTeacher, assignments, updateRequests] = await Promise.all([
      this.prisma.teacherProfile.findUnique({
        where: { id: teacher.id },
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
            },
          },
          school: {
            select: {
              id: true,
              name: true,
              code: true,
              city: true,
              board: true,
              status: true,
            },
          },
        },
      }),
      this.prisma.teacherSchoolAssignment.findMany({
        where: {
          schoolId: teacher.schoolId,
          teacherId: teacher.id,
          isActive: true,
        },
        orderBy: [{ className: 'asc' }, { section: 'asc' }, { subject: 'asc' }],
        include: {
          academicYear: { select: { id: true, name: true, isCurrent: true } },
        },
      }),
      this.prisma.schoolAuditLog.findMany({
        where: {
          schoolId: teacher.schoolId,
          entityType: 'TeacherProfile',
          entityId: teacher.id,
          action: 'TEACHER_PROFILE_UPDATE_REQUESTED',
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: { id: true, summary: true, createdAt: true },
      }),
    ]);

    if (!fullTeacher) throw new NotFoundException('Teacher profile not found');

    const docIds = (fullTeacher.supportingDocuments ?? []).filter((d) => UUID_RE.test(d));
    const storedDocs = docIds.length
      ? await this.prisma.storedFile.findMany({
          where: { id: { in: docIds } },
          select: {
            id: true,
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            createdAt: true,
          },
        })
      : [];

    const docMap = new Map(storedDocs.map((d) => [d.id, d]));
    const documents = (fullTeacher.supportingDocuments ?? []).map((entry, idx) => {
      const file = docMap.get(entry);
      if (file) {
        return {
          id: file.id,
          fileId: file.id,
          name: file.originalName,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          createdAt: file.createdAt,
          isDownloadable: true,
        };
      }
      return {
        id: `doc-${idx}`,
        fileId: null,
        name: entry,
        mimeType: null,
        sizeBytes: null,
        createdAt: fullTeacher.createdAt,
        isDownloadable: false,
      };
    });

    const primaryLower = (fullTeacher.subject ?? '').trim().toLowerCase();
    const additionalSubjects = Array.from(
      new Set(
        assignments
          .map((a) => a.subject.trim())
          .filter((s) => s && s.toLowerCase() !== primaryLower),
      ),
    );

    return {
      profile: {
        id: fullTeacher.id,
        fullName: fullTeacher.user.fullName,
        email: fullTeacher.user.email,
        mobileNumber: fullTeacher.user.mobileNumber ?? fullTeacher.mobileNumber,
        profilePictureFileId: fullTeacher.user.profilePictureFileId,
        city: fullTeacher.city,
        bio: fullTeacher.bio,
        employeeId: fullTeacher.employeeId,
        department: fullTeacher.department,
        subject: fullTeacher.subject,
        additionalSubjects,
        designation: fullTeacher.designation,
        qualification: fullTeacher.qualification,
        experience: fullTeacher.experience,
        skills: fullTeacher.skills ?? [],
        certifications: fullTeacher.certifications ?? [],
        status: fullTeacher.status,
        isActiveInSchool: fullTeacher.isActiveInSchool,
        createdAt: fullTeacher.createdAt,
        updatedAt: fullTeacher.updatedAt,
      },
      school: fullTeacher.school,
      assignments: assignments.map((a) => ({
        id: a.id,
        className: a.className,
        section: a.section,
        subject: a.subject,
        roleLabel: a.roleLabel,
        academicYear: a.academicYear,
      })),
      documents,
      updateRequests,
    };
  }

  async updateMyProfile(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    dto: UpdateTeacherProfileDto,
  ) {
    if (dto.profilePictureFileId !== undefined) {
      const file = await this.prisma.storedFile.findFirst({
        where: { id: dto.profilePictureFileId, uploadedById: teacher.userId },
        select: { id: true },
      });
      if (!file) {
        throw new BadRequestException('Profile picture file not found or not owned by you');
      }
    }

    const cleanSkills =
      dto.skills !== undefined
        ? Array.from(new Set(dto.skills.map((s) => s.trim()).filter(Boolean))).slice(0, 30)
        : undefined;
    const cleanCerts =
      dto.certifications !== undefined
        ? Array.from(new Set(dto.certifications.map((c) => c.trim()).filter(Boolean))).slice(0, 20)
        : undefined;

    await this.prisma.$transaction(async (tx) => {
      if (
        dto.fullName !== undefined ||
        dto.mobileNumber !== undefined ||
        dto.profilePictureFileId !== undefined
      ) {
        await tx.user.update({
          where: { id: teacher.userId },
          data: {
            ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() || null } : {}),
            ...(dto.mobileNumber !== undefined
              ? { mobileNumber: dto.mobileNumber.trim() || null }
              : {}),
            ...(dto.profilePictureFileId !== undefined
              ? { profilePictureFileId: dto.profilePictureFileId }
              : {}),
          },
        });
      }

      await tx.teacherProfile.update({
        where: { id: teacher.id },
        data: {
          ...(dto.mobileNumber !== undefined
            ? { mobileNumber: dto.mobileNumber.trim() || null }
            : {}),
          ...(dto.city !== undefined ? { city: dto.city.trim() || null } : {}),
          ...(dto.bio !== undefined ? { bio: dto.bio.trim() || null } : {}),
          ...(cleanSkills !== undefined ? { skills: cleanSkills } : {}),
          ...(cleanCerts !== undefined ? { certifications: cleanCerts } : {}),
        },
      });
    });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_PROFILE_UPDATED',
      entityType: 'TeacherProfile',
      entityId: teacher.id,
      summary: 'Updated personal profile details',
    });

    return this.getMyProfile(teacher);
  }

  async requestOfficialProfileUpdate(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    dto: RequestOfficialProfileUpdateDto,
  ) {
    const field = dto.field.trim();
    const requestedValue = dto.requestedValue.trim();
    const reason = dto.reason.trim();
    const summary = `Requested update to ${field} → "${requestedValue}" (${reason})`;

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_PROFILE_UPDATE_REQUESTED',
      entityType: 'TeacherProfile',
      entityId: teacher.id,
      summary,
    });

    const school = await this.prisma.school.findUnique({
      where: { id: teacher.schoolId },
      select: { adminId: true, name: true },
    });

    if (school?.adminId) {
      const teacherName = teacher.user.fullName || teacher.user.email;
      await Promise.allSettled([
        this.notifications.create({
          schoolId: teacher.schoolId,
          recipientId: school.adminId,
          type: 'TEACHER_PROFILE_UPDATE_REQUEST',
          title: 'Teacher Profile Update Request',
          message: `${teacherName} requested to update ${field} to "${requestedValue}". Reason: ${reason}`,
          entityType: 'TeacherProfile',
          entityId: teacher.id,
          actionUrl: '/school-admin/teachers/approved',
        }),
        this.inbox.create({
          idempotencyKey: `teacher-profile-req:${teacher.id}:${Date.now()}`,
          schoolId: teacher.schoolId,
          recipientId: school.adminId,
          senderId: actor.id,
          senderName: teacherName,
          senderEmail: actor.email,
          category: InboxMessageCategory.SYSTEM,
          subject: `Official Profile Update Request: ${field}`,
          body: `Teacher: ${teacherName} (${teacher.employeeId || 'No Employee ID'})\nField: ${field}\nRequested Value: ${requestedValue}\nReason: ${reason}\n\nPlease review in School Admin → Teacher Management.`,
          actionLabel: 'Review Teacher',
          actionTarget: 'teachers',
          relatedEntityType: 'TeacherProfile',
          relatedEntityId: teacher.id,
        }),
      ]);
    }

    return { submitted: true, summary };
  }

  async getSettings(teacher: TeacherContext) {
    const sessions = await this.prisma.refreshSession.findMany({
      where: { userId: teacher.userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
    });

    return {
      profile: {
        fullName: teacher.user.fullName,
        email: teacher.user.email,
        mobileNumber: teacher.user.mobileNumber ?? teacher.mobileNumber,
        bio: teacher.bio,
        employeeId: teacher.employeeId,
        department: teacher.department,
        subject: teacher.subject,
        designation: teacher.designation,
        qualification: teacher.qualification,
        experience: teacher.experience,
        status: teacher.status,
      },
      school: {
        id: teacher.school.id,
        name: teacher.school.name,
        code: teacher.school.code,
        status: teacher.school.status,
      },
      notifications: {
        notifySubmissions: teacher.notifySubmissions,
        notifyQuizzes: teacher.notifyQuizzes,
        notifyAchievements: teacher.notifyAchievements,
        notifyClubs: teacher.notifyClubs,
        notifyAnnouncements: teacher.notifyAnnouncements,
        notifyAdminMessages: teacher.notifyAdminMessages,
      },
      privacy: {
        showEmailToStudents: teacher.showEmailToStudents,
        showMobileToStudents: teacher.showMobileToStudents,
      },
      sessions,
    };
  }

  async updateSettings(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    dto: UpdateTeacherSettingsDto,
  ) {
    await this.prisma.$transaction(async (tx) => {
      if (dto.fullName !== undefined || dto.mobileNumber !== undefined) {
        await tx.user.update({
          where: { id: teacher.userId },
          data: {
            ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() || null } : {}),
            ...(dto.mobileNumber !== undefined
              ? { mobileNumber: dto.mobileNumber.trim() || null }
              : {}),
          },
        });
      }

      await tx.teacherProfile.update({
        where: { id: teacher.id },
        data: {
          ...(dto.mobileNumber !== undefined
            ? { mobileNumber: dto.mobileNumber.trim() || null }
            : {}),
          ...(dto.bio !== undefined ? { bio: dto.bio.trim() || null } : {}),
          ...(dto.notifySubmissions !== undefined
            ? { notifySubmissions: dto.notifySubmissions }
            : {}),
          ...(dto.notifyQuizzes !== undefined ? { notifyQuizzes: dto.notifyQuizzes } : {}),
          ...(dto.notifyAchievements !== undefined
            ? { notifyAchievements: dto.notifyAchievements }
            : {}),
          ...(dto.notifyClubs !== undefined ? { notifyClubs: dto.notifyClubs } : {}),
          ...(dto.notifyAnnouncements !== undefined
            ? { notifyAnnouncements: dto.notifyAnnouncements }
            : {}),
          ...(dto.notifyAdminMessages !== undefined
            ? { notifyAdminMessages: dto.notifyAdminMessages }
            : {}),
          ...(dto.showEmailToStudents !== undefined
            ? { showEmailToStudents: dto.showEmailToStudents }
            : {}),
          ...(dto.showMobileToStudents !== undefined
            ? { showMobileToStudents: dto.showMobileToStudents }
            : {}),
        },
      });
    });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_SETTINGS_UPDATED',
      entityType: 'TeacherProfile',
      entityId: teacher.id,
      summary: 'Updated teacher account preferences and settings',
    });

    return { updated: true };
  }

  async changePassword(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    dto: ChangeTeacherPasswordDto,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: teacher.userId },
      select: { id: true, passwordHash: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const valid = await this.passwordService.verify(user.passwordHash, dto.currentPassword);
    if (!valid) throw new UnauthorizedException('Current password is incorrect');

    const passwordHash = await this.passwordService.hash(dto.newPassword);
    await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash } });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_PASSWORD_CHANGED',
      entityType: 'User',
      entityId: user.id,
      summary: 'Changed teacher account password',
    });

    return { changed: true };
  }

  async revokeSession(teacher: TeacherContext, sessionId: string) {
    const s = await this.prisma.refreshSession.findFirst({
      where: { id: sessionId, userId: teacher.userId, revokedAt: null },
    });
    if (!s) throw new NotFoundException('Active session not found');

    await this.prisma.refreshSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    return { revoked: true };
  }
}
