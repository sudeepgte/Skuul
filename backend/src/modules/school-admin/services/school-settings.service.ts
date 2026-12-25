import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma, School } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PasswordService } from '../../auth/password.service';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class SchoolSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly passwordService: PasswordService,
  ) {}

  async getSettings(schoolId: string, userId: string) {
    let settings = await this.prisma.schoolAdminSettings.findUnique({
      where: { schoolId },
    });
    if (!settings) {
      settings = await this.prisma.schoolAdminSettings.create({
        data: { schoolId },
      });
    }

    const [account, academicYears] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          fullName: true,
          mobileNumber: true,
          role: true,
          status: true,
        },
      }),
      this.prisma.academicYear.findMany({
        where: { schoolId },
        orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
      }),
    ]);

    return { settings, account, academicYears };
  }

  async updateSettings(
    school: School,
    actor: AuthenticatedUser,
    input: Partial<{
      defaultAcademicYearId: string | null;
      timezone: string;
      defaultContactEmail: string | null;
      defaultContactPhone: string | null;
      communicationPreferences: Record<string, unknown>;
      notifyRegistrations: boolean;
      notifyEvents: boolean;
      notifyCompetitions: boolean;
      notifyAchievements: boolean;
      notifyAnnouncements: boolean;
    }>,
  ) {
    const updated = await this.prisma.schoolAdminSettings.upsert({
      where: { schoolId: school.id },
      update: {
        ...(input.defaultAcademicYearId !== undefined
          ? { defaultAcademicYearId: input.defaultAcademicYearId }
          : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone.trim() } : {}),
        ...(input.defaultContactEmail !== undefined
          ? { defaultContactEmail: input.defaultContactEmail?.trim().toLowerCase() || null }
          : {}),
        ...(input.defaultContactPhone !== undefined
          ? { defaultContactPhone: input.defaultContactPhone?.trim() || null }
          : {}),
        ...(input.communicationPreferences !== undefined
          ? { communicationPreferences: input.communicationPreferences as Prisma.InputJsonValue }
          : {}),
        ...(input.notifyRegistrations !== undefined
          ? { notifyRegistrations: input.notifyRegistrations }
          : {}),
        ...(input.notifyEvents !== undefined ? { notifyEvents: input.notifyEvents } : {}),
        ...(input.notifyCompetitions !== undefined
          ? { notifyCompetitions: input.notifyCompetitions }
          : {}),
        ...(input.notifyAchievements !== undefined
          ? { notifyAchievements: input.notifyAchievements }
          : {}),
        ...(input.notifyAnnouncements !== undefined
          ? { notifyAnnouncements: input.notifyAnnouncements }
          : {}),
      },
      create: {
        schoolId: school.id,
        timezone: input.timezone?.trim() || 'Asia/Kolkata',
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'SCHOOL_SETTINGS_UPDATED',
      entityType: 'SchoolAdminSettings',
      entityId: updated.id,
      summary: 'Updated school preferences and notification settings',
    });

    return updated;
  }

  async updateAccount(
    school: School,
    actor: AuthenticatedUser,
    input: { fullName?: string; mobileNumber?: string },
  ) {
    const updated = await this.prisma.user.update({
      where: { id: actor.id },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName.trim() || null } : {}),
        ...(input.mobileNumber !== undefined
          ? { mobileNumber: input.mobileNumber.trim() || null }
          : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        mobileNumber: true,
        role: true,
        status: true,
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ADMIN_ACCOUNT_UPDATED',
      entityType: 'User',
      entityId: actor.id,
      summary: 'Updated School Admin account details',
    });

    return updated;
  }

  async changePassword(
    school: School,
    actor: AuthenticatedUser,
    currentPassword: string,
    newPassword: string,
  ) {
    if (!newPassword || newPassword.length < 8) {
      throw new BadRequestException('New password must be at least 8 characters');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: actor.id },
      select: { id: true, passwordHash: true },
    });
    if (!user) throw new NotFoundException('Account not found');

    const valid = await this.passwordService.verify(user.passwordHash, currentPassword);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const nextHash = await this.passwordService.hash(newPassword);
    await this.prisma.user.update({
      where: { id: actor.id },
      data: { passwordHash: nextHash },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ADMIN_PASSWORD_CHANGED',
      entityType: 'User',
      entityId: actor.id,
      summary: 'Changed School Admin account password',
    });

    return { changed: true };
  }

  async listSessions(userId: string) {
    const sessions = await this.prisma.refreshSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        expiresAt: true,
      },
    });
    return { sessions };
  }

  async revokeSession(userId: string, sessionId: string) {
    const session = await this.prisma.refreshSession.findFirst({
      where: { id: sessionId, userId, revokedAt: null },
    });
    if (!session) throw new NotFoundException('Active session not found');

    await this.prisma.refreshSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
    return { revoked: true };
  }

  async listAcademicYears(schoolId: string) {
    const academicYears = await this.prisma.academicYear.findMany({
      where: { schoolId },
      orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
    });
    return { academicYears };
  }

  async createAcademicYear(
    school: School,
    actor: AuthenticatedUser,
    input: { name: string; startDate: string; endDate: string; isCurrent?: boolean },
  ) {
    const created = await this.prisma.$transaction(async (tx) => {
      if (input.isCurrent) {
        await tx.academicYear.updateMany({
          where: { schoolId: school.id, isCurrent: true },
          data: { isCurrent: false },
        });
      }
      return tx.academicYear.create({
        data: {
          schoolId: school.id,
          name: input.name.trim(),
          startDate: new Date(input.startDate),
          endDate: new Date(input.endDate),
          isCurrent: Boolean(input.isCurrent),
        },
      });
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ACADEMIC_YEAR_CREATED',
      entityType: 'AcademicYear',
      entityId: created.id,
      summary: `Created academic year "${created.name}"`,
    });

    return created;
  }

  async setCurrentAcademicYear(school: School, yearId: string) {
    const existing = await this.prisma.academicYear.findFirst({
      where: { id: yearId, schoolId: school.id },
    });
    if (!existing) throw new NotFoundException('Academic year not found');

    await this.prisma.$transaction(async (tx) => {
      await tx.academicYear.updateMany({
        where: { schoolId: school.id, isCurrent: true },
        data: { isCurrent: false },
      });
      await tx.academicYear.update({
        where: { id: yearId },
        data: { isCurrent: true },
      });
    });

    return { updated: true };
  }
}
