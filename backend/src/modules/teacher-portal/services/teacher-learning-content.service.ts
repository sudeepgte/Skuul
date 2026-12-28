import { BadRequestException, Injectable } from '@nestjs/common';
import { LearningActivityStatus, LearningActivityType, VisibilityScope } from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { CreateLearningContentDto, UpdateLearningContentDto } from '../dto/teacher-portal.dto';
import { TeacherContext } from '../teacher-context.decorators';
import { TeacherScopeService } from './teacher-scope.service';

@Injectable()
export class TeacherLearningContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeacherScopeService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async list(
    teacher: TeacherContext,
    filters: {
      targetClass?: string;
      subject?: string;
      status?: LearningActivityStatus;
      search?: string;
    },
  ) {
    const items = await this.prisma.learningActivity.findMany({
      where: {
        schoolId: teacher.schoolId,
        teacherId: teacher.id,
        activityType: LearningActivityType.MATERIAL,
        ...(filters.targetClass
          ? { targetClass: { equals: filters.targetClass, mode: 'insensitive' } }
          : {}),
        ...(filters.subject ? { subject: { contains: filters.subject, mode: 'insensitive' } } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.search
          ? {
              OR: [
                { title: { contains: filters.search, mode: 'insensitive' } },
                { topic: { contains: filters.search, mode: 'insensitive' } },
                { subject: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
    });

    return { content: items };
  }

  async create(teacher: TeacherContext, actor: AuthenticatedUser, dto: CreateLearningContentDto) {
    await this.scope.assertAssignedClass(
      teacher,
      dto.targetClass,
      dto.targetSection ?? null,
      dto.subject,
    );

    if (!dto.attachmentFileId && !dto.materialUrl?.trim() && !dto.instructions?.trim()) {
      throw new BadRequestException(
        'Provide either an uploaded file, an external learning URL, or notes/instructions content',
      );
    }

    const status = dto.status ?? LearningActivityStatus.PUBLISHED;
    const isPublished =
      status === LearningActivityStatus.PUBLISHED || status === LearningActivityStatus.ACTIVE;
    const totalEligible = await this.scope.countEligibleStudents(
      teacher.schoolId,
      dto.targetClass,
      dto.targetSection ?? null,
    );

    const now = new Date();
    const farFuture = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

    const content = await this.prisma.learningActivity.create({
      data: {
        schoolId: teacher.schoolId,
        teacherId: teacher.id,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        instructions: dto.instructions?.trim() || null,
        activityType: LearningActivityType.MATERIAL,
        subject: dto.subject.trim(),
        topic: dto.topic?.trim() || null,
        contentType: dto.contentType.trim(),
        materialUrl: dto.materialUrl?.trim() || null,
        attachmentFileId: dto.attachmentFileId || null,
        targetClass: dto.targetClass.trim(),
        targetSection: dto.targetSection?.trim() || null,
        academicYear: dto.academicYear?.trim() || null,
        visibility: dto.visibility ?? VisibilityScope.SCHOOL,
        startDate: now,
        deadline: farFuture,
        totalEligible,
        status,
        publishedAt: isPublished ? now : null,
      },
    });

    if (isPublished) {
      const recipients = await this.scope.getAssignedStudentUserIdsForTarget(
        teacher.schoolId,
        content.targetClass,
        content.targetSection,
      );
      await this.notifications.createMany(
        recipients.map((recipientId) => ({
          schoolId: teacher.schoolId,
          recipientId,
          type: 'LEARNING_CONTENT_PUBLISHED',
          title: `New ${content.subject} Learning Material`,
          message: `"${content.title}" has been shared for Class ${content.targetClass}${content.targetSection ? '-' + content.targetSection : ''}.`,
          entityType: 'LearningActivity',
          entityId: content.id,
        })),
      );
    }

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'LEARNING_CONTENT_CREATED',
      entityType: 'LearningActivity',
      entityId: content.id,
      summary: `Uploaded learning content "${content.title}" (${content.subject}, Class ${content.targetClass})`,
    });

    return content;
  }

  async update(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    id: string,
    dto: UpdateLearningContentDto,
  ) {
    const existing = await this.scope.assertActivityOwner(teacher, id);
    const becomingPublished =
      existing.status === LearningActivityStatus.DRAFT &&
      (dto.status === LearningActivityStatus.PUBLISHED ||
        dto.status === LearningActivityStatus.ACTIVE);

    const updated = await this.prisma.learningActivity.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.topic !== undefined ? { topic: dto.topic?.trim() || null } : {}),
        ...(dto.contentType !== undefined ? { contentType: dto.contentType.trim() } : {}),
        ...(dto.materialUrl !== undefined ? { materialUrl: dto.materialUrl?.trim() || null } : {}),
        ...(dto.attachmentFileId !== undefined
          ? { attachmentFileId: dto.attachmentFileId || null }
          : {}),
        ...(dto.visibility !== undefined ? { visibility: dto.visibility } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(becomingPublished ? { publishedAt: new Date() } : {}),
      },
    });

    if (becomingPublished) {
      const recipients = await this.scope.getAssignedStudentUserIdsForTarget(
        teacher.schoolId,
        updated.targetClass,
        updated.targetSection,
      );
      await this.notifications.createMany(
        recipients.map((recipientId) => ({
          schoolId: teacher.schoolId,
          recipientId,
          type: 'LEARNING_CONTENT_PUBLISHED',
          title: `New ${updated.subject} Learning Material`,
          message: `"${updated.title}" has been shared for Class ${updated.targetClass}${updated.targetSection ? '-' + updated.targetSection : ''}.`,
          entityType: 'LearningActivity',
          entityId: updated.id,
        })),
      );
    }

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'LEARNING_CONTENT_UPDATED',
      entityType: 'LearningActivity',
      entityId: id,
      summary: `Updated learning content "${updated.title}"`,
    });

    return updated;
  }

  async delete(teacher: TeacherContext, actor: AuthenticatedUser, id: string) {
    const existing = await this.scope.assertActivityOwner(teacher, id);
    await this.prisma.learningActivity.delete({ where: { id } });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'LEARNING_CONTENT_DELETED',
      entityType: 'LearningActivity',
      entityId: id,
      summary: `Deleted learning content "${existing.title}"`,
    });

    return { deleted: true };
  }
}
