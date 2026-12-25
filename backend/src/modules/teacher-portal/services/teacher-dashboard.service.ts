import { Injectable } from '@nestjs/common';
import {
  AchievementStatus,
  AchievementVerificationLevel,
  ClubStatus,
  LearningActivityStatus,
  LearningActivityType,
  LearningSubmissionStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { TeacherContext } from '../teacher-context.decorators';
import { TeacherScopeService } from './teacher-scope.service';

@Injectable()
export class TeacherDashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeacherScopeService,
  ) {}

  async getDashboard(teacher: TeacherContext) {
    const assignments = await this.scope.getActiveAssignments(teacher);
    const assignedStudentIds = await this.scope.getAssignedStudentIds(teacher);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const activeStatuses: LearningActivityStatus[] = [
      LearningActivityStatus.ACTIVE,
      LearningActivityStatus.PUBLISHED,
      LearningActivityStatus.SCHEDULED,
    ];

    const [
      activeAssignmentsCount,
      pendingSubmissionsCount,
      activeQuizzesCount,
      clubActivitiesCount,
      pendingAchievementsCount,
      classRows,
      pendingAssignments,
      upcomingClubActivities,
      recentSubmissions,
      recentQuizAttempts,
      recentAchievements,
      recentClubJoins,
    ] = await Promise.all([
      this.prisma.learningActivity.count({
        where: {
          schoolId: teacher.schoolId,
          teacherId: teacher.id,
          activityType: LearningActivityType.ASSIGNMENT,
          status: { in: activeStatuses },
        },
      }),
      this.prisma.learningSubmission.count({
        where: {
          activity: { schoolId: teacher.schoolId, teacherId: teacher.id },
          status: { in: [LearningSubmissionStatus.SUBMITTED, LearningSubmissionStatus.LATE] },
        },
      }),
      this.prisma.learningActivity.count({
        where: {
          schoolId: teacher.schoolId,
          teacherId: teacher.id,
          activityType: LearningActivityType.QUIZ,
          status: { in: activeStatuses },
        },
      }),
      this.prisma.clubActivity.count({
        where: {
          schoolId: teacher.schoolId,
          club: { coordinatorId: teacher.id, status: ClubStatus.ACTIVE },
        },
      }),
      assignedStudentIds.length > 0
        ? this.prisma.achievement.count({
            where: {
              schoolId: teacher.schoolId,
              studentId: { in: assignedStudentIds },
              status: AchievementStatus.PENDING,
              verificationLevel: AchievementVerificationLevel.SCHOOL_LEVEL,
            },
          })
        : Promise.resolve(0),
      Promise.all(
        assignments.map(async (a) => {
          const [studentCount, nextActivity] = await Promise.all([
            this.scope.countEligibleStudents(teacher.schoolId, a.className, a.section),
            this.prisma.learningActivity.findFirst({
              where: {
                schoolId: teacher.schoolId,
                teacherId: teacher.id,
                targetClass: { equals: a.className, mode: 'insensitive' },
                ...(a.section ? { targetSection: { equals: a.section, mode: 'insensitive' } } : {}),
                deadline: { gte: today },
                status: { in: activeStatuses },
              },
              orderBy: { deadline: 'asc' },
              select: { id: true, title: true, activityType: true, deadline: true },
            }),
          ]);
          return {
            assignmentId: a.id,
            className: a.className,
            section: a.section,
            subject: a.subject,
            roleLabel: a.roleLabel,
            academicYear: a.academicYear?.name ?? null,
            studentCount,
            nextActivity,
          };
        }),
      ),
      this.prisma.learningActivity.findMany({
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
          status: {
            in: [
              LearningActivityStatus.ACTIVE,
              LearningActivityStatus.PUBLISHED,
              LearningActivityStatus.CLOSED,
            ],
          },
        },
        orderBy: { deadline: 'asc' },
        take: 6,
        include: {
          submissions: {
            select: { status: true },
          },
        },
      }),
      this.prisma.clubActivity.findMany({
        where: {
          schoolId: teacher.schoolId,
          club: { coordinatorId: teacher.id },
          activityDate: { gte: today },
          status: 'SCHEDULED',
        },
        orderBy: { activityDate: 'asc' },
        take: 6,
        include: { club: { select: { id: true, name: true } } },
      }),
      this.prisma.learningSubmission.findMany({
        where: {
          activity: { schoolId: teacher.schoolId, teacherId: teacher.id },
          submittedAt: { not: null },
        },
        orderBy: { submittedAt: 'desc' },
        take: 6,
        include: {
          activity: { select: { id: true, title: true, activityType: true } },
          student: { include: { user: { select: { fullName: true } } } },
        },
      }),
      this.prisma.quizAttempt.findMany({
        where: {
          activity: { schoolId: teacher.schoolId, teacherId: teacher.id },
          submittedAt: { not: null },
        },
        orderBy: { submittedAt: 'desc' },
        take: 6,
        include: {
          activity: { select: { id: true, title: true } },
          student: { include: { user: { select: { fullName: true } } } },
        },
      }),
      assignedStudentIds.length > 0
        ? this.prisma.achievement.findMany({
            where: {
              schoolId: teacher.schoolId,
              studentId: { in: assignedStudentIds },
            },
            orderBy: { createdAt: 'desc' },
            take: 5,
            include: {
              student: { include: { user: { select: { fullName: true } } } },
            },
          })
        : Promise.resolve([]),
      this.prisma.clubMembership.findMany({
        where: {
          schoolId: teacher.schoolId,
          club: { coordinatorId: teacher.id },
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: {
          club: { select: { id: true, name: true } },
          student: { include: { user: { select: { fullName: true } } } },
        },
      }),
    ]);

    const pendingWork = pendingAssignments.map((a) => {
      const submittedCount = a.submissions.filter(
        (s) => s.status !== LearningSubmissionStatus.PENDING,
      ).length;
      const pendingReviewCount = a.submissions.filter(
        (s) =>
          s.status === LearningSubmissionStatus.SUBMITTED ||
          s.status === LearningSubmissionStatus.LATE,
      ).length;
      return {
        id: a.id,
        title: a.title,
        className: a.targetClass,
        section: a.targetSection,
        subject: a.subject,
        deadline: a.deadline,
        totalEligible: a.totalEligible,
        submittedCount,
        pendingReviewCount,
      };
    });

    const recentActivity = [
      ...recentSubmissions.map((s) => ({
        id: `sub-${s.id}`,
        type: 'SUBMISSION' as const,
        studentName: s.student.user.fullName || 'Student',
        summary: `submitted "${s.activity.title}"`,
        occurredAt: s.submittedAt!,
        entityId: s.activityId,
      })),
      ...recentQuizAttempts.map((q) => ({
        id: `quiz-${q.id}`,
        type: 'QUIZ' as const,
        studentName: q.student.user.fullName || 'Student',
        summary: `completed quiz "${q.activity.title}" (Attempt #${q.attemptNumber})`,
        occurredAt: q.submittedAt!,
        entityId: q.activityId,
      })),
      ...recentAchievements.map((ach) => ({
        id: `ach-${ach.id}`,
        type: 'ACHIEVEMENT' as const,
        studentName: ach.student.user.fullName || 'Student',
        summary: `submitted achievement "${ach.title}" (${ach.status})`,
        occurredAt: ach.createdAt,
        entityId: ach.id,
      })),
      ...recentClubJoins.map((m) => ({
        id: `club-${m.id}`,
        type: 'CLUB' as const,
        studentName: m.student.user.fullName || 'Student',
        summary: `joined "${m.club.name}" (${m.status})`,
        occurredAt: m.createdAt,
        entityId: m.clubId,
      })),
    ]
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
      .slice(0, 12);

    return {
      teacher: {
        id: teacher.id,
        fullName: teacher.user.fullName || teacher.user.email,
        email: teacher.user.email,
        employeeId: teacher.employeeId,
        department: teacher.department,
        subject: teacher.subject,
        designation: teacher.designation,
        schoolName: teacher.school.name,
        schoolCode: teacher.school.code,
      },
      metrics: {
        assignedClasses: assignments.length,
        totalStudents: assignedStudentIds.length,
        activeAssignments: activeAssignmentsCount,
        pendingSubmissions: pendingSubmissionsCount,
        activeQuizzes: activeQuizzesCount,
        clubActivities: clubActivitiesCount,
        pendingAchievements: pendingAchievementsCount,
      },
      myClasses: classRows,
      pendingWork,
      upcomingActivities: upcomingClubActivities.map((act) => ({
        id: act.id,
        title: act.title,
        clubName: act.club.name,
        date: act.activityDate,
        startTime: act.startTime,
        endTime: act.endTime,
        location: act.location,
        status: act.status,
      })),
      recentActivity,
    };
  }
}
