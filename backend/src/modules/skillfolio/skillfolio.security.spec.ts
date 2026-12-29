import { ForbiddenException } from '@nestjs/common';
import {
  CertificateStatus,
  ConsentStatus,
  ConsentType,
  ProjectVerificationStatus,
  SkillVerificationStatus,
  VisibilityScope,
} from '@prisma/client';
import { SkillfolioStudentService } from './services/skillfolio-student.service';
import { SkillfolioSchoolService } from './services/skillfolio-school.service';
import { SkillfolioTeacherService } from './services/skillfolio-teacher.service';

describe('Skillfolio Role Boundaries & Privacy Security', () => {
  it('always creates student skills as SELF_DECLARED and never auto-verifies them', async () => {
    const createMock = jest.fn().mockResolvedValue({
      id: 'sk-1',
      name: 'Robotics',
      status: SkillVerificationStatus.SELF_DECLARED,
      isVerified: false,
    });
    const prisma = {
      studentSkill: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: createMock,
      },
    } as never;

    const service = new SkillfolioStudentService(
      prisma,
      { createMany: jest.fn().mockResolvedValue(undefined) } as never,
      { evaluateAndAwardBadges: jest.fn().mockResolvedValue(0) } as never,
    );

    const created = await service.createSkill(
      { id: 'stu-1', userId: 'u-1', school: { id: 'sch-1', adminId: 'adm-1' } } as never,
      { id: 'u-1', email: 's@test.com', role: 'USER', status: 'ACTIVE' },
      {
        name: 'Robotics',
        category: 'Robotics',
        proficiencyLevel: 'EXPERT',
        declarationAccepted: true,
        requestVerification: false,
      },
    );

    expect(created.isVerified).toBe(false);
    expect(created.status).toBe(SkillVerificationStatus.SELF_DECLARED);
    const firstCall = createMock.mock.calls[0] as Array<{
      data: { isVerified?: boolean; status?: SkillVerificationStatus };
    }>;
    expect(firstCall[0]?.data.isVerified).toBe(false);
    expect(firstCall[0]?.data.status).toBe(SkillVerificationStatus.SELF_DECLARED);
  });

  it('blocks student from setting PUBLIC portfolio visibility when guardian consent is denied', async () => {
    const prisma = {
      parentConsent: {
        findMany: jest.fn().mockResolvedValue([
          {
            consentType: ConsentType.PROFILE_VISIBILITY,
            status: ConsentStatus.DENIED,
          },
        ]),
      },
    } as never;

    const service = new SkillfolioStudentService(prisma, {} as never, {} as never);

    await expect(
      service.updateProfile(
        {
          id: 'stu-1',
          userId: 'u-1',
          consentAccepted: true,
          school: { id: 'sch-1', adminId: 'adm-1' },
        } as never,
        { id: 'u-1', email: 's@test.com', role: 'USER', status: 'ACTIVE' },
        { profileVisibility: VisibilityScope.PUBLIC },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('imports a Social Feed post as an unverified DRAFT project preserving attribution', async () => {
    const createProject = jest.fn().mockResolvedValue({
      id: 'proj-1',
      title: 'Solar Drone',
      verificationStatus: ProjectVerificationStatus.DRAFT,
      sourceSocialPostId: 'post-99',
    });

    const prisma = {
      socialPost: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'post-99',
          authorId: 'u-1',
          content: 'Solar Drone prototype test',
          mediaFileIds: ['file-1'],
          visibility: VisibilityScope.SCHOOL,
          moderationStatus: 'ACTIVE',
        }),
      },
      studentProject: { create: createProject },
      portfolioAuditLog: { create: jest.fn().mockResolvedValue({}) },
    } as never;

    const service = new SkillfolioStudentService(prisma, {} as never, {} as never);
    const created = await service.importFromSocialPost(
      { id: 'stu-1', userId: 'u-1', school: { id: 'sch-1', adminId: 'adm-1' } } as never,
      { id: 'u-1', email: 's@test.com', role: 'USER', status: 'ACTIVE' },
      { postId: 'post-99', mode: 'CREATE_NEW', title: 'Solar Drone', category: 'Robotics' },
    );

    expect(created.verificationStatus).toBe(ProjectVerificationStatus.DRAFT);
    expect(created.sourceSocialPostId).toBe('post-99');
  });

  it('prevents teachers from accessing unassigned students portfolios', async () => {
    const prisma = {} as never;
    const scope = {
      getStudentInScopeOrThrow: jest
        .fn()
        .mockRejectedValue(new ForbiddenException('Student is not in your assigned classes')),
    } as never;

    const teacherService = new SkillfolioTeacherService(
      prisma,
      scope,
      {} as never,
      {} as never,
      {} as never,
    );

    await expect(
      teacherService.getStudentPortfolio(
        { id: 't-1', schoolId: 'sch-1', userId: 'tu-1' } as never,
        'unassigned-student-id',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('prevents School Admin from overriding official competition certificates', async () => {
    const prisma = {
      studentCertificate: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'cert-1',
          schoolId: 'sch-1',
          competitionResultId: 'comp-res-1',
          status: CertificateStatus.VERIFIED,
          student: { id: 'stu-1', userId: 'u-1' },
        }),
      },
    } as never;

    const schoolService = new SkillfolioSchoolService(
      prisma,
      {} as never,
      {} as never,
      {} as never,
    );

    await expect(
      schoolService.reviewCertificate(
        { id: 'sch-1' } as never,
        { id: 'adm-1', email: 'a@sch.com', role: 'SCHOOL_ADMIN', status: 'ACTIVE' },
        'cert-1',
        { action: 'REJECTED', remarks: 'Override attempt' },
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
