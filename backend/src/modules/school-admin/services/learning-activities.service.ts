import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, School } from '@prisma/client';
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
      search?: string;
    },
  ) {
    const where: Prisma.LearningActivityWhereInput = {
      schoolId,
      ...(params.teacherId ? { teacherId: params.teacherId } : {}),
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

    const activities = await this.prisma.learningActivity.findMany({
      where,
      orderBy: { deadline: 'desc' },
      include: {
        teacher: { include: { user: { select: { id: true, fullName: true, email: true } } } },
        _count: {
          select: {
            submissions: { where: { status: { in: ['SUBMITTED', 'GRADED'] } } },
          },
        },
      },
    });

    return {
      activities: activities.map((a) => {
        const submissionsCount = a._count.submissions;
        const participationRate =
          a.totalEligible > 0 ? Math.round((submissionsCount / a.totalEligible) * 100) : 0;
        return {
          id: a.id,
          title: a.title,
          activityType: a.activityType,
          subject: a.subject,
          teacherId: a.teacherId,
          teacherName: a.teacher.user.fullName || a.teacher.user.email,
          targetClass: a.targetClass,
          targetSection: a.targetSection,
          startDate: a.startDate,
          deadline: a.deadline,
          totalEligible: a.totalEligible,
          submissionsCount,
          participationRate,
          isLowParticipation: a.totalEligible > 0 && participationRate < 50,
          status: a.status,
        };
      }),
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
