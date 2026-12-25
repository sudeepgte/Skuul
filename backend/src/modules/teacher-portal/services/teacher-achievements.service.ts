import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AchievementStatus,
  AchievementVerificationAction,
  AchievementVerificationLevel,
  SkillVerificationStatus,
} from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { ReviewAchievementDto, ReviewSkillDto } from '../dto/teacher-portal.dto';
import { TeacherContext } from '../teacher-context.decorators';
import { TeacherScopeService } from './teacher-scope.service';

@Injectable()
export class TeacherAchievementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeacherScopeService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async list(teacher: TeacherContext, filters: { status?: AchievementStatus; category?: string }) {
    const assignedStudentIds = await this.scope.getAssignedStudentIds(teacher);
    if (assignedStudentIds.length === 0) {
      return { achievements: [] };
    }

    const achievements = await this.prisma.achievement.findMany({
      where: {
        schoolId: teacher.schoolId,
        studentId: { in: assignedStudentIds },
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.category ? { category: filters.category as never } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        student: {
          select: {
            id: true,
            studentId: true,
            studentClass: true,
            section: true,
            user: { select: { id: true, fullName: true } },
          },
        },
        verifications: {
          orderBy: { createdAt: 'desc' },
          include: { reviewer: { select: { id: true, fullName: true, role: true } } },
        },
      },
    });

    return { achievements };
  }

  async review(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    achievementId: string,
    dto: ReviewAchievementDto,
  ) {
    const achievement = await this.prisma.achievement.findFirst({
      where: { id: achievementId, schoolId: teacher.schoolId },
      include: {
        student: { select: { id: true, userId: true, user: { select: { fullName: true } } } },
      },
    });
    if (!achievement) {
      throw new NotFoundException('Achievement not found in your school');
    }

    // Must be for a student in the teacher's assigned classes.
    await this.scope.getStudentInScopeOrThrow(teacher, achievement.studentId);

    // Teachers cannot override external organiser verification.
    if (achievement.verificationLevel === AchievementVerificationLevel.EXTERNAL_ORGANISER) {
      throw new ForbiddenException(
        'External organiser achievements cannot be verified or overridden by teachers',
      );
    }

    // Teachers cannot self-verify their own submissions.
    if (
      achievement.submittedById === teacher.userId &&
      dto.action === AchievementVerificationAction.VERIFIED
    ) {
      throw new ForbiddenException('You cannot self-verify an achievement you submitted');
    }

    if (dto.action === AchievementVerificationAction.REJECTED && !dto.remarks?.trim()) {
      throw new BadRequestException('A rejection reason is required');
    }

    const nextStatus =
      dto.action === AchievementVerificationAction.VERIFIED
        ? AchievementStatus.VERIFIED
        : dto.action === AchievementVerificationAction.REJECTED
          ? AchievementStatus.REJECTED
          : AchievementStatus.PENDING;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.achievementVerification.create({
        data: {
          achievementId: achievement.id,
          reviewerId: actor.id,
          action: dto.action,
          remarks: dto.remarks?.trim() || null,
        },
      });

      return tx.achievement.update({
        where: { id: achievement.id },
        data: {
          status: nextStatus,
          reviewerRemarks: dto.remarks?.trim() || achievement.reviewerRemarks,
          verifiedAt:
            dto.action === AchievementVerificationAction.VERIFIED
              ? new Date()
              : achievement.verifiedAt,
        },
      });
    });

    await this.notifications.create({
      schoolId: teacher.schoolId,
      recipientId: achievement.student.userId,
      type: `ACHIEVEMENT_${dto.action}`,
      title: `Achievement ${dto.action.replace('_', ' ')}: ${achievement.title}`,
      message: dto.remarks?.trim()
        ? `Teacher remarks: ${dto.remarks.trim()}`
        : `Your achievement "${achievement.title}" status is now ${nextStatus}.`,
      entityType: 'Achievement',
      entityId: achievement.id,
    });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `TEACHER_ACHIEVEMENT_${dto.action}`,
      entityType: 'Achievement',
      entityId: achievement.id,
      summary: `Reviewed achievement "${achievement.title}" for ${achievement.student.user.fullName || 'student'} -> ${dto.action}`,
    });

    return updated;
  }

  async listSkills(teacher: TeacherContext, status?: SkillVerificationStatus) {
    const assignedStudentIds = await this.scope.getAssignedStudentIds(teacher);
    if (assignedStudentIds.length === 0) {
      return { skills: [] };
    }

    const skills = await this.prisma.studentSkill.findMany({
      where: {
        studentId: { in: assignedStudentIds },
        ...(status ? { status } : {}),
      },
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
      include: {
        student: {
          select: {
            id: true,
            studentClass: true,
            section: true,
            user: { select: { id: true, fullName: true } },
          },
        },
      },
    });

    return { skills };
  }

  async reviewSkill(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    skillId: string,
    dto: ReviewSkillDto,
  ) {
    const skill = await this.prisma.studentSkill.findFirst({
      where: { id: skillId },
      include: {
        student: {
          select: {
            id: true,
            schoolId: true,
            userId: true,
            user: { select: { fullName: true } },
          },
        },
      },
    });
    if (!skill || skill.student.schoolId !== teacher.schoolId) {
      throw new NotFoundException('Student skill not found in your school');
    }

    await this.scope.getStudentInScopeOrThrow(teacher, skill.studentId);

    if (dto.status === 'REJECTED' && !dto.remarks?.trim()) {
      throw new BadRequestException('A rejection reason is required');
    }

    const isVerified = dto.status === 'VERIFIED';
    const updated = await this.prisma.studentSkill.update({
      where: { id: skill.id },
      data: {
        status: dto.status as SkillVerificationStatus,
        isVerified,
        verifiedById: isVerified ? actor.id : null,
        verifiedAt: isVerified ? new Date() : null,
        reviewerRemarks: dto.remarks?.trim() || null,
      },
    });

    await this.notifications.create({
      schoolId: teacher.schoolId,
      recipientId: skill.student.userId,
      type: `SKILL_${dto.status}`,
      title: `Skill ${dto.status.replace('_', ' ')}: ${skill.name}`,
      message: dto.remarks?.trim()
        ? `Teacher remarks: ${dto.remarks.trim()}`
        : `Your skill "${skill.name}" status is now ${dto.status.replace('_', ' ')}.`,
      entityType: 'StudentSkill',
      entityId: skill.id,
    });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `TEACHER_SKILL_${dto.status}`,
      entityType: 'StudentSkill',
      entityId: skill.id,
      summary: `Reviewed skill "${skill.name}" for ${skill.student.user.fullName || 'student'} -> ${dto.status}`,
    });

    return updated;
  }
}
