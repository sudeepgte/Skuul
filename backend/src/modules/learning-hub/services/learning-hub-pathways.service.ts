import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { LearningResourceStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { StudentContext } from '../../student-portal/student-context.decorators';
import type { SuperAdminContext } from '../../super-admin/super-admin.guard';
import { isClassEligible } from '../class-eligibility.util';
import {
  CompletePathwayStepDto,
  CreateCareerDto,
  CreatePathwayDto,
  PathwayStepInputDto,
  UpsertCareerCategoryDto,
} from '../dto/learning-hub.dto';
import { LearningHubCatalogService, validateSafeExternalUrl } from './learning-hub-catalog.service';

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
}

@Injectable()
export class LearningHubPathwaysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: LearningHubCatalogService,
  ) {}

  private isEligible(student: StudentContext, targetClasses: string[]): boolean {
    return isClassEligible(student.studentClass, targetClasses);
  }

  // ---- Skill Pathways (Super Admin) ----
  async listPathwaysAdmin() {
    return {
      pathways: await this.prisma.learningPathway.findMany({
        orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
        include: {
          steps: { orderBy: { sortOrder: 'asc' } },
          _count: { select: { progress: true } },
        },
      }),
    };
  }

  async createPathway(actor: SuperAdminContext, dto: CreatePathwayDto) {
    const status = dto.status ?? LearningResourceStatus.DRAFT;
    const created = await this.prisma.learningPathway.create({
      data: {
        title: dto.title.trim(),
        description: dto.description.trim(),
        detailedOverview: dto.detailedOverview?.trim() || null,
        categoryId: dto.categoryId || null,
        categoryName: dto.categoryName.trim(),
        difficulty: dto.difficulty ?? 'BEGINNER',
        targetClasses: (dto.targetClasses ?? []).map((c) => c.trim()).filter(Boolean),
        estimatedMinutes: dto.estimatedMinutes ?? null,
        prerequisites: (dto.prerequisites ?? []).map((p) => p.trim()).filter(Boolean),
        learningObjectives: (dto.learningObjectives ?? []).map((o) => o.trim()).filter(Boolean),
        skillsGained: (dto.skillsGained ?? []).map((s) => s.trim()).filter(Boolean),
        thumbnailUrl: validateSafeExternalUrl(dto.thumbnailUrl),
        isFeatured: Boolean(dto.isFeatured),
        visibility: dto.visibility ?? 'PUBLIC',
        status,
        authorId: actor.userId,
        publishedAt: status === LearningResourceStatus.PUBLISHED ? new Date() : null,
      },
    });
    await this.catalog.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'PATHWAY_CREATED',
      entityType: 'LearningPathway',
      entityId: created.id,
      summary: `Created skill pathway "${created.title}" (${created.status})`,
    });
    return created;
  }

  async updatePathwayStatus(
    actor: SuperAdminContext,
    id: string,
    status: LearningResourceStatus,
  ) {
    const existing = await this.prisma.learningPathway.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Skill pathway not found');
    const updated = await this.prisma.learningPathway.update({
      where: { id },
      data: {
        status,
        ...(status === LearningResourceStatus.PUBLISHED ? { publishedAt: new Date() } : {}),
      },
    });
    await this.catalog.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'PATHWAY_STATUS_UPDATED',
      entityType: 'LearningPathway',
      entityId: id,
      summary: `Updated skill pathway "${existing.title}" status to ${status}`,
    });
    return updated;
  }

  async addPathwayStep(pathwayId: string, dto: PathwayStepInputDto) {
    const pathway = await this.prisma.learningPathway.findUnique({ where: { id: pathwayId } });
    if (!pathway) throw new NotFoundException('Skill pathway not found');
    const count = await this.prisma.learningPathwayStep.count({ where: { pathwayId } });
    return this.prisma.learningPathwayStep.create({
      data: {
        pathwayId,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        learningObjective: dto.learningObjective?.trim() || null,
        stepType: dto.stepType ?? 'RESOURCE',
        resourceId: dto.resourceId || null,
        courseId: dto.courseId || null,
        practiceQuizId: dto.practiceQuizId || null,
        externalUrl: validateSafeExternalUrl(dto.externalUrl),
        completionRule: dto.completionRule ?? 'MANUAL_CONFIRM',
        requiresQuizPass: Boolean(dto.requiresQuizPass),
        isRequired: dto.isRequired ?? true,
        sortOrder: dto.sortOrder ?? count,
      },
    });
  }

  async deletePathwayStep(pathwayId: string, stepId: string) {
    const step = await this.prisma.learningPathwayStep.findFirst({
      where: { id: stepId, pathwayId },
    });
    if (!step) throw new NotFoundException('Pathway step not found');
    await this.prisma.learningPathwayStep.delete({ where: { id: stepId } });
    return { deleted: true };
  }

  // ---- Skill Pathways (Student) ----
  async listPathwaysForStudent(student: StudentContext) {
    const [pathways, progress] = await Promise.all([
      this.prisma.learningPathway.findMany({
        where: { status: LearningResourceStatus.PUBLISHED },
        orderBy: [{ isFeatured: 'desc' }, { publishedAt: 'desc' }],
        include: {
          steps: {
            orderBy: { sortOrder: 'asc' },
            include: {
              resource: { select: { id: true, title: true, resourceType: true } },
              practiceQuiz: { select: { id: true, title: true } },
            },
          },
        },
      }),
      this.prisma.studentPathwayProgress.findMany({
        where: { studentId: student.id },
        include: { stepCompletions: true },
      }),
    ]);

    const progMap = new Map(progress.map((p) => [p.pathwayId, p]));

    return {
      pathways: pathways
        .filter((p) => this.isEligible(student, p.targetClasses))
        .map((p) => {
          const prog = progMap.get(p.id) ?? null;
          const completedStepIds = new Set(
            (prog?.stepCompletions ?? []).filter((c) => c.isCompleted).map((c) => c.stepId),
          );
          const totalSteps = p.steps.length;
          const completedCount = p.steps.filter((s) => completedStepIds.has(s.id)).length;
          return {
            ...p,
            myProgress: prog
              ? {
                  id: prog.id,
                  status: prog.status,
                  completedStepsCount: completedCount,
                  totalStepsCount: totalSteps,
                  percentComplete:
                    totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0,
                  startedAt: prog.startedAt,
                  completedAt: prog.completedAt,
                  lastAccessedAt: prog.lastAccessedAt,
                }
              : null,
            steps: p.steps.map((s) => {
              const comp = prog?.stepCompletions.find((c) => c.stepId === s.id) ?? null;
              return {
                ...s,
                isCompleted: completedStepIds.has(s.id),
                reflectionNote: comp?.reflectionNote ?? null,
                linkedProjectId: comp?.linkedProjectId ?? null,
                completedAt: comp?.completedAt ?? null,
              };
            }),
          };
        }),
    };
  }

  async startPathway(student: StudentContext, pathwayId: string) {
    const pathway = await this.prisma.learningPathway.findUnique({
      where: { id: pathwayId },
      include: { _count: { select: { steps: true } } },
    });
    if (
      !pathway ||
      pathway.status !== LearningResourceStatus.PUBLISHED ||
      !this.isEligible(student, pathway.targetClasses)
    ) {
      throw new NotFoundException('Skill pathway not found or unavailable');
    }

    return this.prisma.studentPathwayProgress.upsert({
      where: { studentId_pathwayId: { studentId: student.id, pathwayId } },
      update: { lastAccessedAt: new Date(), totalStepsCount: pathway._count.steps },
      create: {
        studentId: student.id,
        pathwayId,
        status: 'IN_PROGRESS',
        totalStepsCount: pathway._count.steps,
      },
    });
  }

  async completePathwayStep(
    student: StudentContext,
    pathwayId: string,
    stepId: string,
    dto: CompletePathwayStepDto,
  ) {
    const pathway = await this.prisma.learningPathway.findUnique({
      where: { id: pathwayId },
      include: { steps: true },
    });
    if (
      !pathway ||
      pathway.status !== LearningResourceStatus.PUBLISHED ||
      !this.isEligible(student, pathway.targetClasses)
    ) {
      throw new NotFoundException('Skill pathway not found or unavailable');
    }

    const step = pathway.steps.find((s) => s.id === stepId);
    if (!step) throw new NotFoundException('Pathway step not found');

    // Enforce optional project linkage strictly to a project owned by the authenticated student.
    if (dto.linkedProjectId) {
      const project = await this.prisma.studentProject.findFirst({
        where: { id: dto.linkedProjectId, studentId: student.id },
        select: { id: true },
      });
      if (!project) {
        throw new BadRequestException('Linked Talent Passport project not found for your account');
      }
    }

    // Explicit completion rule: verify linked practice quiz was passed if step is PRACTICE_QUIZ.
    if (step.stepType === 'PRACTICE_QUIZ' && step.practiceQuizId) {
      const passedAttempt = await this.prisma.practiceQuizAttempt.findFirst({
        where: {
          quizId: step.practiceQuizId,
          studentId: student.id,
          passed: true,
        },
        select: { id: true },
      });
      if (!passedAttempt) {
        throw new BadRequestException(
          'Pass the linked practice quiz before marking this step complete',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const progress = await tx.studentPathwayProgress.upsert({
        where: { studentId_pathwayId: { studentId: student.id, pathwayId } },
        update: { lastAccessedAt: new Date() },
        create: {
          studentId: student.id,
          pathwayId,
          status: 'IN_PROGRESS',
          totalStepsCount: pathway.steps.length,
        },
      });

      await tx.studentPathwayStepProgress.upsert({
        where: { pathwayProgressId_stepId: { pathwayProgressId: progress.id, stepId } },
        update: {
          isCompleted: true,
          reflectionNote: dto.reflectionNote?.trim() || null,
          linkedProjectId: dto.linkedProjectId || null,
          completedAt: new Date(),
        },
        create: {
          pathwayProgressId: progress.id,
          stepId,
          isCompleted: true,
          reflectionNote: dto.reflectionNote?.trim() || null,
          linkedProjectId: dto.linkedProjectId || null,
          completedAt: new Date(),
        },
      });

      const completedCount = await tx.studentPathwayStepProgress.count({
        where: { pathwayProgressId: progress.id, isCompleted: true },
      });
      const requiredIds = pathway.steps.filter((s) => s.isRequired).map((s) => s.id);
      const completedRequired = await tx.studentPathwayStepProgress.count({
        where: {
          pathwayProgressId: progress.id,
          stepId: { in: requiredIds },
          isCompleted: true,
        },
      });
      const allDone = requiredIds.length > 0 && completedRequired >= requiredIds.length;

      return tx.studentPathwayProgress.update({
        where: { id: progress.id },
        data: {
          completedStepsCount: completedCount,
          totalStepsCount: pathway.steps.length,
          status: allDone ? 'COMPLETED' : 'IN_PROGRESS',
          completedAt: allDone ? new Date() : null,
          lastAccessedAt: new Date(),
        },
      });
    });
  }

  // ---- Career Discovery (Super Admin) ----
  async listCareerCategoriesAdmin() {
    return {
      categories: await this.prisma.careerCategory.findMany({
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        include: { _count: { select: { careers: true } } },
      }),
    };
  }

  async createCareerCategory(dto: UpsertCareerCategoryDto) {
    return this.prisma.careerCategory.create({
      data: {
        name: dto.name.trim(),
        slug: slugify(dto.slug || dto.name),
        description: dto.description?.trim() || null,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async listCareersAdmin() {
    return {
      careers: await this.prisma.career.findMany({
        orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
      }),
    };
  }

  async createCareer(actor: SuperAdminContext, dto: CreateCareerDto) {
    const status = dto.status ?? LearningResourceStatus.DRAFT;
    const created = await this.prisma.career.create({
      data: {
        categoryId: dto.categoryId || null,
        categoryName: dto.categoryName.trim(),
        title: dto.title.trim(),
        summary: dto.summary.trim(),
        description: dto.description.trim(),
        imageUrl: validateSafeExternalUrl(dto.imageUrl),
        responsibilities: (dto.responsibilities ?? []).filter(Boolean),
        requiredSkills: (dto.requiredSkills ?? []).filter(Boolean),
        relatedSubjects: (dto.relatedSubjects ?? []).filter(Boolean),
        educationPathways: (dto.educationPathways ?? []).filter(Boolean),
        relatedActivities: (dto.relatedActivities ?? []).filter(Boolean),
        relatedCourseIds: dto.relatedCourseIds ?? [],
        relatedPathwayIds: dto.relatedPathwayIds ?? [],
        suggestedProjects: (dto.suggestedProjects ?? []).filter(Boolean),
        certifications: (dto.certifications ?? []).filter(Boolean),
        careerOpportunities: (dto.careerOpportunities ?? []).filter(Boolean),
        isFeatured: Boolean(dto.isFeatured),
        status,
        authorId: actor.userId,
        publishedAt: status === LearningResourceStatus.PUBLISHED ? new Date() : null,
      },
    });
    await this.catalog.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CAREER_CREATED',
      entityType: 'Career',
      entityId: created.id,
      summary: `Created career record "${created.title}" (${created.status})`,
    });
    return created;
  }

  async updateCareerStatus(actor: SuperAdminContext, id: string, status: LearningResourceStatus) {
    const existing = await this.prisma.career.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Career not found');
    const updated = await this.prisma.career.update({
      where: { id },
      data: {
        status,
        ...(status === LearningResourceStatus.PUBLISHED ? { publishedAt: new Date() } : {}),
      },
    });
    await this.catalog.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CAREER_STATUS_UPDATED',
      entityType: 'Career',
      entityId: id,
      summary: `Updated career "${existing.title}" status to ${status}`,
    });
    return updated;
  }

  // ---- Career Discovery (Student) ----
  async listCareersForStudent(
    student: StudentContext,
    params: { category?: string; search?: string },
  ) {
    const [careers, bookmarks] = await Promise.all([
      this.prisma.career.findMany({
        where: {
          status: LearningResourceStatus.PUBLISHED,
          ...(params.category
            ? { categoryName: { equals: params.category.trim(), mode: 'insensitive' } }
            : {}),
          ...(params.search?.trim()
            ? {
                OR: [
                  { title: { contains: params.search.trim(), mode: 'insensitive' } },
                  { summary: { contains: params.search.trim(), mode: 'insensitive' } },
                  { categoryName: { contains: params.search.trim(), mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        orderBy: [{ isFeatured: 'desc' }, { title: 'asc' }],
      }),
      this.prisma.studentCareerBookmark.findMany({
        where: { studentId: student.id },
        select: { careerId: true },
      }),
    ]);

    const savedSet = new Set(bookmarks.map((b) => b.careerId));
    return {
      careers: careers.map((c) => ({ ...c, isBookmarked: savedSet.has(c.id) })),
    };
  }

  async toggleCareerBookmark(student: StudentContext, careerId: string, save: boolean) {
    if (!save) {
      await this.prisma.studentCareerBookmark.deleteMany({
        where: { studentId: student.id, careerId },
      });
      return { bookmarked: false };
    }
    const career = await this.prisma.career.findUnique({ where: { id: careerId } });
    if (!career || career.status !== LearningResourceStatus.PUBLISHED) {
      throw new NotFoundException('Career not found');
    }
    await this.prisma.studentCareerBookmark.upsert({
      where: { studentId_careerId: { studentId: student.id, careerId } },
      update: {},
      create: { studentId: student.id, careerId },
    });
    return { bookmarked: true };
  }
}
