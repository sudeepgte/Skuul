import { Injectable } from '@nestjs/common';
import {
  AnnouncementAudience,
  AnnouncementStatus,
  ClubStatus,
  CompetitionStatus,
  EventStatus,
  EventVisibility,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { StudentContext } from '../student-context.decorators';

@Injectable()
export class StudentHomeService {
  constructor(private readonly prisma: PrismaService) {}

  async getHome(student: StudentContext) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const schoolId = student.school.id;

    const [
      user,
      learningActivities,
      upcomingEvents,
      clubActivities,
      competitions,
      recentAchievements,
      announcements,
      recommendedClubs,
      pointsAgg,
    ] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: student.userId },
        select: { fullName: true, email: true, profilePictureFileId: true },
      }),
      this.prisma.learningActivity.findMany({
        where: {
          schoolId,
          status: { in: ['ACTIVE', 'PUBLISHED'] },
          ...(student.studentClass
            ? { targetClass: { equals: student.studentClass, mode: 'insensitive' } }
            : {}),
          OR: [
            { targetSection: null },
            ...(student.section
              ? [{ targetSection: { equals: student.section, mode: 'insensitive' as const } }]
              : []),
          ],
        },
        orderBy: { deadline: 'asc' },
        take: 5,
        include: {
          teacher: { include: { user: { select: { fullName: true, email: true } } } },
          submissions: { where: { studentId: student.id }, take: 1 },
        },
      }),
      this.prisma.schoolEvent.findMany({
        where: {
          status: EventStatus.PUBLISHED,
          startDate: { gte: today },
          OR: [{ schoolId }, { visibility: EventVisibility.INTER_SCHOOL }],
        },
        orderBy: { startDate: 'asc' },
        take: 5,
        include: {
          registrations: { where: { studentId: student.id }, take: 1 },
        },
      }),
      this.prisma.clubActivity.findMany({
        where: {
          schoolId,
          activityDate: { gte: today },
          status: 'SCHEDULED',
          club: {
            memberships: { some: { studentId: student.id, status: 'APPROVED' } },
          },
        },
        orderBy: { activityDate: 'asc' },
        take: 5,
        include: { club: { select: { id: true, name: true } } },
      }),
      this.prisma.competition.findMany({
        where: { status: CompetitionStatus.PUBLISHED, registrationDeadline: { gte: new Date() } },
        orderBy: { registrationDeadline: 'asc' },
        take: 4,
        select: {
          id: true,
          name: true,
          category: true,
          organiserName: true,
          registrationDeadline: true,
          competitionDate: true,
        },
      }),
      this.prisma.achievement.findMany({
        where: { studentId: student.id },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, title: true, category: true, status: true, achievementDate: true },
      }),
      this.prisma.schoolAnnouncement.findMany({
        where: {
          schoolId,
          status: AnnouncementStatus.PUBLISHED,
          OR: [
            { targetAudience: AnnouncementAudience.ALL },
            { targetAudience: AnnouncementAudience.STUDENTS },
            ...(student.studentClass
              ? [
                  {
                    targetAudience: AnnouncementAudience.CLASS,
                    targetClass: student.studentClass,
                  },
                ]
              : []),
            ...(student.studentClass && student.section
              ? [
                  {
                    targetAudience: AnnouncementAudience.SECTION,
                    targetClass: student.studentClass,
                    targetSection: student.section,
                  },
                ]
              : []),
          ],
        },
        orderBy: { publishedAt: 'desc' },
        take: 6,
      }),
      this.prisma.schoolClub.findMany({
        where: {
          schoolId,
          status: ClubStatus.ACTIVE,
          NOT: { memberships: { some: { studentId: student.id } } },
        },
        take: 4,
        include: { _count: { select: { memberships: { where: { status: 'APPROVED' } } } } },
      }),
      this.prisma.leaderboardPointTransaction.aggregate({
        where: { studentId: student.id },
        _sum: { points: true },
      }),
    ]);

    return {
      welcome: {
        name: user?.fullName || user?.email || 'Student',
        email: user?.email ?? '',
        username: student.username,
        profilePictureFileId: user?.profilePictureFileId ?? null,
        schoolName: student.school.name,
        schoolCode: student.school.code,
        studentClass: student.studentClass,
        section: student.section,
        academicYear: student.academicYear,
        totalPoints: pointsAgg._sum.points ?? 0,
      },
      myLearning: learningActivities.map((a) => ({
        id: a.id,
        title: a.title,
        activityType: a.activityType,
        subject: a.subject,
        deadline: a.deadline,
        teacherName: a.teacher.user.fullName || a.teacher.user.email,
        submissionStatus: a.submissions[0]?.status ?? 'PENDING',
      })),
      upcomingEvents: upcomingEvents.map((e) => ({
        id: e.id,
        name: e.name,
        category: e.category,
        startDate: e.startDate,
        venue: e.venue,
        isRegistered: e.registrations.length > 0,
      })),
      clubActivities,
      competitions,
      recentAchievements,
      announcements,
      recommendedClubs: recommendedClubs.map((c) => ({
        id: c.id,
        name: c.name,
        category: c.category,
        memberCount: c._count.memberships,
      })),
    };
  }
}
