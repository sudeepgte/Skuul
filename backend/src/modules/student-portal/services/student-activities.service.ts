import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ClubMembershipStatus,
  ClubMembershipType,
  ClubStatus,
  CompetitionParticipationStatus,
  CompetitionStatus,
  EventRegistrationStatus,
  EventStatus,
  EventVisibility,
  ParticipantType,
} from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { StudentContext } from '../student-context.decorators';

@Injectable()
export class StudentActivitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---- Module 6: Communities (School Clubs) ----

  private isStudentClubEligible(
    student: StudentContext,
    club: { eligibleClasses: string[]; eligibleSections: string[] },
  ): boolean {
    const classOk =
      club.eligibleClasses.length === 0 ||
      Boolean(
        student.studentClass &&
        club.eligibleClasses.some(
          (cls) => cls.trim().toLowerCase() === student.studentClass!.trim().toLowerCase(),
        ),
      );
    const sectionOk =
      club.eligibleSections.length === 0 ||
      Boolean(
        student.section &&
        club.eligibleSections.some(
          (sec) => sec.trim().toLowerCase() === student.section!.trim().toLowerCase(),
        ),
      );
    return classOk && sectionOk;
  }

  async listCommunities(student: StudentContext) {
    const clubs = await this.prisma.schoolClub.findMany({
      where: { schoolId: student.school.id, status: ClubStatus.ACTIVE },
      orderBy: { name: 'asc' },
      include: {
        coordinator: { include: { user: { select: { fullName: true } } } },
        _count: { select: { memberships: { where: { status: ClubMembershipStatus.APPROVED } } } },
        memberships: { where: { studentId: student.id }, take: 1 },
        activities: {
          where: { status: 'SCHEDULED' },
          orderBy: { activityDate: 'asc' },
          take: 5,
        },
      },
    });

    return {
      communities: clubs.map((c) => {
        const isEligible = this.isStudentClubEligible(student, c);
        return {
          id: c.id,
          name: c.name,
          category: c.category,
          logoFileId: c.logoFileId,
          description: c.description,
          coordinatorName: c.coordinator?.user.fullName || null,
          eligibleClasses: c.eligibleClasses,
          eligibleSections: c.eligibleSections,
          isEligible,
          memberCount: c._count.memberships,
          maxMembers: c.maxMembers,
          meetingSchedule: c.meetingSchedule,
          meetingLocation: c.meetingLocation,
          meetingMode: c.meetingMode,
          meetingDetails: c.meetingDetails,
          membershipType: c.membershipType,
          membershipStatus: c.memberships[0]?.status ?? null,
          upcomingActivities: c.activities,
        };
      }),
    };
  }

  async getCommunityDetail(student: StudentContext, clubId: string) {
    const club = await this.prisma.schoolClub.findFirst({
      where: { id: clubId, schoolId: student.school.id, status: ClubStatus.ACTIVE },
      include: {
        coordinator: {
          include: { user: { select: { fullName: true } } },
        },
        _count: {
          select: {
            memberships: { where: { status: ClubMembershipStatus.APPROVED } },
            activities: true,
          },
        },
        memberships: {
          where: { status: ClubMembershipStatus.APPROVED },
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
          orderBy: { createdAt: 'asc' },
          take: 100,
        },
        activities: {
          orderBy: { activityDate: 'desc' },
          take: 40,
          include: {
            attendances: {
              where: { studentId: student.id },
              select: { status: true },
            },
          },
        },
      },
    });
    if (!club) throw new NotFoundException('Club not found in your school');

    const [myMembership, announcements, clubAchievements] = await Promise.all([
      this.prisma.clubMembership.findUnique({
        where: { clubId_studentId: { clubId, studentId: student.id } },
        select: { status: true, remarks: true, createdAt: true },
      }),
      this.prisma.schoolAnnouncement.findMany({
        where: {
          schoolId: student.school.id,
          status: 'PUBLISHED',
          targetAudience: { in: ['ALL', 'STUDENTS'] },
          title: { startsWith: `[${club.name}]` },
        },
        orderBy: { publishedAt: 'desc' },
        take: 12,
        select: { id: true, title: true, description: true, priority: true, publishedAt: true },
      }),
      this.prisma.achievement.findMany({
        where: {
          schoolId: student.school.id,
          category: 'CLUB',
          status: 'VERIFIED',
          issuingOrganization: club.name,
        },
        orderBy: { achievementDate: 'desc' },
        take: 15,
        select: {
          id: true,
          title: true,
          achievementDate: true,
          evidenceFileId: true,
          student: { select: { user: { select: { fullName: true } } } },
        },
      }),
    ]);

    const isEligible = this.isStudentClubEligible(student, club);

    const attendedCount = club.activities.filter(
      (a) => a.attendances[0]?.status === 'PRESENT',
    ).length;

    return {
      id: club.id,
      name: club.name,
      category: club.category,
      logoFileId: club.logoFileId,
      description: club.description,
      schoolName: student.school.name,
      coordinator: club.coordinator
        ? {
            name: club.coordinator.user.fullName || 'Teacher Coordinator',
            department: club.coordinator.department,
            subject: club.coordinator.subject,
          }
        : null,
      eligibleClasses: club.eligibleClasses,
      eligibleSections: club.eligibleSections,
      isEligible,
      memberCount: club._count.memberships,
      maxMembers: club.maxMembers,
      meetingSchedule: club.meetingSchedule,
      meetingLocation: club.meetingLocation,
      meetingMode: club.meetingMode,
      meetingDetails: club.meetingDetails,
      membershipType: club.membershipType,
      membershipStatus: myMembership?.status ?? null,
      performanceStatus: myMembership?.remarks ?? null,
      activities: club.activities.map((a) => ({
        id: a.id,
        title: a.title,
        description: a.description,
        activityDate: a.activityDate,
        startTime: a.startTime,
        endTime: a.endTime,
        location: a.location,
        status: a.status,
        myAttendance: a.attendances[0]?.status ?? null,
      })),
      members: club.memberships.map((m) => ({
        id: m.student.id,
        fullName: m.student.user.fullName || 'Student',
        classLabel: m.student.studentClass
          ? `${m.student.studentClass}${m.student.section ? `-${m.student.section}` : ''}`
          : null,
      })),
      announcements,
      certificates: clubAchievements
        .filter((ach) => ach.title.startsWith('[CERTIFICATE] '))
        .map((ach) => ({
          id: ach.id,
          title: ach.title.replace(/^\[CERTIFICATE\]\s*/, ''),
          achievementDate: ach.achievementDate,
          studentName: ach.student.user.fullName || 'Student',
          evidenceFileId: ach.evidenceFileId ?? null,
        })),
      achievements: clubAchievements
        .filter((ach) => !ach.title.startsWith('[CERTIFICATE] '))
        .map((ach) => ({
          id: ach.id,
          title: ach.title,
          achievementDate: ach.achievementDate,
          studentName: ach.student.user.fullName || 'Student',
        })),
      myStats: {
        totalActivities: club._count.activities,
        attendedCount,
        achievementsCount: clubAchievements.length,
      },
    };
  }

  async requestClubMembership(student: StudentContext, actor: AuthenticatedUser, clubId: string) {
    const club = await this.prisma.schoolClub.findFirst({
      where: { id: clubId, schoolId: student.school.id, status: ClubStatus.ACTIVE },
      include: {
        _count: { select: { memberships: { where: { status: ClubMembershipStatus.APPROVED } } } },
      },
    });
    if (!club) throw new NotFoundException('Club not found in your school');

    if (!this.isStudentClubEligible(student, club)) {
      throw new ForbiddenException('Your class or section is not eligible to join this club');
    }

    if (club.maxMembers && club._count.memberships >= club.maxMembers) {
      throw new BadRequestException('Club has reached maximum member capacity');
    }

    const nextStatus =
      club.membershipType === ClubMembershipType.OPEN
        ? ClubMembershipStatus.APPROVED
        : ClubMembershipStatus.PENDING;

    const existing = await this.prisma.clubMembership.findUnique({
      where: { clubId_studentId: { clubId, studentId: student.id } },
    });
    if (existing && (existing.status === 'PENDING' || existing.status === 'APPROVED')) {
      throw new ConflictException(`Membership already ${existing.status.toLowerCase()}`);
    }

    const membership = await this.prisma.clubMembership.upsert({
      where: { clubId_studentId: { clubId, studentId: student.id } },
      update: { status: nextStatus },
      create: {
        schoolId: student.school.id,
        clubId,
        studentId: student.id,
        status: nextStatus,
      },
    });

    await this.notifications.create({
      schoolId: student.school.id,
      recipientId: student.school.adminId,
      type: 'CLUB_MEMBERSHIP_REQUESTED',
      title: `Club request: ${club.name}`,
      message: `${actor.email} requested membership in ${club.name} (${nextStatus}).`,
      entityType: 'ClubMembership',
      entityId: membership.id,
    });

    if (club.coordinatorId) {
      const coord = await this.prisma.teacherProfile.findUnique({
        where: { id: club.coordinatorId },
        select: { userId: true },
      });
      if (coord && coord.userId !== student.school.adminId) {
        await this.notifications.create({
          schoolId: student.school.id,
          recipientId: coord.userId,
          type: 'CLUB_MEMBERSHIP_REQUESTED',
          title: `New member in ${club.name}`,
          message: `A student requested/joined ${club.name} (${nextStatus}).`,
          entityType: 'ClubMembership',
          entityId: membership.id,
        });
      }
    }

    await this.audit.log({
      schoolId: student.school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'STUDENT_CLUB_MEMBERSHIP_REQUESTED',
      entityType: 'ClubMembership',
      entityId: membership.id,
      summary: `Student requested membership in "${club.name}" (${nextStatus})`,
    });

    return membership;
  }

  async leaveClub(student: StudentContext, clubId: string) {
    const existing = await this.prisma.clubMembership.findUnique({
      where: { clubId_studentId: { clubId, studentId: student.id } },
    });
    if (!existing) throw new NotFoundException('Membership not found');
    await this.prisma.clubMembership.update({
      where: { id: existing.id },
      data: { status: ClubMembershipStatus.REMOVED },
    });
    return { left: true };
  }

  // ---- Module 7: Competition Arena ----

  async listCompetitions(student: StudentContext) {
    const confirmedStatuses = [
      CompetitionParticipationStatus.CONFIRMED,
      CompetitionParticipationStatus.SUBMITTED,
      CompetitionParticipationStatus.APPROVED,
    ];
    const competitions = await this.prisma.competition.findMany({
      where: {
        status: { in: [CompetitionStatus.PUBLISHED, CompetitionStatus.COMPLETED] },
        participations: {
          some: {
            schoolId: student.school.id,
            status: { in: confirmedStatuses },
          },
        },
      },
      orderBy: { competitionDate: 'asc' },
      include: {
        participations: {
          where: { schoolId: student.school.id },
          include: {
            teams: {
              include: {
                members: { where: { studentId: student.id } },
              },
            },
          },
        },
      },
    });

    const results = await this.prisma.competitionResult.findMany({
      where: { studentId: student.id },
      orderBy: { publishedAt: 'desc' },
      include: { competition: { select: { name: true, organiserName: true, category: true } } },
    });

    const recommendations = await this.prisma.competitionRecommendation.findMany({
      where: { studentId: student.id, schoolId: student.school.id },
      orderBy: { createdAt: 'desc' },
      include: {
        competition: {
          select: { id: true, name: true, category: true, registrationDeadline: true },
        },
        teacher: { include: { user: { select: { fullName: true } } } },
      },
    });

    return {
      competitions: competitions.map((c) => {
        const schoolEntry = c.participations[0] ?? null;
        const myTeam = schoolEntry?.teams.find((t) => t.members.length > 0) ?? null;
        return {
          id: c.id,
          organiserName: c.organiserName,
          name: c.name,
          category: c.category,
          description: c.description,
          rules: c.rules,
          eligibility: c.eligibility,
          participationType: c.participationType,
          registrationDeadline: c.registrationDeadline,
          competitionDate: c.competitionDate,
          venueOrLink: c.venueOrLink,
          maxTeamSize: c.maxTeamSize,
          status: c.status,
          metadata: c.metadata,
          schoolParticipationStatus: schoolEntry?.status ?? null,
          myTeam: myTeam ? { id: myTeam.id, name: myTeam.name } : null,
          isDeadlinePassed: c.registrationDeadline < new Date(),
        };
      }),
      results,
      recommendations: recommendations.map((r) => ({
        id: r.id,
        competitionId: r.competitionId,
        competitionName: r.competition.name,
        category: r.competition.category,
        registrationDeadline: r.competition.registrationDeadline,
        teacherName: r.teacher.user.fullName || 'Teacher',
        reason: r.reason,
        supportingNotes: r.supportingNotes,
        status: r.status,
        createdAt: r.createdAt,
      })),
    };
  }

  async registerCompetition(
    student: StudentContext,
    actor: AuthenticatedUser,
    competitionId: string,
    input: { teamName?: string; description?: string },
  ) {
    const competition = await this.prisma.competition.findUnique({ where: { id: competitionId } });
    if (!competition || competition.status !== CompetitionStatus.PUBLISHED) {
      throw new NotFoundException('Published competition not found');
    }
    if (competition.registrationDeadline < new Date()) {
      throw new BadRequestException('Competition registration deadline has passed');
    }

    const participation = await this.prisma.competitionParticipation.findUnique({
      where: { competitionId_schoolId: { competitionId, schoolId: student.school.id } },
    });
    const confirmedStatuses: CompetitionParticipationStatus[] = [
      CompetitionParticipationStatus.CONFIRMED,
      CompetitionParticipationStatus.SUBMITTED,
      CompetitionParticipationStatus.APPROVED,
    ];
    if (!participation || !confirmedStatuses.includes(participation.status)) {
      throw new ForbiddenException(
        'Your school has not confirmed participation in this competition',
      );
    }

    const teamName = input.teamName?.trim() || `Entry-${student.id.slice(0, 6).toUpperCase()}`;
    const team = await this.prisma.competitionTeam.create({
      data: {
        participationId: participation.id,
        schoolId: student.school.id,
        name: teamName,
        description: input.description?.trim() || null,
        members: { create: { studentId: student.id, roleInTeam: 'MEMBER' } },
      },
    });

    await this.audit.log({
      schoolId: student.school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'STUDENT_COMPETITION_REGISTERED',
      entityType: 'CompetitionTeam',
      entityId: team.id,
      summary: `Student registered for competition "${competition.name}"`,
    });

    return { competitionId, participationId: participation.id, team };
  }

  // ---- Module 10: Events ----

  private isStudentEventEligible(
    student: StudentContext,
    event: { eligibleParticipants?: string | null; gradeEligibility?: string | null },
  ): { eligible: boolean; reason?: string } {
    const ep = (event.eligibleParticipants || '').trim().toLowerCase();
    if (ep === 'teachers' || ep === 'teachers only') {
      return { eligible: false, reason: 'This event is for teachers only' };
    }
    const gradesRaw = (event.gradeEligibility || '').trim();
    if (
      gradesRaw &&
      gradesRaw.toLowerCase() !== 'all' &&
      gradesRaw.toLowerCase() !== 'all grades'
    ) {
      if (!student.studentClass) {
        return { eligible: false, reason: `Restricted to ${gradesRaw}` };
      }
      const tokens = gradesRaw
        .split(/[,;/]+/)
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      const studentCls = student.studentClass.trim().toLowerCase();
      const studentNum = studentCls.replace(/\D/g, '');
      const matched = tokens.some((tok) => {
        if (tok === studentCls || (studentNum && tok === studentNum)) return true;
        // Support ranges like "Grades 8-12" or "8-12"
        const rangeMatch = tok.match(/(\d+)\s*[-–to]+\s*(\d+)/);
        if (rangeMatch && studentNum) {
          const min = Number(rangeMatch[1]);
          const max = Number(rangeMatch[2]);
          const num = Number(studentNum);
          return num >= min && num <= max;
        }
        return studentCls.includes(tok) || tok.includes(studentCls);
      });
      if (!matched) {
        return { eligible: false, reason: `Eligible for ${gradesRaw}` };
      }
    }
    return { eligible: true };
  }

  async listEvents(student: StudentContext) {
    const events = await this.prisma.schoolEvent.findMany({
      where: {
        status: { in: [EventStatus.PUBLISHED, EventStatus.ONGOING, EventStatus.COMPLETED] },
        suspended: false,
        OR: [
          { schoolId: student.school.id },
          { visibility: EventVisibility.WIDER_AUDIENCE },
          {
            visibility: EventVisibility.INTER_SCHOOL,
            invitations: {
              some: { invitedSchoolId: student.school.id, status: 'ACCEPTED' },
            },
          },
        ],
      },
      orderBy: { startDate: 'asc' },
      include: {
        school: { select: { name: true, city: true } },
        _count: {
          select: { registrations: { where: { status: { in: ['PENDING', 'APPROVED'] } } } },
        },
        registrations: { where: { studentId: student.id }, take: 1 },
      },
    });

    const visibleEvents = events.filter((e) => {
      const ep = (e.eligibleParticipants || '').trim().toLowerCase();
      return ep !== 'teachers' && ep !== 'teachers only';
    });

    return {
      events: visibleEvents.map((e) => {
        const elig = this.isStudentEventEligible(student, e);
        return {
          id: e.id,
          name: e.name,
          category: e.category,
          description: e.description,
          bannerFileId: e.bannerFileId,
          attachmentFileId: e.attachmentFileId,
          organisingSchool: e.school.name,
          startDate: e.startDate,
          endDate: e.endDate,
          startTime: e.startTime,
          endTime: e.endTime,
          venue: e.venue,
          addressLine1: e.addressLine1,
          addressLine2: e.addressLine2,
          city: e.city,
          state: e.state,
          pinCode: e.pinCode,
          country: e.country,
          venueType: e.venueType,
          meetingPlatform: e.meetingPlatform,
          onlineLink: e.onlineLink,
          joiningInstructions: e.joiningInstructions,
          eligibleParticipants: e.eligibleParticipants,
          gradeEligibility: e.gradeEligibility,
          isEligible: elig.eligible,
          eligibilityReason: elig.reason ?? null,
          registrationRequired: e.registrationRequired,
          approvalMode: e.approvalMode,
          allowWaitlist: e.allowWaitlist,
          instructions: e.instructions,
          contactPerson: e.contactPerson,
          contactDesignation: e.contactDesignation,
          contactEmail: e.contactEmail,
          contactPhone: e.contactPhone,
          visibility: e.visibility,
          registrationDeadline: e.registrationDeadline,
          maxParticipants: e.maxParticipants,
          participantCount: e._count.registrations,
          status: e.status,
          myRegistration: e.registrations[0] ?? null,
        };
      }),
    };
  }

  async registerEvent(student: StudentContext, actor: AuthenticatedUser, eventId: string) {
    const event = await this.prisma.schoolEvent.findFirst({
      where: {
        id: eventId,
        status: { in: [EventStatus.PUBLISHED, EventStatus.ONGOING] },
        suspended: false,
        OR: [
          { schoolId: student.school.id },
          { visibility: EventVisibility.WIDER_AUDIENCE },
          {
            visibility: EventVisibility.INTER_SCHOOL,
            invitations: {
              some: { invitedSchoolId: student.school.id, status: 'ACCEPTED' },
            },
          },
        ],
      },
      include: {
        _count: {
          select: { registrations: { where: { status: { in: ['PENDING', 'APPROVED'] } } } },
        },
      },
    });
    if (!event) throw new NotFoundException('Eligible published event not found');
    if (!event.registrationRequired) {
      throw new BadRequestException('Registration is not required for this event');
    }

    const elig = this.isStudentEventEligible(student, event);
    if (!elig.eligible) {
      throw new ForbiddenException(elig.reason || 'You are not eligible for this event');
    }

    if (event.registrationDeadline && event.registrationDeadline < new Date()) {
      throw new BadRequestException('Event registration deadline has passed');
    }

    const existing = await this.prisma.eventRegistration.findFirst({
      where: {
        eventId,
        studentId: student.id,
        status: { in: ['PENDING', 'APPROVED', 'WAITLISTED'] },
      },
    });
    if (existing) {
      throw new ConflictException('You are already registered for this event');
    }

    const isAtCapacity = Boolean(
      event.maxParticipants && event._count.registrations >= event.maxParticipants,
    );
    if (isAtCapacity && !event.allowWaitlist) {
      throw new BadRequestException('Event has reached maximum participant capacity');
    }

    const nextStatus = isAtCapacity
      ? EventRegistrationStatus.WAITLISTED
      : event.approvalMode === 'AUTOMATIC'
        ? EventRegistrationStatus.APPROVED
        : EventRegistrationStatus.PENDING;

    const user = await this.prisma.user.findUnique({
      where: { id: student.userId },
      select: { fullName: true, email: true },
    });

    const reg = await this.prisma.eventRegistration.create({
      data: {
        eventId,
        schoolId: student.school.id,
        studentId: student.id,
        participantName: user?.fullName || user?.email || 'Student',
        participantType: ParticipantType.STUDENT,
        status: nextStatus,
      },
    });

    await this.notifications.create({
      schoolId: student.school.id,
      recipientId: student.userId,
      type: 'EVENT_REGISTERED',
      title: `Registered for ${event.name}`,
      message:
        nextStatus === EventRegistrationStatus.APPROVED
          ? `Your registration for "${event.name}" is confirmed.`
          : nextStatus === EventRegistrationStatus.WAITLISTED
            ? `You have been added to the waitlist for "${event.name}".`
            : `Your registration request for "${event.name}" has been submitted for approval.`,
      entityType: 'EventRegistration',
      entityId: reg.id,
    });

    await this.audit.log({
      schoolId: student.school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'STUDENT_EVENT_REGISTERED',
      entityType: 'EventRegistration',
      entityId: reg.id,
      summary: `Student registered for event "${event.name}" (${nextStatus})`,
    });

    return reg;
  }

  async withdrawEvent(student: StudentContext, eventId: string) {
    const existing = await this.prisma.eventRegistration.findFirst({
      where: { eventId, studentId: student.id, status: { in: ['PENDING', 'APPROVED'] } },
    });
    if (!existing) throw new NotFoundException('Active registration not found');

    return this.prisma.eventRegistration.update({
      where: { id: existing.id },
      data: { status: EventRegistrationStatus.CANCELLED },
    });
  }
}
