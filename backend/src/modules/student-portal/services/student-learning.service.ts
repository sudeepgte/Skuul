import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  LateSubmissionPolicy,
  LearningActivityStatus,
  LearningSubmissionStatus,
  Prisma,
  QuizResultReleasePolicy,
  SpecialExperienceStatus,
  SpecialExperienceType,
  VisibilityScope,
} from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { PasswordService } from '../../auth/password.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { TeacherQuizzesService } from '../../teacher-portal/services/teacher-quizzes.service';
import { StudentContext } from '../student-context.decorators';

@Injectable()
export class StudentLearningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly passwordService: PasswordService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---- Module 9: Learning Hub ----

  async getLearningHub(student: StudentContext) {
    const visibleStatuses: LearningActivityStatus[] = [
      LearningActivityStatus.ACTIVE,
      LearningActivityStatus.PUBLISHED,
      LearningActivityStatus.CLOSED,
      LearningActivityStatus.EVALUATED,
      LearningActivityStatus.RESULTS_RELEASED,
    ];

    const activities = await this.prisma.learningActivity.findMany({
      where: {
        schoolId: student.school.id,
        status: { in: visibleStatuses },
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
      orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }],
      include: {
        teacher: { include: { user: { select: { fullName: true, email: true } } } },
        submissions: { where: { studentId: student.id }, take: 1 },
        quizQuestions: {
          orderBy: { sortOrder: 'asc' },
          select: {
            id: true,
            questionText: true,
            questionType: true,
            options: true,
            marks: true,
            sortOrder: true,
            // Never expose correctAnswer or explanation unless results are released.
            correctAnswer: true,
            explanation: true,
          },
        },
        quizAttempts: {
          where: { studentId: student.id },
          orderBy: { attemptNumber: 'desc' },
        },
      },
    });

    const completed = activities.filter(
      (a) =>
        a.submissions[0]?.status === LearningSubmissionStatus.SUBMITTED ||
        a.submissions[0]?.status === LearningSubmissionStatus.LATE ||
        a.submissions[0]?.status === LearningSubmissionStatus.GRADED ||
        a.quizAttempts.length > 0,
    ).length;

    return {
      activities: activities.map((a) => {
        const sub = a.submissions[0] ?? null;
        const canSeeAnswers = a.resultsReleased;
        const latestAttempt = a.quizAttempts[0] ?? null;
        return {
          id: a.id,
          title: a.title,
          activityType: a.activityType,
          subject: a.subject,
          topic: a.topic,
          contentType: a.contentType,
          description: a.description,
          instructions: a.instructions,
          materialUrl: a.materialUrl,
          attachmentFileId: a.attachmentFileId,
          maxMarks: a.maxMarks,
          durationMinutes: a.durationMinutes,
          maxAttempts: a.maxAttempts,
          resultsReleased: a.resultsReleased,
          teacherName: a.teacher.user.fullName || a.teacher.user.email,
          targetClass: a.targetClass,
          targetSection: a.targetSection,
          startDate: a.startDate,
          deadline: a.deadline,
          status: a.status,
          isPastDeadline: a.deadline < new Date(),
          submission: sub
            ? {
                id: sub.id,
                status: sub.status,
                submissionText: sub.submissionText,
                attachmentFileId: sub.attachmentFileId,
                isLate: sub.isLate,
                submittedAt: sub.submittedAt,
                score: sub.feedbackReleased ? sub.score : null,
                feedback: sub.feedbackReleased ? sub.feedback : null,
                feedbackReleased: sub.feedbackReleased,
              }
            : null,
          quizQuestions: a.quizQuestions.map((q) => ({
            id: q.id,
            questionText: q.questionText,
            questionType: q.questionType,
            options: q.options,
            marks: q.marks,
            sortOrder: q.sortOrder,
            ...(canSeeAnswers
              ? { correctAnswer: q.correctAnswer, explanation: q.explanation }
              : {}),
          })),
          quizAttemptsCount: a.quizAttempts.length,
          latestQuizAttempt: latestAttempt
            ? {
                id: latestAttempt.id,
                attemptNumber: latestAttempt.attemptNumber,
                status: latestAttempt.status,
                isReleased: latestAttempt.isReleased,
                score: latestAttempt.isReleased ? latestAttempt.score : null,
                maxPossibleScore: latestAttempt.maxPossibleScore,
                feedback: latestAttempt.isReleased ? latestAttempt.feedback : null,
                submittedAt: latestAttempt.submittedAt,
              }
            : null,
        };
      }),
      progress: {
        total: activities.length,
        completed,
        pending: activities.length - completed,
      },
    };
  }

  async submitAssignment(
    student: StudentContext,
    actor: AuthenticatedUser,
    activityId: string,
    input: { submissionText?: string; attachmentFileId?: string },
  ) {
    const activity = await this.prisma.learningActivity.findFirst({
      where: {
        id: activityId,
        schoolId: student.school.id,
        status: { in: [LearningActivityStatus.ACTIVE, LearningActivityStatus.PUBLISHED] },
      },
      include: { teacher: { select: { userId: true } } },
    });
    if (!activity) throw new NotFoundException('Active learning activity not found');

    const isPastDeadline = activity.deadline < new Date();
    if (isPastDeadline && activity.lateSubmissionPolicy === LateSubmissionPolicy.DISALLOWED) {
      throw new BadRequestException('Submission deadline has passed');
    }

    const existing = await this.prisma.learningSubmission.findUnique({
      where: { activityId_studentId: { activityId, studentId: student.id } },
    });

    if (existing && existing.status === LearningSubmissionStatus.GRADED) {
      throw new BadRequestException(
        'This assignment has already been evaluated and cannot be overwritten',
      );
    }

    const nextStatus = isPastDeadline
      ? LearningSubmissionStatus.LATE
      : LearningSubmissionStatus.SUBMITTED;

    const submission = await this.prisma.learningSubmission.upsert({
      where: { activityId_studentId: { activityId, studentId: student.id } },
      update: {
        submissionText: input.submissionText?.trim() || null,
        attachmentFileId: input.attachmentFileId || null,
        status: nextStatus,
        isLate: isPastDeadline,
        attemptNumber: { increment: 1 },
        submittedAt: new Date(),
      },
      create: {
        activityId,
        studentId: student.id,
        submissionText: input.submissionText?.trim() || null,
        attachmentFileId: input.attachmentFileId || null,
        status: nextStatus,
        isLate: isPastDeadline,
        submittedAt: new Date(),
      },
    });

    await this.notifications.create({
      schoolId: student.school.id,
      recipientId: activity.teacher.userId,
      type: 'ASSIGNMENT_SUBMISSION_RECEIVED',
      title: `New Submission: ${activity.title}`,
      message: `A student submitted work for "${activity.title}"${isPastDeadline ? ' (Late)' : ''}.`,
      entityType: 'LearningSubmission',
      entityId: submission.id,
    });

    await this.audit.log({
      schoolId: student.school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'STUDENT_ASSIGNMENT_SUBMITTED',
      entityType: 'LearningSubmission',
      entityId: submission.id,
      summary: `Submitted work for "${activity.title}"`,
    });

    return submission;
  }

  async submitQuizAttempt(
    student: StudentContext,
    activityId: string,
    answers: Record<string, unknown>,
  ) {
    const activity = await this.prisma.learningActivity.findFirst({
      where: {
        id: activityId,
        schoolId: student.school.id,
        activityType: 'QUIZ',
        status: { in: [LearningActivityStatus.ACTIVE, LearningActivityStatus.PUBLISHED] },
      },
      include: {
        teacher: { select: { userId: true } },
        quizQuestions: { orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!activity) throw new NotFoundException('Active quiz not found');
    const now = new Date();
    if (activity.startDate > now) {
      throw new BadRequestException('This quiz has not started yet');
    }
    if (activity.deadline < now) {
      throw new BadRequestException('Quiz deadline has passed');
    }

    const count = await this.prisma.quizAttempt.count({
      where: { activityId, studentId: student.id },
    });
    if (count >= activity.maxAttempts) {
      throw new BadRequestException(`Maximum quiz attempts (${activity.maxAttempts}) reached`);
    }

    const { autoScore, maxPossibleScore, hasSubjective } =
      activity.quizQuestions.length > 0
        ? TeacherQuizzesService.scoreObjectiveAnswers(activity.quizQuestions, answers)
        : { autoScore: 0, maxPossibleScore: activity.maxMarks ?? 0, hasSubjective: true };

    const immediateRelease =
      !hasSubjective && activity.resultReleasePolicy === QuizResultReleasePolicy.IMMEDIATE;

    const attempt = await this.prisma.quizAttempt.create({
      data: {
        activityId,
        studentId: student.id,
        attemptNumber: count + 1,
        answers: answers as Prisma.InputJsonValue,
        autoScore,
        maxPossibleScore,
        score: hasSubjective ? null : autoScore,
        status: hasSubjective ? 'PENDING_REVIEW' : 'AUTO_GRADED',
        isReleased: immediateRelease,
        submittedAt: now,
      },
    });

    await this.notifications.create({
      schoolId: student.school.id,
      recipientId: activity.teacher.userId,
      type: 'QUIZ_ATTEMPT_SUBMITTED',
      title: `Quiz Attempt: ${activity.title}`,
      message: `A student completed Attempt #${attempt.attemptNumber} for "${activity.title}".`,
      entityType: 'QuizAttempt',
      entityId: attempt.id,
    });

    return {
      id: attempt.id,
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      isReleased: attempt.isReleased,
      score: attempt.isReleased ? attempt.score : null,
      maxPossibleScore: attempt.maxPossibleScore,
      submittedAt: attempt.submittedAt,
    };
  }

  // ---- Module 11: Leaderboard (Strictly Server-Derived Points) ----

  async getLeaderboard(
    student: StudentContext,
    scope: 'OVERALL' | 'SCHOOL' | 'MONTHLY' = 'SCHOOL',
  ) {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const where: Prisma.LeaderboardPointTransactionWhereInput = {
      ...(scope === 'SCHOOL' ? { schoolId: student.school.id } : {}),
      ...(scope === 'MONTHLY' ? { awardedAt: { gte: monthStart } } : {}),
    };

    const grouped = await this.prisma.leaderboardPointTransaction.groupBy({
      by: ['studentId'],
      where,
      _sum: { points: true },
      orderBy: { _sum: { points: 'desc' } },
      take: 50,
    });

    const studentIds = grouped.map((g) => g.studentId);
    const profiles = await this.prisma.studentProfile.findMany({
      where: { id: { in: studentIds } },
      select: {
        id: true,
        username: true,
        user: { select: { fullName: true } },
        school: { select: { name: true } },
        _count: { select: { achievements: { where: { status: 'VERIFIED' } } } },
      },
    });
    const map = new Map(profiles.map((p) => [p.id, p]));

    const myHistory = await this.prisma.leaderboardPointTransaction.findMany({
      where: { studentId: student.id },
      orderBy: { awardedAt: 'desc' },
      take: 30,
    });

    const rankings = grouped.map((row, idx) => {
      const p = map.get(row.studentId);
      return {
        rank: idx + 1,
        studentId: row.studentId,
        displayName: p?.user.fullName || p?.username || 'Student',
        schoolName: p?.school?.name ?? null,
        points: row._sum.points ?? 0,
        verifiedAchievements: p?._count.achievements ?? 0,
        isMe: row.studentId === student.id,
      };
    });

    return {
      scope,
      rankings,
      myRank: rankings.find((r) => r.isMe)?.rank ?? null,
      myTransactions: myHistory,
    };
  }

  // ---- Module 12: Special Experiences (4 Distinct Workflows, Zero Fake Data) ----

  async listExperiences(student: StudentContext, type?: SpecialExperienceType) {
    const experiences = await this.prisma.specialExperience.findMany({
      where: {
        status: { in: [SpecialExperienceStatus.PUBLISHED, SpecialExperienceStatus.CLOSED] },
        ...(type ? { experienceType: type } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        participations: { where: { studentId: student.id }, take: 1 },
      },
    });

    return {
      experiences: experiences.map((e) => ({
        id: e.id,
        experienceType: e.experienceType,
        title: e.title,
        category: e.category,
        summary: e.summary,
        promptData: e.promptData,
        rules: e.rules,
        evaluationCriteria: e.evaluationCriteria,
        participationType: e.participationType,
        timeLimitMinutes: e.timeLimitMinutes,
        submissionDeadline: e.submissionDeadline,
        status: e.status,
        myParticipation: e.participations[0] ?? null,
      })),
    };
  }

  async participateExperience(
    student: StudentContext,
    actor: AuthenticatedUser,
    experienceId: string,
    input: {
      teamName?: string;
      responseText?: string;
      responseData?: Record<string, unknown>;
      submit?: boolean;
    },
  ) {
    const exp = await this.prisma.specialExperience.findUnique({ where: { id: experienceId } });
    if (!exp || exp.status !== SpecialExperienceStatus.PUBLISHED) {
      throw new NotFoundException('Published experience not found');
    }
    if (exp.submissionDeadline && exp.submissionDeadline < new Date()) {
      throw new BadRequestException('Experience submission deadline has passed');
    }

    const entry = await this.prisma.specialExperienceParticipation.upsert({
      where: { experienceId_studentId: { experienceId, studentId: student.id } },
      update: {
        teamName: input.teamName?.trim() || undefined,
        responseText: input.responseText?.trim() || undefined,
        responseData: input.responseData
          ? (input.responseData as Prisma.InputJsonValue)
          : undefined,
        status: input.submit ? 'SUBMITTED' : 'STARTED',
        submittedAt: input.submit ? new Date() : undefined,
      },
      create: {
        experienceId,
        schoolId: student.school.id,
        studentId: student.id,
        teamName: input.teamName?.trim() || null,
        responseText: input.responseText?.trim() || null,
        responseData: (input.responseData ?? {}) as Prisma.InputJsonValue,
        status: input.submit ? 'SUBMITTED' : 'STARTED',
        submittedAt: input.submit ? new Date() : null,
      },
    });

    await this.audit.log({
      schoolId: student.school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: input.submit ? 'SPECIAL_EXPERIENCE_SUBMITTED' : 'SPECIAL_EXPERIENCE_STARTED',
      entityType: 'SpecialExperienceParticipation',
      entityId: entry.id,
      summary: `${input.submit ? 'Submitted' : 'Started'} experience "${exp.title}"`,
    });

    return entry;
  }

  // ---- Module 13: Settings & Consents ----

  async getSettings(student: StudentContext) {
    const [consents, sessions] = await Promise.all([
      this.prisma.parentConsent.findMany({
        where: { studentId: student.id },
        include: { history: { orderBy: { recordedAt: 'desc' } } },
        orderBy: { consentType: 'asc' },
      }),
      this.prisma.refreshSession.findMany({
        where: { userId: student.userId, revokedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
        select: { id: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
      }),
    ]);

    return {
      privacy: {
        profileVisibility: student.profileVisibility,
        projectVisibility: student.projectVisibility,
        achievementVisibility: student.achievementVisibility,
      },
      notifications: {
        notifyAssignments: student.notifyAssignments,
        notifyQuizzes: student.notifyQuizzes,
        notifyClubs: student.notifyClubs,
        notifyCompetitions: student.notifyCompetitions,
        notifyEvents: student.notifyEvents,
        notifyAchievements: student.notifyAchievements,
        notifyMessages: student.notifyMessages,
        notifyAnnouncements: student.notifyAnnouncements,
      },
      schoolInfo: {
        schoolName: student.school.name,
        schoolCode: student.school.code,
        admissionNumber: student.admissionNumber,
        studentClass: student.studentClass,
        section: student.section,
        academicYear: student.academicYear,
        status: student.status,
      },
      consents,
      sessions,
    };
  }

  async updateSettings(
    student: StudentContext,
    input: Partial<{
      profileVisibility: VisibilityScope;
      projectVisibility: VisibilityScope;
      achievementVisibility: VisibilityScope;
      notifyAssignments: boolean;
      notifyQuizzes: boolean;
      notifyClubs: boolean;
      notifyCompetitions: boolean;
      notifyEvents: boolean;
      notifyAchievements: boolean;
      notifyMessages: boolean;
      notifyAnnouncements: boolean;
    }>,
  ) {
    return this.prisma.studentProfile.update({
      where: { id: student.id },
      data: input,
      select: {
        profileVisibility: true,
        projectVisibility: true,
        achievementVisibility: true,
        notifyAssignments: true,
        notifyQuizzes: true,
        notifyClubs: true,
        notifyCompetitions: true,
        notifyEvents: true,
        notifyAchievements: true,
        notifyMessages: true,
        notifyAnnouncements: true,
      },
    });
  }

  async changePassword(student: StudentContext, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: student.userId },
      select: { id: true, passwordHash: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const valid = await this.passwordService.verify(user.passwordHash, currentPassword);
    if (!valid) throw new UnauthorizedException('Current password is incorrect');

    const passwordHash = await this.passwordService.hash(newPassword);
    await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    return { changed: true };
  }

  async revokeSession(student: StudentContext, sessionId: string) {
    const s = await this.prisma.refreshSession.findFirst({
      where: { id: sessionId, userId: student.userId, revokedAt: null },
    });
    if (!s) throw new NotFoundException('Active session not found');
    await this.prisma.refreshSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
    return { revoked: true };
  }
}
