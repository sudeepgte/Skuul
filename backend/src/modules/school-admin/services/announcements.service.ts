import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AnnouncementAudience,
  AnnouncementPriority,
  AnnouncementStatus,
  Prisma,
  School,
  StudentStatus,
  TeacherStatus,
} from '@prisma/client';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';

@Injectable()
export class AnnouncementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(schoolId: string, params: { status?: AnnouncementStatus; search?: string }) {
    const where: Prisma.SchoolAnnouncementWhereInput = {
      schoolId,
      ...(params.status ? { status: params.status } : {}),
      ...(params.search
        ? {
            OR: [
              { title: { contains: params.search, mode: 'insensitive' } },
              { category: { contains: params.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const announcements = await this.prisma.schoolAnnouncement.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        createdBy: { select: { id: true, fullName: true, email: true } },
        _count: { select: { reads: true } },
      },
    });
    return { announcements };
  }

  async create(
    school: School,
    actor: AuthenticatedUser,
    input: {
      title: string;
      description: string;
      category: string;
      targetAudience?: AnnouncementAudience;
      targetClass?: string;
      targetSection?: string;
      attachmentFileIds?: string[];
      priority?: AnnouncementPriority;
      status?: AnnouncementStatus;
      publishAt?: string;
      expiresAt?: string;
    },
  ) {
    const status = input.status ?? AnnouncementStatus.DRAFT;
    const announcement = await this.prisma.schoolAnnouncement.create({
      data: {
        schoolId: school.id,
        createdById: actor.id,
        title: input.title.trim(),
        description: input.description.trim(),
        category: input.category.trim(),
        targetAudience: input.targetAudience ?? AnnouncementAudience.ALL,
        targetClass: input.targetClass?.trim() || null,
        targetSection: input.targetSection?.trim() || null,
        attachmentFileIds: input.attachmentFileIds ?? [],
        priority: input.priority ?? AnnouncementPriority.NORMAL,
        status,
        publishAt: input.publishAt ? new Date(input.publishAt) : null,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        publishedAt: status === AnnouncementStatus.PUBLISHED ? new Date() : null,
      },
    });

    if (status === AnnouncementStatus.PUBLISHED) {
      await this.dispatchNotifications(school.id, announcement);
    }

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ANNOUNCEMENT_CREATED',
      entityType: 'SchoolAnnouncement',
      entityId: announcement.id,
      summary: `Created announcement "${announcement.title}" (${status})`,
    });

    return announcement;
  }

  async update(
    school: School,
    actor: AuthenticatedUser,
    id: string,
    input: Partial<{
      title: string;
      description: string;
      category: string;
      targetAudience: AnnouncementAudience;
      targetClass: string | null;
      targetSection: string | null;
      priority: AnnouncementPriority;
      publishAt: string | null;
      expiresAt: string | null;
    }>,
  ) {
    const existing = await this.prisma.schoolAnnouncement.findFirst({
      where: { id, schoolId: school.id },
    });
    if (!existing) throw new NotFoundException('Announcement not found in your school');

    const updated = await this.prisma.schoolAnnouncement.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description.trim() } : {}),
        ...(input.category !== undefined ? { category: input.category.trim() } : {}),
        ...(input.targetAudience !== undefined ? { targetAudience: input.targetAudience } : {}),
        ...(input.targetClass !== undefined ? { targetClass: input.targetClass } : {}),
        ...(input.targetSection !== undefined ? { targetSection: input.targetSection } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.publishAt !== undefined
          ? { publishAt: input.publishAt ? new Date(input.publishAt) : null }
          : {}),
        ...(input.expiresAt !== undefined
          ? { expiresAt: input.expiresAt ? new Date(input.expiresAt) : null }
          : {}),
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ANNOUNCEMENT_UPDATED',
      entityType: 'SchoolAnnouncement',
      entityId: id,
      summary: `Updated announcement "${updated.title}"`,
    });

    return updated;
  }

  async publish(school: School, actor: AuthenticatedUser, id: string) {
    const existing = await this.prisma.schoolAnnouncement.findFirst({
      where: { id, schoolId: school.id },
    });
    if (!existing) throw new NotFoundException('Announcement not found in your school');

    const updated = await this.prisma.schoolAnnouncement.update({
      where: { id },
      data: { status: AnnouncementStatus.PUBLISHED, publishedAt: new Date() },
    });

    const recipientsCount = await this.dispatchNotifications(school.id, updated);

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ANNOUNCEMENT_PUBLISHED',
      entityType: 'SchoolAnnouncement',
      entityId: id,
      summary: `Published announcement "${updated.title}" to ${recipientsCount} recipients`,
    });

    return { announcement: updated, recipientsCount };
  }

  async archive(school: School, actor: AuthenticatedUser, id: string) {
    const existing = await this.prisma.schoolAnnouncement.findFirst({
      where: { id, schoolId: school.id },
    });
    if (!existing) throw new NotFoundException('Announcement not found in your school');

    const updated = await this.prisma.schoolAnnouncement.update({
      where: { id },
      data: { status: AnnouncementStatus.ARCHIVED },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ANNOUNCEMENT_ARCHIVED',
      entityType: 'SchoolAnnouncement',
      entityId: id,
      summary: `Archived announcement "${updated.title}"`,
    });

    return updated;
  }

  async remove(school: School, actor: AuthenticatedUser, id: string) {
    const existing = await this.prisma.schoolAnnouncement.findFirst({
      where: { id, schoolId: school.id },
    });
    if (!existing) throw new NotFoundException('Announcement not found in your school');

    await this.prisma.schoolAnnouncement.delete({ where: { id } });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ANNOUNCEMENT_DELETED',
      entityType: 'SchoolAnnouncement',
      entityId: id,
      summary: `Deleted announcement "${existing.title}"`,
    });

    return { deleted: true };
  }

  private async dispatchNotifications(
    schoolId: string,
    announcement: {
      id: string;
      title: string;
      description: string;
      targetAudience: AnnouncementAudience;
      targetClass: string | null;
      targetSection: string | null;
    },
  ): Promise<number> {
    const recipientIds = new Set<string>();

    if (
      announcement.targetAudience === AnnouncementAudience.ALL ||
      announcement.targetAudience === AnnouncementAudience.TEACHERS
    ) {
      const teachers = await this.prisma.teacherProfile.findMany({
        where: { schoolId, status: TeacherStatus.APPROVED, isActiveInSchool: true },
        select: { userId: true },
      });
      teachers.forEach((t) => recipientIds.add(t.userId));
    }

    if (
      announcement.targetAudience === AnnouncementAudience.ALL ||
      announcement.targetAudience === AnnouncementAudience.STUDENTS ||
      announcement.targetAudience === AnnouncementAudience.CLASS ||
      announcement.targetAudience === AnnouncementAudience.SECTION
    ) {
      const studentWhere: Prisma.StudentProfileWhereInput = {
        schoolId,
        status: StudentStatus.APPROVED,
        isActiveInSchool: true,
        ...(announcement.targetAudience === AnnouncementAudience.CLASS ||
        announcement.targetAudience === AnnouncementAudience.SECTION
          ? {
              ...(announcement.targetClass ? { studentClass: announcement.targetClass } : {}),
              ...(announcement.targetAudience === AnnouncementAudience.SECTION &&
              announcement.targetSection
                ? { section: announcement.targetSection }
                : {}),
            }
          : {}),
      };

      const students = await this.prisma.studentProfile.findMany({
        where: studentWhere,
        select: { userId: true },
      });
      students.forEach((s) => recipientIds.add(s.userId));
    }

    const notifications = Array.from(recipientIds).map((recipientId) => ({
      schoolId,
      recipientId,
      type: 'SCHOOL_ANNOUNCEMENT',
      title: announcement.title,
      message: announcement.description.slice(0, 300),
      entityType: 'SchoolAnnouncement',
      entityId: announcement.id,
    }));

    await this.notifications.createMany(notifications);
    return notifications.length;
  }
}
