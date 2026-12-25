import { ForbiddenException } from '@nestjs/common';
import {
  QuizQuestionType,
  SchoolStatus,
  TeacherStatus,
  UserRole,
} from '@prisma/client';
import { TeacherQuizzesService } from './services/teacher-quizzes.service';
import { TeacherGuard } from './teacher.guard';
import { RequestWithTeacher } from './teacher-context.decorators';
import { ExecutionContext } from '@nestjs/common';

function mockContext(user: unknown): ExecutionContext {
  const req = { user } as RequestWithTeacher;
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('TeacherPortal Security & Scoring Unit Tests', () => {
  describe('TeacherGuard', () => {
    it('blocks non-TEACHER roles (e.g. STUDENT/USER)', async () => {
      const prisma = { teacherProfile: { findUnique: jest.fn() } } as never;
      const guard = new TeacherGuard(prisma);
      await expect(
        guard.canActivate(
          mockContext({ id: 'u1', email: 's@test.edu', role: UserRole.USER, status: 'ACTIVE' }),
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('blocks PENDING teacher from accessing dashboard', async () => {
      const prisma = {
        teacherProfile: {
          findUnique: jest.fn().mockResolvedValue({
            id: 't1',
            status: TeacherStatus.PENDING,
            isActiveInSchool: true,
            school: { id: 's1', status: SchoolStatus.APPROVED },
          }),
        },
      } as never;
      const guard = new TeacherGuard(prisma);
      await expect(
        guard.canActivate(
          mockContext({ id: 'u1', email: 't@test.edu', role: UserRole.TEACHER, status: 'ACTIVE' }),
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('blocks REJECTED teacher from accessing dashboard', async () => {
      const prisma = {
        teacherProfile: {
          findUnique: jest.fn().mockResolvedValue({
            id: 't1',
            status: TeacherStatus.REJECTED,
            isActiveInSchool: true,
            school: { id: 's1', status: SchoolStatus.APPROVED },
          }),
        },
      } as never;
      const guard = new TeacherGuard(prisma);
      await expect(
        guard.canActivate(
          mockContext({ id: 'u1', email: 't@test.edu', role: UserRole.TEACHER, status: 'ACTIVE' }),
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('blocks deactivated/suspended teacher association', async () => {
      const prisma = {
        teacherProfile: {
          findUnique: jest.fn().mockResolvedValue({
            id: 't1',
            status: TeacherStatus.APPROVED,
            isActiveInSchool: false,
            school: { id: 's1', status: SchoolStatus.APPROVED },
          }),
        },
      } as never;
      const guard = new TeacherGuard(prisma);
      await expect(
        guard.canActivate(
          mockContext({ id: 'u1', email: 't@test.edu', role: UserRole.TEACHER, status: 'ACTIVE' }),
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('allows APPROVED active teacher inside an APPROVED school', async () => {
      const prisma = {
        teacherProfile: {
          findUnique: jest.fn().mockResolvedValue({
            id: 't1',
            status: TeacherStatus.APPROVED,
            isActiveInSchool: true,
            school: { id: 's1', status: SchoolStatus.APPROVED },
            user: { id: 'u1', email: 't@test.edu', fullName: 'Ms. Rao' },
          }),
        },
      } as never;
      const guard = new TeacherGuard(prisma);
      await expect(
        guard.canActivate(
          mockContext({ id: 'u1', email: 't@test.edu', role: UserRole.TEACHER, status: 'ACTIVE' }),
        ),
      ).resolves.toBe(true);
    });
  });

  describe('TeacherQuizzesService.scoreObjectiveAnswers', () => {
    it('accurately scores MCQ, TRUE_FALSE, MULTIPLE_SELECT and flags subjective items', () => {
      const questions = [
        {
          id: 'q1',
          questionType: QuizQuestionType.MULTIPLE_CHOICE,
          correctAnswer: 'Oxygen',
          marks: 2,
        },
        {
          id: 'q2',
          questionType: QuizQuestionType.TRUE_FALSE,
          correctAnswer: 'True',
          marks: 1,
        },
        {
          id: 'q3',
          questionType: QuizQuestionType.MULTIPLE_SELECT,
          correctAnswer: ['H2O', 'CO2'],
          marks: 3,
        },
        {
          id: 'q4',
          questionType: QuizQuestionType.SHORT_ANSWER,
          correctAnswer: null,
          marks: 4,
        },
      ];

      const res = TeacherQuizzesService.scoreObjectiveAnswers(questions, {
        q1: 'oxygen',
        q2: 'True',
        q3: ['CO2', 'H2O'],
        q4: 'My explanation',
      });

      expect(res.autoScore).toBe(6);
      expect(res.maxPossibleScore).toBe(10);
      expect(res.hasSubjective).toBe(true);
    });
  });
});
