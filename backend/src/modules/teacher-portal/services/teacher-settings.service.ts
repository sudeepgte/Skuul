import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { AuditService } from '../../audit/audit.service';
import { PasswordService } from '../../auth/password.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { ChangeTeacherPasswordDto, UpdateTeacherSettingsDto } from '../dto/teacher-portal.dto';
import { TeacherContext } from '../teacher-context.decorators';

@Injectable()
export class TeacherSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly audit: AuditService,
  ) {}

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
