import { Injectable, NotFoundException } from '@nestjs/common';
import {
  LearningActivityStatus,
  LearningActivityType,
  Prisma,
  School,
} from '@prisma/client';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';

// Strictly a monitoring module: School Admin cannot edit questions, keys, or marks.
@Injectable()
export class LearningActivitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async list(
    schoolId: string,
    params: {
      teacherId?: string;
      subject?: string;
      targetClass?: string;
      targetSection?: string;
      activityType?: LearningActivityType;
      status?: LearningActivityStatus;
      search?: string;
    },
  ) {
    const where: Prisma.LearningActivityWhereInput = {
      schoolId,
      ...(params.teacherId ? { teacherId: params.teacherId } : {}),
      ...(params.activityType ? { activityType: params.activityType } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.subject ? { subject: { contains: params.subject, mode: 'insensitive' } } : {}),
      ...(params.targetClass ? { targetClass: params.targetClass } : {}),
      ...(params.targetSection ? { targetSection: params.targetSection } : {}),
      ...(params.search
        ? {
            OR: [
              { title: { contains: params.search, mode: 'insensitive' } },
              { subject: { contains: params.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [activities, teachers] = await Promise.all([
      this.prisma.learningActivity.findMany({
        where,
        orderBy: { deadline: 'desc' },
        include: {
          teacher: { include: { user: { select: { id: true, fullName: true, email: true } } } },
          _count: {
            select: {
              submissions: { where: { status: { in: ['SUBMITTED', 'LATE', 'GRADED'] } } },
              quizAttempts: true,
            },
          },
        },
      }),
      this.prisma.teacherProfile.findMany({
        where: { schoolId, status: 'APPROVED' },
        select: { id: true, user: { select: { fullName: true, email: true } } },
      }),
    ]);

    const mapped = activities.map((a) => {
      const submissionsCount =
        a.activityType === LearningActivityType.QUIZ
          ? a._count.quizAttempts
          : a._count.submissions;
      const participationRate =
        a.totalEligible > 0
          ? Math.min(100, Math.round((submissionsCount / a.totalEligible) * 100))
          : 0;
      const isLowParticipation =
        a.activityType !== LearningActivityType.MATERIAL &&
        a.totalEligible > 0 &&
        participationRate < 50;
      return {
        id: a.id,
        title: a.title,
        activityType: a.activityType,
        subject: a.subject,
        topic: a.topic,
        teacherId: a.teacherId,
        teacherName: a.teacher.user.fullName || a.teacher.user.email,
        targetClass: a.targetClass,
        targetSection: a.targetSection,
        startDate: a.startDate,
        deadline: a.deadline,
        totalEligible: a.totalEligible,
        submissionsCount,
        participationRate,
        isLowParticipation,
        status: a.status,
      };
    });

    const actionable = mapped.filter((m) => m.activityType !== LearningActivityType.MATERIAL);
    const avgParticipationRate =
      actionable.length > 0
        ? Math.round(
            actionable.reduce((sum, item) => sum + item.participationRate, 0) / actionable.length,
          )
        : 0;

    return {
      activities: mapped,
      teachers: teachers.map((t) => ({
        id: t.id,
        name: t.user.fullName || t.user.email,
      })),
      summary: {
        total: mapped.length,
        active: mapped.filter(
          (m) => m.status === 'ACTIVE' || m.status === 'PUBLISHED' || m.status === 'SCHEDULED',
        ).length,
        completed: mapped.filter(
          (m) =>
            m.status === 'CLOSED' || m.status === 'EVALUATED' || m.status === 'RESULTS_RELEASED',
        ).length,
        lowParticipation: mapped.filter((m) => m.isLowParticipation).length,
        avgParticipationRate,
      },
    };
  }

  async getActivityDetail(schoolId: string, activityId: string) {
    const activity = await this.prisma.learningActivity.findFirst({
      where: { id: activityId, schoolId },
      select: {
        id: true,
        title: true,
        activityType: true,
        subject: true,
        topic: true,
        description: true,
        targetClass: true,
        targetSection: true,
        maxMarks: true,
        durationMinutes: true,
        startDate: true,
        deadline: true,
        totalEligible: true,
        status: true,
        publishedAt: true,
        teacher: { select: { id: true, user: { select: { fullName: true, email: true } } } },
        _count: {
          select: {
            submissions: true,
            quizAttempts: true,
            quizQuestions: true,
          },
        },
      },
    });
    if (!activity) {
      throw new NotFoundException('Learning activity not found in your school');
    }

    const breakdown =
      activity.activityType === LearningActivityType.QUIZ
        ? await this.prisma.quizAttempt.groupBy({
            by: ['status'],
            where: { activityId },
            _count: { _all: true },
          })
        : await this.prisma.learningSubmission.groupBy({
            by: ['status'],
            where: { activityId },
            _count: { _all: true },
          });

    return {
      id: activity.id,
      title: activity.title,
      activityType: activity.activityType,
      subject: activity.subject,
      topic: activity.topic,
      description: activity.description,
      targetClass: activity.targetClass,
      targetSection: activity.targetSection,
      maxMarks: activity.maxMarks,
      durationMinutes: activity.durationMinutes,
      startDate: activity.startDate,
      deadline: activity.deadline,
      totalEligible: activity.totalEligible,
      status: activity.status,
      publishedAt: activity.publishedAt,
      teacherId: activity.teacher.id,
      teacherName: activity.teacher.user.fullName || activity.teacher.user.email,
      counts: activity._count,
      statusBreakdown: breakdown.map((b) => ({ status: b.status, count: b._count._all })),
      readOnlyNotice:
        'Questions, answer keys, submissions, and marks remain strictly owned by the assigned teacher.',
    };
  }

  async contactTeacher(
    school: School,
    actor: AuthenticatedUser,
    activityId: string,
    message: string,
  ) {
    const activity = await this.prisma.learningActivity.findFirst({
      where: { id: activityId, schoolId: school.id },
      include: { teacher: { select: { userId: true, user: { select: { email: true } } } } },
    });
    if (!activity) {
      throw new NotFoundException('Learning activity not found in your school');
    }

    await this.notifications.create({
      schoolId: school.id,
      recipientId: activity.teacher.userId,
      type: 'ADMIN_ACTIVITY_FOLLOWUP',
      title: `Follow-up on "${activity.title}"`,
      message: message.trim(),
      entityType: 'LearningActivity',
      entityId: activity.id,
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'LEARNING_ACTIVITY_TEACHER_CONTACTED',
      entityType: 'LearningActivity',
      entityId: activity.id,
      summary: `Sent follow-up message to ${activity.teacher.user.email} for "${activity.title}"`,
    });

    return { sent: true };
  }
}
