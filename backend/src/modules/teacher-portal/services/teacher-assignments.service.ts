import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  LateSubmissionPolicy,
  LearningActivityStatus,
  LearningActivityType,
  LearningSubmissionStatus,
} from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import {
  CreateAssignmentDto,
  EvaluateSubmissionDto,
  UpdateAssignmentDto,
} from '../dto/teacher-portal.dto';
import { TeacherContext } from '../teacher-context.decorators';
import { TeacherScopeService } from './teacher-scope.service';

@Injectable()
export class TeacherAssignmentsService {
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
    const assignments = await this.prisma.learningActivity.findMany({
      where: {
        schoolId: teacher.schoolId,
        teacherId: teacher.id,
        activityType: {
          in: [
            LearningActivityType.ASSIGNMENT,
            LearningActivityType.PROJECT,
            LearningActivityType.WORKSHEET,
          ],
        },
        ...(filters.targetClass
          ? { targetClass: { equals: filters.targetClass, mode: 'insensitive' } }
          : {}),
        ...(filters.subject ? { subject: { contains: filters.subject, mode: 'insensitive' } } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.search
          ? {
              OR: [
                { title: { contains: filters.search, mode: 'insensitive' } },
                { subject: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        submissions: { select: { status: true, feedbackReleased: true } },
      },
    });

    return {
      assignments: assignments.map((a) => ({
        ...a,
        submissions: undefined,
        stats: {
          submitted: a.submissions.filter((s) => s.status !== LearningSubmissionStatus.PENDING)
            .length,
          pendingReview: a.submissions.filter(
            (s) =>
              s.status === LearningSubmissionStatus.SUBMITTED ||
              s.status === LearningSubmissionStatus.LATE,
          ).length,
          graded: a.submissions.filter((s) => s.status === LearningSubmissionStatus.GRADED).length,
          released: a.submissions.filter((s) => s.feedbackReleased).length,
        },
      })),
    };
  }

  async create(teacher: TeacherContext, actor: AuthenticatedUser, dto: CreateAssignmentDto) {
    await this.scope.assertAssignedClass(
      teacher,
      dto.targetClass,
      dto.targetSection ?? null,
      dto.subject,
    );

    const startDate = new Date(dto.startDate);
    const deadline = new Date(dto.deadline);
    if (deadline <= startDate) {
      throw new BadRequestException('Due date must be after the start date');
    }

    const totalEligible = await this.scope.countEligibleStudents(
      teacher.schoolId,
      dto.targetClass,
      dto.targetSection ?? null,
    );

    const status = dto.status ?? LearningActivityStatus.PUBLISHED;
    const isPublished =
      status === LearningActivityStatus.PUBLISHED || status === LearningActivityStatus.ACTIVE;

    const assignment = await this.prisma.learningActivity.create({
      data: {
        schoolId: teacher.schoolId,
        teacherId: teacher.id,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        instructions: dto.instructions?.trim() || null,
        activityType: LearningActivityType.ASSIGNMENT,
        subject: dto.subject.trim(),
        topic: dto.topic?.trim() || null,
        targetClass: dto.targetClass.trim(),
        targetSection: dto.targetSection?.trim() || null,
        academicYear: dto.academicYear?.trim() || null,
        attachmentFileId: dto.attachmentFileId || null,
        materialUrl: dto.materialUrl?.trim() || null,
        maxMarks: dto.maxMarks ?? 100,
        submissionType: dto.submissionType ?? 'TEXT_AND_FILE',
        allowedFileTypes: dto.allowedFileTypes ?? [],
        lateSubmissionPolicy: dto.lateSubmissionPolicy ?? LateSubmissionPolicy.DISALLOWED,
        startDate,
        deadline,
        totalEligible,
        status,
        publishedAt: isPublished ? new Date() : null,
      },
    });

    if (isPublished) {
      await this.notifyStudentsPublished(teacher, assignment);
    }

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ASSIGNMENT_CREATED',
      entityType: 'LearningActivity',
      entityId: assignment.id,
      summary: `Created assignment "${assignment.title}" (${status}) for Class ${assignment.targetClass}`,
    });

    return assignment;
  }

  async update(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    id: string,
    dto: UpdateAssignmentDto,
  ) {
    const existing = await this.scope.assertActivityOwner(teacher, id);
    const nextStart = dto.startDate ? new Date(dto.startDate) : existing.startDate;
    const nextDeadline = dto.deadline ? new Date(dto.deadline) : existing.deadline;
    if (nextDeadline <= nextStart) {
      throw new BadRequestException('Due date must be after the start date');
    }

    const becomingPublished =
      existing.status === LearningActivityStatus.DRAFT &&
      (dto.status === LearningActivityStatus.PUBLISHED ||
        dto.status === LearningActivityStatus.ACTIVE);

    const updated = await this.prisma.learningActivity.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.instructions !== undefined
          ? { instructions: dto.instructions?.trim() || null }
          : {}),
        ...(dto.topic !== undefined ? { topic: dto.topic?.trim() || null } : {}),
        ...(dto.attachmentFileId !== undefined
          ? { attachmentFileId: dto.attachmentFileId || null }
          : {}),
        ...(dto.maxMarks !== undefined ? { maxMarks: dto.maxMarks } : {}),
        ...(dto.startDate !== undefined ? { startDate: nextStart } : {}),
        ...(dto.deadline !== undefined ? { deadline: nextDeadline } : {}),
        ...(dto.submissionType !== undefined ? { submissionType: dto.submissionType } : {}),
        ...(dto.allowedFileTypes !== undefined ? { allowedFileTypes: dto.allowedFileTypes } : {}),
        ...(dto.lateSubmissionPolicy !== undefined
          ? { lateSubmissionPolicy: dto.lateSubmissionPolicy }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(becomingPublished ? { publishedAt: new Date() } : {}),
      },
    });

    if (becomingPublished) {
      await this.notifyStudentsPublished(teacher, updated);
    }

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ASSIGNMENT_UPDATED',
      entityType: 'LearningActivity',
      entityId: id,
      summary: `Updated assignment "${updated.title}" (status: ${updated.status})`,
    });

    return updated;
  }

  async listSubmissions(teacher: TeacherContext, assignmentId: string) {
    const activity = await this.scope.assertActivityOwner(teacher, assignmentId);
    const submissions = await this.prisma.learningSubmission.findMany({
      where: { activityId: activity.id },
      orderBy: { submittedAt: 'desc' },
      include: {
        student: {
          select: {
            id: true,
            studentId: true,
            admissionNumber: true,
            studentClass: true,
            section: true,
            user: { select: { id: true, fullName: true } },
          },
        },
        reviews: {
          orderBy: { createdAt: 'desc' },
          include: { reviewer: { include: { user: { select: { fullName: true } } } } },
        },
      },
    });

    return {
      activity: {
        id: activity.id,
        title: activity.title,
        subject: activity.subject,
        targetClass: activity.targetClass,
        targetSection: activity.targetSection,
        maxMarks: activity.maxMarks,
        deadline: activity.deadline,
        status: activity.status,
      },
      submissions,
    };
  }

  async evaluateSubmission(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    assignmentId: string,
    submissionId: string,
    dto: EvaluateSubmissionDto,
  ) {
    const activity = await this.scope.assertActivityOwner(teacher, assignmentId);
    const submission = await this.prisma.learningSubmission.findFirst({
      where: { id: submissionId, activityId: activity.id },
      include: { student: { select: { userId: true, user: { select: { fullName: true } } } } },
    });
    if (!submission) {
      throw new NotFoundException('Submission not found for this assignment');
    }

    const maxMarks = activity.maxMarks ?? 100;
    if (dto.score !== undefined && dto.score > maxMarks) {
      throw new BadRequestException(
        `Marks (${dto.score}) cannot exceed maximum marks (${maxMarks})`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      // Preserve full evaluation history without silently overwriting prior reviews.
      await tx.learningSubmissionReview.create({
        data: {
          submissionId: submission.id,
          reviewerId: teacher.id,
          status: dto.status,
          score: dto.score ?? null,
          feedback: dto.feedback?.trim() || null,
          feedbackReleased: Boolean(dto.releaseFeedback),
        },
      });

      return tx.learningSubmission.update({
        where: { id: submission.id },
        data: {
          status: dto.status,
          score: dto.score !== undefined ? dto.score : submission.score,
          feedback: dto.feedback !== undefined ? dto.feedback.trim() : submission.feedback,
          feedbackReleased:
            dto.releaseFeedback !== undefined ? dto.releaseFeedback : submission.feedbackReleased,
          evaluatedById: teacher.id,
          evaluatedAt: new Date(),
        },
      });
    });

    if (dto.releaseFeedback || dto.status === LearningSubmissionStatus.RETURNED) {
      await this.notifications.create({
        schoolId: teacher.schoolId,
        recipientId: submission.student.userId,
        type:
          dto.status === LearningSubmissionStatus.RETURNED
            ? 'ASSIGNMENT_RETURNED'
            : 'ASSIGNMENT_EVALUATED',
        title:
          dto.status === LearningSubmissionStatus.RETURNED
            ? `Resubmission requested: ${activity.title}`
            : `Marks released: ${activity.title}`,
        message:
          dto.status === LearningSubmissionStatus.RETURNED
            ? `Your teacher returned "${activity.title}" for resubmission. ${dto.feedback?.trim() || ''}`
            : `Your submission for "${activity.title}" was evaluated${dto.score !== undefined ? ` (${dto.score}/${maxMarks})` : ''}.`,
        entityType: 'LearningSubmission',
        entityId: submission.id,
      });
    }

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ASSIGNMENT_SUBMISSION_EVALUATED',
      entityType: 'LearningSubmission',
      entityId: submission.id,
      summary: `Evaluated ${submission.student.user.fullName || 'student'} for "${activity.title}" (${dto.status}, score: ${dto.score ?? 'N/A'})`,
    });

    return updated;
  }

  async releaseAllFeedback(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    assignmentId: string,
  ) {
    const activity = await this.scope.assertActivityOwner(teacher, assignmentId);
    const submissions = await this.prisma.learningSubmission.findMany({
      where: {
        activityId: activity.id,
        status: LearningSubmissionStatus.GRADED,
        feedbackReleased: false,
      },
      include: { student: { select: { userId: true } } },
    });

    if (submissions.length === 0) {
      return { releasedCount: 0 };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.learningSubmission.updateMany({
        where: { id: { in: submissions.map((s) => s.id) } },
        data: { feedbackReleased: true },
      });
      await tx.learningActivity.update({
        where: { id: activity.id },
        data: { status: LearningActivityStatus.EVALUATED, resultsReleased: true },
      });
    });

    await this.notifications.createMany(
      submissions.map((s) => ({
        schoolId: teacher.schoolId,
        recipientId: s.student.userId,
        type: 'ASSIGNMENT_EVALUATED',
        title: `Marks released: ${activity.title}`,
        message: `Feedback and marks for "${activity.title}" are now available in your Learning Hub.`,
        entityType: 'LearningSubmission',
        entityId: s.id,
      })),
    );

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ASSIGNMENT_FEEDBACK_RELEASED',
      entityType: 'LearningActivity',
      entityId: activity.id,
      summary: `Released feedback for ${submissions.length} submissions of "${activity.title}"`,
    });

    return { releasedCount: submissions.length };
  }

  private async notifyStudentsPublished(
    teacher: TeacherContext,
    assignment: {
      id: string;
      title: string;
      subject: string;
      targetClass: string;
      targetSection: string | null;
    },
  ) {
    const recipients = await this.scope.getAssignedStudentUserIdsForTarget(
      teacher.schoolId,
      assignment.targetClass,
      assignment.targetSection,
    );
    await this.notifications.createMany(
      recipients.map((recipientId) => ({
        schoolId: teacher.schoolId,
        recipientId,
        type: 'ASSIGNMENT_PUBLISHED',
        title: `New ${assignment.subject} Assignment`,
        message: `"${assignment.title}" is now available for Class ${assignment.targetClass}${assignment.targetSection ? '-' + assignment.targetSection : ''}.`,
        entityType: 'LearningActivity',
        entityId: assignment.id,
      })),
    );
  }
}
