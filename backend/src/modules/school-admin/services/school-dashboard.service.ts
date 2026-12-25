import { Injectable } from '@nestjs/common';
import {
  AchievementStatus,
  ClubStatus,
  CompetitionParticipationStatus,
  EventStatus,
  StudentStatus,
  TeacherStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class SchoolDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(schoolId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      totalStudents,
      totalTeachers,
      pendingTeachersCount,
      pendingStudentsCount,
      activeClubsCount,
      upcomingEventsCount,
      activeCompetitionsCount,
      verifiedAchievementsCount,
      pendingTeachers,
      pendingStudents,
      upcomingEvents,
      clubs,
      competitions,
      recentAuditLogs,
    ] = await Promise.all([
      this.prisma.studentProfile.count({
        where: { schoolId, status: StudentStatus.APPROVED, isActiveInSchool: true },
      }),
      this.prisma.teacherProfile.count({
        where: { schoolId, status: TeacherStatus.APPROVED, isActiveInSchool: true },
      }),
      this.prisma.teacherProfile.count({
        where: { schoolId, status: TeacherStatus.PENDING },
      }),
      this.prisma.studentProfile.count({
        where: { schoolId, status: StudentStatus.PENDING },
      }),
      this.prisma.schoolClub.count({
        where: { schoolId, status: ClubStatus.ACTIVE },
      }),
      this.prisma.schoolEvent.count({
        where: {
          schoolId,
          status: EventStatus.PUBLISHED,
          startDate: { gte: today },
        },
      }),
      this.prisma.competitionParticipation.count({
        where: {
          schoolId,
          status: {
            in: [
              CompetitionParticipationStatus.INTERESTED,
              CompetitionParticipationStatus.CONFIRMED,
              CompetitionParticipationStatus.SUBMITTED,
              CompetitionParticipationStatus.APPROVED,
            ],
          },
        },
      }),
      this.prisma.achievement.count({
        where: { schoolId, status: AchievementStatus.VERIFIED },
      }),
      this.prisma.teacherProfile.findMany({
        where: { schoolId, status: TeacherStatus.PENDING },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { user: { select: { fullName: true, email: true } } },
      }),
      this.prisma.studentProfile.findMany({
        where: { schoolId, status: StudentStatus.PENDING },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { user: { select: { fullName: true, email: true } } },
      }),
      this.prisma.schoolEvent.findMany({
        where: {
          schoolId,
          startDate: { gte: today },
          status: { in: [EventStatus.PUBLISHED, EventStatus.DRAFT] },
        },
        orderBy: { startDate: 'asc' },
        take: 5,
        include: { _count: { select: { registrations: true } } },
      }),
      this.prisma.schoolClub.findMany({
        where: { schoolId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: {
          coordinator: { include: { user: { select: { fullName: true, email: true } } } },
          _count: { select: { memberships: { where: { status: 'APPROVED' } } } },
          activities: {
            where: { activityDate: { gte: today }, status: 'SCHEDULED' },
            orderBy: { activityDate: 'asc' },
            take: 1,
            select: { title: true, activityDate: true },
          },
        },
      }),
      this.prisma.competitionParticipation.findMany({
        where: { schoolId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: {
          competition: true,
          _count: { select: { teams: true } },
        },
      }),
      this.prisma.schoolAuditLog.findMany({
        where: { schoolId },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    const pendingRegistrations = [
      ...pendingTeachers.map((t) => ({
        id: t.id,
        userType: 'TEACHER' as const,
        name: t.user.fullName || t.user.email,
        email: t.user.email,
        identifier: t.employeeId || '-',
        registeredAt: t.createdAt,
        status: t.status,
      })),
      ...pendingStudents.map((s) => ({
        id: s.id,
        userType: 'STUDENT' as const,
        name: s.user.fullName || s.user.email,
        email: s.user.email,
        identifier: s.admissionNumber || '-',
        registeredAt: s.createdAt,
        status: s.status,
      })),
    ]
      .sort((a, b) => b.registeredAt.getTime() - a.registeredAt.getTime())
      .slice(0, 10);

    return {
      kpis: {
        totalStudents,
        totalTeachers,
        pendingRegistrations: pendingTeachersCount + pendingStudentsCount,
        pendingTeachers: pendingTeachersCount,
        pendingStudents: pendingStudentsCount,
        activeClubs: activeClubsCount,
        upcomingEvents: upcomingEventsCount,
        activeCompetitions: activeCompetitionsCount,
        verifiedAchievements: verifiedAchievementsCount,
      },
      pendingRegistrations,
      upcomingEvents: upcomingEvents.map((e) => ({
        id: e.id,
        name: e.name,
        category: e.category,
        startDate: e.startDate,
        venue: e.venue,
        status: e.status,
        participantCount: e._count.registrations,
      })),
      clubActivity: clubs.map((c) => ({
        id: c.id,
        name: c.name,
        category: c.category,
        coordinatorName: c.coordinator?.user.fullName || c.coordinator?.user.email || 'Unassigned',
        memberCount: c._count.memberships,
        nextActivity: c.activities[0] ?? null,
        status: c.status,
      })),
      competitionOverview: competitions.map((p) => ({
        id: p.id,
        competitionId: p.competitionId,
        name: p.competition.name,
        category: p.competition.category,
        registrationDeadline: p.competition.registrationDeadline,
        teamCount: p._count.teams,
        status: p.status,
      })),
      recentActivities: recentAuditLogs,
    };
  }
}
