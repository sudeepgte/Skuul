import { randomBytes } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AchievementCategory,
  AchievementStatus,
  AchievementVerificationAction,
  AchievementVerificationLevel,
  CertificateStatus,
  ProjectStatus,
  ProjectVerificationStatus,
  SkillVerificationStatus,
  VisibilityScope,
} from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import {
  assertPublicPortfolioAllowed,
  checkParentalPublicConsent,
} from '../../skillfolio/utils/skillfolio-helpers.util';
import { StudentContext } from '../student-context.decorators';

@Injectable()
export class StudentProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async getMyProfile(student: StudentContext) {
    const [user, interests, skills, projects, achievements, certificates] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: student.userId },
        select: {
          id: true,
          email: true,
          fullName: true,
          mobileNumber: true,
          profilePictureFileId: true,
        },
      }),
      this.prisma.studentInterest.findMany({
        where: { studentId: student.id },
        orderBy: { interest: 'asc' },
      }),
      this.prisma.studentSkill.findMany({
        where: { studentId: student.id },
        orderBy: [{ isVerified: 'desc' }, { name: 'asc' }],
      }),
      this.prisma.studentProject.findMany({
        where: { studentId: student.id },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.achievement.findMany({
        where: { studentId: student.id },
        orderBy: { achievementDate: 'desc' },
        include: { verifications: { orderBy: { createdAt: 'desc' } } },
      }),
      this.prisma.competitionResult.findMany({
        where: { studentId: student.id, certificateFileId: { not: null } },
        orderBy: { publishedAt: 'desc' },
        include: { competition: { select: { name: true, organiserName: true } } },
      }),
    ]);

    return {
      user,
      school: {
        id: student.school.id,
        name: student.school.name,
        code: student.school.code,
        city: student.school.city,
        board: student.school.board,
      },
      profile: {
        id: student.id,
        username: student.username,
        bio: student.bio,
        city: student.city,
        dateOfBirth: student.dateOfBirth,
        admissionNumber: student.admissionNumber,
        studentClass: student.studentClass,
        section: student.section,
        academicYear: student.academicYear,
        status: student.status,
        profileVisibility: student.profileVisibility,
        projectVisibility: student.projectVisibility,
        achievementVisibility: student.achievementVisibility,
      },
      interests: interests.map((i) => i.interest),
      skills,
      projects,
      achievements,
      certificates,
    };
  }

  // Strictly blocks editing admissionNumber, studentClass, section, academicYear, schoolId, or status.
  async updateMyProfile(
    student: StudentContext,
    actor: AuthenticatedUser,
    input: {
      fullName?: string;
      username?: string;
      bio?: string;
      city?: string;
      mobileNumber?: string;
      profilePictureFileId?: string;
      profileVisibility?: VisibilityScope;
      projectVisibility?: VisibilityScope;
      achievementVisibility?: VisibilityScope;
    },
  ) {
    if (input.username?.trim()) {
      const normalized = input.username.trim().toLowerCase();
      const taken = await this.prisma.studentProfile.findFirst({
        where: { username: normalized, NOT: { id: student.id } },
        select: { id: true },
      });
      if (taken) throw new ConflictException('Username is already taken');
    }

    await this.prisma.$transaction(async (tx) => {
      if (
        input.fullName !== undefined ||
        input.mobileNumber !== undefined ||
        input.profilePictureFileId !== undefined
      ) {
        await tx.user.update({
          where: { id: student.userId },
          data: {
            ...(input.fullName !== undefined ? { fullName: input.fullName.trim() || null } : {}),
            ...(input.mobileNumber !== undefined
              ? { mobileNumber: input.mobileNumber.trim() || null }
              : {}),
            ...(input.profilePictureFileId !== undefined
              ? { profilePictureFileId: input.profilePictureFileId }
              : {}),
          },
        });
      }

      await tx.studentProfile.update({
        where: { id: student.id },
        data: {
          ...(input.username !== undefined
            ? { username: input.username.trim().toLowerCase() || null }
            : {}),
          ...(input.bio !== undefined ? { bio: input.bio.trim() || null } : {}),
          ...(input.city !== undefined ? { city: input.city.trim() || null } : {}),
          ...(input.profileVisibility !== undefined
            ? { profileVisibility: input.profileVisibility }
            : {}),
          ...(input.projectVisibility !== undefined
            ? { projectVisibility: input.projectVisibility }
            : {}),
          ...(input.achievementVisibility !== undefined
            ? { achievementVisibility: input.achievementVisibility }
            : {}),
        },
      });
    });

    await this.audit.log({
      schoolId: student.school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'STUDENT_PROFILE_UPDATED',
      entityType: 'StudentProfile',
      entityId: student.id,
      summary: 'Student updated permitted personal profile fields',
    });

    return this.getMyProfile(
      (await this.prisma.studentProfile.findUniqueOrThrow({
        where: { id: student.id },
        include: { school: true },
      })) as StudentContext,
    );
  }

  async setInterests(student: StudentContext, interests: string[]) {
    const unique = Array.from(
      new Set(interests.map((i) => i.trim()).filter((i) => i.length > 0 && i.length <= 80)),
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.studentInterest.deleteMany({ where: { studentId: student.id } });
      if (unique.length > 0) {
        await tx.studentInterest.createMany({
          data: unique.map((interest) => ({ studentId: student.id, interest })),
        });
      }
    });

    return { interests: unique };
  }

  private sanitizeUrl(url?: string | null): string | null {
    if (!url || !url.trim()) return null;
    const trimmed = url.trim();
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(withProto);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new BadRequestException('Only http:// and https:// URLs are allowed');
      }
      return parsed.toString();
    } catch {
      throw new BadRequestException(`Invalid URL: ${trimmed}`);
    }
  }

  async getTalentPassport(student: StudentContext) {
    const [base, submissions, quizAttempts, activeShare] = await Promise.all([
      this.getMyProfile(student),
      this.prisma.learningSubmission.findMany({
        where: { studentId: student.id },
        orderBy: { updatedAt: 'desc' },
        take: 15,
        include: {
          activity: { select: { id: true, title: true, subject: true, activityType: true } },
        },
      }),
      this.prisma.quizAttempt.findMany({
        where: { studentId: student.id },
        orderBy: { startedAt: 'desc' },
        take: 15,
        include: { activity: { select: { id: true, title: true, subject: true } } },
      }),
      this.prisma.portfolioShare.findFirst({
        where: { studentId: student.id, isActive: true, revokedAt: null },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const reviewerIds = Array.from(
      new Set(base.skills.map((s) => s.verifiedById).filter((id): id is string => Boolean(id))),
    );
    const reviewers =
      reviewerIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: reviewerIds } },
            select: { id: true, fullName: true, role: true },
          })
        : [];
    const reviewerMap = new Map(reviewers.map((r) => [r.id, r]));

    const skills = base.skills.map((s) => ({
      ...s,
      verifiedBy: s.verifiedById ? (reviewerMap.get(s.verifiedById) ?? null) : null,
    }));

    const milestones = [
      ...submissions.map((sub) => ({
        id: `sub-${sub.id}`,
        kind: sub.activity.activityType === 'ASSIGNMENT' ? 'ASSIGNMENT' : 'LEARNING',
        title: sub.activity.title,
        subject: sub.activity.subject,
        status: sub.status,
        score: sub.score ?? null,
        date: sub.updatedAt,
      })),
      ...quizAttempts.map((qa) => ({
        id: `quiz-${qa.id}`,
        kind: 'QUIZ',
        title: qa.activity.title,
        subject: qa.activity.subject,
        status: qa.status,
        score: qa.score ?? qa.autoScore ?? null,
        date: qa.submittedAt ?? qa.startedAt,
      })),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const verifiedSkillsCount = skills.filter(
      (s) => s.isVerified || s.status === SkillVerificationStatus.VERIFIED,
    ).length;
    const clubCertAchievements = base.achievements.filter((a) =>
      a.title.startsWith('[CERTIFICATE] '),
    );
    const regularAchievements = base.achievements.filter(
      (a) => !a.title.startsWith('[CERTIFICATE] '),
    );
    const mergedCertificates = [
      ...base.certificates,
      ...clubCertAchievements.map((a) => ({
        id: a.id,
        title: a.title.replace(/^\[CERTIFICATE\]\s*/, ''),
        certificateCode: a.issuingOrganization || 'CLUB',
        certificateFileId: a.evidenceFileId ?? null,
        rankOrAward: a.description?.trim() || a.title.replace(/^\[CERTIFICATE\]\s*/, ''),
        publishedAt: a.achievementDate,
        competition: {
          id: a.id,
          name: a.issuingOrganization || a.title.replace(/^\[CERTIFICATE\]\s*/, ''),
          organiserName: student.school.name,
          competitionDate: a.achievementDate,
        },
      })),
    ];

    const publishedProjectsCount = base.projects.filter(
      (p) => p.status === ProjectStatus.PUBLISHED,
    ).length;
    const verifiedAchievementsCount = regularAchievements.filter(
      (a) => a.status === AchievementStatus.VERIFIED,
    ).length;

    const checks = [
      Boolean(base.user?.fullName),
      Boolean(base.profile.bio),
      base.interests.length > 0,
      skills.length > 0,
      verifiedSkillsCount > 0,
      base.projects.length > 0,
      regularAchievements.length > 0,
      verifiedAchievementsCount > 0,
    ];
    const completionPercent = Math.round((checks.filter(Boolean).length / checks.length) * 100);

    return {
      ...base,
      achievements: regularAchievements,
      certificates: mergedCertificates,
      skills,
      milestones,
      share: activeShare
        ? {
            id: activeShare.id,
            token: activeShare.token,
            createdAt: activeShare.createdAt,
            isActive: activeShare.isActive,
          }
        : null,
      stats: {
        completionPercent,
        totalSkills: skills.length,
        verifiedSkills: verifiedSkillsCount,
        pendingSkills: skills.filter((s) => s.status === SkillVerificationStatus.PENDING).length,
        totalProjects: base.projects.length,
        publishedProjects: publishedProjectsCount,
        totalAchievements: regularAchievements.length,
        verifiedAchievements: verifiedAchievementsCount,
        pendingAchievements: regularAchievements.filter(
          (a) => a.status === AchievementStatus.PENDING,
        ).length,
        totalCertificates: mergedCertificates.length,
        totalMilestones: milestones.length,
      },
    };
  }

  // Self-declared skills are always created with isVerified: false.
  async addSkill(
    student: StudentContext,
    input: {
      name: string;
      category?: string;
      proficiencyLevel?: string;
      description?: string;
      evidenceFileId?: string;
    },
  ) {
    const skill = await this.prisma.studentSkill.upsert({
      where: { studentId_name: { studentId: student.id, name: input.name.trim() } },
      update: {
        category: input.category?.trim() || undefined,
        proficiencyLevel: input.proficiencyLevel?.trim() || undefined,
        description: input.description?.trim() || null,
        evidenceFileId: input.evidenceFileId || undefined,
      },
      create: {
        studentId: student.id,
        name: input.name.trim(),
        category: input.category?.trim() || 'Other',
        proficiencyLevel: input.proficiencyLevel?.trim() || 'INTERMEDIATE',
        description: input.description?.trim() || null,
        evidenceFileId: input.evidenceFileId || null,
        status: SkillVerificationStatus.SELF_DECLARED,
        isVerified: false,
      },
    });
    return skill;
  }

  async updateSkill(
    student: StudentContext,
    skillId: string,
    input: {
      name?: string;
      category?: string;
      proficiencyLevel?: string;
      description?: string;
      evidenceFileId?: string;
    },
  ) {
    const existing = await this.prisma.studentSkill.findFirst({
      where: { id: skillId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Skill not found');
    if (existing.isVerified || existing.status === SkillVerificationStatus.VERIFIED) {
      throw new ForbiddenException('Verified skills cannot be modified by the student');
    }
    return this.prisma.studentSkill.update({
      where: { id: skillId },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.category !== undefined ? { category: input.category.trim() } : {}),
        ...(input.proficiencyLevel !== undefined
          ? { proficiencyLevel: input.proficiencyLevel.trim() }
          : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim() || null }
          : {}),
        ...(input.evidenceFileId !== undefined
          ? { evidenceFileId: input.evidenceFileId || null }
          : {}),
      },
    });
  }

  async requestSkillVerification(
    student: StudentContext,
    actor: AuthenticatedUser,
    skillId: string,
    input: { evidenceFileId?: string; description?: string },
  ) {
    const existing = await this.prisma.studentSkill.findFirst({
      where: { id: skillId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Skill not found');
    if (existing.isVerified || existing.status === SkillVerificationStatus.VERIFIED) {
      throw new BadRequestException('This skill is already verified');
    }

    const updated = await this.prisma.studentSkill.update({
      where: { id: skillId },
      data: {
        status: SkillVerificationStatus.PENDING,
        isVerified: false,
        reviewerRemarks: null,
        ...(input.evidenceFileId !== undefined ? { evidenceFileId: input.evidenceFileId } : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim() || existing.description }
          : {}),
      },
    });

    await this.notifications.create({
      schoolId: student.school.id,
      recipientId: student.school.adminId,
      type: 'SKILL_VERIFICATION_SUBMITTED',
      title: 'Skill Verification Requested',
      message: `${actor.email} requested verification for skill "${updated.name}".`,
      entityType: 'StudentSkill',
      entityId: updated.id,
    });

    await this.audit.log({
      schoolId: student.school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'STUDENT_SKILL_VERIFICATION_REQUESTED',
      entityType: 'StudentSkill',
      entityId: updated.id,
      summary: `Requested verification for skill "${updated.name}"`,
    });

    return updated;
  }

  async removeSkill(student: StudentContext, skillId: string) {
    const existing = await this.prisma.studentSkill.findFirst({
      where: { id: skillId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Skill not found');
    if (existing.isVerified || existing.status === SkillVerificationStatus.VERIFIED) {
      throw new ForbiddenException('Verified skills cannot be deleted');
    }
    await this.prisma.studentSkill.delete({ where: { id: skillId } });
    return { deleted: true };
  }

  async createProject(
    student: StudentContext,
    input: {
      title: string;
      description?: string;
      category: string;
      skillsUsed?: string[];
      mediaFileIds?: string[];
      externalUrl?: string;
      githubUrl?: string;
      teamMembers?: string[];
      completedAt?: string;
      status?: ProjectStatus;
      visibility?: VisibilityScope;
    },
  ) {
    return this.prisma.studentProject.create({
      data: {
        schoolId: student.school.id,
        studentId: student.id,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        category: input.category.trim(),
        skillsUsed: (input.skillsUsed ?? []).map((s) => s.trim()).filter(Boolean),
        mediaFileIds: input.mediaFileIds ?? [],
        externalUrl: this.sanitizeUrl(input.externalUrl),
        githubUrl: this.sanitizeUrl(input.githubUrl),
        teamMembers: (input.teamMembers ?? []).map((t) => t.trim()).filter(Boolean),
        completedAt: input.completedAt ? new Date(input.completedAt) : null,
        status: input.status ?? ProjectStatus.PUBLISHED,
        visibility: input.visibility ?? student.projectVisibility,
      },
    });
  }

  async updateProject(
    student: StudentContext,
    projectId: string,
    input: {
      title?: string;
      description?: string;
      category?: string;
      skillsUsed?: string[];
      mediaFileIds?: string[];
      externalUrl?: string;
      githubUrl?: string;
      teamMembers?: string[];
      completedAt?: string;
      status?: ProjectStatus;
      visibility?: VisibilityScope;
    },
  ) {
    const existing = await this.prisma.studentProject.findFirst({
      where: { id: projectId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Project not found');
    return this.prisma.studentProject.update({
      where: { id: projectId },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim() || null }
          : {}),
        ...(input.category !== undefined ? { category: input.category.trim() } : {}),
        ...(input.skillsUsed !== undefined
          ? { skillsUsed: input.skillsUsed.map((s) => s.trim()).filter(Boolean) }
          : {}),
        ...(input.mediaFileIds !== undefined ? { mediaFileIds: input.mediaFileIds } : {}),
        ...(input.externalUrl !== undefined
          ? { externalUrl: this.sanitizeUrl(input.externalUrl) }
          : {}),
        ...(input.githubUrl !== undefined ? { githubUrl: this.sanitizeUrl(input.githubUrl) } : {}),
        ...(input.teamMembers !== undefined
          ? { teamMembers: input.teamMembers.map((t) => t.trim()).filter(Boolean) }
          : {}),
        ...(input.completedAt !== undefined
          ? { completedAt: input.completedAt ? new Date(input.completedAt) : null }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
      },
    });
  }

  async deleteProject(student: StudentContext, projectId: string) {
    const existing = await this.prisma.studentProject.findFirst({
      where: { id: projectId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Project not found');
    await this.prisma.studentProject.delete({ where: { id: projectId } });
    return { deleted: true };
  }

  // Always starts PENDING; students can NEVER verify their own achievements.
  async submitAchievement(
    student: StudentContext,
    actor: AuthenticatedUser,
    input: {
      title: string;
      category: AchievementCategory;
      achievementDate: string;
      issuingOrganization?: string;
      description?: string;
      relatedEventId?: string;
      relatedCompetitionId?: string;
      evidenceFileId?: string;
    },
  ) {
    const level =
      input.category === AchievementCategory.EXTERNAL_CERTIFICATE
        ? AchievementVerificationLevel.EXTERNAL_ORGANISER
        : AchievementVerificationLevel.SCHOOL_LEVEL;

    const achievement = await this.prisma.achievement.create({
      data: {
        schoolId: student.school.id,
        studentId: student.id,
        title: input.title.trim(),
        category: input.category,
        achievementDate: new Date(input.achievementDate),
        issuingOrganization: input.issuingOrganization?.trim() || null,
        description: input.description?.trim() || null,
        relatedEventId: input.relatedEventId || null,
        relatedCompetitionId: input.relatedCompetitionId || null,
        evidenceFileId: input.evidenceFileId || null,
        submittedById: actor.id,
        verificationLevel: level,
        status: AchievementStatus.PENDING,
        verifications: {
          create: {
            reviewerId: actor.id,
            action: AchievementVerificationAction.SUBMITTED,
            remarks: 'Submitted by student for authorised verification',
          },
        },
      },
    });

    await this.notifications.create({
      schoolId: student.school.id,
      recipientId: student.school.adminId,
      type: 'ACHIEVEMENT_SUBMITTED',
      title: 'New Student Achievement Pending Review',
      message: `${actor.email} submitted "${achievement.title}" for verification.`,
      entityType: 'Achievement',
      entityId: achievement.id,
    });

    await this.audit.log({
      schoolId: student.school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'STUDENT_ACHIEVEMENT_SUBMITTED',
      entityType: 'Achievement',
      entityId: achievement.id,
      summary: `Student submitted achievement "${achievement.title}" (${level})`,
    });

    return achievement;
  }

  async resubmitAchievement(
    student: StudentContext,
    actor: AuthenticatedUser,
    achievementId: string,
    input: { description?: string; issuingOrganization?: string; evidenceFileId?: string },
  ) {
    const existing = await this.prisma.achievement.findFirst({
      where: { id: achievementId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Achievement not found');
    if (existing.status === AchievementStatus.VERIFIED) {
      throw new BadRequestException('Verified achievements cannot be resubmitted');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.achievementVerification.create({
        data: {
          achievementId: existing.id,
          reviewerId: actor.id,
          action: AchievementVerificationAction.SUBMITTED,
          remarks: 'Resubmitted by student with updated details/evidence',
        },
      });
      return tx.achievement.update({
        where: { id: existing.id },
        data: {
          status: AchievementStatus.PENDING,
          ...(input.description !== undefined
            ? { description: input.description.trim() || null }
            : {}),
          ...(input.issuingOrganization !== undefined
            ? { issuingOrganization: input.issuingOrganization.trim() || null }
            : {}),
          ...(input.evidenceFileId !== undefined ? { evidenceFileId: input.evidenceFileId } : {}),
        },
      });
    });

    await this.notifications.create({
      schoolId: student.school.id,
      recipientId: student.school.adminId,
      type: 'ACHIEVEMENT_SUBMITTED',
      title: 'Achievement Resubmitted for Review',
      message: `${actor.email} resubmitted "${updated.title}" with updated evidence.`,
      entityType: 'Achievement',
      entityId: updated.id,
    });

    return updated;
  }

  async generateShareLink(student: StudentContext, actor: AuthenticatedUser) {
    if (student.profileVisibility !== VisibilityScope.PUBLIC) {
      throw new BadRequestException(
        'Set Profile Visibility to Public before generating a shareable portfolio link',
      );
    }

    await assertPublicPortfolioAllowed(this.prisma, student.id, student.consentAccepted);

    const token = randomBytes(24).toString('base64url');
    const share = await this.prisma.$transaction(async (tx) => {
      await tx.portfolioShare.updateMany({
        where: { studentId: student.id, isActive: true },
        data: { isActive: false, revokedAt: new Date() },
      });
      return tx.portfolioShare.create({
        data: { studentId: student.id, token, isActive: true },
      });
    });

    await this.audit.log({
      schoolId: student.school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'PORTFOLIO_SHARE_CREATED',
      entityType: 'PortfolioShare',
      entityId: share.id,
      summary: 'Student generated a shareable Talent Passport link',
    });

    return share;
  }

  async revokeShareLink(student: StudentContext, actor: AuthenticatedUser) {
    const result = await this.prisma.portfolioShare.updateMany({
      where: { studentId: student.id, isActive: true },
      data: { isActive: false, revokedAt: new Date() },
    });

    await this.audit.log({
      schoolId: student.school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'PORTFOLIO_SHARE_REVOKED',
      entityType: 'PortfolioShare',
      entityId: student.id,
      summary: `Student revoked ${result.count} active shareable portfolio link(s)`,
    });

    return { revoked: true, count: result.count };
  }

  // Strictly privacy-safe public read-only Talent Passport view.
  async getPublicPassportByToken(token: string) {
    if (!token || token.length < 16) {
      throw new NotFoundException('Shareable Talent Passport not found');
    }

    const share = await this.prisma.portfolioShare.findFirst({
      where: { token, isActive: true, revokedAt: null },
      include: {
        student: {
          include: {
            user: { select: { fullName: true } },
            school: { select: { name: true, board: true, city: true } },
            interests: { select: { interest: true }, orderBy: { interest: 'asc' } },
          },
        },
      },
    });

    if (!share || !share.student || share.student.profileVisibility !== VisibilityScope.PUBLIC) {
      throw new NotFoundException('This Skillfolio is private, revoked, or does not exist');
    }

    const st = share.student;
    const consent = await checkParentalPublicConsent(this.prisma, st.id, st.consentAccepted);
    if (!consent.canPublishPublicPortfolio) {
      throw new NotFoundException('This Skillfolio is private, revoked, or does not exist');
    }

    const [skills, projects, achievements, certificates, uploadedCertificates, badges] =
      await Promise.all([
        this.prisma.studentSkill.findMany({
          where: {
            studentId: st.id,
            visibility: VisibilityScope.PUBLIC,
            OR: [{ isVerified: true }, { status: SkillVerificationStatus.VERIFIED }],
          },
          orderBy: { name: 'asc' },
          select: {
            id: true,
            name: true,
            category: true,
            proficiencyLevel: true,
            verifiedAt: true,
          },
        }),
        this.prisma.studentProject.findMany({
          where: {
            studentId: st.id,
            status: ProjectStatus.PUBLISHED,
            visibility: VisibilityScope.PUBLIC,
            verificationStatus: {
              in: [ProjectVerificationStatus.VERIFIED, ProjectVerificationStatus.PUBLISHED],
            },
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            title: true,
            category: true,
            shortDescription: true,
            description: true,
            skillsUsed: true,
            toolsTechnologies: true,
            externalUrl: true,
            githubUrl: true,
            verificationStatus: true,
            completedAt: true,
          },
        }),
        this.prisma.achievement.findMany({
          where: {
            studentId: st.id,
            status: AchievementStatus.VERIFIED,
            NOT: { title: { startsWith: '[CERTIFICATE] ' } },
          },
          orderBy: { achievementDate: 'desc' },
          select: {
            id: true,
            title: true,
            category: true,
            categoryName: true,
            issuingOrganization: true,
            awardPosition: true,
            achievementDate: true,
            verifiedAt: true,
          },
        }),
        this.prisma.competitionResult.findMany({
          where: { studentId: st.id, certificateFileId: { not: null } },
          orderBy: { publishedAt: 'desc' },
          select: {
            id: true,
            rankOrAward: true,
            publishedAt: true,
            competition: { select: { name: true, organiserName: true } },
          },
        }),
        this.prisma.studentCertificate.findMany({
          where: {
            studentId: st.id,
            status: CertificateStatus.VERIFIED,
            visibility: VisibilityScope.PUBLIC,
          },
          orderBy: { issueDate: 'desc' },
          select: {
            id: true,
            title: true,
            category: true,
            issuingOrganization: true,
            issueDate: true,
            certificateLevel: true,
          },
        }),
        this.prisma.studentBadgeAward.findMany({
          where: { studentId: st.id },
          orderBy: { issuedAt: 'desc' },
          select: {
            id: true,
            issuedAt: true,
            badge: { select: { name: true, category: true, description: true, icon: true } },
          },
        }),
      ]);

    const mergedCertificates = [
      ...certificates.map((c) => ({
        id: c.id,
        rankOrAward: c.rankOrAward,
        publishedAt: c.publishedAt,
        competition: c.competition,
      })),
      ...uploadedCertificates.map((uc) => ({
        id: uc.id,
        rankOrAward: uc.title,
        publishedAt: uc.issueDate,
        competition: {
          name: uc.title,
          organiserName: uc.issuingOrganization,
        },
      })),
    ];

    return {
      student: {
        fullName: st.user.fullName || 'Skiilskuul Student',
        username: st.username,
        bio: st.bio,
        city: st.city,
        studentClass: st.studentClass,
        section: st.section,
        academicYear: st.academicYear,
        school: st.school,
        interests: st.interests.map((i) => i.interest),
        careerInterests: st.careerInterests ?? [],
      },
      verifiedSkills: skills,
      projects,
      verifiedAchievements: st.achievementVisibility === VisibilityScope.PUBLIC ? achievements : [],
      certificates: st.achievementVisibility === VisibilityScope.PUBLIC ? mergedCertificates : [],
      badges: badges.map((b) => ({
        id: b.id,
        name: b.badge.name,
        category: b.badge.category,
        description: b.badge.description,
        icon: b.badge.icon,
        issuedAt: b.issuedAt,
      })),
      sharedAt: share.createdAt,
    };
  }
}
