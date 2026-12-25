import { Injectable } from '@nestjs/common';
import { LearningActivityType, LearningSubmissionStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { TeacherContext } from '../teacher-context.decorators';
import { TeacherScopeService } from './teacher-scope.service';

/**
 * Student Progress Service.
 * All metrics are strictly derived from real assignments, submissions, quiz attempts,
 * club attendance, and teacher observations.
 * Calculation formula (documented):
 *   - assignmentCompletionRate = (submittedOrGradedAssignments / totalPublishedAssignmentsForStudentClass) * 100
 *   - averageQuizPercentage = mean((attempt.score / attempt.maxPossibleScore) * 100) across scored attempts
 */
@Injectable()
export class TeacherProgressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeacherScopeService,
  ) {}

  async getOverview(
    teacher: TeacherContext,
    filters: {
      studentClass?: string;
      section?: string;
      subject?: string;
      academicYear?: string;
      studentId?: string;
      dateFrom?: string;
      dateTo?: string;
    },
  ) {
    const studentWhere = await this.scope.buildAssignedStudentsWhere(teacher, {
      studentClass: filters.studentClass,
      section: filters.section,
      academicYear: filters.academicYear,
    });

    const students = await this.prisma.studentProfile.findMany({
      where: {
        AND: [studentWhere, ...(filters.studentId ? [{ id: filters.studentId }] : [])],
      },
      orderBy: [{ studentClass: 'asc' }, { section: 'asc' }, { user: { fullName: 'asc' } }],
      select: {
        id: true,
        studentId: true,
        studentClass: true,
        section: true,
        academicYear: true,
        user: { select: { fullName: true } },
      },
    });

    const dateFilter =
      filters.dateFrom || filters.dateTo
        ? {
            ...(filters.dateFrom ? { gte: new Date(filters.dateFrom) } : {}),
            ...(filters.dateTo ? { lte: new Date(filters.dateTo) } : {}),
          }
        : undefined;

    const activities = await this.prisma.learningActivity.findMany({
      where: {
        schoolId: teacher.schoolId,
        teacherId: teacher.id,
        activityType: {
          in: [
            LearningActivityType.ASSIGNMENT,
            LearningActivityType.QUIZ,
            LearningActivityType.PROJECT,
            LearningActivityType.WORKSHEET,
          ],
        },
        ...(filters.subject ? { subject: { contains: filters.subject, mode: 'insensitive' } } : {}),
        ...(dateFilter ? { createdAt: dateFilter } : {}),
      },
      include: {
        submissions: true,
        quizAttempts: true,
      },
    });

    const studentIds = students.map((s) => s.id);
    const [attendances, projectsCountRows] = await Promise.all([
      studentIds.length > 0
        ? this.prisma.clubAttendance.findMany({
            where: {
              schoolId: teacher.schoolId,
              studentId: { in: studentIds },
              activity: { club: { coordinatorId: teacher.id } },
            },
            select: { studentId: true, status: true },
          })
        : Promise.resolve([]),
      studentIds.length > 0
        ? this.prisma.studentProject.groupBy({
            by: ['studentId'],
            where: { schoolId: teacher.schoolId, studentId: { in: studentIds } },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);

    const projectCountMap = new Map(projectsCountRows.map((p) => [p.studentId, p._count._all]));

    const rows = students.map((stu) => {
      const eligibleAssignments = activities.filter(
        (a) =>
          a.activityType !== LearningActivityType.QUIZ &&
          a.targetClass.toLowerCase() === (stu.studentClass ?? '').toLowerCase() &&
          (!a.targetSection || a.targetSection.toLowerCase() === (stu.section ?? '').toLowerCase()),
      );
      const studentSubs = eligibleAssignments
        .map((a) => a.submissions.find((s) => s.studentId === stu.id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s));

      const completedAssignments = studentSubs.filter(
        (s) =>
          s.status === LearningSubmissionStatus.SUBMITTED ||
          s.status === LearningSubmissionStatus.LATE ||
          s.status === LearningSubmissionStatus.GRADED,
      ).length;

      const assignmentCompletionRate =
        eligibleAssignments.length > 0
          ? Math.round((completedAssignments / eligibleAssignments.length) * 100)
          : null;

      const scoredSubs = studentSubs.filter((s) => s.score !== null);
      const averageAssignmentScore =
        scoredSubs.length > 0
          ? Math.round(
              (scoredSubs.reduce((sum, s) => sum + (s.score ?? 0), 0) / scoredSubs.length) * 10,
            ) / 10
          : null;

      const studentAttempts = activities
        .filter((a) => a.activityType === LearningActivityType.QUIZ)
        .flatMap((a) => a.quizAttempts.filter((q) => q.studentId === stu.id));

      const scoredAttempts = studentAttempts.filter(
        (q) => q.score !== null && (q.maxPossibleScore ?? 0) > 0,
      );
      const averageQuizPercentage =
        scoredAttempts.length > 0
          ? Math.round(
              scoredAttempts.reduce(
                (sum, q) => sum + ((q.score ?? 0) / (q.maxPossibleScore ?? 1)) * 100,
                0,
              ) / scoredAttempts.length,
            )
          : null;

      const stuAttendance = attendances.filter((att) => att.studentId === stu.id);
      const presentCount = stuAttendance.filter((att) => att.status === 'PRESENT').length;

      const latestFeedback =
        studentSubs
          .filter((s) => s.feedback)
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0]?.feedback ?? null;

      return {
        studentId: stu.id,
        studentCode: stu.studentId,
        fullName: stu.user.fullName || 'Student',
        studentClass: stu.studentClass,
        section: stu.section,
        academicYear: stu.academicYear,
        assignmentsTotal: eligibleAssignments.length,
        assignmentsCompleted: completedAssignments,
        assignmentCompletionRate,
        averageAssignmentScore,
        quizAttemptsCount: studentAttempts.length,
        averageQuizPercentage,
        projectsCount: projectCountMap.get(stu.id) ?? 0,
        clubAttendanceTotal: stuAttendance.length,
        clubAttendancePresent: presentCount,
        latestFeedback,
      };
    });

    return {
      calculationNotes: {
        assignmentCompletionRate: 'completedAssignments / eligibleAssignments * 100',
        averageQuizPercentage: 'mean(attempt.score / attempt.maxPossibleScore * 100)',
      },
      students: rows,
    };
  }
}
