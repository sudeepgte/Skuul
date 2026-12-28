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

  private isStudentTargeted(
    student: StudentContext,
    activity: { targetClass: string; targetSection: string | null },
  ): boolean {
    const classMatch =
      !student.studentClass ||
      activity.targetClass.trim().toLowerCase() === student.studentClass.trim().toLowerCase();
    const sectionMatch =
      !activity.targetSection ||
      (Boolean(student.section) &&
        activity.targetSection.trim().toLowerCase() === student.section!.trim().toLowerCase());
    return classMatch && sectionMatch;
  }

  async getLearningHub(student: StudentContext) {
    const visibleStatuses: LearningActivityStatus[] = [
      LearningActivityStatus.ACTIVE,
      LearningActivityStatus.PUBLISHED,
      LearningActivityStatus.CLOSED,
      LearningActivityStatus.EVALUATED,
      LearningActivityStatus.RESULTS_RELEASED,
    ];

    const [activities, bookmarks] = await Promise.all([
      this.prisma.learningActivity.findMany({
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
              correctAnswer: true,
              explanation: true,
            },
          },
          quizAttempts: {
            where: { studentId: student.id },
            orderBy: { attemptNumber: 'desc' },
          },
        },
      }),
      this.prisma.learningBookmark.findMany({
        where: { studentId: student.id },
        select: { activityId: true },
      }),
    ]);

    const bookmarkedSet = new Set(bookmarks.map((b) => b.activityId));
    const now = new Date();

    const mapped = activities.map((a) => {
      const sub = a.submissions[0] ?? null;
      const canSeeAnswers = a.resultsReleased;
      const latestAttempt = a.quizAttempts[0] ?? null;
      const isPastDeadline = a.deadline < now;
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
        lateSubmissionPolicy: a.lateSubmissionPolicy,
        resultsReleased: a.resultsReleased,
        isBookmarked: bookmarkedSet.has(a.id),
        teacherName: a.teacher.user.fullName || a.teacher.user.email,
        targetClass: a.targetClass,
        targetSection: a.targetSection,
        startDate: a.startDate,
        deadline: a.deadline,
        status: a.status,
        isPastDeadline,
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
              evaluatedAt: sub.feedbackReleased ? sub.evaluatedAt : null,
            }
          : null,
        quizQuestions: a.quizQuestions.map((q) => ({
          id: q.id,
          questionText: q.questionText,
          questionType: q.questionType,
          options: q.options,
          marks: q.marks,
          sortOrder: q.sortOrder,
          ...(canSeeAnswers ? { correctAnswer: q.correctAnswer, explanation: q.explanation } : {}),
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
    });

    const materials = mapped.filter((m) => m.activityType === 'MATERIAL');
    const assignments = mapped.filter(
      (m) =>
        m.activityType === 'ASSIGNMENT' ||
        m.activityType === 'PROJECT' ||
        m.activityType === 'WORKSHEET',
    );
    const quizzes = mapped.filter((m) => m.activityType === 'QUIZ');

    const isDoneSubmission = (s: (typeof mapped)[number]['submission']) =>
      s?.status === LearningSubmissionStatus.SUBMITTED ||
      s?.status === LearningSubmissionStatus.LATE ||
      s?.status === LearningSubmissionStatus.GRADED;

    const completedAssignments = assignments.filter((a) => isDoneSubmission(a.submission)).length;
    const overdueAssignments = assignments.filter(
      (a) => a.isPastDeadline && !isDoneSubmission(a.submission),
    ).length;
    const pendingAssignments = assignments.length - completedAssignments;
    const completedQuizzes = quizzes.filter((q) => q.quizAttemptsCount > 0).length;

    const releasedQuizPercents = quizzes
      .map((q) => q.latestQuizAttempt)
      .filter((att): att is NonNullable<typeof att> =>
        Boolean(
          att?.isReleased && att.score !== null && att.maxPossibleScore && att.maxPossibleScore > 0,
        ),
      )
      .map((att) => ((att.score ?? 0) / (att.maxPossibleScore ?? 1)) * 100);

    const averageQuizScore =
      releasedQuizPercents.length > 0
        ? Math.round(
            releasedQuizPercents.reduce((sum, v) => sum + v, 0) / releasedQuizPercents.length,
          )
        : null;

    const subjectMap = new Map<string, { subject: string; total: number; completed: number }>();
    for (const item of mapped) {
      if (item.activityType === 'MATERIAL') continue;
      const cur = subjectMap.get(item.subject) ?? { subject: item.subject, total: 0, completed: 0 };
      cur.total += 1;
      if (isDoneSubmission(item.submission) || item.quizAttemptsCount > 0) {
        cur.completed += 1;
      }
      subjectMap.set(item.subject, cur);
    }

    const completedTotal = completedAssignments + completedQuizzes;
    const actionableTotal = assignments.length + quizzes.length;

    return {
      activities: mapped,
      calendar: [...assignments, ...quizzes]
        .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
        .map((a) => ({
          id: a.id,
          title: a.title,
          activityType: a.activityType,
          subject: a.subject,
          deadline: a.deadline,
          isPastDeadline: a.isPastDeadline,
          status: a.submission?.status ?? (a.quizAttemptsCount > 0 ? 'SUBMITTED' : 'PENDING'),
        })),
      progress: {
        total: actionableTotal,
        completed: completedTotal,
        pending: Math.max(0, actionableTotal - completedTotal),
        totalMaterials: materials.length,
        totalAssignments: assignments.length,
        completedAssignments,
        pendingAssignments,
        overdueAssignments,
        totalQuizzes: quizzes.length,
        completedQuizzes,
        averageQuizScore,
        bookmarkedCount: mapped.filter((m) => m.isBookmarked).length,
        subjectProgress: Array.from(subjectMap.values()),
      },
    };
  }

  async bookmarkActivity(student: StudentContext, activityId: string) {
    const activity = await this.prisma.learningActivity.findFirst({
      where: { id: activityId, schoolId: student.school.id },
      select: { id: true, targetClass: true, targetSection: true },
    });
    if (!activity || !this.isStudentTargeted(student, activity)) {
      throw new NotFoundException('Learning activity not found in your class');
    }
    await this.prisma.learningBookmark.upsert({
      where: { studentId_activityId: { studentId: student.id, activityId } },
      update: {},
      create: { studentId: student.id, activityId },
    });
    return { bookmarked: true, activityId };
  }

  async unbookmarkActivity(student: StudentContext, activityId: string) {
    await this.prisma.learningBookmark.deleteMany({
      where: { studentId: student.id, activityId },
    });
    return { bookmarked: false, activityId };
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
    if (!activity || !this.isStudentTargeted(student, activity)) {
      throw new NotFoundException('Active learning activity not found in your class');
    }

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

  async startQuizAttempt(student: StudentContext, activityId: string) {
    const activity = await this.prisma.learningActivity.findFirst({
      where: {
        id: activityId,
        schoolId: student.school.id,
        activityType: 'QUIZ',
        status: { in: [LearningActivityStatus.ACTIVE, LearningActivityStatus.PUBLISHED] },
      },
      include: {
        quizQuestions: {
          orderBy: { sortOrder: 'asc' },
          select: {
            id: true,
            questionText: true,
            questionType: true,
            options: true,
            marks: true,
            sortOrder: true,
          },
        },
      },
    });
    if (!activity || !this.isStudentTargeted(student, activity)) {
      throw new NotFoundException('Active quiz not found in your class');
    }
    const now = new Date();
    if (activity.startDate > now) {
      throw new BadRequestException('This quiz has not started yet');
    }
    if (activity.deadline < now) {
      throw new BadRequestException('Quiz deadline has passed');
    }

    const existing = await this.prisma.quizAttempt.findFirst({
      where: { activityId, studentId: student.id, status: 'IN_PROGRESS' },
      orderBy: { attemptNumber: 'desc' },
    });
    if (existing) {
      return {
        attempt: {
          id: existing.id,
          attemptNumber: existing.attemptNumber,
          startedAt: existing.startedAt,
          expiresAt: existing.expiresAt,
        },
        questions: activity.quizQuestions,
      };
    }

    const count = await this.prisma.quizAttempt.count({
      where: { activityId, studentId: student.id },
    });
    if (count >= activity.maxAttempts) {
      throw new BadRequestException(`Maximum quiz attempts (${activity.maxAttempts}) reached`);
    }

    const durationExpires = activity.durationMinutes
      ? new Date(now.getTime() + activity.durationMinutes * 60_000)
      : activity.deadline;
    const expiresAt = durationExpires < activity.deadline ? durationExpires : activity.deadline;

    const attempt = await this.prisma.quizAttempt.create({
      data: {
        activityId,
        studentId: student.id,
        attemptNumber: count + 1,
        status: 'IN_PROGRESS',
        startedAt: now,
        expiresAt,
      },
    });

    return {
      attempt: {
        id: attempt.id,
        attemptNumber: attempt.attemptNumber,
        startedAt: attempt.startedAt,
        expiresAt: attempt.expiresAt,
      },
      questions: activity.quizQuestions,
    };
  }

  async submitQuizAttempt(
    student: StudentContext,
    activityId: string,
    answers: Record<string, unknown>,
    attemptId?: string,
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
    if (!activity || !this.isStudentTargeted(student, activity)) {
      throw new NotFoundException('Active quiz not found in your class');
    }
    const now = new Date();
    if (activity.startDate > now) {
      throw new BadRequestException('This quiz has not started yet');
    }
    if (activity.deadline < now) {
      throw new BadRequestException('Quiz deadline has passed');
    }

    const { autoScore, maxPossibleScore, hasSubjective } =
      activity.quizQuestions.length > 0
        ? TeacherQuizzesService.scoreObjectiveAnswers(activity.quizQuestions, answers)
        : { autoScore: 0, maxPossibleScore: activity.maxMarks ?? 0, hasSubjective: true };

    const immediateRelease =
      !hasSubjective && activity.resultReleasePolicy === QuizResultReleasePolicy.IMMEDIATE;

    let attempt;
    if (attemptId) {
      const existing = await this.prisma.quizAttempt.findFirst({
        where: { id: attemptId, activityId, studentId: student.id },
      });
      if (!existing) throw new NotFoundException('Quiz attempt not found');
      if (existing.status !== 'IN_PROGRESS') {
        throw new BadRequestException('This quiz attempt has already been submitted');
      }
      if (existing.expiresAt && now.getTime() > existing.expiresAt.getTime() + 30_000) {
        throw new BadRequestException('Quiz time limit has expired');
      }
      attempt = await this.prisma.quizAttempt.update({
        where: { id: existing.id },
        data: {
          answers: answers as Prisma.InputJsonValue,
          autoScore,
          maxPossibleScore,
          score: hasSubjective ? null : autoScore,
          status: hasSubjective ? 'PENDING_REVIEW' : 'AUTO_GRADED',
          isReleased: immediateRelease,
          submittedAt: now,
        },
      });
    } else {
      const count = await this.prisma.quizAttempt.count({
        where: { activityId, studentId: student.id },
      });
      if (count >= activity.maxAttempts) {
        throw new BadRequestException(`Maximum quiz attempts (${activity.maxAttempts}) reached`);
      }
      attempt = await this.prisma.quizAttempt.create({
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
    }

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
