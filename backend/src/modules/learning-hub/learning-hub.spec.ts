import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  ContentReviewAction,
  FileCategory,
  LearningResourceStatus,
  LearningResourceType,
  QuizQuestionType,
  UserRole,
} from '@prisma/client';
import { StorageService } from '../storage/storage.service';
import { isClassEligible, normalizeClassLabel } from './class-eligibility.util';
import {
  LearningHubCatalogService,
  validateSafeExternalUrl,
} from './services/learning-hub-catalog.service';
import { LearningHubPathwaysService } from './services/learning-hub-pathways.service';
import { LearningHubPracticeService } from './services/learning-hub-practice.service';

const mockStudent = {
  id: 'student-1',
  userId: 'user-s1',
  studentClass: '10',
  section: 'A',
  school: { id: 'school-1', name: 'Demo School', code: 'DEMO1' },
} as never;

const mockSuperAdmin = {
  userId: 'admin-1',
  email: 'superadmin@skillskuul.com',
  roleCode: 'SUPER_ADMIN',
} as never;

describe('Learning Hub Security & Business Rules', () => {
  describe('validateSafeExternalUrl', () => {
    it('allows https and http URLs', () => {
      expect(validateSafeExternalUrl('https://youtube.com/watch?v=abc')).toBe(
        'https://youtube.com/watch?v=abc',
      );
      expect(validateSafeExternalUrl('http://example.com/notes')).toBe('http://example.com/notes');
    });

    it('rejects javascript: or malformed URLs', () => {
      expect(() => validateSafeExternalUrl('javascript:alert(1)')).toThrow(BadRequestException);
      expect(() => validateSafeExternalUrl('data:text/html,<script>')).toThrow(BadRequestException);
    });
  });

  describe('class eligibility normalization (Grade 10 vs 10)', () => {
    it('normalizes equivalent grade/class formats strictly', () => {
      expect(normalizeClassLabel('Grade 10')).toBe('10');
      expect(normalizeClassLabel('Class 9')).toBe('9');
      expect(normalizeClassLabel('Std. 8')).toBe('8');
      expect(normalizeClassLabel('10th')).toBe('10');
      expect(normalizeClassLabel('10')).toBe('10');
    });

    it('matches Grade 8, 9, and 10 against targetClasses ["8","9","10"] and denies others', () => {
      const targets = ['8', '9', '10'];
      expect(isClassEligible('Grade 10', targets)).toBe(true);
      expect(isClassEligible('Grade 9', targets)).toBe(true);
      expect(isClassEligible('Grade 8', targets)).toBe(true);
      expect(isClassEligible('Class 10', targets)).toBe(true);
      expect(isClassEligible('10th', targets)).toBe(true);
      expect(isClassEligible('10', targets)).toBe(true);
      expect(isClassEligible('Grade 7', targets)).toBe(false);
      expect(isClassEligible('Grade 11', targets)).toBe(false);
      expect(isClassEligible('Grade 1', targets)).toBe(false);
      expect(isClassEligible(null, targets)).toBe(false);
      expect(isClassEligible('Grade 1', [])).toBe(true);
    });
  });

  describe('LearningHubCatalogService', () => {
    it('filters out ineligible classes and private/other-school resources for students', async () => {
      const prisma = {
        learningResource: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'r1',
              title: 'Class 10 Math',
              targetClasses: ['10'],
              schoolId: null,
              status: 'PUBLISHED',
            },
            {
              id: 'r2',
              title: 'Class 6 Math',
              targetClasses: ['6'],
              schoolId: null,
              status: 'PUBLISHED',
            },
            {
              id: 'r3',
              title: 'Other School',
              targetClasses: [],
              schoolId: 'school-2',
              status: 'PUBLISHED',
            },
            {
              id: 'r4',
              title: 'Open Resource',
              targetClasses: [],
              schoolId: null,
              status: 'PUBLISHED',
            },
          ]),
        },
        learningResourceBookmark: { findMany: jest.fn().mockResolvedValue([]) },
        studentResourceProgress: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const service = new LearningHubCatalogService(
        prisma as never,
        { create: jest.fn() } as never,
      );
      const res = await service.listResourcesForStudent(mockStudent, {});
      expect(res.resources.map((r) => r.id)).toEqual(['r1', 'r4']);
    });

    it('requires remarks when rejecting submitted content', async () => {
      const prisma = {
        learningResource: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'r1',
            title: 'Draft Notes',
            status: LearningResourceStatus.PENDING_REVIEW,
            authorId: 'u1',
            schoolId: 'school-1',
          }),
        },
      };
      const service = new LearningHubCatalogService(
        prisma as never,
        { create: jest.fn() } as never,
      );
      await expect(
        service.reviewResource(mockSuperAdmin, 'r1', { action: ContentReviewAction.REJECTED }),
      ).rejects.toThrow(BadRequestException);
    });

    it('requires video source when creating a VIDEO resource', async () => {
      const prisma = {};
      const service = new LearningHubCatalogService(
        prisma as never,
        { create: jest.fn() } as never,
      );
      await expect(
        service.createResource(mockSuperAdmin, {
          title: 'Broken Video',
          description: 'No source',
          resourceType: LearningResourceType.VIDEO,
          subjectName: 'Physics',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('LearningHubPracticeService', () => {
    it('withholds answer keys on start and rejects expired attempts on submit', async () => {
      const prisma = {
        practiceQuiz: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'pq-1',
            title: 'Algebra Practice',
            status: LearningResourceStatus.PUBLISHED,
            targetClasses: ['10'],
            durationMinutes: 10,
            maxAttempts: 3,
            passPercent: 60,
            questions: [
              {
                id: 'q1',
                questionText: '2+2=?',
                questionType: QuizQuestionType.MULTIPLE_CHOICE,
                options: ['3', '4'],
                correctAnswer: '4',
                explanation: 'Basic addition',
                marks: 1,
                sortOrder: 0,
              },
            ],
          }),
        },
        practiceQuizAttempt: {
          count: jest.fn().mockResolvedValue(0),
          create: jest.fn().mockResolvedValue({
            id: 'att-1',
            attemptNumber: 1,
            startedAt: new Date(),
            expiresAt: new Date(Date.now() + 600_000),
          }),
          findFirst: jest.fn().mockResolvedValue({
            id: 'att-exp',
            status: 'IN_PROGRESS',
            expiresAt: new Date(Date.now() - 120_000),
          }),
        },
      };
      const service = new LearningHubPracticeService(
        prisma as never,
        { logAudit: jest.fn() } as never,
      );

      const started = await service.startAttempt(mockStudent, 'pq-1');
      expect(
        (started.quiz.questions[0] as unknown as Record<string, unknown>).correctAnswer,
      ).toBeUndefined();

      await expect(
        service.submitAttempt(mockStudent, 'pq-1', { attemptId: 'att-exp', answers: { q1: '4' } }),
      ).rejects.toThrow(BadRequestException);
    });

    it('scores objective answers server-side and returns explanations after submission', async () => {
      const prisma = {
        practiceQuiz: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'pq-1',
            title: 'Algebra Practice',
            status: LearningResourceStatus.PUBLISHED,
            targetClasses: ['10'],
            durationMinutes: 10,
            maxAttempts: 3,
            passPercent: 50,
            questions: [
              {
                id: 'q1',
                questionText: '2+2=?',
                questionType: QuizQuestionType.MULTIPLE_CHOICE,
                options: ['3', '4'],
                correctAnswer: '4',
                explanation: '2 plus 2 equals 4',
                marks: 2,
                sortOrder: 0,
              },
            ],
          }),
        },
        practiceQuizAttempt: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'att-1',
            status: 'IN_PROGRESS',
            expiresAt: new Date(Date.now() + 600_000),
          }),
          update: jest
            .fn()
            .mockImplementation(({ data }: { data: Record<string, unknown> }) =>
              Promise.resolve({ id: 'att-1', ...data }),
            ),
        },
      };
      const service = new LearningHubPracticeService(
        prisma as never,
        { logAudit: jest.fn() } as never,
      );
      const result = await service.submitAttempt(mockStudent, 'pq-1', {
        attemptId: 'att-1',
        answers: { q1: '4' },
      });
      expect(result.attempt.score).toBe(2);
      expect(result.attempt.passed).toBe(true);
      expect(result.review[0].explanation).toBe('2 plus 2 equals 4');
    });
  });

  describe('LearningHubPathwaysService', () => {
    it('blocks completing a PRACTICE_QUIZ step before passing the quiz', async () => {
      const prisma = {
        learningPathway: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'pw-1',
            status: LearningResourceStatus.PUBLISHED,
            targetClasses: [],
            steps: [
              { id: 's1', stepType: 'PRACTICE_QUIZ', practiceQuizId: 'pq-1', isRequired: true },
            ],
          }),
        },
        practiceQuizAttempt: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      const service = new LearningHubPathwaysService(
        prisma as never,
        { logAudit: jest.fn() } as never,
      );
      await expect(service.completePathwayStep(mockStudent, 'pw-1', 's1', {})).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects linking a Talent Passport project not owned by the student', async () => {
      const prisma = {
        learningPathway: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'pw-1',
            status: LearningResourceStatus.PUBLISHED,
            targetClasses: [],
            steps: [{ id: 's1', stepType: 'PROJECT', isRequired: true }],
          }),
        },
        studentProject: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      const service = new LearningHubPathwaysService(
        prisma as never,
        { logAudit: jest.fn() } as never,
      );
      await expect(
        service.completePathwayStep(mockStudent, 'pw-1', 's1', { linkedProjectId: 'proj-other' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('StorageService security', () => {
    it('rejects disguised executable claiming to be a PDF', () => {
      const service = new StorageService({} as never);
      const fakePdf = {
        originalname: 'notes.pdf',
        mimetype: 'application/pdf',
        size: 16,
        buffer: Buffer.from('MZ\x90\x00not-a-pdf-file'),
      } as Express.Multer.File;
      expect(() => service.validateFile(fakePdf)).toThrow(BadRequestException);
    });

    it('denies access to unpublished platform LEARNING_CONTENT files', async () => {
      const prisma = {
        storedFile: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'f1',
            schoolId: null,
            uploadedById: 'admin-1',
            category: FileCategory.LEARNING_CONTENT,
            storageKey: 'f1.pdf',
          }),
        },
        learningResource: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      const service = new StorageService(prisma as never);
      await expect(
        service.readAuthorizedFile('f1', {
          id: 'user-s1',
          email: 's1@test.com',
          role: UserRole.USER,
        } as never),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws NotFoundException when file does not exist', async () => {
      const prisma = { storedFile: { findUnique: jest.fn().mockResolvedValue(null) } };
      const service = new StorageService(prisma as never);
      await expect(
        service.readAuthorizedFile('missing', {
          id: 'u',
          email: 'u@t.com',
          role: UserRole.USER,
        } as never),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
