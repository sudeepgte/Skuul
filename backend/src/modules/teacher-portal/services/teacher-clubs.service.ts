import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ClubActivityStatus, ClubMembershipStatus, ClubStatus } from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { CreateTeacherClubActivityDto, RecordClubAttendanceDto } from '../dto/teacher-portal.dto';
import { TeacherContext } from '../teacher-context.decorators';
import { TeacherScopeService } from './teacher-scope.service';

@Injectable()
export class TeacherClubsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeacherScopeService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async listAssignedClubs(teacher: TeacherContext) {
    const clubs = await this.prisma.schoolClub.findMany({
      where: { schoolId: teacher.schoolId, coordinatorId: teacher.id },
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: {
            memberships: { where: { status: ClubMembershipStatus.APPROVED } },
            activities: true,
          },
        },
        activities: {
          where: { status: ClubActivityStatus.SCHEDULED },
          orderBy: { activityDate: 'asc' },
          take: 3,
        },
      },
    });

    return {
      clubs: clubs.map((c) => ({
        id: c.id,
        name: c.name,
        category: c.category,
        logoFileId: c.logoFileId,
        description: c.description,
        coordinatorName: teacher.user.fullName || teacher.user.email,
        meetingSchedule: c.meetingSchedule,
        meetingLocation: c.meetingLocation,
        status: c.status,
        memberCount: c._count.memberships,
        activitiesCount: c._count.activities,
        upcomingActivities: c.activities,
      })),
    };
  }

  async getClubDetails(teacher: TeacherContext, clubId: string) {
    await this.scope.assertClubCoordinator(teacher, clubId);
    const club = await this.prisma.schoolClub.findUnique({
      where: { id: clubId },
      include: {
        memberships: {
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
          },
        },
        activities: {
          orderBy: { activityDate: 'desc' },
          include: {
            attendances: {
              include: { student: { select: { id: true, user: { select: { fullName: true } } } } },
            },
          },
        },
      },
    });

    const memberStudentIds = (club?.memberships ?? [])
      .filter((m) => m.status === ClubMembershipStatus.APPROVED)
      .map((m) => m.studentId);

    const clubProjects =
      memberStudentIds.length > 0
        ? await this.prisma.studentProject.findMany({
            where: {
              schoolId: teacher.schoolId,
              studentId: { in: memberStudentIds },
              visibility: { in: ['PUBLIC', 'SCHOOL'] },
            },
            orderBy: { createdAt: 'desc' },
            take: 15,
            include: { student: { select: { id: true, user: { select: { fullName: true } } } } },
          })
        : [];

    const announcements = club
      ? await this.prisma.schoolAnnouncement.findMany({
          where: {
            schoolId: teacher.schoolId,
            status: 'PUBLISHED',
            targetAudience: { in: ['ALL', 'TEACHERS', 'STUDENTS'] },
            title: { startsWith: `[${club.name}]` },
          },
          orderBy: { publishedAt: 'desc' },
          take: 25,
          select: {
            id: true,
            title: true,
            description: true,
            priority: true,
            publishedAt: true,
            targetAudience: true,
          },
        })
      : [];

    const achievements = club
      ? await this.prisma.achievement.findMany({
          where: {
            schoolId: teacher.schoolId,
            category: 'CLUB',
            issuingOrganization: club.name,
            NOT: { title: { startsWith: '[CERTIFICATE] ' } },
          },
          orderBy: { achievementDate: 'desc' },
          include: {
            student: {
              select: {
                id: true,
                studentClass: true,
                section: true,
                user: { select: { fullName: true } },
              },
            },
          },
        })
      : [];

    const certificates = club
      ? await this.prisma.achievement.findMany({
          where: {
            schoolId: teacher.schoolId,
            category: 'CLUB',
            issuingOrganization: club.name,
            title: { startsWith: '[CERTIFICATE] ' },
          },
          orderBy: { achievementDate: 'desc' },
          include: {
            student: {
              select: {
                id: true,
                studentClass: true,
                section: true,
                user: { select: { fullName: true } },
              },
            },
          },
        })
      : [];

    return { club, projects: clubProjects, announcements, achievements, certificates };
  }

  async createActivity(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    clubId: string,
    dto: CreateTeacherClubActivityDto,
  ) {
    const club = await this.scope.assertClubCoordinator(teacher, clubId);
    const activity = await this.prisma.clubActivity.create({
      data: {
        schoolId: teacher.schoolId,
        clubId: club.id,
        createdById: actor.id,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        activityDate: new Date(dto.activityDate),
        startTime: dto.startTime?.trim() || null,
        endTime: dto.endTime?.trim() || null,
        location: dto.location?.trim() || null,
        targetParticipants: dto.targetParticipants?.trim() || null,
        attachmentFileIds: dto.attachmentFileIds ?? [],
        status: dto.status ?? ClubActivityStatus.SCHEDULED,
      },
    });

    // Notify approved club members
    const members = await this.prisma.clubMembership.findMany({
      where: { clubId: club.id, status: ClubMembershipStatus.APPROVED },
      select: { student: { select: { userId: true } } },
    });
    await this.notifications.createMany(
      members.map((m) => ({
        schoolId: teacher.schoolId,
        recipientId: m.student.userId,
        type: 'CLUB_ACTIVITY_SCHEDULED',
        title: `New ${club.name} Activity`,
        message: `"${activity.title}" is scheduled for ${activity.activityDate.toISOString().slice(0, 10)}${activity.location ? ' at ' + activity.location : ''}.`,
        entityType: 'ClubActivity',
        entityId: activity.id,
      })),
    );

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CLUB_ACTIVITY_CREATED',
      entityType: 'ClubActivity',
      entityId: activity.id,
      summary: `Created club activity "${activity.title}" for "${club.name}"`,
    });

    return activity;
  }

  async deleteActivity(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    clubId: string,
    activityId: string,
  ) {
    const club = await this.scope.assertClubCoordinator(teacher, clubId);
    const activity = await this.prisma.clubActivity.findFirst({
      where: { id: activityId, clubId: club.id, schoolId: teacher.schoolId },
    });
    if (!activity) throw new NotFoundException('Club activity not found');

    await this.prisma.$transaction(async (tx) => {
      await tx.clubAttendance.deleteMany({
        where: { activityId: activity.id, schoolId: teacher.schoolId },
      });
      await tx.clubActivity.delete({
        where: { id: activity.id },
      });
    });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CLUB_ACTIVITY_DELETED',
      entityType: 'ClubActivity',
      entityId: activity.id,
      summary: `Deleted club activity "${activity.title}" from "${club.name}"`,
    });

    return { deleted: true, id: activity.id };
  }

  async recordAttendance(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    clubId: string,
    activityId: string,
    dto: RecordClubAttendanceDto,
  ) {
    const club = await this.scope.assertClubCoordinator(teacher, clubId);
    const activity = await this.prisma.clubActivity.findFirst({
      where: { id: activityId, clubId: club.id, schoolId: teacher.schoolId },
    });
    if (!activity) throw new NotFoundException('Club activity not found');

    const saved = await this.prisma.$transaction(async (tx) => {
      const results = [];
      for (const rec of dto.records) {
        // Verify student is actually a member of this club
        const membership = await tx.clubMembership.findFirst({
          where: {
            clubId: club.id,
            studentId: rec.studentId,
            status: ClubMembershipStatus.APPROVED,
          },
          select: { id: true },
        });
        if (!membership) continue;

        const row = await tx.clubAttendance.upsert({
          where: { activityId_studentId: { activityId, studentId: rec.studentId } },
          update: { status: rec.status, recordedById: actor.id, markedAt: new Date() },
          create: {
            schoolId: teacher.schoolId,
            activityId,
            studentId: rec.studentId,
            status: rec.status,
            recordedById: actor.id,
          },
        });
        results.push(row);
      }
      return results;
    });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CLUB_ATTENDANCE_RECORDED',
      entityType: 'ClubActivity',
      entityId: activityId,
      summary: `Recorded attendance for ${saved.length} members in "${activity.title}"`,
    });

    return { recordedCount: saved.length, records: saved };
  }

  async updateMemberPerformance(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    clubId: string,
    studentId: string,
    remarks: string,
  ) {
    const club = await this.scope.assertClubCoordinator(teacher, clubId);
    const membership = await this.prisma.clubMembership.findFirst({
      where: {
        clubId: club.id,
        studentId,
        schoolId: teacher.schoolId,
        status: ClubMembershipStatus.APPROVED,
      },
    });
    if (!membership) throw new NotFoundException('Approved club member not found');

    const updated = await this.prisma.clubMembership.update({
      where: { id: membership.id },
      data: {
        remarks: remarks.trim() || null,
        reviewedById: actor.id,
        reviewedAt: new Date(),
      },
    });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CLUB_MEMBER_PERFORMANCE_UPDATED',
      entityType: 'ClubMembership',
      entityId: membership.id,
      summary: `Updated performance status for member in "${club.name}"`,
    });

    return updated;
  }

  async recordAchievement(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    clubId: string,
    dto: {
      studentId: string;
      title: string;
      position?: string;
      description?: string;
      achievementDate?: string;
    },
  ) {
    const club = await this.scope.assertClubCoordinator(teacher, clubId);
    const membership = await this.prisma.clubMembership.findFirst({
      where: {
        clubId: club.id,
        studentId: dto.studentId,
        schoolId: teacher.schoolId,
        status: ClubMembershipStatus.APPROVED,
      },
      include: { student: { select: { userId: true, user: { select: { fullName: true } } } } },
    });
    if (!membership) throw new NotFoundException('Approved club member not found');

    const titleBase = dto.title.trim();
    const pos = dto.position?.trim();
    const fullTitle = pos ? `${titleBase} (${pos})` : titleBase;

    const achievement = await this.prisma.achievement.create({
      data: {
        schoolId: teacher.schoolId,
        studentId: dto.studentId,
        title: fullTitle,
        category: 'CLUB',
        achievementDate: dto.achievementDate ? new Date(dto.achievementDate) : new Date(),
        description: dto.description?.trim() || null,
        issuingOrganization: club.name,
        submittedById: actor.id,
        verificationLevel: 'SCHOOL_LEVEL',
        status: 'VERIFIED',
        verifiedAt: new Date(),
      },
      include: {
        student: {
          select: {
            id: true,
            studentClass: true,
            section: true,
            user: { select: { fullName: true } },
          },
        },
      },
    });

    await this.notifications.create({
      schoolId: teacher.schoolId,
      recipientId: membership.student.userId,
      type: 'CLUB_ACHIEVEMENT_AWARDED',
      title: `Club Achievement: ${club.name}`,
      message: `Congratulations! You received "${fullTitle}" in ${club.name}.`,
      entityType: 'Achievement',
      entityId: achievement.id,
    });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CLUB_ACHIEVEMENT_RECORDED',
      entityType: 'Achievement',
      entityId: achievement.id,
      summary: `Recorded club achievement "${fullTitle}" for ${membership.student.user.fullName || 'student'} in "${club.name}"`,
    });

    return achievement;
  }

  async issueCertificate(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    clubId: string,
    dto: {
      studentId: string;
      title: string;
      activityId?: string;
      description?: string;
      achievementDate?: string;
      evidenceFileId?: string;
    },
  ) {
    const club = await this.scope.assertClubCoordinator(teacher, clubId);
    const membership = await this.prisma.clubMembership.findFirst({
      where: {
        clubId: club.id,
        studentId: dto.studentId,
        schoolId: teacher.schoolId,
        status: ClubMembershipStatus.APPROVED,
      },
      include: { student: { select: { userId: true, user: { select: { fullName: true } } } } },
    });
    if (!membership) throw new NotFoundException('Approved club member not found');

    const title = `[CERTIFICATE] ${dto.title.trim()}`;
    const certificate = await this.prisma.achievement.create({
      data: {
        schoolId: teacher.schoolId,
        studentId: dto.studentId,
        title,
        category: 'CLUB',
        relatedEventId: dto.activityId || null,
        evidenceFileId: dto.evidenceFileId || null,
        achievementDate: dto.achievementDate ? new Date(dto.achievementDate) : new Date(),
        description: dto.description?.trim() || null,
        issuingOrganization: club.name,
        submittedById: actor.id,
        verificationLevel: 'SCHOOL_LEVEL',
        status: 'VERIFIED',
        verifiedAt: new Date(),
      },
      include: {
        student: {
          select: {
            id: true,
            studentClass: true,
            section: true,
            user: { select: { fullName: true } },
          },
        },
      },
    });

    await this.notifications.create({
      schoolId: teacher.schoolId,
      recipientId: membership.student.userId,
      type: 'CLUB_CERTIFICATE_ISSUED',
      title: `Certificate Awarded: ${club.name}`,
      message: `You have been awarded a certificate: "${dto.title.trim()}" in ${club.name}.`,
      entityType: 'Achievement',
      entityId: certificate.id,
    });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CLUB_CERTIFICATE_ISSUED',
      entityType: 'Achievement',
      entityId: certificate.id,
      summary: `Issued club certificate "${dto.title.trim()}" to ${membership.student.user.fullName || 'student'} in "${club.name}"`,
    });

    return certificate;
  }

  async reviewMembership(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    clubId: string,
    membershipId: string,
    status: 'APPROVED' | 'REJECTED',
    remarks?: string,
  ) {
    const club = await this.scope.assertClubCoordinator(teacher, clubId);
    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.clubMembership.findFirst({
        where: { id: membershipId, clubId: club.id, schoolId: teacher.schoolId },
        include: { student: { select: { userId: true } } },
      });
      if (!existing) throw new NotFoundException('Membership request not found for this club');

      if (status === 'APPROVED') {
        if (club.status !== ClubStatus.ACTIVE) {
          throw new BadRequestException('Cannot approve membership for an inactive club');
        }
        if (club.maxMembers) {
          const count = await tx.clubMembership.count({
            where: { clubId: club.id, status: ClubMembershipStatus.APPROVED },
          });
          if (count >= club.maxMembers && existing.status !== ClubMembershipStatus.APPROVED) {
            throw new BadRequestException('Club has reached maximum member capacity');
          }
        }
      }

      const updated = await tx.clubMembership.update({
        where: { id: membershipId },
        data: {
          status: status,
          remarks: remarks?.trim() || null,
          reviewedById: actor.id,
          reviewedAt: new Date(),
        },
      });
      return { existing, updated };
    });

    await this.notifications.create({
      schoolId: teacher.schoolId,
      recipientId: result.existing.student.userId,
      type: `CLUB_MEMBERSHIP_${status}`,
      title: `Club Membership ${status}: ${club.name}`,
      message: remarks?.trim()
        ? `Coordinator remarks: ${remarks.trim()}`
        : `Your membership request for "${club.name}" has been ${status.toLowerCase()}.`,
      entityType: 'ClubMembership',
      entityId: membershipId,
    });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `TEACHER_CLUB_MEMBERSHIP_${status}`,
      entityType: 'ClubMembership',
      entityId: membershipId,
      summary: `Coordinator set membership status to ${status} for "${club.name}"`,
    });

    return result.updated;
  }
}
