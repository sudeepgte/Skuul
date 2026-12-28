import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ContentReviewAction,
  LearningResourceStatus,
  LearningResourceType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { StudentContext } from '../../student-portal/student-context.decorators';
import { TeacherContext } from '../../teacher-portal/teacher-context.decorators';
import type { SuperAdminContext } from '../../super-admin/super-admin.guard';
import { isClassEligible } from '../class-eligibility.util';
import {
  CreateCourseDto,
  CreateCourseLessonDto,
  CreateCourseModuleDto,
  CreateLearningResourceDto,
  ReviewLearningResourceDto,
  SubmitTeacherResourceForReviewDto,
  UpdateLearningResourceDto,
  UpdateResourceProgressDto,
  UpsertLearningCategoryDto,
  UpsertLearningSubjectDto,
} from '../dto/learning-hub.dto';

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
}

function isStudentEligible(
  student: { studentClass: string | null },
  targetClasses: string[],
): boolean {
  return isClassEligible(student.studentClass, targetClasses);
}

export function validateSafeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new BadRequestException('External URLs must start with http:// or https://');
  }
  return trimmed;
}

@Injectable()
export class LearningHubCatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async logAudit(params: {
    actorId: string;
    actorEmail: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId?: string;
    summary: string;
    metadata?: Prisma.InputJsonValue;
  }) {
    await this.prisma.learningContentAuditLog.create({
      data: {
        actorId: params.actorId,
        actorEmail: params.actorEmail,
        actorRole: params.actorRole,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        summary: params.summary.slice(0, 500),
        metadata: params.metadata ?? Prisma.JsonNull,
      },
    });
  }

  // ---- Categories & Subjects ----
  async listCategories(onlyActive = false) {
    return {
      categories: await this.prisma.learningCategory.findMany({
        where: onlyActive ? { isActive: true } : undefined,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        include: { _count: { select: { subjects: true, courses: true, pathways: true } } },
      }),
    };
  }

  async createCategory(actor: SuperAdminContext, dto: UpsertLearningCategoryDto) {
    const slug = slugify(dto.slug || dto.name);
    const created = await this.prisma.learningCategory.create({
      data: {
        name: dto.name.trim(),
        slug,
        description: dto.description?.trim() || null,
        icon: dto.icon?.trim() || null,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      },
    });
    await this.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'LEARNING_CATEGORY_CREATED',
      entityType: 'LearningCategory',
      entityId: created.id,
      summary: `Created learning category "${created.name}"`,
    });
    return created;
  }

  async updateCategory(actor: SuperAdminContext, id: string, dto: UpsertLearningCategoryDto) {
    const existing = await this.prisma.learningCategory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Learning category not found');
    const updated = await this.prisma.learningCategory.update({
      where: { id },
      data: {
        name: dto.name.trim(),
        slug: slugify(dto.slug || dto.name),
        description: dto.description?.trim() || null,
        icon: dto.icon !== undefined ? dto.icon.trim() || null : existing.icon,
        sortOrder: dto.sortOrder ?? existing.sortOrder,
        isActive: dto.isActive ?? existing.isActive,
      },
    });
    await this.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'LEARNING_CATEGORY_UPDATED',
      entityType: 'LearningCategory',
      entityId: id,
      summary: `Updated learning category "${updated.name}"`,
    });
    return updated;
  }

  async listSubjects(onlyActive = false) {
    return {
      subjects: await this.prisma.learningSubject.findMany({
        where: onlyActive ? { isActive: true } : undefined,
        orderBy: { name: 'asc' },
        include: { category: { select: { id: true, name: true } } },
      }),
    };
  }

  async createSubject(actor: SuperAdminContext, dto: UpsertLearningSubjectDto) {
    const created = await this.prisma.learningSubject.create({
      data: {
        name: dto.name.trim(),
        code: dto.code?.trim().toUpperCase() || null,
        description: dto.description?.trim() || null,
        categoryId: dto.categoryId || null,
        targetClasses: (dto.targetClasses ?? []).map((c) => c.trim()).filter(Boolean),
        isActive: dto.isActive ?? true,
      },
    });
    await this.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'LEARNING_SUBJECT_CREATED',
      entityType: 'LearningSubject',
      entityId: created.id,
      summary: `Created learning subject "${created.name}"`,
    });
    return created;
  }

  async updateSubject(actor: SuperAdminContext, id: string, dto: UpsertLearningSubjectDto) {
    const existing = await this.prisma.learningSubject.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Learning subject not found');
    const updated = await this.prisma.learningSubject.update({
      where: { id },
      data: {
        name: dto.name.trim(),
        code: dto.code?.trim().toUpperCase() || null,
        description: dto.description?.trim() || null,
        categoryId: dto.categoryId ?? existing.categoryId,
        targetClasses:
          dto.targetClasses !== undefined
            ? dto.targetClasses.map((c) => c.trim()).filter(Boolean)
            : existing.targetClasses,
        isActive: dto.isActive ?? existing.isActive,
      },
    });
    await this.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'LEARNING_SUBJECT_UPDATED',
      entityType: 'LearningSubject',
      entityId: id,
      summary: `Updated learning subject "${updated.name}"`,
    });
    return updated;
  }

  // ---- Platform Resources (Super Admin CRUD) ----
  async listResourcesAdmin(params: {
    search?: string;
    resourceType?: LearningResourceType;
    status?: LearningResourceStatus;
    subject?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.LearningResourceWhereInput = {
      ...(params.resourceType ? { resourceType: params.resourceType } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.subject
        ? { subjectName: { contains: params.subject.trim(), mode: 'insensitive' } }
        : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { title: { contains: params.search.trim(), mode: 'insensitive' } },
              { subjectName: { contains: params.search.trim(), mode: 'insensitive' } },
              { topic: { contains: params.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.learningResource.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
        include: {
          reviews: { orderBy: { createdAt: 'desc' }, take: 5 },
          _count: { select: { bookmarks: true, progress: true } },
        },
      }),
      this.prisma.learningResource.count({ where }),
    ]);
    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async createResource(actor: SuperAdminContext, dto: CreateLearningResourceDto) {
    const status = dto.status ?? LearningResourceStatus.DRAFT;
    const videoUrl = validateSafeExternalUrl(dto.videoUrl);
    const externalUrl = validateSafeExternalUrl(dto.externalUrl);
    const thumbnailUrl = validateSafeExternalUrl(dto.thumbnailUrl);

    if (
      dto.resourceType === LearningResourceType.VIDEO &&
      !videoUrl &&
      !dto.attachmentFileId &&
      !externalUrl
    ) {
      throw new BadRequestException(
        'Video resources require a valid video URL or an uploaded MP4/WebM file',
      );
    }

    if (
      dto.resourceType === LearningResourceType.AUDIO &&
      !dto.attachmentFileId &&
      !externalUrl
    ) {
      throw new BadRequestException(
        'Audio resources require an uploaded audio file or a valid external audio URL',
      );
    }

    if (
      dto.resourceType === LearningResourceType.IMAGE &&
      !dto.attachmentFileId &&
      !externalUrl
    ) {
      throw new BadRequestException(
        'Image resources require an uploaded image file or a valid image URL',
      );
    }

    if (
      (dto.resourceType === LearningResourceType.PDF ||
        dto.resourceType === LearningResourceType.DOCUMENT ||
        dto.resourceType === LearningResourceType.PRESENTATION) &&
      !dto.attachmentFileId &&
      !externalUrl
    ) {
      throw new BadRequestException(
        `${dto.resourceType} resources require an uploaded file or a valid external URL`,
      );
    }

    const created = await this.prisma.learningResource.create({
      data: {
        title: dto.title.trim(),
        description: dto.description.trim(),
        resourceType: dto.resourceType,
        subjectId: dto.subjectId || null,
        subjectName: dto.subjectName.trim(),
        topic: dto.topic?.trim() || null,
        chapter: dto.chapter?.trim() || null,
        targetClasses: (dto.targetClasses ?? []).map((c) => c.trim()).filter(Boolean),
        minAge: dto.minAge ?? null,
        maxAge: dto.maxAge ?? null,
        difficulty: dto.difficulty ?? 'BEGINNER',
        durationMinutes: dto.durationMinutes ?? null,
        thumbnailUrl,
        videoUrl,
        externalUrl,
        attachmentFileId: dto.attachmentFileId || null,
        contentBody: dto.contentBody?.trim() || null,
        isFeatured: Boolean(dto.isFeatured),
        visibility: dto.visibility ?? 'PUBLIC',
        status,
        authorId: actor.userId,
        authorRole: actor.roleCode,
        authorName: actor.email,
        publishedAt: status === LearningResourceStatus.PUBLISHED ? new Date() : null,
      },
    });

    await this.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'LEARNING_RESOURCE_CREATED',
      entityType: 'LearningResource',
      entityId: created.id,
      summary: `Created ${created.resourceType} "${created.title}" (${created.status})`,
    });

    return created;
  }

  async updateResource(actor: SuperAdminContext, id: string, dto: UpdateLearningResourceDto) {
    const existing = await this.prisma.learningResource.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Learning resource not found');

    const becomingPublished =
      existing.status !== LearningResourceStatus.PUBLISHED &&
      dto.status === LearningResourceStatus.PUBLISHED;
    const becomingArchived = dto.status === LearningResourceStatus.ARCHIVED;

    const updated = await this.prisma.learningResource.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.resourceType !== undefined ? { resourceType: dto.resourceType } : {}),
        ...(dto.subjectId !== undefined ? { subjectId: dto.subjectId } : {}),
        ...(dto.subjectName !== undefined ? { subjectName: dto.subjectName.trim() } : {}),
        ...(dto.topic !== undefined ? { topic: dto.topic?.trim() || null } : {}),
        ...(dto.chapter !== undefined ? { chapter: dto.chapter?.trim() || null } : {}),
        ...(dto.targetClasses !== undefined
          ? { targetClasses: dto.targetClasses.map((c) => c.trim()).filter(Boolean) }
          : {}),
        ...(dto.minAge !== undefined ? { minAge: dto.minAge } : {}),
        ...(dto.maxAge !== undefined ? { maxAge: dto.maxAge } : {}),
        ...(dto.difficulty !== undefined ? { difficulty: dto.difficulty } : {}),
        ...(dto.durationMinutes !== undefined ? { durationMinutes: dto.durationMinutes } : {}),
        ...(dto.thumbnailUrl !== undefined
          ? { thumbnailUrl: validateSafeExternalUrl(dto.thumbnailUrl) }
          : {}),
        ...(dto.videoUrl !== undefined ? { videoUrl: validateSafeExternalUrl(dto.videoUrl) } : {}),
        ...(dto.externalUrl !== undefined
          ? { externalUrl: validateSafeExternalUrl(dto.externalUrl) }
          : {}),
        ...(dto.attachmentFileId !== undefined ? { attachmentFileId: dto.attachmentFileId } : {}),
        ...(dto.contentBody !== undefined ? { contentBody: dto.contentBody?.trim() || null } : {}),
        ...(dto.isFeatured !== undefined ? { isFeatured: dto.isFeatured } : {}),
        ...(dto.visibility !== undefined ? { visibility: dto.visibility } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(becomingPublished ? { publishedAt: new Date() } : {}),
        ...(becomingArchived ? { archivedAt: new Date() } : {}),
      },
    });

    await this.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'LEARNING_RESOURCE_UPDATED',
      entityType: 'LearningResource',
      entityId: id,
      summary: `Updated "${updated.title}" (status: ${updated.status})`,
    });

    return updated;
  }

  async reviewResource(actor: SuperAdminContext, id: string, dto: ReviewLearningResourceDto) {
    const existing = await this.prisma.learningResource.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Learning resource not found');
    if (existing.status !== LearningResourceStatus.PENDING_REVIEW) {
      throw new BadRequestException('Only resources in PENDING_REVIEW status can be reviewed');
    }
    if (dto.action === ContentReviewAction.REJECTED && !dto.remarks?.trim()) {
      throw new BadRequestException('Please provide a rejection reason');
    }

    const nextStatus =
      dto.action === ContentReviewAction.APPROVED
        ? LearningResourceStatus.PUBLISHED
        : dto.action === ContentReviewAction.REJECTED
          ? LearningResourceStatus.REJECTED
          : LearningResourceStatus.PENDING_REVIEW;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.learningContentReview.create({
        data: {
          resourceId: id,
          reviewerId: actor.userId,
          action: dto.action,
          remarks: dto.remarks?.trim() || null,
        },
      });
      return tx.learningResource.update({
        where: { id },
        data: {
          status: nextStatus,
          reviewNote: dto.remarks?.trim() || null,
          reviewedById: actor.userId,
          reviewedAt: new Date(),
          ...(nextStatus === LearningResourceStatus.PUBLISHED ? { publishedAt: new Date() } : {}),
        },
      });
    });

    await this.notifications.create({
      schoolId: existing.schoolId,
      recipientId: existing.authorId,
      type: `CONTENT_REVIEW_${dto.action}`,
      title: `Content Review: ${existing.title}`,
      message:
        dto.action === ContentReviewAction.APPROVED
          ? `Your submitted resource "${existing.title}" has been approved and published to the Learning Hub.`
          : `Your submitted resource "${existing.title}" received review action ${dto.action}.${dto.remarks ? ` Remarks: ${dto.remarks.trim()}` : ''}`,
      entityType: 'LearningResource',
      entityId: id,
    });

    await this.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: `CONTENT_REVIEW_${dto.action}`,
      entityType: 'LearningResource',
      entityId: id,
      summary: `Reviewed "${existing.title}": ${dto.action}`,
      metadata: dto.remarks ? { remarks: dto.remarks.trim() } : undefined,
    });

    return updated;
  }

  // ---- Teacher Submission to Platform Content Review ----
  async submitTeacherActivityForReview(
    teacher: TeacherContext,
    actorUserId: string,
    actorEmail: string,
    dto: SubmitTeacherResourceForReviewDto,
  ) {
    const activity = await this.prisma.learningActivity.findFirst({
      where: {
        id: dto.sourceActivityId,
        teacherId: teacher.id,
        schoolId: teacher.schoolId,
        activityType: 'MATERIAL',
      },
    });
    if (!activity) {
      throw new NotFoundException('Learning material not found or not owned by you');
    }

    const existing = await this.prisma.learningResource.findFirst({
      where: { sourceActivityId: activity.id, status: { in: ['PENDING_REVIEW', 'PUBLISHED'] } },
    });
    if (existing) {
      throw new BadRequestException(
        `This material is already submitted for platform review (${existing.status})`,
      );
    }

    const typeUpper = (activity.contentType ?? '').toUpperCase();
    const mappedType: LearningResourceType =
      dto.resourceType ??
      (typeUpper === 'VIDEO'
        ? LearningResourceType.VIDEO
        : typeUpper === 'PDF'
          ? LearningResourceType.PDF
          : typeUpper === 'DOCUMENT'
            ? LearningResourceType.DOCUMENT
            : typeUpper === 'PRESENTATION'
              ? LearningResourceType.PRESENTATION
              : typeUpper === 'WORKSHEET'
                ? LearningResourceType.WORKSHEET
                : typeUpper === 'AUDIO'
                  ? LearningResourceType.AUDIO
                  : typeUpper === 'IMAGE'
                    ? LearningResourceType.IMAGE
                    : typeUpper === 'NOTES' || typeUpper === 'PDF_NOTES' || typeUpper === 'STUDY_GUIDE'
                      ? LearningResourceType.NOTES
                      : typeUpper === 'EXTERNAL_LINK' || typeUpper === 'REFERENCE_LINK'
                        ? LearningResourceType.REFERENCE_LINK
                        : LearningResourceType.STUDY_MATERIAL);

    const created = await this.prisma.$transaction(async (tx) => {
      const resource = await tx.learningResource.create({
        data: {
          title: activity.title,
          description: activity.description || activity.title,
          resourceType: mappedType,
          subjectName: activity.subject,
          topic: activity.topic,
          chapter: dto.chapter?.trim() || null,
          targetClasses: [activity.targetClass],
          difficulty: dto.difficulty ?? 'BEGINNER',
          videoUrl: mappedType === LearningResourceType.VIDEO ? activity.materialUrl : null,
          externalUrl: mappedType !== LearningResourceType.VIDEO ? activity.materialUrl : null,
          attachmentFileId: activity.attachmentFileId,
          visibility: 'PUBLIC',
          status: LearningResourceStatus.PENDING_REVIEW,
          authorId: actorUserId,
          authorRole: 'TEACHER',
          authorName: actorEmail,
          schoolId: teacher.schoolId,
          sourceActivityId: activity.id,
        },
      });
      await tx.learningContentReview.create({
        data: {
          resourceId: resource.id,
          reviewerId: actorUserId,
          action: ContentReviewAction.SUBMITTED,
          remarks: 'Submitted by teacher for platform Learning Hub review',
        },
      });
      return resource;
    });

    await this.logAudit({
      actorId: actorUserId,
      actorEmail,
      actorRole: 'TEACHER',
      action: 'TEACHER_RESOURCE_SUBMITTED_FOR_REVIEW',
      entityType: 'LearningResource',
      entityId: created.id,
      summary: `Submitted "${created.title}" for platform content review`,
    });

    return created;
  }

  async listTeacherSubmittedResources(teacher: TeacherContext) {
    return {
      submissions: await this.prisma.learningResource.findMany({
        where: { schoolId: teacher.schoolId, authorId: teacher.userId },
        orderBy: { createdAt: 'desc' },
        include: { reviews: { orderBy: { createdAt: 'desc' }, take: 3 } },
      }),
    };
  }

  // ---- Courses CRUD (Super Admin) ----
  async listCoursesAdmin() {
    return {
      courses: await this.prisma.course.findMany({
        orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
        include: {
          modules: {
            orderBy: { sortOrder: 'asc' },
            include: { lessons: { orderBy: { sortOrder: 'asc' } } },
          },
        },
      }),
    };
  }

  async createCourse(actor: SuperAdminContext, dto: CreateCourseDto) {
    const status = dto.status ?? LearningResourceStatus.DRAFT;
    const created = await this.prisma.course.create({
      data: {
        title: dto.title.trim(),
        shortDescription: dto.shortDescription?.trim() || null,
        description: dto.description.trim(),
        categoryId: dto.categoryId || null,
        subjectId: dto.subjectId || null,
        subjectName: dto.subjectName.trim(),
        difficulty: dto.difficulty ?? 'BEGINNER',
        targetClasses: (dto.targetClasses ?? []).map((c) => c.trim()).filter(Boolean),
        targetAudience: dto.targetAudience?.trim() || null,
        prerequisites: (dto.prerequisites ?? []).map((p) => p.trim()).filter(Boolean),
        estimatedMinutes: dto.estimatedMinutes ?? null,
        learningObjectives: (dto.learningObjectives ?? []).map((o) => o.trim()).filter(Boolean),
        skillsGained: (dto.skillsGained ?? []).map((s) => s.trim()).filter(Boolean),
        instructorName: dto.instructorName?.trim() || actor.email,
        language: dto.language?.trim() || 'English',
        thumbnailUrl: validateSafeExternalUrl(dto.thumbnailUrl),
        isFeatured: Boolean(dto.isFeatured),
        visibility: dto.visibility ?? 'PUBLIC',
        status,
        authorId: actor.userId,
        publishedAt: status === LearningResourceStatus.PUBLISHED ? new Date() : null,
      },
    });
    await this.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'COURSE_CREATED',
      entityType: 'Course',
      entityId: created.id,
      summary: `Created course "${created.title}" (${created.status})`,
    });
    return created;
  }

  async updateCourse(actor: SuperAdminContext, id: string, dto: Partial<CreateCourseDto>) {
    const existing = await this.prisma.course.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Course not found');
    const updated = await this.prisma.course.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.shortDescription !== undefined
          ? { shortDescription: dto.shortDescription?.trim() || null }
          : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId || null } : {}),
        ...(dto.subjectId !== undefined ? { subjectId: dto.subjectId || null } : {}),
        ...(dto.subjectName !== undefined ? { subjectName: dto.subjectName.trim() } : {}),
        ...(dto.difficulty !== undefined ? { difficulty: dto.difficulty } : {}),
        ...(dto.targetClasses !== undefined
          ? { targetClasses: dto.targetClasses.map((c) => c.trim()).filter(Boolean) }
          : {}),
        ...(dto.targetAudience !== undefined
          ? { targetAudience: dto.targetAudience?.trim() || null }
          : {}),
        ...(dto.prerequisites !== undefined
          ? { prerequisites: dto.prerequisites.map((p) => p.trim()).filter(Boolean) }
          : {}),
        ...(dto.estimatedMinutes !== undefined ? { estimatedMinutes: dto.estimatedMinutes } : {}),
        ...(dto.learningObjectives !== undefined
          ? { learningObjectives: dto.learningObjectives.map((o) => o.trim()).filter(Boolean) }
          : {}),
        ...(dto.skillsGained !== undefined
          ? { skillsGained: dto.skillsGained.map((s) => s.trim()).filter(Boolean) }
          : {}),
        ...(dto.instructorName !== undefined
          ? { instructorName: dto.instructorName?.trim() || null }
          : {}),
        ...(dto.language !== undefined ? { language: dto.language?.trim() || 'English' } : {}),
        ...(dto.thumbnailUrl !== undefined
          ? { thumbnailUrl: validateSafeExternalUrl(dto.thumbnailUrl) }
          : {}),
        ...(dto.isFeatured !== undefined ? { isFeatured: dto.isFeatured } : {}),
        ...(dto.visibility !== undefined ? { visibility: dto.visibility } : {}),
        ...(dto.status !== undefined
          ? {
              status: dto.status,
              ...(dto.status === LearningResourceStatus.PUBLISHED && !existing.publishedAt
                ? { publishedAt: new Date() }
                : {}),
            }
          : {}),
      },
    });
    await this.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'COURSE_UPDATED',
      entityType: 'Course',
      entityId: id,
      summary: `Updated course "${updated.title}"`,
    });
    return updated;
  }

  async updateCourseStatus(
    actor: SuperAdminContext,
    id: string,
    status: LearningResourceStatus,
  ) {
    const existing = await this.prisma.course.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Course not found');
    const updated = await this.prisma.course.update({
      where: { id },
      data: {
        status,
        ...(status === LearningResourceStatus.PUBLISHED ? { publishedAt: new Date() } : {}),
      },
    });
    await this.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'COURSE_STATUS_UPDATED',
      entityType: 'Course',
      entityId: id,
      summary: `Updated course "${existing.title}" status to ${status}`,
    });
    return updated;
  }

  async addCourseModule(courseId: string, dto: CreateCourseModuleDto) {
    const course = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Course not found');
    const count = await this.prisma.courseModule.count({ where: { courseId } });
    return this.prisma.courseModule.create({
      data: {
        courseId,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        sortOrder: dto.sortOrder ?? count,
      },
    });
  }

  async addCourseLesson(moduleId: string, dto: CreateCourseLessonDto) {
    const mod = await this.prisma.courseModule.findUnique({ where: { id: moduleId } });
    if (!mod) throw new NotFoundException('Course module not found');
    const count = await this.prisma.courseLesson.count({ where: { moduleId } });
    return this.prisma.courseLesson.create({
      data: {
        moduleId,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        contentType: dto.contentType ?? 'NOTES',
        resourceId: dto.resourceId || null,
        videoUrl: validateSafeExternalUrl(dto.videoUrl),
        externalUrl: validateSafeExternalUrl(dto.externalUrl),
        attachmentFileId: dto.attachmentFileId || null,
        contentBody: dto.contentBody?.trim() || null,
        durationMinutes: dto.durationMinutes ?? null,
        sortOrder: dto.sortOrder ?? count,
      },
    });
  }

  async deleteCourseModule(moduleId: string) {
    const mod = await this.prisma.courseModule.findUnique({ where: { id: moduleId } });
    if (!mod) throw new NotFoundException('Course module not found');
    await this.prisma.courseModule.delete({ where: { id: moduleId } });
    return { deleted: true };
  }

  async deleteCourseLesson(lessonId: string) {
    const lesson = await this.prisma.courseLesson.findUnique({ where: { id: lessonId } });
    if (!lesson) throw new NotFoundException('Course lesson not found');
    await this.prisma.courseLesson.delete({ where: { id: lessonId } });
    return { deleted: true };
  }

  // ---- Student Courses ----
  async listCoursesForStudent(student: StudentContext) {
    const [courses, enrollments] = await Promise.all([
      this.prisma.course.findMany({
        where: { status: LearningResourceStatus.PUBLISHED },
        orderBy: [{ isFeatured: 'desc' }, { publishedAt: 'desc' }],
        include: {
          category: { select: { id: true, name: true } },
          modules: {
            orderBy: { sortOrder: 'asc' },
            include: { lessons: { orderBy: { sortOrder: 'asc' } } },
          },
        },
      }),
      this.prisma.studentCourseEnrollment.findMany({
        where: { studentId: student.id },
      }),
    ]);

    const enrollMap = new Map(enrollments.map((e) => [e.courseId, e]));
    return {
      courses: courses
        .filter((c) => isClassEligible(student.studentClass, c.targetClasses))
        .map((c) => ({
          ...c,
          enrollment: enrollMap.get(c.id) ?? null,
        })),
    };
  }

  async getCourseDetailForStudent(student: StudentContext, courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, status: LearningResourceStatus.PUBLISHED },
      include: {
        category: { select: { id: true, name: true } },
        modules: {
          orderBy: { sortOrder: 'asc' },
          include: { lessons: { orderBy: { sortOrder: 'asc' } } },
        },
      },
    });
    if (!course || !isClassEligible(student.studentClass, course.targetClasses)) {
      throw new NotFoundException('Published course not found for your class');
    }
    const enrollment = await this.prisma.studentCourseEnrollment.findUnique({
      where: { studentId_courseId: { studentId: student.id, courseId: course.id } },
    });
    return { ...course, enrollment };
  }

  async enrollCourse(student: StudentContext, courseId: string) {
    const course = await this.getCourseDetailForStudent(student, courseId);
    const totalLessonsCount = course.modules.reduce((sum, m) => sum + m.lessons.length, 0);
    return this.prisma.studentCourseEnrollment.upsert({
      where: { studentId_courseId: { studentId: student.id, courseId } },
      update: { lastAccessedAt: new Date(), totalLessonsCount },
      create: {
        studentId: student.id,
        courseId,
        totalLessonsCount,
        completedLessonsCount: 0,
        completedLessonIds: [],
        status: 'IN_PROGRESS',
      },
    });
  }

  async completeCourseLesson(student: StudentContext, courseId: string, lessonId: string) {
    const course = await this.getCourseDetailForStudent(student, courseId);
    const allLessons = course.modules.flatMap((m) => m.lessons);
    if (!allLessons.some((l) => l.id === lessonId)) {
      throw new NotFoundException('Lesson not found in this course');
    }
    const existing = await this.enrollCourse(student, courseId);
    const nextCompleted = Array.from(new Set([...existing.completedLessonIds, lessonId]));
    const totalLessonsCount = allLessons.length;
    const isCompleted = totalLessonsCount > 0 && nextCompleted.length >= totalLessonsCount;

    return this.prisma.studentCourseEnrollment.update({
      where: { id: existing.id },
      data: {
        completedLessonIds: nextCompleted,
        completedLessonsCount: nextCompleted.length,
        totalLessonsCount,
        status: isCompleted ? 'COMPLETED' : 'IN_PROGRESS',
        completedAt: isCompleted ? existing.completedAt ?? new Date() : null,
        lastAccessedAt: new Date(),
      },
    });
  }

  // ---- Student Discovery, Bookmarks, Progress & Transparent Recommendations ----
  async listResourcesForStudent(
    student: StudentContext,
    params: {
      resourceType?: LearningResourceType;
      subject?: string;
      topic?: string;
      search?: string;
      onlyBookmarked?: boolean;
    },
  ) {
    const where: Prisma.LearningResourceWhereInput = {
      status: LearningResourceStatus.PUBLISHED,
      ...(params.resourceType ? { resourceType: params.resourceType } : {}),
      ...(params.subject
        ? { subjectName: { equals: params.subject.trim(), mode: 'insensitive' } }
        : {}),
      ...(params.topic
        ? { topic: { contains: params.topic.trim(), mode: 'insensitive' } }
        : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { title: { contains: params.search.trim(), mode: 'insensitive' } },
              { description: { contains: params.search.trim(), mode: 'insensitive' } },
              { subjectName: { contains: params.search.trim(), mode: 'insensitive' } },
              { topic: { contains: params.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [all, bookmarks, progress] = await Promise.all([
      this.prisma.learningResource.findMany({
        where,
        orderBy: [{ isFeatured: 'desc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
        take: 150,
      }),
      this.prisma.learningResourceBookmark.findMany({
        where: { studentId: student.id },
        select: { resourceId: true },
      }),
      this.prisma.studentResourceProgress.findMany({
        where: { studentId: student.id },
      }),
    ]);

    const bookmarkedSet = new Set(bookmarks.map((b) => b.resourceId));
    const progressMap = new Map(progress.map((p) => [p.resourceId, p]));

    const eligible = all
      .filter((r) => isStudentEligible(student, r.targetClasses))
      .filter((r) => (r.schoolId ? r.schoolId === student.school.id : true))
      .filter((r) => (params.onlyBookmarked ? bookmarkedSet.has(r.id) : true));

    return {
      resources: eligible.map((r) => {
        const prog = progressMap.get(r.id) ?? null;
        return {
          ...r,
          isBookmarked: bookmarkedSet.has(r.id),
          progress: prog
            ? {
                openCount: prog.openCount,
                videoPositionSec: prog.videoPositionSec,
                isCompleted: prog.isCompleted,
                lastOpenedAt: prog.lastOpenedAt,
                completedAt: prog.completedAt,
              }
            : null,
        };
      }),
    };
  }

  async getResourceDetailForStudent(student: StudentContext, id: string) {
    const resource = await this.prisma.learningResource.findUnique({ where: { id } });
    if (
      !resource ||
      resource.status !== LearningResourceStatus.PUBLISHED ||
      !isStudentEligible(student, resource.targetClasses) ||
      (resource.schoolId && resource.schoolId !== student.school.id)
    ) {
      throw new NotFoundException('Learning resource not found or not available for your class');
    }

    const [progress, bookmark] = await Promise.all([
      this.prisma.studentResourceProgress.upsert({
        where: { studentId_resourceId: { studentId: student.id, resourceId: id } },
        update: { openCount: { increment: 1 }, lastOpenedAt: new Date() },
        create: { studentId: student.id, resourceId: id, openCount: 1, lastOpenedAt: new Date() },
      }),
      this.prisma.learningResourceBookmark.findUnique({
        where: { studentId_resourceId: { studentId: student.id, resourceId: id } },
      }),
    ]);

    return { ...resource, isBookmarked: Boolean(bookmark), progress };
  }

  async updateResourceProgress(
    student: StudentContext,
    id: string,
    dto: UpdateResourceProgressDto,
  ) {
    const resource = await this.prisma.learningResource.findUnique({ where: { id } });
    if (
      !resource ||
      resource.status !== LearningResourceStatus.PUBLISHED ||
      !isStudentEligible(student, resource.targetClasses)
    ) {
      throw new NotFoundException('Learning resource not found');
    }

    return this.prisma.studentResourceProgress.upsert({
      where: { studentId_resourceId: { studentId: student.id, resourceId: id } },
      update: {
        lastOpenedAt: new Date(),
        ...(dto.videoPositionSec !== undefined ? { videoPositionSec: dto.videoPositionSec } : {}),
        ...(dto.isCompleted !== undefined
          ? { isCompleted: dto.isCompleted, completedAt: dto.isCompleted ? new Date() : null }
          : {}),
      },
      create: {
        studentId: student.id,
        resourceId: id,
        videoPositionSec: dto.videoPositionSec ?? 0,
        isCompleted: Boolean(dto.isCompleted),
        completedAt: dto.isCompleted ? new Date() : null,
      },
    });
  }

  async toggleResourceBookmark(student: StudentContext, id: string, save: boolean) {
    if (!save) {
      await this.prisma.learningResourceBookmark.deleteMany({
        where: { studentId: student.id, resourceId: id },
      });
      return { bookmarked: false };
    }
    const resource = await this.prisma.learningResource.findUnique({ where: { id } });
    if (
      !resource ||
      resource.status !== LearningResourceStatus.PUBLISHED ||
      !isStudentEligible(student, resource.targetClasses)
    ) {
      throw new NotFoundException('Learning resource not found');
    }
    await this.prisma.learningResourceBookmark.upsert({
      where: { studentId_resourceId: { studentId: student.id, resourceId: id } },
      update: {},
      create: { studentId: student.id, resourceId: id },
    });
    return { bookmarked: true };
  }

  async getRecommendationsForStudent(student: StudentContext) {
    const [interests, recentProgress, publishedResources, pathways] = await Promise.all([
      this.prisma.studentInterest.findMany({
        where: { studentId: student.id },
        select: { interest: true },
      }),
      this.prisma.studentResourceProgress.findMany({
        where: { studentId: student.id },
        orderBy: { lastOpenedAt: 'desc' },
        take: 10,
        include: { resource: { select: { id: true, subjectName: true, title: true } } },
      }),
      this.prisma.learningResource.findMany({
        where: { status: LearningResourceStatus.PUBLISHED },
        orderBy: [{ isFeatured: 'desc' }, { publishedAt: 'desc' }],
        take: 60,
      }),
      this.prisma.learningPathway.findMany({
        where: { status: LearningResourceStatus.PUBLISHED },
        orderBy: [{ isFeatured: 'desc' }, { publishedAt: 'desc' }],
        take: 20,
        include: { _count: { select: { steps: true } } },
      }),
    ]);

    const interestTerms = interests.map((i) => i.interest.toLowerCase());
    const recentSubjects = new Set(recentProgress.map((p) => p.resource.subjectName.toLowerCase()));
    const completedIds = new Set(
      recentProgress.filter((p) => p.isCompleted).map((p) => p.resourceId),
    );

    const eligibleResources = publishedResources.filter(
      (r) =>
        isStudentEligible(student, r.targetClasses) &&
        (!r.schoolId || r.schoolId === student.school.id) &&
        !completedIds.has(r.id),
    );

    const scored = eligibleResources
      .map((r) => {
        let score = 0;
        const reasons: string[] = [];
        if (r.isFeatured) {
          score += 3;
          reasons.push('Featured by Skiilskuul');
        }
        if (
          r.targetClasses.length > 0 &&
          isClassEligible(student.studentClass, r.targetClasses)
        ) {
          score += 3;
          reasons.push(`Matches ${student.studentClass}`);
        }
        if (recentSubjects.has(r.subjectName.toLowerCase())) {
          score += 2;
          reasons.push(`Based on your ${r.subjectName} activity`);
        }
        if (
          interestTerms.some(
            (t) =>
              r.subjectName.toLowerCase().includes(t) ||
              r.title.toLowerCase().includes(t) ||
              (r.topic ?? '').toLowerCase().includes(t),
          )
        ) {
          score += 2;
          reasons.push('Matches your saved interests');
        }
        return {
          resource: r,
          score,
          reason: reasons[0] ?? 'Published learning resource',
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    const continueLearning = recentProgress
      .filter((p) => !p.isCompleted)
      .slice(0, 4)
      .map((p) => ({
        resourceId: p.resourceId,
        title: p.resource.title,
        subjectName: p.resource.subjectName,
        lastOpenedAt: p.lastOpenedAt,
        videoPositionSec: p.videoPositionSec,
      }));

    const recommendedPathways = pathways
      .filter((pw) => isStudentEligible(student, pw.targetClasses))
      .slice(0, 4);

    return {
      recommendedResources: scored.map((s) => ({ ...s.resource, recommendationReason: s.reason })),
      continueLearning,
      recommendedPathways,
    };
  }
}
