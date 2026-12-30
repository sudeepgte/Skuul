import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountStatus,
  AchievementCategory,
  AchievementStatus,
  AchievementVerificationAction,
  AchievementVerificationLevel,
  CertificateStatus,
  DisputeStatus,
  PostModerationStatus,
  ProjectSourceType,
  ProjectStage,
  ProjectVerificationStatus,
  SkillfolioEntityType,
  SkillVerificationStatus,
  VisibilityScope,
} from '@prisma/client';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { StudentContext } from '../../student-portal/student-context.decorators';
import {
  CreateCertificateDto,
  CreateSkillfolioAchievementDto,
  CreateSkillfolioSkillDto,
  ImportSocialPostProjectDto,
  OpenDisputeDto,
  RespondRecommendationDto,
  SubmitSkillfolioProjectDto,
  UpdateCertificateDto,
  UpdateSkillfolioProfileDto,
  UpdateSkillfolioSkillDto,
  UpsertSkillfolioProjectDto,
} from '../dto/skillfolio.dto';
import {
  assertPublicPortfolioAllowed,
  checkParentalPublicConsent,
  logPortfolioAudit,
  sanitizeHttpUrl,
} from '../utils/skillfolio-helpers.util';
import { SkillfolioTaxonomyService } from './skillfolio-taxonomy.service';

@Injectable()
export class SkillfolioStudentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly taxonomy: SkillfolioTaxonomyService,
  ) {}

  private async findScopedReviewerUserIds(student: StudentContext): Promise<string[]> {
    const ids = new Set<string>();
    if (student.school.adminId) ids.add(student.school.adminId);
    if (student.studentClass) {
      const assignments = await this.prisma.teacherSchoolAssignment.findMany({
        where: {
          schoolId: student.school.id,
          isActive: true,
          className: { equals: student.studentClass, mode: 'insensitive' },
        },
        select: {
          section: true,
          teacher: { select: { userId: true, status: true, isActiveInSchool: true } },
        },
      });
      for (const a of assignments) {
        if (a.teacher.status !== 'APPROVED' || !a.teacher.isActiveInSchool) continue;
        if (
          !a.section ||
          !student.section ||
          a.section.trim().toLowerCase() === student.section.trim().toLowerCase()
        ) {
          ids.add(a.teacher.userId);
        }
      }
    }
    return Array.from(ids);
  }

  private async notifyScopedReviewers(
    student: StudentContext,
    payload: {
      type: string;
      title: string;
      message: string;
      entityType: string;
      entityId: string;
      includeAdmin?: boolean;
      teacherOnlyIfAvailable?: boolean;
    },
  ): Promise<void> {
    const allIds = await this.findScopedReviewerUserIds(student);
    const teacherIds = allIds.filter((id) => id !== student.school.adminId);
    const targetIds =
      payload.teacherOnlyIfAvailable && teacherIds.length > 0
        ? teacherIds
        : payload.includeAdmin === false
          ? teacherIds
          : allIds;

    if (targetIds.length === 0) return;
    await this.notifications
      .createMany(
        targetIds.map((recipientId) => ({
          schoolId: student.school.id,
          recipientId,
          type: payload.type,
          title: payload.title,
          message: payload.message,
          entityType: payload.entityType,
          entityId: payload.entityId,
          actionUrl:
            recipientId === student.school.adminId
              ? '/school-admin/skillfolio'
              : '/teacher/skillfolio',
        })),
      )
      .catch(() => undefined);
  }

  // ---- Overview & Sources ----

  async getOverview(student: StudentContext) {
    await this.taxonomy.evaluateAndAwardBadges(student.id, student.school.id).catch(() => 0);

    const [
      user,
      interests,
      skills,
      projects,
      certificates,
      compResults,
      achievements,
      badgeAwards,
      activeShare,
      consentSummary,
      taxonomy,
      recommendations,
      disputes,
      clubs,
      events,
      competitions,
      mySocialPosts,
    ] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: student.userId },
        select: {
          id: true,
          email: true,
          fullName: true,
          profilePictureFileId: true,
        },
      }),
      this.prisma.studentInterest.findMany({
        where: { studentId: student.id },
        orderBy: { interest: 'asc' },
      }),
      this.prisma.studentSkill.findMany({
        where: { studentId: student.id },
        orderBy: [{ isVerified: 'desc' }, { updatedAt: 'desc' }],
      }),
      this.prisma.studentProject.findMany({
        where: { studentId: student.id },
        orderBy: [{ isFeatured: 'desc' }, { updatedAt: 'desc' }],
        include: {
          reviews: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
      }),
      this.prisma.studentCertificate.findMany({
        where: { studentId: student.id },
        orderBy: { issueDate: 'desc' },
        include: { reviews: { orderBy: { createdAt: 'desc' }, take: 5 } },
      }),
      this.prisma.competitionResult.findMany({
        where: { studentId: student.id },
        orderBy: { publishedAt: 'desc' },
        include: {
          competition: { select: { id: true, name: true, organiserName: true, category: true } },
        },
      }),
      this.prisma.achievement.findMany({
        where: { studentId: student.id },
        orderBy: { achievementDate: 'desc' },
        include: {
          verifications: {
            orderBy: { createdAt: 'desc' },
            include: { reviewer: { select: { id: true, fullName: true, role: true } } },
          },
        },
      }),
      this.prisma.studentBadgeAward.findMany({
        where: { studentId: student.id },
        orderBy: { issuedAt: 'desc' },
        include: { badge: true },
      }),
      this.prisma.portfolioShare.findFirst({
        where: { studentId: student.id, isActive: true, revokedAt: null },
        orderBy: { createdAt: 'desc' },
      }),
      checkParentalPublicConsent(this.prisma, student.id, student.consentAccepted),
      this.taxonomy.getPublicTaxonomy(false),
      this.prisma.studentRecommendation.findMany({
        where: { studentId: student.id },
        orderBy: { createdAt: 'desc' },
        include: { teacher: { select: { user: { select: { fullName: true } }, subject: true } } },
      }),
      this.prisma.verificationDispute.findMany({
        where: { studentId: student.id },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.clubMembership.findMany({
        where: { studentId: student.id, status: 'APPROVED' },
        select: { club: { select: { id: true, name: true, category: true } } },
      }),
      this.prisma.eventRegistration.findMany({
        where: { studentId: student.id, status: { in: ['APPROVED', 'PENDING'] } },
        select: { event: { select: { id: true, name: true, category: true, startDate: true } } },
        take: 25,
      }),
      this.prisma.competition.findMany({
        where: { status: { in: ['PUBLISHED', 'COMPLETED', 'CLOSED'] } },
        select: { id: true, name: true, category: true, organiserName: true },
        orderBy: { competitionDate: 'desc' },
        take: 30,
      }),
      this.prisma.socialPost.findMany({
        where: { authorId: student.userId, moderationStatus: PostModerationStatus.ACTIVE },
        orderBy: { createdAt: 'desc' },
        take: 25,
        select: {
          id: true,
          content: true,
          postType: true,
          mediaFileIds: true,
          visibility: true,
          createdAt: true,
        },
      }),
    ]);

    const reviewerIds = Array.from(
      new Set([
        ...skills.map((s) => s.verifiedById).filter((id): id is string => Boolean(id)),
        ...projects.map((p) => p.verifiedById).filter((id): id is string => Boolean(id)),
        ...certificates.map((c) => c.verifiedById).filter((id): id is string => Boolean(id)),
      ]),
    );
    const reviewers =
      reviewerIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: reviewerIds } },
            select: { id: true, fullName: true, role: true },
          })
        : [];
    const reviewerMap = new Map(reviewers.map((r) => [r.id, r]));

    // Separate club certificates vs regular achievements cleanly without duplicates
    const regularAchievements = achievements.filter((a) => !a.title.startsWith('[CERTIFICATE] '));
    const clubCertAchievements = achievements.filter((a) => a.title.startsWith('[CERTIFICATE] '));

    const syncedCompResultIds = new Set(
      certificates.map((c) => c.competitionResultId).filter((id): id is string => Boolean(id)),
    );
    const officialCompCertificates = compResults
      .filter((r) => r.certificateFileId && !syncedCompResultIds.has(r.id))
      .map((r) => ({
        id: r.id,
        title: `${r.competition.name} — ${r.rankOrAward}`,
        category: r.competition.category || 'Competitions',
        issuingOrganization: r.competition.organiserName,
        issuerName: r.competition.organiserName,
        credentialId: `COMP-${r.id.slice(0, 8).toUpperCase()}`,
        issueDate: r.publishedAt,
        expiryDate: null,
        certificateLevel: 'Official Competition Result',
        certificateFileId: r.certificateFileId,
        credentialUrl: null,
        description: r.remarks,
        visibility: VisibilityScope.SCHOOL,
        status: CertificateStatus.VERIFIED,
        isVerified: true,
        verifiedAt: r.publishedAt,
        source: 'COMPETITION_RESULT',
        reviews: [],
      }));

    const clubIssuedCerts = clubCertAchievements.map((a) => ({
      id: a.id,
      title: a.title.replace(/^\[CERTIFICATE\]\s*/, ''),
      category: 'Club',
      issuingOrganization: a.issuingOrganization || student.school.name,
      issuerName: student.school.name,
      credentialId: `CLUB-${a.id.slice(0, 8).toUpperCase()}`,
      issueDate: a.achievementDate,
      expiryDate: null,
      certificateLevel: 'School Club Certificate',
      certificateFileId: a.evidenceFileId,
      credentialUrl: null,
      description: a.description,
      visibility: a.visibility,
      status: CertificateStatus.VERIFIED,
      isVerified: true,
      verifiedAt: a.verifiedAt ?? a.achievementDate,
      source: 'CLUB_CERTIFICATE',
      reviews: [],
    }));

    const allCertificates = [
      ...certificates.map((c) => ({
        ...c,
        source: c.competitionResultId ? 'COMPETITION_RESULT' : 'STUDENT_CERTIFICATE',
        verifiedBy: c.verifiedById ? (reviewerMap.get(c.verifiedById) ?? null) : null,
      })),
      ...officialCompCertificates,
      ...clubIssuedCerts,
    ];

    const enrichedSkills = skills.map((s) => ({
      ...s,
      verifiedBy: s.verifiedById ? (reviewerMap.get(s.verifiedById) ?? null) : null,
    }));

    const enrichedProjects = projects.map((p) => ({
      ...p,
      verifiedBy: p.verifiedById ? (reviewerMap.get(p.verifiedById) ?? null) : null,
    }));

    const verifiedSkillsCount = enrichedSkills.filter(
      (s) => s.isVerified || s.status === SkillVerificationStatus.VERIFIED,
    ).length;
    const verifiedProjectsCount = enrichedProjects.filter(
      (p) => p.verificationStatus === ProjectVerificationStatus.VERIFIED,
    ).length;
    const verifiedCertificatesCount = allCertificates.filter(
      (c) => c.isVerified || c.status === CertificateStatus.VERIFIED,
    ).length;
    const verifiedAchievementsCount = regularAchievements.filter(
      (a) => a.status === AchievementStatus.VERIFIED,
    ).length;

    const completionSections = [
      {
        key: 'profile',
        label: 'Profile Introduction & Interests',
        completed:
          Boolean(student.bio?.trim()) &&
          (interests.length > 0 || (student.careerInterests?.length ?? 0) > 0),
        hint: 'Add a portfolio introduction, personal interests, or career interests.',
      },
      {
        key: 'skills',
        label: 'Documented Skills',
        completed: enrichedSkills.length >= 2,
        hint: 'Document at least 2 skills with proficiency levels and categories.',
      },
      {
        key: 'projects',
        label: 'Structured Project',
        completed: enrichedProjects.some(
          (p) =>
            p.verificationStatus !== ProjectVerificationStatus.DRAFT &&
            Boolean(p.description || p.shortDescription),
        ),
        hint: 'Complete and publish or submit at least 1 structured project with details.',
      },
      {
        key: 'certificates',
        label: 'Certificate or Official Credential',
        completed: allCertificates.length > 0,
        hint: 'Add at least 1 verified competition certificate or structured credential.',
      },
      {
        key: 'achievements',
        label: 'Verified Achievement or Review',
        completed:
          verifiedAchievementsCount > 0 || verifiedProjectsCount > 0 || verifiedSkillsCount > 0,
        hint: 'Earn verification from an assigned Teacher, School Admin, or Official Organiser.',
      },
      {
        key: 'badges',
        label: 'Rule-Earned Badge',
        completed: badgeAwards.length > 0,
        hint: 'Unlock at least 1 Skillfolio badge through verified portfolio milestones.',
      },
    ];

    const completionPercent = Math.round(
      (completionSections.filter((s) => s.completed).length / completionSections.length) * 100,
    );

    const linkedPostMap = new Map(
      enrichedProjects
        .filter((p) => p.sourceSocialPostId)
        .map((p) => [
          p.sourceSocialPostId!,
          { id: p.id, title: p.title, verificationStatus: p.verificationStatus },
        ]),
    );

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
        studentClass: student.studentClass,
        section: student.section,
        academicYear: student.academicYear,
        interests: interests.map((i) => i.interest),
        careerInterests: student.careerInterests ?? [],
        featuredSkillIds: student.featuredSkillIds ?? [],
        featuredProjectIds: student.featuredProjectIds ?? [],
        profileVisibility: student.profileVisibility,
        projectVisibility: student.projectVisibility,
        achievementVisibility: student.achievementVisibility,
        portfolioUpdatedAt: student.portfolioUpdatedAt,
      },
      consent: consentSummary,
      stats: {
        completionPercent,
        totalSkills: enrichedSkills.length,
        verifiedSkills: verifiedSkillsCount,
        totalProjects: enrichedProjects.length,
        verifiedProjects: verifiedProjectsCount,
        certificatesEarned: allCertificates.length,
        verifiedCertificates: verifiedCertificatesCount,
        totalAchievements: regularAchievements.length,
        verifiedAchievements: verifiedAchievementsCount,
        badgesEarned: badgeAwards.length,
      },
      completionSections,
      featuredSkills:
        (student.featuredSkillIds?.length ?? 0) > 0
          ? enrichedSkills.filter((s) => student.featuredSkillIds.includes(s.id))
          : enrichedSkills.slice(0, 6),
      featuredProjects:
        (student.featuredProjectIds?.length ?? 0) > 0
          ? enrichedProjects.filter((p) => student.featuredProjectIds.includes(p.id))
          : enrichedProjects
              .filter((p) => p.verificationStatus !== ProjectVerificationStatus.DRAFT)
              .slice(0, 4),
      skills: enrichedSkills,
      projects: enrichedProjects,
      certificates: allCertificates,
      achievements: regularAchievements,
      badges: badgeAwards,
      allBadgeDefinitions: taxonomy.badgeDefinitions,
      taxonomy: {
        skillCategories: taxonomy.skillCategories,
        projectCategories: taxonomy.projectCategories,
        certificateCategories: taxonomy.certificateCategories,
        achievementCategories: taxonomy.achievementCategories,
        controlledSkills: taxonomy.controlledSkills,
        recognisedSources: taxonomy.recognisedSources,
        verificationRules: taxonomy.verificationRules,
      },
      recommendations,
      disputes,
      share: activeShare
        ? {
            id: activeShare.id,
            token: activeShare.token,
            createdAt: activeShare.createdAt,
            isActive: activeShare.isActive,
          }
        : null,
      linkableSources: {
        clubs: clubs.map((c) => c.club),
        events: events.map((e) => e.event),
        competitions,
        socialPosts: mySocialPosts.map((sp) => ({
          ...sp,
          linkedProject: linkedPostMap.get(sp.id) ?? null,
        })),
      },
    };
  }

  async updateProfile(
    student: StudentContext,
    actor: AuthenticatedUser,
    dto: UpdateSkillfolioProfileDto,
  ) {
    if (dto.profileVisibility === VisibilityScope.PUBLIC) {
      await assertPublicPortfolioAllowed(this.prisma, student.id, student.consentAccepted);
    }

    if (dto.username?.trim()) {
      const normalized = dto.username.trim().toLowerCase();
      const taken = await this.prisma.studentProfile.findFirst({
        where: { username: normalized, NOT: { id: student.id } },
        select: { id: true },
      });
      if (taken) throw new ConflictException('Username is already taken');
    }

    await this.prisma.$transaction(async (tx) => {
      if (dto.fullName !== undefined || dto.profilePictureFileId !== undefined) {
        await tx.user.update({
          where: { id: student.userId },
          data: {
            ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() || null } : {}),
            ...(dto.profilePictureFileId !== undefined
              ? { profilePictureFileId: dto.profilePictureFileId }
              : {}),
          },
        });
      }

      if (dto.interests) {
        const cleanInterests = Array.from(
          new Set(dto.interests.map((x) => x.trim()).filter((x) => x.length > 0 && x.length <= 80)),
        );
        await tx.studentInterest.deleteMany({ where: { studentId: student.id } });
        if (cleanInterests.length > 0) {
          await tx.studentInterest.createMany({
            data: cleanInterests.map((interest) => ({ studentId: student.id, interest })),
          });
        }
      }

      await tx.studentProfile.update({
        where: { id: student.id },
        data: {
          ...(dto.username !== undefined
            ? { username: dto.username.trim().toLowerCase() || null }
            : {}),
          ...(dto.bio !== undefined ? { bio: dto.bio.trim() || null } : {}),
          ...(dto.city !== undefined ? { city: dto.city.trim() || null } : {}),
          ...(dto.careerInterests !== undefined
            ? {
                careerInterests: Array.from(
                  new Set(dto.careerInterests.map((x) => x.trim()).filter(Boolean)),
                ).slice(0, 20),
              }
            : {}),
          ...(dto.featuredSkillIds !== undefined ? { featuredSkillIds: dto.featuredSkillIds } : {}),
          ...(dto.featuredProjectIds !== undefined
            ? { featuredProjectIds: dto.featuredProjectIds }
            : {}),
          ...(dto.profileVisibility !== undefined
            ? { profileVisibility: dto.profileVisibility }
            : {}),
          ...(dto.projectVisibility !== undefined
            ? { projectVisibility: dto.projectVisibility }
            : {}),
          ...(dto.achievementVisibility !== undefined
            ? { achievementVisibility: dto.achievementVisibility }
            : {}),
          portfolioUpdatedAt: new Date(),
        },
      });
    });

    await logPortfolioAudit(this.prisma, {
      schoolId: student.school.id,
      studentId: student.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'SKILLFOLIO_PROFILE_UPDATED',
      entityType: 'StudentProfile',
      entityId: student.id,
      summary: 'Updated Skillfolio profile summary and visibility settings',
    });

    return { updated: true };
  }

  // ---- Skills ----

  async createSkill(
    student: StudentContext,
    actor: AuthenticatedUser,
    dto: CreateSkillfolioSkillDto,
  ) {
    const cleanName = dto.name.trim();
    const existing = await this.prisma.studentSkill.findUnique({
      where: { studentId_name: { studentId: student.id, name: cleanName } },
    });
    if (existing) {
      throw new ConflictException(`Skill "${cleanName}" is already in your Skillfolio`);
    }

    if (dto.relatedProjectId) {
      const proj = await this.prisma.studentProject.findFirst({
        where: { id: dto.relatedProjectId, studentId: student.id },
        select: { id: true },
      });
      if (!proj) throw new BadRequestException('Selected related project was not found');
    }

    const requestVerify = Boolean(dto.requestVerification);
    if (requestVerify && !dto.evidenceFileId && !dto.evidenceUrl?.trim()) {
      throw new BadRequestException(
        'Supporting evidence link or attachment is required to request skill verification',
      );
    }

    const skill = await this.prisma.studentSkill.create({
      data: {
        studentId: student.id,
        name: cleanName,
        category: dto.category.trim(),
        proficiencyLevel: dto.proficiencyLevel.trim().toUpperCase(),
        description: dto.description?.trim() || null,
        experienceDuration: dto.experienceDuration?.trim() || null,
        relatedSubject: dto.relatedSubject?.trim() || null,
        relatedProjectId: dto.relatedProjectId || null,
        evidenceUrl: sanitizeHttpUrl(dto.evidenceUrl),
        evidenceFileId: dto.evidenceFileId || null,
        visibility: dto.visibility ?? VisibilityScope.SCHOOL,
        declarationAccepted: Boolean(dto.declarationAccepted),
        // Never allow automatic verification on self-added skills
        status: requestVerify
          ? SkillVerificationStatus.PENDING
          : SkillVerificationStatus.SELF_DECLARED,
        isVerified: false,
      },
    });

    if (requestVerify) {
      await this.notifyScopedReviewers(student, {
        type: 'SKILL_VERIFICATION_SUBMITTED',
        title: 'Skill Verification Requested',
        message: `${actor.email} requested verification for skill "${skill.name}".`,
        entityType: 'StudentSkill',
        entityId: skill.id,
        teacherOnlyIfAvailable: true,
      });
    }

    return skill;
  }

  async updateSkill(student: StudentContext, skillId: string, dto: UpdateSkillfolioSkillDto) {
    const existing = await this.prisma.studentSkill.findFirst({
      where: { id: skillId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Skill not found');
    if (existing.isVerified || existing.status === SkillVerificationStatus.VERIFIED) {
      throw new ForbiddenException('Verified skills cannot be modified directly');
    }

    return this.prisma.studentSkill.update({
      where: { id: skillId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
        ...(dto.proficiencyLevel !== undefined
          ? { proficiencyLevel: dto.proficiencyLevel.trim().toUpperCase() }
          : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.experienceDuration !== undefined
          ? { experienceDuration: dto.experienceDuration.trim() || null }
          : {}),
        ...(dto.relatedSubject !== undefined
          ? { relatedSubject: dto.relatedSubject.trim() || null }
          : {}),
        ...(dto.relatedProjectId !== undefined
          ? { relatedProjectId: dto.relatedProjectId || null }
          : {}),
        ...(dto.evidenceUrl !== undefined ? { evidenceUrl: sanitizeHttpUrl(dto.evidenceUrl) } : {}),
        ...(dto.evidenceFileId !== undefined ? { evidenceFileId: dto.evidenceFileId || null } : {}),
        ...(dto.visibility !== undefined ? { visibility: dto.visibility } : {}),
        ...(dto.declarationAccepted !== undefined
          ? { declarationAccepted: dto.declarationAccepted }
          : {}),
      },
    });
  }

  async deleteSkill(student: StudentContext, skillId: string) {
    const existing = await this.prisma.studentSkill.findFirst({
      where: { id: skillId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Skill not found');
    if (existing.isVerified || existing.status === SkillVerificationStatus.VERIFIED) {
      throw new ForbiddenException('Verified skills cannot be deleted without dispute review');
    }
    await this.prisma.studentSkill.delete({ where: { id: skillId } });
    return { deleted: true };
  }

  // ---- Projects (6-Step + Autosave + Submit + Social Import) ----

  async createProjectDraftOrRecord(
    student: StudentContext,
    actor: AuthenticatedUser,
    dto: UpsertSkillfolioProjectDto,
  ) {
    const title = dto.title?.trim() || 'Untitled Project Draft';
    const category = dto.category?.trim() || 'Technology';
    const isDraft = dto.isDraft !== false;

    if (dto.sourceSocialPostId) {
      const post = await this.prisma.socialPost.findUnique({
        where: { id: dto.sourceSocialPostId },
        select: { authorId: true },
      });
      if (!post || post.authorId !== student.userId) {
        throw new ForbiddenException('You can only link your own Social Feed posts');
      }
    }

    const project = await this.prisma.studentProject.create({
      data: {
        schoolId: student.school.id,
        studentId: student.id,
        title,
        category,
        shortDescription: dto.shortDescription?.trim() || null,
        description: dto.description?.trim() || null,
        thumbnailFileId: dto.thumbnailFileId || null,
        projectStage: dto.projectStage ?? ProjectStage.IN_PROGRESS,
        verificationStatus: isDraft
          ? ProjectVerificationStatus.DRAFT
          : ProjectVerificationStatus.PUBLISHED,
        status: isDraft ? 'DRAFT' : 'PUBLISHED',
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        completedAt: dto.completedAt ? new Date(dto.completedAt) : null,
        isTeamProject: Boolean(dto.isTeamProject),
        teamMembers: (dto.teamMembers ?? []).map((t) => t.trim()).filter(Boolean),
        roleInProject: dto.roleInProject?.trim() || null,
        problemStatement: dto.problemStatement?.trim() || null,
        objective: dto.objective?.trim() || null,
        methodology: dto.methodology?.trim() || null,
        outcome: dto.outcome?.trim() || null,
        skillsUsed: (dto.skillsUsed ?? []).map((s) => s.trim()).filter(Boolean),
        toolsTechnologies: (dto.toolsTechnologies ?? []).map((s) => s.trim()).filter(Boolean),
        relatedSubjects: (dto.relatedSubjects ?? []).map((s) => s.trim()).filter(Boolean),
        learningOutcomes: (dto.learningOutcomes ?? []).map((s) => s.trim()).filter(Boolean),
        mediaFileIds: dto.mediaFileIds ?? [],
        demoFileIds: dto.demoFileIds ?? [],
        docFileIds: dto.docFileIds ?? [],
        presentationFileIds: dto.presentationFileIds ?? [],
        videoUrl: sanitizeHttpUrl(dto.videoUrl),
        externalUrl: sanitizeHttpUrl(dto.externalUrl),
        githubUrl: sanitizeHttpUrl(dto.githubUrl),
        projectSource: dto.projectSource ?? ProjectSourceType.PERSONAL,
        relatedActivityName: dto.relatedActivityName?.trim() || null,
        relatedEventId: dto.relatedEventId || null,
        relatedCompetitionId: dto.relatedCompetitionId || null,
        sourceSocialPostId: dto.sourceSocialPostId || null,
        declarationAccepted: Boolean(dto.declarationAccepted),
        isFeatured: Boolean(dto.isFeatured),
        visibility: dto.visibility ?? student.projectVisibility,
        lastAutosavedAt: new Date(),
      },
    });

    await logPortfolioAudit(this.prisma, {
      schoolId: student.school.id,
      studentId: student.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: isDraft ? 'PROJECT_DRAFT_CREATED' : 'PROJECT_CREATED',
      entityType: 'StudentProject',
      entityId: project.id,
      summary: `Created project "${project.title}" (${project.verificationStatus})`,
    });

    return project;
  }

  async updateProject(student: StudentContext, projectId: string, dto: UpsertSkillfolioProjectDto) {
    const existing = await this.prisma.studentProject.findFirst({
      where: { id: projectId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Project not found');

    const titleChanged =
      dto.title !== undefined && (dto.title.trim() || existing.title) !== existing.title;
    const descriptionChanged =
      dto.description !== undefined &&
      (dto.description.trim() || null) !== (existing.description ?? null);
    const outcomeChanged =
      dto.outcome !== undefined &&
      (dto.outcome.trim() || null) !== (existing.outcome ?? null);

    if (
      existing.verificationStatus === ProjectVerificationStatus.VERIFIED &&
      (titleChanged || descriptionChanged || outcomeChanged)
    ) {
      throw new ForbiddenException(
        'Verified project core details are locked. You may update visibility or featured status only.',
      );
    }

    const updated = await this.prisma.studentProject.update({
      where: { id: projectId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() || existing.title } : {}),
        ...(dto.category !== undefined
          ? { category: dto.category.trim() || existing.category }
          : {}),
        ...(dto.shortDescription !== undefined
          ? { shortDescription: dto.shortDescription.trim() || null }
          : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.thumbnailFileId !== undefined
          ? { thumbnailFileId: dto.thumbnailFileId || null }
          : {}),
        ...(dto.projectStage !== undefined ? { projectStage: dto.projectStage } : {}),
        ...(dto.startDate !== undefined
          ? { startDate: dto.startDate ? new Date(dto.startDate) : null }
          : {}),
        ...(dto.completedAt !== undefined
          ? { completedAt: dto.completedAt ? new Date(dto.completedAt) : null }
          : {}),
        ...(dto.isTeamProject !== undefined ? { isTeamProject: dto.isTeamProject } : {}),
        ...(dto.teamMembers !== undefined
          ? { teamMembers: dto.teamMembers.map((x) => x.trim()).filter(Boolean) }
          : {}),
        ...(dto.roleInProject !== undefined
          ? { roleInProject: dto.roleInProject.trim() || null }
          : {}),
        ...(dto.problemStatement !== undefined
          ? { problemStatement: dto.problemStatement.trim() || null }
          : {}),
        ...(dto.objective !== undefined ? { objective: dto.objective.trim() || null } : {}),
        ...(dto.methodology !== undefined ? { methodology: dto.methodology.trim() || null } : {}),
        ...(dto.outcome !== undefined ? { outcome: dto.outcome.trim() || null } : {}),
        ...(dto.skillsUsed !== undefined
          ? { skillsUsed: dto.skillsUsed.map((x) => x.trim()).filter(Boolean) }
          : {}),
        ...(dto.toolsTechnologies !== undefined
          ? { toolsTechnologies: dto.toolsTechnologies.map((x) => x.trim()).filter(Boolean) }
          : {}),
        ...(dto.relatedSubjects !== undefined
          ? { relatedSubjects: dto.relatedSubjects.map((x) => x.trim()).filter(Boolean) }
          : {}),
        ...(dto.learningOutcomes !== undefined
          ? { learningOutcomes: dto.learningOutcomes.map((x) => x.trim()).filter(Boolean) }
          : {}),
        ...(dto.mediaFileIds !== undefined ? { mediaFileIds: dto.mediaFileIds } : {}),
        ...(dto.demoFileIds !== undefined ? { demoFileIds: dto.demoFileIds } : {}),
        ...(dto.docFileIds !== undefined ? { docFileIds: dto.docFileIds } : {}),
        ...(dto.presentationFileIds !== undefined
          ? { presentationFileIds: dto.presentationFileIds }
          : {}),
        ...(dto.videoUrl !== undefined ? { videoUrl: sanitizeHttpUrl(dto.videoUrl) } : {}),
        ...(dto.externalUrl !== undefined ? { externalUrl: sanitizeHttpUrl(dto.externalUrl) } : {}),
        ...(dto.githubUrl !== undefined ? { githubUrl: sanitizeHttpUrl(dto.githubUrl) } : {}),
        ...(dto.projectSource !== undefined ? { projectSource: dto.projectSource } : {}),
        ...(dto.relatedActivityName !== undefined
          ? { relatedActivityName: dto.relatedActivityName.trim() || null }
          : {}),
        ...(dto.relatedEventId !== undefined ? { relatedEventId: dto.relatedEventId || null } : {}),
        ...(dto.relatedCompetitionId !== undefined
          ? { relatedCompetitionId: dto.relatedCompetitionId || null }
          : {}),
        ...(dto.sourceSocialPostId !== undefined
          ? { sourceSocialPostId: dto.sourceSocialPostId || null }
          : {}),
        ...(dto.declarationAccepted !== undefined
          ? { declarationAccepted: dto.declarationAccepted }
          : {}),
        ...(dto.isFeatured !== undefined ? { isFeatured: dto.isFeatured } : {}),
        ...(dto.visibility !== undefined ? { visibility: dto.visibility } : {}),
        lastAutosavedAt: new Date(),
      },
    });

    await this.prisma.studentProfile.update({
      where: { id: student.id },
      data: { portfolioUpdatedAt: new Date() },
    });

    return updated;
  }

  async submitProject(
    student: StudentContext,
    actor: AuthenticatedUser,
    projectId: string,
    dto: SubmitSkillfolioProjectDto,
  ) {
    const existing = await this.prisma.studentProject.findFirst({
      where: { id: projectId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Project not found');
    if (existing.verificationStatus === ProjectVerificationStatus.VERIFIED) {
      throw new BadRequestException('Project is already verified');
    }

    if (!existing.title?.trim() || existing.title === 'Untitled Project Draft') {
      throw new BadRequestException('Project title is required before submitting');
    }
    if (!existing.category?.trim()) {
      throw new BadRequestException('Project category is required before submitting');
    }
    if (!existing.shortDescription?.trim() && !existing.description?.trim()) {
      throw new BadRequestException('Short or detailed project description is required');
    }
    if (!existing.declarationAccepted) {
      throw new BadRequestException(
        'Please confirm the student originality declaration before submitting',
      );
    }

    const mode = dto.mode ?? 'SUBMIT_FOR_REVIEW';
    const nextVerificationStatus =
      mode === 'PUBLISH_PORTFOLIO'
        ? ProjectVerificationStatus.PUBLISHED
        : ProjectVerificationStatus.PENDING_REVIEW;

    const updated = await this.prisma.studentProject.update({
      where: { id: projectId },
      data: {
        status: 'PUBLISHED',
        verificationStatus: nextVerificationStatus,
        projectStage:
          existing.projectStage === ProjectStage.IDEA
            ? ProjectStage.PUBLISHED
            : existing.projectStage,
      },
    });

    if (mode === 'SUBMIT_FOR_REVIEW') {
      await this.prisma.studentProjectReview.create({
        data: {
          projectId: updated.id,
          reviewerId: actor.id,
          reviewerRole: actor.role,
          action: ProjectVerificationStatus.PENDING_REVIEW,
          remarks: 'Submitted by student for verification review',
        },
      });

      await this.notifyScopedReviewers(student, {
        type: 'PROJECT_SUBMITTED',
        title: `Project Pending Review: ${updated.title}`,
        message: `${actor.email} submitted project "${updated.title}" (${updated.category}) for verification.`,
        entityType: 'StudentProject',
        entityId: updated.id,
        teacherOnlyIfAvailable: updated.projectSource === ProjectSourceType.CLASSROOM,
      });
    }

    await logPortfolioAudit(this.prisma, {
      schoolId: student.school.id,
      studentId: student.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: mode === 'SUBMIT_FOR_REVIEW' ? 'PROJECT_SUBMITTED' : 'PROJECT_PUBLISHED',
      entityType: 'StudentProject',
      entityId: updated.id,
      summary: `Student ${mode === 'SUBMIT_FOR_REVIEW' ? 'submitted' : 'published'} project "${updated.title}"`,
    });

    await this.taxonomy.evaluateAndAwardBadges(student.id, student.school.id).catch(() => 0);
    return updated;
  }

  async deleteProject(student: StudentContext, projectId: string) {
    const existing = await this.prisma.studentProject.findFirst({
      where: { id: projectId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Project not found');
    if (existing.verificationStatus === ProjectVerificationStatus.VERIFIED) {
      throw new ForbiddenException(
        'Verified projects cannot be deleted directly; archive or raise a dispute instead',
      );
    }
    await this.prisma.studentProject.delete({ where: { id: projectId } });
    return { deleted: true };
  }

  // ---- Social Feed <-> Skillfolio Integration ----

  async importFromSocialPost(
    student: StudentContext,
    actor: AuthenticatedUser,
    dto: ImportSocialPostProjectDto,
  ) {
    const post = await this.prisma.socialPost.findUnique({ where: { id: dto.postId } });
    if (!post || post.moderationStatus !== PostModerationStatus.ACTIVE) {
      throw new NotFoundException('Eligible Social Feed post not found');
    }
    if (post.authorId !== student.userId) {
      throw new ForbiddenException(
        'You can only import your own Social Feed posts into Skillfolio',
      );
    }

    if (dto.mode === 'LINK_EXISTING') {
      if (!dto.existingProjectId) {
        throw new BadRequestException('existingProjectId is required to link an existing project');
      }
      const existing = await this.prisma.studentProject.findFirst({
        where: { id: dto.existingProjectId, studentId: student.id },
      });
      if (!existing) throw new NotFoundException('Project not found in your Skillfolio');

      const mergedMedia = Array.from(new Set([...existing.mediaFileIds, ...post.mediaFileIds]));
      // Linking a social post NEVER changes verificationStatus or marks a project verified.
      const updated = await this.prisma.studentProject.update({
        where: { id: existing.id },
        data: {
          sourceSocialPostId: post.id,
          mediaFileIds: mergedMedia,
          relatedActivityName: existing.relatedActivityName || 'Imported from Social Feed Post',
        },
      });
      await logPortfolioAudit(this.prisma, {
        schoolId: student.school.id,
        studentId: student.id,
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'PROJECT_LINKED_SOCIAL_POST',
        entityType: 'StudentProject',
        entityId: updated.id,
        summary: `Linked Social Feed post to Skillfolio project "${updated.title}" (status unchanged)`,
      });
      return updated;
    }

    // Create a new structured project draft from the Social Feed post
    const created = await this.prisma.studentProject.create({
      data: {
        schoolId: student.school.id,
        studentId: student.id,
        title: dto.title?.trim() || post.content.slice(0, 72).trim() || 'Social Showcase Project',
        category: dto.category?.trim() || 'Technology',
        shortDescription: dto.shortDescription?.trim() || post.content.slice(0, 220),
        description: post.content,
        mediaFileIds: post.mediaFileIds,
        projectSource: ProjectSourceType.SOCIAL_FEED,
        relatedActivityName: 'Imported from Social Feed',
        sourceSocialPostId: post.id,
        projectStage: ProjectStage.IN_PROGRESS,
        verificationStatus: ProjectVerificationStatus.DRAFT,
        status: 'DRAFT',
        visibility:
          post.visibility === VisibilityScope.PUBLIC
            ? VisibilityScope.PUBLIC
            : VisibilityScope.SCHOOL,
        lastAutosavedAt: new Date(),
      },
    });

    await logPortfolioAudit(this.prisma, {
      schoolId: student.school.id,
      studentId: student.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'SOCIAL_POST_IMPORTED_TO_SKILLFOLIO',
      entityType: 'StudentProject',
      entityId: created.id,
      summary: `Imported Social Feed post ${post.id} into new Skillfolio draft "${created.title}"`,
    });

    return created;
  }

  async shareProjectToFeed(student: StudentContext, actor: AuthenticatedUser, projectId: string) {
    const project = await this.prisma.studentProject.findFirst({
      where: { id: projectId, studentId: student.id },
    });
    if (!project) throw new NotFoundException('Project not found');
    if (project.verificationStatus === ProjectVerificationStatus.DRAFT) {
      throw new BadRequestException(
        'Save/publish or submit your project before sharing to Social Feed',
      );
    }

    const lines = [
      `Project Showcase: ${project.title} (${project.category})`,
      project.shortDescription || project.description || '',
      project.skillsUsed.length > 0 ? `Skills: ${project.skillsUsed.join(', ')}` : '',
      `#Skillfolio #${project.category.replace(/[^a-zA-Z0-9]/g, '')}`,
    ].filter(Boolean);

    const post = await this.prisma.socialPost.create({
      data: {
        schoolId: student.school.id,
        authorId: student.userId,
        content: lines.join('\n\n'),
        postType: 'PROJECT',
        mediaFileIds: project.mediaFileIds.slice(0, 4),
        visibility:
          project.visibility === VisibilityScope.PUBLIC
            ? VisibilityScope.PUBLIC
            : VisibilityScope.SCHOOL,
      },
    });

    if (!project.sourceSocialPostId) {
      await this.prisma.studentProject.update({
        where: { id: project.id },
        data: { sourceSocialPostId: post.id },
      });
    }

    await logPortfolioAudit(this.prisma, {
      schoolId: student.school.id,
      studentId: student.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'SKILLFOLIO_PROJECT_SHARED_TO_FEED',
      entityType: 'SocialPost',
      entityId: post.id,
      summary: `Shared Skillfolio project "${project.title}" to Social Feed`,
    });

    return post;
  }

  // ---- Certificates ----

  async createCertificate(
    student: StudentContext,
    actor: AuthenticatedUser,
    dto: CreateCertificateDto,
  ) {
    const cleanUrl = sanitizeHttpUrl(dto.credentialUrl);
    if (!dto.isDraft) {
      if (!dto.certificateFileId && !cleanUrl) {
        throw new BadRequestException(
          'A certificate file upload or verifiable credential URL is required',
        );
      }
      if (!dto.declarationAccepted) {
        throw new BadRequestException('Please confirm the certificate authenticity declaration');
      }
    }

    const status = dto.isDraft ? CertificateStatus.DRAFT : CertificateStatus.PENDING_VERIFICATION;

    // Note: Recognised issuer match never marks a student-uploaded certificate automatically VERIFIED.
    const cert = await this.prisma.studentCertificate.create({
      data: {
        schoolId: student.school.id,
        studentId: student.id,
        title: dto.title.trim(),
        category: dto.category.trim(),
        issuingOrganization: dto.issuingOrganization.trim(),
        issuerName: dto.issuerName?.trim() || null,
        credentialId: dto.credentialId?.trim() || null,
        issueDate: new Date(dto.issueDate),
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
        certificateLevel: dto.certificateLevel?.trim() || null,
        relatedSkillId: dto.relatedSkillId || null,
        relatedProjectId: dto.relatedProjectId || null,
        relatedEventId: dto.relatedEventId || null,
        relatedCompetitionId: dto.relatedCompetitionId || null,
        certificateFileId: dto.certificateFileId || null,
        credentialUrl: cleanUrl,
        description: dto.description?.trim() || null,
        visibility: dto.visibility,
        declarationAccepted: Boolean(dto.declarationAccepted),
        status,
        isVerified: false,
      },
    });

    if (!dto.isDraft) {
      await this.prisma.certificateReview.create({
        data: {
          certificateId: cert.id,
          reviewerId: actor.id,
          reviewerRole: actor.role,
          action: CertificateStatus.PENDING_VERIFICATION,
          remarks: 'Certificate uploaded and submitted for verification',
        },
      });

      await this.notifyScopedReviewers(student, {
        type: 'CERTIFICATE_SUBMITTED',
        title: `Certificate Pending Verification: ${cert.title}`,
        message: `${actor.email} submitted "${cert.title}" issued by ${cert.issuingOrganization} for review.`,
        entityType: 'StudentCertificate',
        entityId: cert.id,
      });
    }

    return cert;
  }

  async updateCertificate(
    student: StudentContext,
    actor: AuthenticatedUser,
    certId: string,
    dto: UpdateCertificateDto,
  ) {
    const existing = await this.prisma.studentCertificate.findFirst({
      where: { id: certId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Certificate not found');
    if (existing.isVerified || existing.status === CertificateStatus.VERIFIED) {
      throw new ForbiddenException('Verified certificates cannot be altered');
    }

    const nextUrl =
      dto.credentialUrl !== undefined ? sanitizeHttpUrl(dto.credentialUrl) : existing.credentialUrl;
    const nextFileId =
      dto.certificateFileId !== undefined ? dto.certificateFileId : existing.certificateFileId;
    const submitNow = Boolean(dto.submitForVerification);
    if (submitNow && !nextFileId && !nextUrl) {
      throw new BadRequestException(
        'Certificate file or verification URL is required before submission',
      );
    }

    const nextStatus = submitNow ? CertificateStatus.PENDING_VERIFICATION : existing.status;

    const updated = await this.prisma.studentCertificate.update({
      where: { id: certId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
        ...(dto.issuingOrganization !== undefined
          ? { issuingOrganization: dto.issuingOrganization.trim() }
          : {}),
        ...(dto.issuerName !== undefined ? { issuerName: dto.issuerName.trim() || null } : {}),
        ...(dto.credentialId !== undefined
          ? { credentialId: dto.credentialId.trim() || null }
          : {}),
        ...(dto.issueDate !== undefined ? { issueDate: new Date(dto.issueDate) } : {}),
        ...(dto.expiryDate !== undefined
          ? { expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null }
          : {}),
        ...(dto.certificateLevel !== undefined
          ? { certificateLevel: dto.certificateLevel.trim() || null }
          : {}),
        ...(dto.certificateFileId !== undefined
          ? { certificateFileId: dto.certificateFileId || null }
          : {}),
        ...(dto.credentialUrl !== undefined ? { credentialUrl: nextUrl } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.visibility !== undefined ? { visibility: dto.visibility } : {}),
        ...(dto.declarationAccepted !== undefined
          ? { declarationAccepted: dto.declarationAccepted }
          : {}),
        status: nextStatus,
      },
    });

    if (submitNow) {
      await this.prisma.certificateReview.create({
        data: {
          certificateId: updated.id,
          reviewerId: actor.id,
          reviewerRole: actor.role,
          action: CertificateStatus.PENDING_VERIFICATION,
          remarks: 'Resubmitted certificate for verification',
        },
      });
    }

    return updated;
  }

  async withdrawCertificate(student: StudentContext, certId: string) {
    const existing = await this.prisma.studentCertificate.findFirst({
      where: { id: certId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Certificate not found');
    if (existing.isVerified || existing.status === CertificateStatus.VERIFIED) {
      throw new ForbiddenException(
        'Verified certificates cannot be withdrawn; open a dispute if needed',
      );
    }
    return this.prisma.studentCertificate.update({
      where: { id: certId },
      data: { status: CertificateStatus.WITHDRAWN },
    });
  }

  // ---- Achievements ----

  async createAchievement(
    student: StudentContext,
    actor: AuthenticatedUser,
    dto: CreateSkillfolioAchievementDto,
  ) {
    const status = dto.isDraft ? AchievementStatus.DRAFT : AchievementStatus.PENDING;
    const level =
      dto.category === AchievementCategory.EXTERNAL_CERTIFICATE
        ? AchievementVerificationLevel.EXTERNAL_ORGANISER
        : AchievementVerificationLevel.SCHOOL_LEVEL;

    const ach = await this.prisma.achievement.create({
      data: {
        schoolId: student.school.id,
        studentId: student.id,
        title: dto.title.trim(),
        category: dto.category,
        categoryName: dto.categoryName?.trim() || null,
        achievementDate: new Date(dto.achievementDate),
        issuingOrganization: dto.issuingOrganization?.trim() || null,
        description: dto.description?.trim() || null,
        relatedEventId: dto.relatedEventId || null,
        relatedCompetitionId: dto.relatedCompetitionId || null,
        relatedClubId: dto.relatedClubId || null,
        awardPosition: dto.awardPosition?.trim() || null,
        evidenceFileId: dto.evidenceFileId || null,
        evidenceUrl: sanitizeHttpUrl(dto.evidenceUrl),
        visibility: dto.visibility ?? student.achievementVisibility,
        declarationAccepted: Boolean(dto.declarationAccepted),
        submittedById: actor.id,
        verificationLevel: level,
        status,
        verifications: !dto.isDraft
          ? {
              create: {
                reviewerId: actor.id,
                action: AchievementVerificationAction.SUBMITTED,
                remarks: 'Submitted by student for verification',
              },
            }
          : undefined,
      },
    });

    if (!dto.isDraft) {
      await this.notifyScopedReviewers(student, {
        type: 'ACHIEVEMENT_SUBMITTED',
        title: `Achievement Pending Review: ${ach.title}`,
        message: `${actor.email} submitted "${ach.title}" for verification.`,
        entityType: 'Achievement',
        entityId: ach.id,
      });
    }

    return ach;
  }

  async withdrawAchievement(student: StudentContext, achievementId: string) {
    const existing = await this.prisma.achievement.findFirst({
      where: { id: achievementId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Achievement not found');
    if (existing.status === AchievementStatus.VERIFIED) {
      throw new ForbiddenException('Verified achievements cannot be withdrawn directly');
    }
    return this.prisma.achievement.update({
      where: { id: achievementId },
      data: { status: AchievementStatus.WITHDRAWN },
    });
  }

  // ---- Recommendations ----

  async respondRecommendation(
    student: StudentContext,
    recommendationId: string,
    dto: RespondRecommendationDto,
  ) {
    const existing = await this.prisma.studentRecommendation.findFirst({
      where: { id: recommendationId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Recommendation not found');
    return this.prisma.studentRecommendation.update({
      where: { id: recommendationId },
      data: {
        status: dto.status,
        studentNote: dto.studentNote?.trim() || null,
      },
    });
  }

  // ---- Verification History & Disputes ----

  async getVerificationHistory(student: StudentContext) {
    const [skills, projects, certificates, achievements, disputes] = await Promise.all([
      this.prisma.studentSkill.findMany({
        where: { studentId: student.id, status: { not: SkillVerificationStatus.SELF_DECLARED } },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.studentProject.findMany({
        where: {
          studentId: student.id,
          verificationStatus: { not: ProjectVerificationStatus.DRAFT },
        },
        orderBy: { updatedAt: 'desc' },
        include: { reviews: { orderBy: { createdAt: 'desc' }, take: 5 } },
      }),
      this.prisma.studentCertificate.findMany({
        where: { studentId: student.id, status: { not: CertificateStatus.DRAFT } },
        orderBy: { updatedAt: 'desc' },
        include: { reviews: { orderBy: { createdAt: 'desc' }, take: 5 } },
      }),
      this.prisma.achievement.findMany({
        where: {
          studentId: student.id,
          status: { not: AchievementStatus.DRAFT },
          NOT: { title: { startsWith: '[CERTIFICATE] ' } },
        },
        orderBy: { updatedAt: 'desc' },
        include: {
          verifications: {
            orderBy: { createdAt: 'desc' },
            include: { reviewer: { select: { fullName: true, role: true } } },
          },
        },
      }),
      this.prisma.verificationDispute.findMany({
        where: { studentId: student.id },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const reviewerIds = Array.from(
      new Set([
        ...skills.map((s) => s.verifiedById).filter((x): x is string => Boolean(x)),
        ...projects.map((p) => p.verifiedById).filter((x): x is string => Boolean(x)),
        ...projects.flatMap((p) => p.reviews.map((r) => r.reviewerId)),
        ...certificates.map((c) => c.verifiedById).filter((x): x is string => Boolean(x)),
        ...certificates.flatMap((c) => c.reviews.map((r) => r.reviewerId)),
      ]),
    );
    const reviewers =
      reviewerIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: reviewerIds } },
            select: { id: true, fullName: true, role: true },
          })
        : [];
    const reviewerMap = new Map(reviewers.map((r) => [r.id, r]));

    const entries = [
      ...skills.map((s) => {
        const rev = s.verifiedById ? reviewerMap.get(s.verifiedById) : null;
        return {
          id: s.id,
          recordType: 'SKILL' as const,
          title: s.name,
          submittedAt: s.updatedAt,
          reviewerName: rev?.fullName || null,
          reviewerRole: rev?.role || null,
          status: s.status,
          reviewedAt: s.verifiedAt,
          remarks: s.reviewerRemarks,
          canResubmit:
            s.status === SkillVerificationStatus.REJECTED ||
            s.status === SkillVerificationStatus.RESUBMISSION_REQUIRED,
        };
      }),
      ...projects.map((p) => {
        const latestReview = p.reviews.find((r) => r.reviewerId !== student.userId) ?? p.reviews[0];
        const rev =
          (p.verifiedById ? reviewerMap.get(p.verifiedById) : null) ||
          (latestReview ? reviewerMap.get(latestReview.reviewerId) : null);
        return {
          id: p.id,
          recordType: 'PROJECT' as const,
          title: p.title,
          submittedAt: p.createdAt,
          reviewerName: rev?.fullName || null,
          reviewerRole: p.verifiedByRole || latestReview?.reviewerRole || rev?.role || null,
          status: p.verificationStatus,
          reviewedAt: p.verifiedAt ?? latestReview?.createdAt ?? null,
          remarks: p.reviewerRemarks ?? latestReview?.remarks ?? null,
          canResubmit:
            p.verificationStatus === ProjectVerificationStatus.REJECTED ||
            p.verificationStatus === ProjectVerificationStatus.ADDITIONAL_EVIDENCE_REQUIRED,
        };
      }),
      ...certificates.map((c) => {
        const latestReview = c.reviews.find((r) => r.reviewerId !== student.userId) ?? c.reviews[0];
        const rev =
          (c.verifiedById ? reviewerMap.get(c.verifiedById) : null) ||
          (latestReview ? reviewerMap.get(latestReview.reviewerId) : null);
        return {
          id: c.id,
          recordType: 'CERTIFICATE' as const,
          title: c.title,
          submittedAt: c.createdAt,
          reviewerName: rev?.fullName || null,
          reviewerRole: c.verifiedByRole || latestReview?.reviewerRole || rev?.role || null,
          status: c.status,
          reviewedAt: c.verifiedAt ?? latestReview?.createdAt ?? null,
          remarks: c.reviewerRemarks ?? latestReview?.remarks ?? null,
          canResubmit:
            c.status === CertificateStatus.REJECTED ||
            c.status === CertificateStatus.ADDITIONAL_EVIDENCE_REQUIRED,
        };
      }),
      ...achievements.map((a) => {
        const latestRev =
          a.verifications.find((v) => v.action !== 'SUBMITTED') ?? a.verifications[0];
        return {
          id: a.id,
          recordType: 'ACHIEVEMENT' as const,
          title: a.title,
          submittedAt: a.createdAt,
          reviewerName: latestRev?.reviewer?.fullName || null,
          reviewerRole: latestRev?.reviewer?.role || null,
          status: a.status,
          reviewedAt: a.verifiedAt ?? latestRev?.createdAt ?? null,
          remarks: a.reviewerRemarks ?? latestRev?.remarks ?? null,
          canResubmit:
            a.status === AchievementStatus.REJECTED ||
            a.status === AchievementStatus.ADDITIONAL_EVIDENCE_REQUIRED,
        };
      }),
    ].sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());

    return { entries, disputes };
  }

  async openDispute(student: StudentContext, actor: AuthenticatedUser, dto: OpenDisputeDto) {
    let recordTitle = '';
    let originalStatus = '';

    if (dto.entityType === SkillfolioEntityType.SKILL) {
      const rec = await this.prisma.studentSkill.findFirst({
        where: { id: dto.entityId, studentId: student.id },
      });
      if (!rec) throw new NotFoundException('Skill not found');
      recordTitle = rec.name;
      originalStatus = rec.status;
    } else if (dto.entityType === SkillfolioEntityType.PROJECT) {
      const rec = await this.prisma.studentProject.findFirst({
        where: { id: dto.entityId, studentId: student.id },
      });
      if (!rec) throw new NotFoundException('Project not found');
      recordTitle = rec.title;
      originalStatus = rec.verificationStatus;
    } else if (dto.entityType === SkillfolioEntityType.CERTIFICATE) {
      const rec = await this.prisma.studentCertificate.findFirst({
        where: { id: dto.entityId, studentId: student.id },
      });
      if (!rec) throw new NotFoundException('Certificate not found');
      recordTitle = rec.title;
      originalStatus = rec.status;
    } else {
      const rec = await this.prisma.achievement.findFirst({
        where: { id: dto.entityId, studentId: student.id },
      });
      if (!rec) throw new NotFoundException('Achievement not found');
      recordTitle = rec.title;
      originalStatus = rec.status;
    }

    const existingOpen = await this.prisma.verificationDispute.findFirst({
      where: {
        studentId: student.id,
        entityType: dto.entityType,
        entityId: dto.entityId,
        status: { in: [DisputeStatus.OPEN, DisputeStatus.UNDER_REVIEW, DisputeStatus.ESCALATED] },
      },
    });
    if (existingOpen) {
      throw new ConflictException('An open dispute already exists for this record');
    }

    const dispute = await this.prisma.verificationDispute.create({
      data: {
        schoolId: student.school.id,
        studentId: student.id,
        entityType: dto.entityType,
        entityId: dto.entityId,
        recordTitle,
        originalStatus,
        raisedById: actor.id,
        raisedByRole: actor.role,
        reason: dto.reason.trim(),
        evidenceNote: dto.evidenceNote?.trim() || null,
        status: DisputeStatus.ESCALATED,
      },
    });

    await logPortfolioAudit(this.prisma, {
      schoolId: student.school.id,
      studentId: student.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'SKILLFOLIO_DISPUTE_OPENED',
      entityType: 'VerificationDispute',
      entityId: dispute.id,
      summary: `Student opened verification dispute on ${dto.entityType} "${recordTitle}"`,
      remarks: dto.reason.trim(),
    });

    const superAdmins = await this.prisma.user.findMany({
      where: { role: 'SUPER_ADMIN', status: AccountStatus.ACTIVE },
      select: { id: true },
      take: 10,
    });
    const notifyIds = Array.from(
      new Set([student.school.adminId, ...superAdmins.map((u) => u.id)]),
    );
    await this.notifications
      .createMany(
        notifyIds.map((recipientId) => ({
          schoolId: recipientId === student.school.adminId ? student.school.id : null,
          recipientId,
          type: 'SKILLFOLIO_DISPUTE_OPENED',
          title: `Verification Dispute Raised: ${recordTitle}`,
          message: `A student disputed the decision on "${recordTitle}": ${dto.reason.trim().slice(0, 120)}`,
          entityType: 'VerificationDispute',
          entityId: dispute.id,
          actionUrl:
            recipientId === student.school.adminId
              ? '/school-admin/skillfolio'
              : '/super-admin/talent_passport',
        })),
      )
      .catch(() => undefined);

    return dispute;
  }
}
