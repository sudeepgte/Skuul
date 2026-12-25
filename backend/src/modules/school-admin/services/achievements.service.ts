import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AchievementCategory,
  AchievementStatus,
  AchievementVerificationAction,
  AchievementVerificationLevel,
  Prisma,
  School,
} from '@prisma/client';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';

@Injectable()
export class AchievementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(
    schoolId: string,
    params: {
      status?: AchievementStatus;
      category?: AchievementCategory;
      search?: string;
    },
  ) {
    const where: Prisma.AchievementWhereInput = {
      schoolId,
      ...(params.status ? { status: params.status } : {}),
      ...(params.category ? { category: params.category } : {}),
      ...(params.search
        ? {
            OR: [
              { title: { contains: params.search, mode: 'insensitive' } },
              { student: { user: { fullName: { contains: params.search, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };

    const achievements = await this.prisma.achievement.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        student: {
          include: { user: { select: { id: true, fullName: true, email: true } } },
        },
        submittedBy: { select: { id: true, fullName: true, email: true } },
        verifications: {
          orderBy: { createdAt: 'desc' },
          include: { reviewer: { select: { id: true, fullName: true, email: true } } },
        },
      },
    });
    return { achievements };
  }

  async create(
    school: School,
    actor: AuthenticatedUser,
    input: {
      studentId: string;
      title: string;
      category: AchievementCategory;
      achievementDate: string;
      description?: string;
      relatedEventId?: string;
      relatedCompetitionId?: string;
      evidenceFileId?: string;
      verificationLevel?: AchievementVerificationLevel;
    },
  ) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: input.studentId, schoolId: school.id },
    });
    if (!student) {
      throw new NotFoundException('Student not found in your school');
    }

    const level =
      input.verificationLevel ??
      (input.category === AchievementCategory.EXTERNAL_CERTIFICATE
        ? AchievementVerificationLevel.EXTERNAL_ORGANISER
        : AchievementVerificationLevel.SCHOOL_LEVEL);

    const achievement = await this.prisma.achievement.create({
      data: {
        schoolId: school.id,
        studentId: student.id,
        title: input.title.trim(),
        category: input.category,
        achievementDate: new Date(input.achievementDate),
        description: input.description?.trim() || null,
        relatedEventId: input.relatedEventId || null,
        relatedCompetitionId: input.relatedCompetitionId || null,
        evidenceFileId: input.evidenceFileId || null,
        submittedById: actor.id,
        verificationLevel: level,
        status: AchievementStatus.PENDING,
        verifications: {
          create: {
            reviewerId: actor.id,
            action: AchievementVerificationAction.SUBMITTED,
            remarks: 'Achievement record created for verification',
          },
        },
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ACHIEVEMENT_SUBMITTED',
      entityType: 'Achievement',
      entityId: achievement.id,
      summary: `Submitted achievement "${achievement.title}" (${level})`,
    });

    return achievement;
  }

  async verify(
    school: School,
    actor: AuthenticatedUser,
    achievementId: string,
    status: AchievementStatus,
    remarks?: string,
  ) {
    const existing = await this.prisma.achievement.findFirst({
      where: { id: achievementId, schoolId: school.id },
      include: { student: { select: { userId: true } } },
    });
    if (!existing) throw new NotFoundException('Achievement not found in your school');

    if (
      existing.verificationLevel === AchievementVerificationLevel.EXTERNAL_ORGANISER &&
      status === AchievementStatus.VERIFIED
    ) {
      throw new ForbiddenException(
        'External organiser verification is required for this achievement; School Admin cannot self-verify it',
      );
    }

    if (status === AchievementStatus.REJECTED && !remarks?.trim()) {
      throw new BadRequestException('Reviewer remarks are required when rejecting an achievement');
    }

    const action =
      status === AchievementStatus.VERIFIED
        ? AchievementVerificationAction.VERIFIED
        : status === AchievementStatus.REJECTED
          ? AchievementVerificationAction.REJECTED
          : AchievementVerificationAction.INFO_REQUESTED;

    const updated = await this.prisma.$transaction(async (tx) => {
      const a = await tx.achievement.update({
        where: { id: achievementId },
        data: {
          status,
          reviewerRemarks: remarks?.trim() || null,
          verifiedAt: status === AchievementStatus.VERIFIED ? new Date() : null,
        },
      });
      await tx.achievementVerification.create({
        data: {
          achievementId,
          reviewerId: actor.id,
          action,
          remarks: remarks?.trim() || null,
        },
      });
      return a;
    });

    await this.notifications.create({
      schoolId: school.id,
      recipientId: existing.student.userId,
      type: `ACHIEVEMENT_${status}`,
      title: `Achievement ${status}: ${existing.title}`,
      message: remarks?.trim()
        ? `Your achievement "${existing.title}" is now ${status}. Remarks: ${remarks.trim()}`
        : `Your achievement "${existing.title}" is now ${status}.`,
      entityType: 'Achievement',
      entityId: achievementId,
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `ACHIEVEMENT_${status}`,
      entityType: 'Achievement',
      entityId: achievementId,
      summary: `Set achievement "${existing.title}" status to ${status}`,
    });

    return updated;
  }
}
