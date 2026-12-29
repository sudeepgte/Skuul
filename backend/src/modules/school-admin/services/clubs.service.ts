import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AttendanceStatus,
  ClubActivityStatus,
  ClubMembershipStatus,
  ClubMembershipType,
  ClubStatus,
  Prisma,
  School,
} from '@prisma/client';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';

@Injectable()
export class ClubsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private async assertValidCoordinator(schoolId: string, coordinatorId: string) {
    const teacher = await this.prisma.teacherProfile.findFirst({
      where: {
        id: coordinatorId,
        schoolId,
        status: 'APPROVED',
        isActiveInSchool: true,
      },
      include: { user: { select: { id: true, fullName: true, email: true } } },
    });
    if (!teacher) {
      throw new BadRequestException(
        'Coordinator must be an approved, active teacher belonging to your school',
      );
    }
    return teacher;
  }

  private assertValidSessionTimes(startTime?: string | null, endTime?: string | null) {
    if (startTime && endTime && startTime.trim() && endTime.trim()) {
      if (endTime.trim() <= startTime.trim()) {
        throw new BadRequestException('Session end time must be after start time');
      }
    }
  }

  async getAcademicOptions(schoolId: string) {
    const students = await this.prisma.studentProfile.findMany({
      where: { schoolId, status: 'APPROVED' },
      select: { studentClass: true, section: true },
    });
    const classMap = new Map<string, Set<string>>();
    for (const s of students) {
      const cls = s.studentClass?.trim();
      if (!cls) continue;
      if (!classMap.has(cls)) classMap.set(cls, new Set());
      const sec = s.section?.trim();
      if (sec) classMap.get(cls)!.add(sec);
    }
    const classes = Array.from(classMap.keys()).sort();
    const sectionsByClass: Record<string, string[]> = {};
    for (const cls of classes) {
      sectionsByClass[cls] = Array.from(classMap.get(cls)!).sort();
    }
    return { classes, sectionsByClass };
  }

  async list(
    schoolId: string,
    params: {
      status?: ClubStatus;
      search?: string;
      category?: string;
      coordinatorId?: string;
      membershipType?: string;
    },
  ) {
    const where: Prisma.SchoolClubWhereInput = {
      schoolId,
      ...(params.status ? { status: params.status } : {}),
      ...(params.category ? { category: { equals: params.category, mode: 'insensitive' } } : {}),
      ...(params.coordinatorId ? { coordinatorId: params.coordinatorId } : {}),
      ...(params.membershipType
        ? { membershipType: params.membershipType as ClubMembershipType }
        : {}),
      ...(params.search
        ? {
            OR: [
              { name: { contains: params.search, mode: 'insensitive' } },
              { category: { contains: params.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const now = new Date();
    const [clubs, allClubs, pendingMembershipsCount, totalApprovedMembers, upcomingSessionsCount] =
      await Promise.all([
        this.prisma.schoolClub.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          include: {
            coordinator: {
              include: { user: { select: { id: true, fullName: true, email: true } } },
            },
            activities: {
              where: { status: ClubActivityStatus.SCHEDULED, activityDate: { gte: now } },
              orderBy: { activityDate: 'asc' },
              take: 1,
              select: {
                id: true,
                title: true,
                activityDate: true,
                startTime: true,
                location: true,
              },
            },
            _count: {
              select: {
                memberships: { where: { status: ClubMembershipStatus.APPROVED } },
                activities: true,
              },
            },
          },
        }),
        this.prisma.schoolClub.findMany({ where: { schoolId }, select: { status: true } }),
        this.prisma.clubMembership.count({
          where: { schoolId, status: ClubMembershipStatus.PENDING },
        }),
        this.prisma.clubMembership.count({
          where: { schoolId, status: ClubMembershipStatus.APPROVED },
        }),
        this.prisma.clubActivity.count({
          where: { schoolId, status: ClubActivityStatus.SCHEDULED, activityDate: { gte: now } },
        }),
      ]);

    const summary = {
      totalClubs: allClubs.length,
      activeClubs: allClubs.filter((c) => c.status === ClubStatus.ACTIVE).length,
      inactiveClubs: allClubs.filter((c) => c.status !== ClubStatus.ACTIVE).length,
      totalMembers: totalApprovedMembers,
      pendingRequests: pendingMembershipsCount,
      upcomingSessions: upcomingSessionsCount,
    };

    return {
      clubs: clubs.map((c) => ({
        ...c,
        nextSession: c.activities[0] ?? null,
      })),
      pendingMembershipsCount,
      summary,
    };
  }

  async getById(schoolId: string, clubId: string) {
    const club = await this.prisma.schoolClub.findFirst({
      where: { id: clubId, schoolId },
      include: {
        coordinator: {
          include: { user: { select: { id: true, fullName: true, email: true } } },
        },
        memberships: {
          orderBy: { createdAt: 'desc' },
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
        },
        activities: {
          orderBy: { activityDate: 'desc' },
          include: {
            attendances: {
              select: { id: true, studentId: true, status: true, markedAt: true },
            },
            _count: { select: { attendances: true } },
          },
        },
      },
    });
    if (!club) throw new NotFoundException('Club not found in your school');
    const achievements = await this.prisma.achievement.findMany({
      where: {
        schoolId,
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
    });
    const certificates = await this.prisma.achievement.findMany({
      where: {
        schoolId,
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
    });
    return { ...club, achievements, certificates };
  }

  async create(
    school: School,
    actor: AuthenticatedUser,
    input: {
      name: string;
      category: string;
      description?: string;
      coordinatorId?: string;
      eligibleClasses?: string[];
      eligibleSections?: string[];
      maxMembers?: number;
      meetingSchedule?: string;
      meetingLocation?: string;
      meetingMode?: string;
      meetingDetails?: string;
      membershipType?: ClubMembershipType;
      status?: ClubStatus;
      logoFileId?: string;
    },
  ) {
    if (input.coordinatorId) {
      await this.assertValidCoordinator(school.id, input.coordinatorId);
    }

    const club = await this.prisma.schoolClub.create({
      data: {
        schoolId: school.id,
        name: input.name.trim(),
        category: input.category.trim(),
        description: input.description?.trim() || null,
        coordinatorId: input.coordinatorId || null,
        eligibleClasses: input.eligibleClasses ?? [],
        eligibleSections: input.eligibleSections ?? [],
        maxMembers: input.maxMembers ?? null,
        meetingSchedule: input.meetingSchedule?.trim() || null,
        meetingLocation: input.meetingLocation?.trim() || null,
        meetingMode: input.meetingMode?.trim() || 'IN_PERSON',
        meetingDetails: input.meetingDetails?.trim() || null,
        membershipType: input.membershipType ?? ClubMembershipType.APPROVAL_REQUIRED,
        status: input.status ?? ClubStatus.ACTIVE,
        logoFileId: input.logoFileId ?? null,
      },
      include: {
        coordinator: { include: { user: { select: { id: true, fullName: true, email: true } } } },
      },
    });

    if (club.coordinator) {
      await this.notifications.create({
        schoolId: school.id,
        recipientId: club.coordinator.user.id,
        type: 'CLUB_COORDINATOR_ASSIGNED',
        title: `Assigned as coordinator: ${club.name}`,
        message: `You have been assigned as coordinator for ${club.name} at ${school.name}.`,
        entityType: 'SchoolClub',
        entityId: club.id,
      });
    }

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CLUB_CREATED',
      entityType: 'SchoolClub',
      entityId: club.id,
      summary: `Created club "${club.name}" (${club.category})`,
    });

    return club;
  }

  async update(
    school: School,
    actor: AuthenticatedUser,
    clubId: string,
    input: Partial<{
      name: string;
      category: string;
      description: string;
      coordinatorId: string | null;
      eligibleClasses: string[];
      eligibleSections: string[];
      maxMembers: number | null;
      meetingSchedule: string;
      meetingLocation: string;
      meetingMode: string;
      meetingDetails: string;
      membershipType: ClubMembershipType;
      status: ClubStatus;
      logoFileId: string | null;
    }>,
  ) {
    const existing = await this.prisma.schoolClub.findFirst({
      where: { id: clubId, schoolId: school.id },
    });
    if (!existing) throw new NotFoundException('Club not found in your school');

    const newCoordinator = input.coordinatorId
      ? await this.assertValidCoordinator(school.id, input.coordinatorId)
      : null;

    const updated = await this.prisma.schoolClub.update({
      where: { id: clubId },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.category !== undefined ? { category: input.category.trim() } : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim() || null }
          : {}),
        ...(input.coordinatorId !== undefined ? { coordinatorId: input.coordinatorId } : {}),
        ...(input.eligibleClasses !== undefined ? { eligibleClasses: input.eligibleClasses } : {}),
        ...(input.eligibleSections !== undefined
          ? { eligibleSections: input.eligibleSections }
          : {}),
        ...(input.maxMembers !== undefined ? { maxMembers: input.maxMembers } : {}),
        ...(input.meetingSchedule !== undefined
          ? { meetingSchedule: input.meetingSchedule.trim() || null }
          : {}),
        ...(input.meetingLocation !== undefined
          ? { meetingLocation: input.meetingLocation.trim() || null }
          : {}),
        ...(input.meetingMode !== undefined
          ? { meetingMode: input.meetingMode.trim() || 'IN_PERSON' }
          : {}),
        ...(input.meetingDetails !== undefined
          ? { meetingDetails: input.meetingDetails.trim() || null }
          : {}),
        ...(input.membershipType !== undefined ? { membershipType: input.membershipType } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.logoFileId !== undefined ? { logoFileId: input.logoFileId } : {}),
      },
    });

    // Notify both old and new coordinator when reassignment occurs
    if (input.coordinatorId !== undefined && input.coordinatorId !== existing.coordinatorId) {
      if (existing.coordinatorId) {
        const oldCoord = await this.prisma.teacherProfile.findUnique({
          where: { id: existing.coordinatorId },
          select: { userId: true },
        });
        if (oldCoord) {
          await this.notifications.create({
            schoolId: school.id,
            recipientId: oldCoord.userId,
            type: 'CLUB_COORDINATOR_REMOVED',
            title: `Coordinator changed: ${updated.name}`,
            message: `You are no longer assigned as coordinator for ${updated.name}.`,
            entityType: 'SchoolClub',
            entityId: clubId,
          });
        }
      }
      if (newCoordinator) {
        await this.notifications.create({
          schoolId: school.id,
          recipientId: newCoordinator.user.id,
          type: 'CLUB_COORDINATOR_ASSIGNED',
          title: `Assigned as coordinator: ${updated.name}`,
          message: `You have been assigned as coordinator for ${updated.name} at ${school.name}.`,
          entityType: 'SchoolClub',
          entityId: clubId,
        });
      }
    }

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CLUB_UPDATED',
      entityType: 'SchoolClub',
      entityId: clubId,
      summary: `Updated club "${updated.name}" (status: ${updated.status})`,
    });

    return updated;
  }

  async deleteClub(school: School, actor: AuthenticatedUser, clubId: string) {
    const club = await this.prisma.schoolClub.findFirst({
      where: { id: clubId, schoolId: school.id },
      include: { activities: { select: { id: true } } },
    });
    if (!club) throw new NotFoundException('Club not found in your school');

    const activityIds = club.activities.map((a) => a.id);
    if (activityIds.length > 0) {
      await this.prisma.clubAttendance.deleteMany({
        where: { activityId: { in: activityIds } },
      });
    }

    await this.prisma.schoolClub.delete({ where: { id: clubId } });
    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CLUB_DELETED',
      entityType: 'SchoolClub',
      entityId: clubId,
      summary: `Deleted club "${club.name}"`,
    });
    return { deleted: true };
  }

  async listMemberships(
    schoolId: string,
    params: { clubId?: string; status?: ClubMembershipStatus },
  ) {
    const memberships = await this.prisma.clubMembership.findMany({
      where: {
        schoolId,
        ...(params.clubId ? { clubId: params.clubId } : {}),
        ...(params.status ? { status: params.status } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        club: { select: { id: true, name: true, category: true, maxMembers: true } },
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
    return { memberships };
  }

  async addMembership(school: School, actor: AuthenticatedUser, clubId: string, studentId: string) {
    const membership = await this.prisma.$transaction(async (tx) => {
      const [club, student] = await Promise.all([
        tx.schoolClub.findFirst({
          where: { id: clubId, schoolId: school.id },
          include: {
            _count: {
              select: { memberships: { where: { status: ClubMembershipStatus.APPROVED } } },
            },
          },
        }),
        tx.studentProfile.findFirst({ where: { id: studentId, schoolId: school.id } }),
      ]);
      if (!club) throw new NotFoundException('Club not found in your school');
      if (club.status !== ClubStatus.ACTIVE) {
        throw new BadRequestException('Inactive clubs cannot accept new members');
      }
      if (!student) throw new NotFoundException('Student not found in your school');

      const initialStatus =
        club.membershipType === ClubMembershipType.OPEN
          ? ClubMembershipStatus.APPROVED
          : ClubMembershipStatus.PENDING;

      if (
        initialStatus === ClubMembershipStatus.APPROVED &&
        club.maxMembers &&
        club._count.memberships >= club.maxMembers
      ) {
        throw new BadRequestException('Club has reached maximum member capacity');
      }

      return tx.clubMembership.upsert({
        where: { clubId_studentId: { clubId, studentId } },
        update: { status: initialStatus, reviewedById: actor.id, reviewedAt: new Date() },
        create: {
          schoolId: school.id,
          clubId,
          studentId,
          status: initialStatus,
          reviewedById: actor.id,
          reviewedAt: new Date(),
        },
      });
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CLUB_MEMBERSHIP_ADDED',
      entityType: 'ClubMembership',
      entityId: membership.id,
      summary: `Added student membership to club (${membership.status})`,
    });

    return membership;
  }

  async updateMembershipStatus(
    school: School,
    actor: AuthenticatedUser,
    membershipId: string,
    status: ClubMembershipStatus,
    remarks?: string,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.clubMembership.findFirst({
        where: { id: membershipId, schoolId: school.id },
        include: {
          club: { select: { id: true, name: true, maxMembers: true, status: true } },
          student: { select: { userId: true } },
        },
      });
      if (!existing) throw new NotFoundException('Club membership not found');

      if (status === ClubMembershipStatus.APPROVED) {
        if (existing.club.status !== ClubStatus.ACTIVE) {
          throw new BadRequestException('Cannot approve membership for an inactive club');
        }
        if (existing.club.maxMembers) {
          const approvedCount = await tx.clubMembership.count({
            where: { clubId: existing.clubId, status: ClubMembershipStatus.APPROVED },
          });
          if (
            approvedCount >= existing.club.maxMembers &&
            existing.status !== ClubMembershipStatus.APPROVED
          ) {
            throw new BadRequestException('Club has reached maximum member capacity');
          }
        }
      }

      const updated = await tx.clubMembership.update({
        where: { id: membershipId },
        data: {
          status,
          remarks: remarks?.trim() || null,
          reviewedById: actor.id,
          reviewedAt: new Date(),
        },
      });
      return { existing, updated };
    });

    await this.notifications.create({
      schoolId: school.id,
      recipientId: result.existing.student.userId,
      type: `CLUB_MEMBERSHIP_${status}`,
      title: `Club Membership ${status}`,
      message: `Your membership for ${result.existing.club.name} is now ${status}.`,
      entityType: 'ClubMembership',
      entityId: membershipId,
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `CLUB_MEMBERSHIP_${status}`,
      entityType: 'ClubMembership',
      entityId: membershipId,
      summary: `Set membership status to ${status} for club "${result.existing.club.name}"`,
    });

    return result.updated;
  }

  async createActivity(
    school: School,
    actor: AuthenticatedUser,
    clubId: string,
    input: {
      title: string;
      description?: string;
      activityDate: string;
      startTime?: string;
      endTime?: string;
      location?: string;
      meetingMode?: string;
      activityKind?: string;
      capacity?: number;
      status?: ClubActivityStatus;
    },
  ) {
    this.assertValidSessionTimes(input.startTime, input.endTime);

    const club = await this.prisma.schoolClub.findFirst({
      where: { id: clubId, schoolId: school.id },
    });
    if (!club) throw new NotFoundException('Club not found in your school');

    const activity = await this.prisma.clubActivity.create({
      data: {
        schoolId: school.id,
        clubId,
        createdById: actor.id,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        activityDate: new Date(input.activityDate),
        startTime: input.startTime?.trim() || null,
        endTime: input.endTime?.trim() || null,
        location: input.location?.trim() || null,
        meetingMode: input.meetingMode?.trim() || 'IN_PERSON',
        activityKind: input.activityKind?.trim() || 'SESSION',
        capacity: input.capacity ?? null,
        status: input.status ?? ClubActivityStatus.SCHEDULED,
      },
    });

    const members = await this.prisma.clubMembership.findMany({
      where: { clubId, status: ClubMembershipStatus.APPROVED },
      select: { student: { select: { userId: true } } },
    });
    if (members.length > 0) {
      await this.notifications.createMany(
        members.map((m) => ({
          schoolId: school.id,
          recipientId: m.student.userId,
          type: 'CLUB_ACTIVITY_SCHEDULED',
          title: `New ${club.name} ${activity.activityKind === 'SESSION' ? 'Session' : 'Activity'}`,
          message: `"${activity.title}" is scheduled for ${activity.activityDate.toISOString().slice(0, 10)}.`,
          entityType: 'ClubActivity',
          entityId: activity.id,
        })),
      );
    }

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CLUB_ACTIVITY_CREATED',
      entityType: 'ClubActivity',
      entityId: activity.id,
      summary: `Scheduled ${activity.activityKind.toLowerCase()} "${activity.title}" for club "${club.name}"`,
    });

    return activity;
  }

  async updateActivity(
    school: School,
    actor: AuthenticatedUser,
    activityId: string,
    input: Partial<{
      title: string;
      description: string;
      activityDate: string;
      startTime: string;
      endTime: string;
      location: string;
      meetingMode: string;
      capacity: number | null;
      status: ClubActivityStatus;
    }>,
  ) {
    const existing = await this.prisma.clubActivity.findFirst({
      where: { id: activityId, schoolId: school.id },
    });
    if (!existing) throw new NotFoundException('Club session/activity not found');

    this.assertValidSessionTimes(
      input.startTime !== undefined ? input.startTime : existing.startTime,
      input.endTime !== undefined ? input.endTime : existing.endTime,
    );

    const updated = await this.prisma.clubActivity.update({
      where: { id: activityId },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim() || null }
          : {}),
        ...(input.activityDate !== undefined ? { activityDate: new Date(input.activityDate) } : {}),
        ...(input.startTime !== undefined ? { startTime: input.startTime.trim() || null } : {}),
        ...(input.endTime !== undefined ? { endTime: input.endTime.trim() || null } : {}),
        ...(input.location !== undefined ? { location: input.location.trim() || null } : {}),
        ...(input.meetingMode !== undefined
          ? { meetingMode: input.meetingMode.trim() || 'IN_PERSON' }
          : {}),
        ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CLUB_ACTIVITY_UPDATED',
      entityType: 'ClubActivity',
      entityId: activityId,
      summary: `Updated session/activity "${updated.title}" (status: ${updated.status})`,
    });

    return updated;
  }

  async recordAttendance(
    school: School,
    activityId: string,
    entries: { studentId: string; status: AttendanceStatus }[],
  ) {
    const activity = await this.prisma.clubActivity.findFirst({
      where: { id: activityId, schoolId: school.id },
    });
    if (!activity) throw new NotFoundException('Club activity not found');

    await this.prisma.$transaction(async (tx) => {
      for (const entry of entries) {
        await tx.clubAttendance.upsert({
          where: { activityId_studentId: { activityId, studentId: entry.studentId } },
          update: { status: entry.status, markedAt: new Date() },
          create: {
            schoolId: school.id,
            activityId,
            studentId: entry.studentId,
            status: entry.status,
          },
        });
      }
    });

    return { recordedCount: entries.length };
  }

  async getReports(schoolId: string) {
    const clubs = await this.prisma.schoolClub.findMany({
      where: { schoolId },
      include: {
        coordinator: { include: { user: { select: { fullName: true, email: true } } } },
        _count: {
          select: {
            memberships: { where: { status: ClubMembershipStatus.APPROVED } },
            activities: true,
          },
        },
      },
    });

    return {
      clubs: clubs.map((c) => ({
        id: c.id,
        name: c.name,
        category: c.category,
        status: c.status,
        coordinator: c.coordinator?.user.fullName || c.coordinator?.user.email || 'Unassigned',
        approvedMembers: c._count.memberships,
        maxMembers: c.maxMembers,
        activitiesCount: c._count.activities,
      })),
    };
  }
}
