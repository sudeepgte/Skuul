import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AnnouncementAudience, AnnouncementPriority, AnnouncementStatus } from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import {
  CreateTeacherAnnouncementDto,
  UpdateTeacherAnnouncementDto,
} from '../dto/teacher-portal.dto';
import { TeacherContext } from '../teacher-context.decorators';
import { TeacherScopeService } from './teacher-scope.service';

@Injectable()
export class TeacherAnnouncementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeacherScopeService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async list(teacher: TeacherContext, params: { status?: AnnouncementStatus; search?: string }) {
    const announcements = await this.prisma.schoolAnnouncement.findMany({
      where: {
        schoolId: teacher.schoolId,
        createdById: teacher.userId,
        ...(params.status ? { status: params.status } : {}),
        ...(params.search
          ? {
              OR: [
                { title: { contains: params.search, mode: 'insensitive' } },
                { category: { contains: params.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { reads: true } },
      },
    });

    return { announcements };
  }

  async create(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    dto: CreateTeacherAnnouncementDto,
  ) {
    // Teachers may ONLY target assigned CLASS or SECTION (never school-wide ALL or TEACHERS).
    if (
      dto.targetAudience !== AnnouncementAudience.CLASS &&
      dto.targetAudience !== AnnouncementAudience.SECTION
    ) {
      throw new ForbiddenException(
        'Teachers can only publish announcements to assigned classes or sections',
      );
    }

    await this.scope.assertAssignedClass(teacher, dto.targetClass, dto.targetSection ?? null);

    const status = dto.status ?? AnnouncementStatus.DRAFT;
    const announcement = await this.prisma.schoolAnnouncement.create({
      data: {
        schoolId: teacher.schoolId,
        createdById: teacher.userId,
        title: dto.title.trim(),
        description: dto.description.trim(),
        category: dto.category.trim(),
        targetAudience: dto.targetAudience,
        targetClass: dto.targetClass.trim(),
        targetSection: dto.targetSection?.trim() || null,
        attachmentFileIds: dto.attachmentFileIds ?? [],
        priority: dto.priority ?? AnnouncementPriority.NORMAL,
        status,
        publishAt: dto.publishAt ? new Date(dto.publishAt) : null,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        publishedAt: status === AnnouncementStatus.PUBLISHED ? new Date() : null,
      },
    });

    if (status === AnnouncementStatus.PUBLISHED) {
      await this.dispatchDeduplicated(teacher, announcement);
    }

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_ANNOUNCEMENT_CREATED',
      entityType: 'SchoolAnnouncement',
      entityId: announcement.id,
      summary: `Created classroom announcement "${announcement.title}" (${status})`,
    });

    return announcement;
  }

  async update(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    id: string,
    dto: UpdateTeacherAnnouncementDto,
  ) {
    const existing = await this.prisma.schoolAnnouncement.findFirst({
      where: { id, schoolId: teacher.schoolId },
    });
    if (!existing) throw new NotFoundException('Announcement not found');
    if (existing.createdById !== teacher.userId) {
      throw new ForbiddenException('You can only edit your own announcements');
    }

    const updated = await this.prisma.schoolAnnouncement.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.attachmentFileIds !== undefined
          ? { attachmentFileIds: dto.attachmentFileIds }
          : {}),
        ...(dto.publishAt !== undefined
          ? { publishAt: dto.publishAt ? new Date(dto.publishAt) : null }
          : {}),
        ...(dto.expiresAt !== undefined
          ? { expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null }
          : {}),
      },
    });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_ANNOUNCEMENT_UPDATED',
      entityType: 'SchoolAnnouncement',
      entityId: id,
      summary: `Updated announcement "${updated.title}"`,
    });

    return updated;
  }

  async publish(teacher: TeacherContext, actor: AuthenticatedUser, id: string) {
    const existing = await this.prisma.schoolAnnouncement.findFirst({
      where: { id, schoolId: teacher.schoolId },
    });
    if (!existing) throw new NotFoundException('Announcement not found');
    if (existing.createdById !== teacher.userId) {
      throw new ForbiddenException('You can only publish your own announcements');
    }

    if (existing.targetClass) {
      await this.scope.assertAssignedClass(teacher, existing.targetClass, existing.targetSection);
    }

    const updated = await this.prisma.schoolAnnouncement.update({
      where: { id },
      data: { status: AnnouncementStatus.PUBLISHED, publishedAt: new Date() },
    });

    await this.dispatchDeduplicated(teacher, updated);

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_ANNOUNCEMENT_PUBLISHED',
      entityType: 'SchoolAnnouncement',
      entityId: id,
      summary: `Published announcement "${updated.title}"`,
    });

    return updated;
  }

  async archive(teacher: TeacherContext, actor: AuthenticatedUser, id: string) {
    const existing = await this.prisma.schoolAnnouncement.findFirst({
      where: { id, schoolId: teacher.schoolId },
    });
    if (!existing) throw new NotFoundException('Announcement not found');
    if (existing.createdById !== teacher.userId) {
      throw new ForbiddenException('You can only archive your own announcements');
    }

    const updated = await this.prisma.schoolAnnouncement.update({
      where: { id },
      data: { status: AnnouncementStatus.ARCHIVED },
    });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_ANNOUNCEMENT_ARCHIVED',
      entityType: 'SchoolAnnouncement',
      entityId: id,
      summary: `Archived announcement "${updated.title}"`,
    });

    return updated;
  }

  private async dispatchDeduplicated(
    teacher: TeacherContext,
    announcement: {
      id: string;
      title: string;
      description: string;
      targetClass: string | null;
      targetSection: string | null;
    },
  ) {
    if (!announcement.targetClass) return;
    const recipientIds = await this.scope.getAssignedStudentUserIdsForTarget(
      teacher.schoolId,
      announcement.targetClass,
      announcement.targetSection,
    );
    if (recipientIds.length === 0) return;

    const alreadyNotified = await this.prisma.notification.findMany({
      where: {
        entityType: 'SchoolAnnouncement',
        entityId: announcement.id,
        recipientId: { in: recipientIds },
      },
      select: { recipientId: true },
    });
    const sentSet = new Set(alreadyNotified.map((n) => n.recipientId));
    const toSend = recipientIds.filter((uid) => !sentSet.has(uid));

    await this.notifications.createMany(
      toSend.map((recipientId) => ({
        schoolId: teacher.schoolId,
        recipientId,
        type: 'CLASS_ANNOUNCEMENT',
        title: announcement.title,
        message: announcement.description.slice(0, 300),
        entityType: 'SchoolAnnouncement',
        entityId: announcement.id,
      })),
    );
  }
}
