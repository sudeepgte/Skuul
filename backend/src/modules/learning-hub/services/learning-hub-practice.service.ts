import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { LearningResourceStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { StudentContext } from '../../student-portal/student-context.decorators';
import type { SuperAdminContext } from '../../super-admin/super-admin.guard';
import { TeacherQuizzesService } from '../../teacher-portal/services/teacher-quizzes.service';
import { isClassEligible } from '../class-eligibility.util';
import {
  CreatePracticeQuizDto,
  PracticeQuestionDto,
  SubmitPracticeQuizDto,
} from '../dto/learning-hub.dto';
import { LearningHubCatalogService } from './learning-hub-catalog.service';

/**
 * Strictly separate platform Practice Quiz service.
 * Never reads from or writes to formal teacher `QuizAttempt` / `LearningActivity` grades.
 */
@Injectable()
export class LearningHubPracticeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: LearningHubCatalogService,
  ) {}

  // ---- Super Admin CRUD ----
  async listAdmin() {
    return {
      quizzes: await this.prisma.practiceQuiz.findMany({
        orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
        include: { _count: { select: { questions: true, attempts: true } } },
      }),
    };
  }

  async getAdminById(id: string) {
    const quiz = await this.prisma.practiceQuiz.findUnique({
      where: { id },
      include: {
        questions: { orderBy: { sortOrder: 'asc' } },
        _count: { select: { attempts: true } },
      },
    });
    if (!quiz) throw new NotFoundException('Practice quiz not found');
    return quiz;
  }

  async create(actor: SuperAdminContext, dto: CreatePracticeQuizDto) {
    const status = dto.status ?? LearningResourceStatus.DRAFT;
    const quiz = await this.prisma.practiceQuiz.create({
      data: {
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        instructions: dto.instructions?.trim() || null,
        subjectId: dto.subjectId || null,
        subjectName: dto.subjectName.trim(),
        topic: dto.topic?.trim() || null,
        targetClasses: (dto.targetClasses ?? []).map((c) => c.trim()).filter(Boolean),
        difficulty: dto.difficulty ?? 'BEGINNER',
        durationMinutes: dto.durationMinutes ?? null,
        maxAttempts: dto.maxAttempts ?? 5,
        passPercent: dto.passPercent ?? 60,
        totalMarks: dto.totalMarks ?? null,
        randomizeQuestions: Boolean(dto.randomizeQuestions),
        showExplanations: dto.showExplanations ?? true,
        isFeatured: Boolean(dto.isFeatured),
        visibility: dto.visibility ?? 'PUBLIC',
        status,
        authorId: actor.userId,
        publishedAt: status === LearningResourceStatus.PUBLISHED ? new Date() : null,
        ...(dto.questions && dto.questions.length > 0
          ? {
              questions: {
                create: dto.questions.map((q, idx) => ({
                  questionText: q.questionText.trim(),
                  questionType: q.questionType ?? 'MULTIPLE_CHOICE',
                  imageFileId: q.imageFileId || null,
                  imageUrl: q.imageUrl?.trim() || null,
                  options: q.options ?? [],
                  correctAnswer: q.correctAnswer ?? Prisma.JsonNull,
                  explanation: q.explanation?.trim() || null,
                  marks: q.marks ?? 1,
                  sortOrder: q.sortOrder ?? idx,
                })),
              },
            }
          : {}),
      },
      include: { questions: { orderBy: { sortOrder: 'asc' } } },
    });

    await this.catalog.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'PRACTICE_QUIZ_CREATED',
      entityType: 'PracticeQuiz',
      entityId: quiz.id,
      summary: `Created practice quiz "${quiz.title}" (${quiz.status})`,
    });

    return quiz;
  }

  async updateStatus(actor: SuperAdminContext, id: string, status: LearningResourceStatus) {
    const existing = await this.prisma.practiceQuiz.findUnique({
      where: { id },
      include: { _count: { select: { questions: true } } },
    });
    if (!existing) throw new NotFoundException('Practice quiz not found');
    if (status === LearningResourceStatus.PUBLISHED && existing._count.questions === 0) {
      throw new BadRequestException('Cannot publish a practice quiz with zero questions');
    }
    const updated = await this.prisma.practiceQuiz.update({
      where: { id },
      data: {
        status,
        ...(status === LearningResourceStatus.PUBLISHED ? { publishedAt: new Date() } : {}),
      },
    });
    await this.catalog.logAudit({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'PRACTICE_QUIZ_STATUS_UPDATED',
      entityType: 'PracticeQuiz',
      entityId: id,
      summary: `Updated practice quiz "${existing.title}" status to ${status}`,
    });
    return updated;
  }

  async addQuestion(quizId: string, dto: PracticeQuestionDto) {
    const quiz = await this.prisma.practiceQuiz.findUnique({ where: { id: quizId } });
    if (!quiz) throw new NotFoundException('Practice quiz not found');
    const count = await this.prisma.practiceQuestion.count({ where: { quizId } });
    return this.prisma.practiceQuestion.create({
      data: {
        quizId,
        questionText: dto.questionText.trim(),
        questionType: dto.questionType ?? 'MULTIPLE_CHOICE',
        imageFileId: dto.imageFileId || null,
        imageUrl: dto.imageUrl?.trim() || null,
        options: dto.options ?? [],
        correctAnswer: dto.correctAnswer ?? Prisma.JsonNull,
        explanation: dto.explanation?.trim() || null,
        marks: dto.marks ?? 1,
        sortOrder: dto.sortOrder ?? count,
      },
    });
  }

  async deleteQuestion(quizId: string, questionId: string) {
    const q = await this.prisma.practiceQuestion.findFirst({ where: { id: questionId, quizId } });
    if (!q) throw new NotFoundException('Practice question not found');
    await this.prisma.practiceQuestion.delete({ where: { id: questionId } });
    return { deleted: true };
  }

  // ---- Student Practice Quiz Workflow ----
  private isEligible(student: StudentContext, targetClasses: string[]): boolean {
    return isClassEligible(student.studentClass, targetClasses);
  }

  async listForStudent(student: StudentContext, params: { subject?: string; search?: string }) {
    const quizzes = await this.prisma.practiceQuiz.findMany({
      where: {
        status: LearningResourceStatus.PUBLISHED,
        ...(params.subject
          ? { subjectName: { equals: params.subject.trim(), mode: 'insensitive' } }
          : {}),
        ...(params.search?.trim()
          ? { title: { contains: params.search.trim(), mode: 'insensitive' } }
          : {}),
      },
      orderBy: [{ isFeatured: 'desc' }, { publishedAt: 'desc' }],
      include: {
        _count: { select: { questions: true } },
        attempts: {
          where: { studentId: student.id },
          orderBy: { attemptNumber: 'desc' },
          select: {
            id: true,
            attemptNumber: true,
            status: true,
            score: true,
            maxPossibleScore: true,
            percentage: true,
            passed: true,
            submittedAt: true,
          },
        },
      },
    });

    return {
      quizzes: quizzes
        .filter((q) => this.isEligible(student, q.targetClasses))
        .map((q) => ({
          id: q.id,
          title: q.title,
          description: q.description,
          instructions: q.instructions,
          subjectName: q.subjectName,
          topic: q.topic,
          difficulty: q.difficulty,
          durationMinutes: q.durationMinutes,
          maxAttempts: q.maxAttempts,
          passPercent: q.passPercent,
          isFeatured: q.isFeatured,
          questionCount: q._count.questions,
          attemptsCount: q.attempts.length,
          latestAttempt: q.attempts[0] ?? null,
          attempts: q.attempts,
        })),
    };
  }

  async startAttempt(student: StudentContext, quizId: string) {
    const quiz = await this.prisma.practiceQuiz.findUnique({
      where: { id: quizId },
      include: {
        questions: {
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
    if (
      !quiz ||
      quiz.status !== LearningResourceStatus.PUBLISHED ||
      !this.isEligible(student, quiz.targetClasses)
    ) {
      throw new NotFoundException('Practice quiz not found or unavailable');
    }

    const existingAttempts = await this.prisma.practiceQuizAttempt.count({
      where: { quizId, studentId: student.id },
    });
    if (existingAttempts >= quiz.maxAttempts) {
      throw new BadRequestException(`Maximum practice attempts (${quiz.maxAttempts}) reached`);
    }

    const now = new Date();
    const expiresAt = quiz.durationMinutes
      ? new Date(now.getTime() + quiz.durationMinutes * 60_000)
      : null;

    const attempt = await this.prisma.practiceQuizAttempt.create({
      data: {
        quizId,
        studentId: student.id,
        attemptNumber: existingAttempts + 1,
        status: 'IN_PROGRESS',
        startedAt: now,
        expiresAt,
      },
    });

    // Never expose correctAnswer or explanation before submission.
    return {
      attempt: {
        id: attempt.id,
        attemptNumber: attempt.attemptNumber,
        startedAt: attempt.startedAt,
        expiresAt: attempt.expiresAt,
      },
      quiz: {
        id: quiz.id,
        title: quiz.title,
        instructions: quiz.instructions,
        durationMinutes: quiz.durationMinutes,
        passPercent: quiz.passPercent,
        questions: quiz.questions.map((q) => ({
          id: q.id,
          questionText: q.questionText,
          questionType: q.questionType,
          options: q.options,
          marks: q.marks,
          sortOrder: q.sortOrder,
        })),
      },
    };
  }

  async submitAttempt(student: StudentContext, quizId: string, dto: SubmitPracticeQuizDto) {
    const quiz = await this.prisma.practiceQuiz.findUnique({
      where: { id: quizId },
      include: { questions: { orderBy: { sortOrder: 'asc' } } },
    });
    if (
      !quiz ||
      quiz.status !== LearningResourceStatus.PUBLISHED ||
      !this.isEligible(student, quiz.targetClasses)
    ) {
      throw new NotFoundException('Practice quiz not found or unavailable');
    }

    const now = new Date();
    let attempt;
    if (dto.attemptId) {
      attempt = await this.prisma.practiceQuizAttempt.findFirst({
        where: { id: dto.attemptId, quizId, studentId: student.id },
      });
      if (!attempt) throw new NotFoundException('Practice attempt not found');
      if (attempt.status === 'SUBMITTED') {
        throw new BadRequestException('This practice attempt was already submitted');
      }
      if (attempt.expiresAt && now.getTime() > attempt.expiresAt.getTime() + 30_000) {
        throw new BadRequestException('Time limit for this practice attempt has expired');
      }
    } else {
      const count = await this.prisma.practiceQuizAttempt.count({
        where: { quizId, studentId: student.id },
      });
      if (count >= quiz.maxAttempts) {
        throw new BadRequestException(`Maximum practice attempts (${quiz.maxAttempts}) reached`);
      }
      attempt = await this.prisma.practiceQuizAttempt.create({
        data: {
          quizId,
          studentId: student.id,
          attemptNumber: count + 1,
          status: 'IN_PROGRESS',
          startedAt: now,
        },
      });
    }

    const { autoScore, maxPossibleScore } = TeacherQuizzesService.scoreObjectiveAnswers(
      quiz.questions,
      dto.answers,
    );
    const percentage =
      maxPossibleScore > 0 ? Math.round((autoScore / maxPossibleScore) * 100) : 0;
    const passed = percentage >= quiz.passPercent;

    const updated = await this.prisma.practiceQuizAttempt.update({
      where: { id: attempt.id },
      data: {
        answers: dto.answers as Prisma.InputJsonValue,
        score: autoScore,
        maxPossibleScore,
        percentage,
        passed,
        status: 'SUBMITTED',
        submittedAt: now,
      },
    });

    // After submission, return explanations & answer review strictly for practice learning.
    return {
      attempt: updated,
      review: quiz.questions.map((q) => ({
        id: q.id,
        questionText: q.questionText,
        questionType: q.questionType,
        marks: q.marks,
        yourAnswer: dto.answers[q.id] ?? null,
        correctAnswer: q.correctAnswer,
        explanation: quiz.showExplanations !== false ? q.explanation : null,
      })),
    };
  }
}
