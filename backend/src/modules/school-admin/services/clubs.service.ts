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

  async list(schoolId: string, params: { status?: ClubStatus; search?: string }) {
    const where: Prisma.SchoolClubWhereInput = {
      schoolId,
      ...(params.status ? { status: params.status } : {}),
      ...(params.search
        ? {
            OR: [
              { name: { contains: params.search, mode: 'insensitive' } },
              { category: { contains: params.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [clubs, pendingMembershipsCount] = await Promise.all([
      this.prisma.schoolClub.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          coordinator: { include: { user: { select: { id: true, fullName: true, email: true } } } },
          _count: {
            select: {
              memberships: { where: { status: ClubMembershipStatus.APPROVED } },
              activities: true,
            },
          },
        },
      }),
      this.prisma.clubMembership.count({
        where: { schoolId, status: ClubMembershipStatus.PENDING },
      }),
    ]);

    return { clubs, pendingMembershipsCount };
  }

  async getById(schoolId: string, clubId: string) {
    const club = await this.prisma.schoolClub.findFirst({
      where: { id: clubId, schoolId },
      include: {
        coordinator: { include: { user: { select: { id: true, fullName: true, email: true } } } },
        memberships: {
          orderBy: { createdAt: 'desc' },
          include: {
            student: {
              include: { user: { select: { id: true, fullName: true, email: true } } },
            },
          },
        },
        activities: {
          orderBy: { activityDate: 'desc' },
          include: { _count: { select: { attendances: true } } },
        },
      },
    });
    if (!club) throw new NotFoundException('Club not found in your school');
    return club;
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
      maxMembers?: number;
      meetingSchedule?: string;
      meetingLocation?: string;
      membershipType?: ClubMembershipType;
      logoFileId?: string;
    },
  ) {
    if (input.coordinatorId) {
      const teacher = await this.prisma.teacherProfile.findFirst({
        where: { id: input.coordinatorId, schoolId: school.id },
      });
      if (!teacher) throw new BadRequestException('Coordinator teacher not found in your school');
    }

    const club = await this.prisma.schoolClub.create({
      data: {
        schoolId: school.id,
        name: input.name.trim(),
        category: input.category.trim(),
        description: input.description?.trim() || null,
        coordinatorId: input.coordinatorId || null,
        eligibleClasses: input.eligibleClasses ?? [],
        maxMembers: input.maxMembers ?? null,
        meetingSchedule: input.meetingSchedule?.trim() || null,
        meetingLocation: input.meetingLocation?.trim() || null,
        membershipType: input.membershipType ?? ClubMembershipType.APPROVAL_REQUIRED,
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
      maxMembers: number | null;
      meetingSchedule: string;
      meetingLocation: string;
      membershipType: ClubMembershipType;
      status: ClubStatus;
    }>,
  ) {
    const existing = await this.prisma.schoolClub.findFirst({
      where: { id: clubId, schoolId: school.id },
    });
    if (!existing) throw new NotFoundException('Club not found in your school');

    if (input.coordinatorId) {
      const teacher = await this.prisma.teacherProfile.findFirst({
        where: { id: input.coordinatorId, schoolId: school.id },
      });
      if (!teacher) throw new BadRequestException('Coordinator teacher not found in your school');
    }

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
        ...(input.maxMembers !== undefined ? { maxMembers: input.maxMembers } : {}),
        ...(input.meetingSchedule !== undefined
          ? { meetingSchedule: input.meetingSchedule.trim() || null }
          : {}),
        ...(input.meetingLocation !== undefined
          ? { meetingLocation: input.meetingLocation.trim() || null }
          : {}),
        ...(input.membershipType !== undefined ? { membershipType: input.membershipType } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });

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
          include: { user: { select: { id: true, fullName: true, email: true } } },
        },
      },
    });
    return { memberships };
  }

  async addMembership(school: School, actor: AuthenticatedUser, clubId: string, studentId: string) {
    const [club, student] = await Promise.all([
      this.prisma.schoolClub.findFirst({
        where: { id: clubId, schoolId: school.id },
        include: {
          _count: { select: { memberships: { where: { status: ClubMembershipStatus.APPROVED } } } },
        },
      }),
      this.prisma.studentProfile.findFirst({
        where: { id: studentId, schoolId: school.id },
      }),
    ]);
    if (!club) throw new NotFoundException('Club not found in your school');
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

    const membership = await this.prisma.clubMembership.upsert({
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

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CLUB_MEMBERSHIP_ADDED',
      entityType: 'ClubMembership',
      entityId: membership.id,
      summary: `Added student membership to club "${club.name}" (${initialStatus})`,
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
    const existing = await this.prisma.clubMembership.findFirst({
      where: { id: membershipId, schoolId: school.id },
      include: {
        club: { select: { id: true, name: true, maxMembers: true } },
        student: { select: { userId: true } },
      },
    });
    if (!existing) throw new NotFoundException('Club membership not found');

    if (status === ClubMembershipStatus.APPROVED && existing.club.maxMembers) {
      const approvedCount = await this.prisma.clubMembership.count({
        where: { clubId: existing.clubId, status: ClubMembershipStatus.APPROVED },
      });
      if (approvedCount >= existing.club.maxMembers) {
        throw new BadRequestException('Club has reached maximum member capacity');
      }
    }

    const updated = await this.prisma.clubMembership.update({
      where: { id: membershipId },
      data: {
        status,
        remarks: remarks?.trim() || null,
        reviewedById: actor.id,
        reviewedAt: new Date(),
      },
    });

    await this.notifications.create({
      schoolId: school.id,
      recipientId: existing.student.userId,
      type: `CLUB_MEMBERSHIP_${status}`,
      title: `Club Membership ${status}`,
      message: `Your membership for ${existing.club.name} is now ${status}.`,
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
      summary: `Set membership status to ${status} for club "${existing.club.name}"`,
    });

    return updated;
  }

  async createActivity(
    school: School,
    actor: AuthenticatedUser,
    clubId: string,
    input: {
      title: string;
      description?: string;
      activityDate: string;
      location?: string;
      status?: ClubActivityStatus;
    },
  ) {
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
        location: input.location?.trim() || null,
        status: input.status ?? ClubActivityStatus.SCHEDULED,
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CLUB_ACTIVITY_CREATED',
      entityType: 'ClubActivity',
      entityId: activity.id,
      summary: `Scheduled activity "${activity.title}" for club "${club.name}"`,
    });

    return activity;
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
