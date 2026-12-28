import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  LearningActivityStatus,
  LearningActivityType,
  Prisma,
  QuizQuestionType,
  QuizResultReleasePolicy,
} from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import {
  CreateQuizDto,
  QuizQuestionInputDto,
  ReviewQuizAttemptDto,
  UpdateQuizDto,
} from '../dto/teacher-portal.dto';
import { TeacherContext } from '../teacher-context.decorators';
import { TeacherScopeService } from './teacher-scope.service';

@Injectable()
export class TeacherQuizzesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeacherScopeService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async list(
    teacher: TeacherContext,
    filters: {
      targetClass?: string;
      subject?: string;
      status?: LearningActivityStatus;
      search?: string;
    },
  ) {
    const quizzes = await this.prisma.learningActivity.findMany({
      where: {
        schoolId: teacher.schoolId,
        teacherId: teacher.id,
        activityType: LearningActivityType.QUIZ,
        ...(filters.targetClass
          ? { targetClass: { equals: filters.targetClass, mode: 'insensitive' } }
          : {}),
        ...(filters.subject ? { subject: { contains: filters.subject, mode: 'insensitive' } } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.search ? { title: { contains: filters.search, mode: 'insensitive' } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { quizQuestions: true, quizAttempts: true } },
      },
    });

    return { quizzes };
  }

  async getById(teacher: TeacherContext, quizId: string) {
    await this.scope.assertActivityOwner(teacher, quizId);
    const quiz = await this.prisma.learningActivity.findUnique({
      where: { id: quizId },
      include: {
        quizQuestions: { orderBy: { sortOrder: 'asc' } },
        quizAttempts: {
          orderBy: [{ submittedAt: 'desc' }, { attemptNumber: 'desc' }],
          include: {
            student: {
              select: {
                id: true,
                studentId: true,
                admissionNumber: true,
                studentClass: true,
                section: true,
                user: { select: { id: true, fullName: true } },
              },
            },
            reviews: true,
          },
        },
      },
    });
    return quiz;
  }

  async create(teacher: TeacherContext, actor: AuthenticatedUser, dto: CreateQuizDto) {
    await this.scope.assertAssignedClass(
      teacher,
      dto.targetClass,
      dto.targetSection ?? null,
      dto.subject,
    );

    const startDate = new Date(dto.startDate);
    const deadline = new Date(dto.deadline);
    if (deadline <= startDate) {
      throw new BadRequestException('End date must be after start date');
    }

    const totalMarksFromQuestions = (dto.questions ?? []).reduce(
      (sum, q) => sum + (q.marks || 0),
      0,
    );
    const maxMarks = dto.maxMarks ?? (totalMarksFromQuestions > 0 ? totalMarksFromQuestions : 100);
    const totalEligible = await this.scope.countEligibleStudents(
      teacher.schoolId,
      dto.targetClass,
      dto.targetSection ?? null,
    );

    const status = dto.status ?? LearningActivityStatus.DRAFT;
    const isPublished =
      status === LearningActivityStatus.PUBLISHED ||
      status === LearningActivityStatus.ACTIVE ||
      status === LearningActivityStatus.SCHEDULED;

    const quiz = await this.prisma.learningActivity.create({
      data: {
        schoolId: teacher.schoolId,
        teacherId: teacher.id,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        instructions: dto.instructions?.trim() || null,
        activityType: LearningActivityType.QUIZ,
        subject: dto.subject.trim(),
        topic: dto.topic?.trim() || null,
        targetClass: dto.targetClass.trim(),
        targetSection: dto.targetSection?.trim() || null,
        academicYear: dto.academicYear?.trim() || null,
        startDate,
        deadline,
        durationMinutes: dto.durationMinutes ?? 30,
        maxMarks,
        passingMarks: dto.passingMarks ?? null,
        maxAttempts: dto.maxAttempts ?? 1,
        randomizeQuestions: Boolean(dto.randomizeQuestions),
        resultReleasePolicy: dto.resultReleasePolicy ?? QuizResultReleasePolicy.MANUAL,
        resultsReleased: false,
        totalEligible,
        status,
        publishedAt: isPublished ? new Date() : null,
        ...(dto.questions && dto.questions.length > 0
          ? {
              quizQuestions: {
                create: dto.questions.map((q, idx) => ({
                  questionText: q.questionText.trim(),
                  questionType: q.questionType,
                  options: q.options ?? [],
                  correctAnswer: q.correctAnswer ?? Prisma.JsonNull,
                  marks: q.marks,
                  explanation: q.explanation?.trim() || null,
                  sortOrder: q.sortOrder ?? idx,
                })),
              },
            }
          : {}),
      },
      include: { quizQuestions: { orderBy: { sortOrder: 'asc' } } },
    });

    if (isPublished) {
      await this.notifyStudentsPublished(teacher, quiz);
    }

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'QUIZ_CREATED',
      entityType: 'LearningActivity',
      entityId: quiz.id,
      summary: `Created quiz "${quiz.title}" (${status}) with ${quiz.quizQuestions.length} questions`,
    });

    return quiz;
  }

  async update(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    quizId: string,
    dto: UpdateQuizDto,
  ) {
    const existing = await this.scope.assertActivityOwner(teacher, quizId);
    const becomingPublished =
      existing.status === LearningActivityStatus.DRAFT &&
      (dto.status === LearningActivityStatus.PUBLISHED ||
        dto.status === LearningActivityStatus.ACTIVE ||
        dto.status === LearningActivityStatus.SCHEDULED);

    const updated = await this.prisma.learningActivity.update({
      where: { id: quizId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.instructions !== undefined
          ? { instructions: dto.instructions?.trim() || null }
          : {}),
        ...(dto.topic !== undefined ? { topic: dto.topic?.trim() || null } : {}),
        ...(dto.startDate !== undefined ? { startDate: new Date(dto.startDate) } : {}),
        ...(dto.deadline !== undefined ? { deadline: new Date(dto.deadline) } : {}),
        ...(dto.durationMinutes !== undefined ? { durationMinutes: dto.durationMinutes } : {}),
        ...(dto.passingMarks !== undefined ? { passingMarks: dto.passingMarks } : {}),
        ...(dto.maxAttempts !== undefined ? { maxAttempts: dto.maxAttempts } : {}),
        ...(dto.randomizeQuestions !== undefined
          ? { randomizeQuestions: dto.randomizeQuestions }
          : {}),
        ...(dto.resultReleasePolicy !== undefined
          ? { resultReleasePolicy: dto.resultReleasePolicy }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(becomingPublished ? { publishedAt: new Date() } : {}),
      },
    });

    if (becomingPublished) {
      await this.notifyStudentsPublished(teacher, updated);
    }

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'QUIZ_UPDATED',
      entityType: 'LearningActivity',
      entityId: quizId,
      summary: `Updated quiz "${updated.title}" (status: ${updated.status})`,
    });

    return updated;
  }

  async addQuestion(teacher: TeacherContext, quizId: string, dto: QuizQuestionInputDto) {
    await this.scope.assertActivityOwner(teacher, quizId);
    const count = await this.prisma.quizQuestion.count({ where: { activityId: quizId } });
    const created = await this.prisma.quizQuestion.create({
      data: {
        activityId: quizId,
        questionText: dto.questionText.trim(),
        questionType: dto.questionType,
        options: dto.options ?? [],
        correctAnswer: dto.correctAnswer ?? Prisma.JsonNull,
        marks: dto.marks,
        explanation: dto.explanation?.trim() || null,
        sortOrder: dto.sortOrder ?? count,
      },
    });

    // Keep maxMarks synchronized with question totals.
    const agg = await this.prisma.quizQuestion.aggregate({
      where: { activityId: quizId },
      _sum: { marks: true },
    });
    await this.prisma.learningActivity.update({
      where: { id: quizId },
      data: { maxMarks: agg._sum.marks ?? 0 },
    });

    return created;
  }

  async deleteQuestion(teacher: TeacherContext, quizId: string, questionId: string) {
    await this.scope.assertActivityOwner(teacher, quizId);
    const q = await this.prisma.quizQuestion.findFirst({
      where: { id: questionId, activityId: quizId },
    });
    if (!q) throw new NotFoundException('Quiz question not found');
    await this.prisma.quizQuestion.delete({ where: { id: questionId } });

    const agg = await this.prisma.quizQuestion.aggregate({
      where: { activityId: quizId },
      _sum: { marks: true },
    });
    await this.prisma.learningActivity.update({
      where: { id: quizId },
      data: { maxMarks: agg._sum.marks ?? 0 },
    });
    return { deleted: true };
  }

  async reviewAttempt(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    quizId: string,
    attemptId: string,
    dto: ReviewQuizAttemptDto,
  ) {
    const quiz = await this.scope.assertActivityOwner(teacher, quizId);
    const attempt = await this.prisma.quizAttempt.findFirst({
      where: { id: attemptId, activityId: quizId },
      include: { student: { select: { userId: true } } },
    });
    if (!attempt) throw new NotFoundException('Quiz attempt not found');

    const questions = await this.prisma.quizQuestion.findMany({ where: { activityId: quizId } });
    const qMap = new Map(questions.map((q) => [q.id, q]));

    let manualTotal = 0;
    const reviewsToUpsert = dto.questionReviews ?? [];
    for (const r of reviewsToUpsert) {
      const q = qMap.get(r.questionId);
      if (!q)
        throw new BadRequestException(`Question ${r.questionId} does not belong to this quiz`);
      if (r.awardedMarks > q.marks) {
        throw new BadRequestException(
          `Awarded marks (${r.awardedMarks}) exceed question max (${q.marks})`,
        );
      }
      manualTotal += r.awardedMarks;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      for (const r of reviewsToUpsert) {
        await tx.quizAttemptReview.upsert({
          where: { attemptId_questionId: { attemptId, questionId: r.questionId } },
          update: {
            awardedMarks: r.awardedMarks,
            feedback: r.feedback?.trim() || null,
            reviewerId: teacher.id,
            reviewedAt: new Date(),
          },
          create: {
            attemptId,
            questionId: r.questionId,
            reviewerId: teacher.id,
            awardedMarks: r.awardedMarks,
            feedback: r.feedback?.trim() || null,
          },
        });
      }

      const allManual = await tx.quizAttemptReview.aggregate({
        where: { attemptId },
        _sum: { awardedMarks: true },
      });
      const finalManual =
        reviewsToUpsert.length > 0
          ? (allManual._sum.awardedMarks ?? manualTotal)
          : (attempt.manualScore ?? 0);
      const finalTotal = (attempt.autoScore ?? 0) + finalManual;

      return tx.quizAttempt.update({
        where: { id: attemptId },
        data: {
          manualScore: finalManual,
          score: finalTotal,
          feedback: dto.feedback !== undefined ? dto.feedback.trim() : attempt.feedback,
          isReleased: dto.releaseResult !== undefined ? dto.releaseResult : attempt.isReleased,
          status: 'EVALUATED',
          evaluatedById: teacher.id,
          evaluatedAt: new Date(),
        },
      });
    });

    if (dto.releaseResult) {
      await this.notifications.create({
        schoolId: teacher.schoolId,
        recipientId: attempt.student.userId,
        type: 'QUIZ_RESULT_RELEASED',
        title: `Quiz Result Released: ${quiz.title}`,
        message: `Your result for "${quiz.title}" is now available (${updated.score ?? 0}/${updated.maxPossibleScore ?? quiz.maxMarks ?? 0}).`,
        entityType: 'QuizAttempt',
        entityId: attempt.id,
      });
    }

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'QUIZ_ATTEMPT_EVALUATED',
      entityType: 'QuizAttempt',
      entityId: attemptId,
      summary: `Evaluated quiz attempt for "${quiz.title}" (score: ${updated.score})`,
    });

    return updated;
  }

  async releaseAllResults(teacher: TeacherContext, actor: AuthenticatedUser, quizId: string) {
    const quiz = await this.scope.assertActivityOwner(teacher, quizId);
    const attempts = await this.prisma.quizAttempt.findMany({
      where: { activityId: quizId, isReleased: false },
      include: { student: { select: { userId: true } } },
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.quizAttempt.updateMany({
        where: { activityId: quizId },
        data: { isReleased: true },
      });
      await tx.learningActivity.update({
        where: { id: quizId },
        data: { resultsReleased: true, status: LearningActivityStatus.RESULTS_RELEASED },
      });
    });

    const uniqueUserIds = Array.from(new Set(attempts.map((a) => a.student.userId)));
    await this.notifications.createMany(
      uniqueUserIds.map((recipientId) => ({
        schoolId: teacher.schoolId,
        recipientId,
        type: 'QUIZ_RESULT_RELEASED',
        title: `Quiz Results Released: ${quiz.title}`,
        message: `Your results for "${quiz.title}" are now available in the Learning Hub.`,
        entityType: 'LearningActivity',
        entityId: quiz.id,
      })),
    );

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'QUIZ_RESULTS_RELEASED',
      entityType: 'LearningActivity',
      entityId: quizId,
      summary: `Released results for quiz "${quiz.title}" (${attempts.length} attempts)`,
    });

    return { releasedCount: attempts.length };
  }

  static scoreObjectiveAnswers(
    questions: {
      id: string;
      questionType: QuizQuestionType;
      correctAnswer: Prisma.JsonValue;
      marks: number;
    }[],
    answers: Record<string, unknown>,
  ): { autoScore: number; maxPossibleScore: number; hasSubjective: boolean } {
    let autoScore = 0;
    let maxPossibleScore = 0;
    let hasSubjective = false;

    for (const q of questions) {
      maxPossibleScore += q.marks;
      const given = answers[q.id];
      if (
        q.questionType === QuizQuestionType.MULTIPLE_CHOICE ||
        q.questionType === QuizQuestionType.TRUE_FALSE ||
        q.questionType === QuizQuestionType.FILL_IN_THE_BLANKS
      ) {
        const givenStr =
          typeof given === 'string' || typeof given === 'number' || typeof given === 'boolean'
            ? String(given).trim().toLowerCase()
            : '';
        const expectedStr =
          typeof q.correctAnswer === 'string' ||
          typeof q.correctAnswer === 'number' ||
          typeof q.correctAnswer === 'boolean'
            ? String(q.correctAnswer).trim().toLowerCase()
            : '';
        if (givenStr && givenStr === expectedStr) {
          autoScore += q.marks;
        }
      } else if (q.questionType === QuizQuestionType.MULTIPLE_SELECT) {
        const normalizeList = (val: unknown): string[] =>
          Array.isArray(val)
            ? val
                .filter(
                  (x): x is string | number | boolean =>
                    typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean',
                )
                .map((x) => String(x).trim().toLowerCase())
                .sort()
            : [];
        const expected = normalizeList(q.correctAnswer);
        const actual = normalizeList(given);
        if (expected.length > 0 && JSON.stringify(expected) === JSON.stringify(actual)) {
          autoScore += q.marks;
        }
      } else {
        hasSubjective = true;
      }
    }

    return { autoScore, maxPossibleScore, hasSubjective };
  }

  private async notifyStudentsPublished(
    teacher: TeacherContext,
    quiz: {
      id: string;
      title: string;
      subject: string;
      targetClass: string;
      targetSection: string | null;
    },
  ) {
    const recipients = await this.scope.getAssignedStudentUserIdsForTarget(
      teacher.schoolId,
      quiz.targetClass,
      quiz.targetSection,
    );
    await this.notifications.createMany(
      recipients.map((recipientId) => ({
        schoolId: teacher.schoolId,
        recipientId,
        type: 'QUIZ_PUBLISHED',
        title: `New ${quiz.subject} Quiz`,
        message: `"${quiz.title}" is published for Class ${quiz.targetClass}${quiz.targetSection ? '-' + quiz.targetSection : ''}.`,
        entityType: 'LearningActivity',
        entityId: quiz.id,
      })),
    );
  }
}
