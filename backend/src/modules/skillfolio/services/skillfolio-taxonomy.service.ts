import { BadRequestException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import {
  AchievementStatus,
  CertificateStatus,
  CompetitionParticipationStatus,
  Prisma,
  ProjectStatus,
  ProjectVerificationStatus,
  SkillfolioCategoryKind,
  SkillVerificationStatus,
  VerificationAuthority,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import type { SuperAdminContext } from '../../super-admin/super-admin.guard';
import { SuperAdminAuditService } from '../../super-admin/services/super-admin-audit.service';
import {
  UpdateVerificationRuleDto,
  UpsertBadgeDefinitionDto,
  UpsertRecognisedSourceDto,
  UpsertSkillCatalogItemDto,
  UpsertSkillfolioCategoryDto,
} from '../dto/skillfolio.dto';
import { slugifyName } from '../utils/skillfolio-helpers.util';

const DEFAULT_SKILL_CATEGORIES = [
  'Programming and Technology',
  'Science and Research',
  'Mathematics and Analytical Thinking',
  'Communication',
  'Leadership',
  'Creativity and Design',
  'Sports and Fitness',
  'Music and Performing Arts',
  'Writing and Literature',
  'Entrepreneurship',
  'Teamwork and Collaboration',
  'Problem Solving',
  'Other',
];

const DEFAULT_PROJECT_CATEGORIES = [
  'Technology',
  'Science',
  'Engineering',
  'Robotics',
  'Mathematics',
  'Arts',
  'Design',
  'Writing',
  'Sports',
  'Entrepreneurship',
  'Community Projects',
];

const DEFAULT_CERTIFICATE_CATEGORIES = [
  'Academic',
  'Technical',
  'Programming',
  'Sports',
  'Arts and Culture',
  'Leadership',
  'Volunteering',
  'Competitions',
  'Workshops and Seminars',
  'External Certifications',
  'Other',
];

const DEFAULT_ACHIEVEMENT_CATEGORIES = [
  'Academic Achievement',
  'Competition Award',
  'Sports Achievement',
  'Cultural Achievement',
  'Project Achievement',
  'Club Achievement',
  'Leadership Achievement',
  'Innovation',
  'Community Service',
  'External Achievement',
  'Other',
];

const DEFAULT_VERIFICATION_RULES: {
  recordType: string;
  label: string;
  normalAuthority: VerificationAuthority;
  allowTeacher: boolean;
  allowSchoolAdmin: boolean;
  allowExternal: boolean;
  allowSuperAdmin: boolean;
  requireEvidence: boolean;
  notes: string;
}[] = [
  {
    recordType: 'CLASSROOM_ACHIEVEMENT',
    label: 'Classroom Achievement',
    normalAuthority: VerificationAuthority.TEACHER,
    allowTeacher: true,
    allowSchoolAdmin: true,
    allowExternal: false,
    allowSuperAdmin: true,
    requireEvidence: true,
    notes: 'Verified by assigned class or subject teacher.',
  },
  {
    recordType: 'SCHOOL_ACHIEVEMENT',
    label: 'School-Level Achievement',
    normalAuthority: VerificationAuthority.SCHOOL_ADMIN,
    allowTeacher: true,
    allowSchoolAdmin: true,
    allowExternal: false,
    allowSuperAdmin: true,
    requireEvidence: true,
    notes: 'Verified by School Admin or authorised coordinator.',
  },
  {
    recordType: 'EXTERNAL_COMPETITION',
    label: 'External Competition Award',
    normalAuthority: VerificationAuthority.EXTERNAL_ORGANISER,
    allowTeacher: false,
    allowSchoolAdmin: false,
    allowExternal: true,
    allowSuperAdmin: true,
    requireEvidence: true,
    notes: 'Official organiser / platform results only; school staff cannot fabricate or override.',
  },
  {
    recordType: 'SELF_DECLARED_SKILL',
    label: 'Self-Declared Student Skill',
    normalAuthority: VerificationAuthority.SELF_ONLY,
    allowTeacher: true,
    allowSchoolAdmin: true,
    allowExternal: false,
    allowSuperAdmin: false,
    requireEvidence: false,
    notes:
      'Students can add freely as Self-declared; verified status requires evidence & reviewer sign-off.',
  },
  {
    recordType: 'CLASSROOM_PROJECT',
    label: 'Classroom / Learning Project',
    normalAuthority: VerificationAuthority.TEACHER,
    allowTeacher: true,
    allowSchoolAdmin: true,
    allowExternal: false,
    allowSuperAdmin: true,
    requireEvidence: true,
    notes: 'Reviewed by assigned teacher against learning outcomes and project evidence.',
  },
  {
    recordType: 'SCHOOL_PROJECT',
    label: 'School / Club Project',
    normalAuthority: VerificationAuthority.SCHOOL_ADMIN,
    allowTeacher: true,
    allowSchoolAdmin: true,
    allowExternal: false,
    allowSuperAdmin: true,
    requireEvidence: true,
    notes: 'Reviewed by club coordinator or School Admin within school authority.',
  },
  {
    recordType: 'EXTERNAL_CERTIFICATE',
    label: 'Certificate / Credential',
    normalAuthority: VerificationAuthority.SCHOOL_ADMIN,
    allowTeacher: true,
    allowSchoolAdmin: true,
    allowExternal: true,
    allowSuperAdmin: true,
    requireEvidence: true,
    notes:
      'Requires document or verifiable credential URL review; issuer recognition alone does not prove authenticity.',
  },
  {
    recordType: 'PLATFORM_DISPUTE',
    label: 'Escalated Verification Dispute',
    normalAuthority: VerificationAuthority.SUPER_ADMIN,
    allowTeacher: false,
    allowSchoolAdmin: false,
    allowExternal: false,
    allowSuperAdmin: true,
    requireEvidence: true,
    notes: 'Reviewed by Super Admin with complete audit trail and dispute resolution remarks.',
  },
];

const DEFAULT_BADGES = [
  {
    code: 'FIRST_PROJECT',
    name: 'First Project',
    description: 'Created and published your first structured project in Skillfolio.',
    icon: 'rocket',
    category: 'Projects',
    criteriaSummary: 'At least 1 structured project published or verified in Skillfolio.',
    ruleType: 'PROJECT_COUNT',
    ruleConfig: { minCount: 1 },
    eligibleActivity: 'StudentProject',
    requiredVerification: false,
    sortOrder: 1,
  },
  {
    code: 'FIRST_VERIFIED_CERT',
    name: 'First Verified Certificate',
    description: 'Earned your first reviewer-verified or official competition certificate.',
    icon: 'certificate',
    category: 'Certificates',
    criteriaSummary: 'At least 1 verified certificate recorded in Skillfolio.',
    ruleType: 'VERIFIED_CERT_COUNT',
    ruleConfig: { minCount: 1 },
    eligibleActivity: 'StudentCertificate',
    requiredVerification: true,
    sortOrder: 2,
  },
  {
    code: 'ROBOTICS_EXPLORER',
    name: 'Robotics Explorer',
    description: 'Demonstrated verified hands-on exploration in Robotics.',
    icon: 'cpu',
    category: 'STEM',
    criteriaSummary: 'At least 1 verified project or achievement in Robotics.',
    ruleType: 'CATEGORY_VERIFIED',
    ruleConfig: { keywords: ['robotics'], minCount: 1 },
    eligibleActivity: 'Robotics Project/Achievement',
    requiredVerification: true,
    sortOrder: 3,
  },
  {
    code: 'CODING_CREATOR',
    name: 'Coding Creator',
    description: 'Built and verified software, coding, or technology work.',
    icon: 'code',
    category: 'Technology',
    criteriaSummary: 'At least 1 verified skill or project in Coding / Programming / Technology.',
    ruleType: 'CATEGORY_VERIFIED',
    ruleConfig: { keywords: ['coding', 'programming', 'technology'], minCount: 1 },
    eligibleActivity: 'Tech Skill/Project',
    requiredVerification: true,
    sortOrder: 4,
  },
  {
    code: 'CREATIVE_CONTRIBUTOR',
    name: 'Creative Contributor',
    description: 'Recognised for verified work in Arts, Design, Music, or Writing.',
    icon: 'palette',
    category: 'Creativity',
    criteriaSummary:
      'At least 1 verified project or achievement in Arts, Design, Music, or Writing.',
    ruleType: 'CATEGORY_VERIFIED',
    ruleConfig: { keywords: ['art', 'design', 'music', 'writing', 'cultural'], minCount: 1 },
    eligibleActivity: 'Creative Work',
    requiredVerification: true,
    sortOrder: 5,
  },
  {
    code: 'RESEARCH_ENTHUSIAST',
    name: 'Research Enthusiast',
    description: 'Demonstrated structured scientific inquiry and verified research outcomes.',
    icon: 'microscope',
    category: 'Research',
    criteriaSummary: 'At least 1 verified project or achievement in Science or Research.',
    ruleType: 'CATEGORY_VERIFIED',
    ruleConfig: { keywords: ['science', 'research'], minCount: 1 },
    eligibleActivity: 'Science Research',
    requiredVerification: true,
    sortOrder: 6,
  },
  {
    code: 'COMPETITION_PARTICIPANT',
    name: 'Competition Participant',
    description: 'Actively represented your school or participated in official competitions.',
    icon: 'trophy',
    category: 'Competitions',
    criteriaSummary: 'Confirmed competition team participation or published competition result.',
    ruleType: 'COMPETITION_PARTICIPANT',
    ruleConfig: { minCount: 1 },
    eligibleActivity: 'Competition',
    requiredVerification: true,
    sortOrder: 7,
  },
  {
    code: 'COMPETITION_WINNER',
    name: 'Competition Winner',
    description:
      'Achieved an official competition award or podium result from a verified organiser.',
    icon: 'medal',
    category: 'Competitions',
    criteriaSummary: 'Official competition result published with award/rank.',
    ruleType: 'COMPETITION_WINNER',
    ruleConfig: { minCount: 1 },
    eligibleActivity: 'CompetitionResult',
    requiredVerification: true,
    sortOrder: 8,
  },
  {
    code: 'COMMUNITY_CONTRIBUTOR',
    name: 'Community Contributor',
    description: 'Recognised for verified school club or community service impact.',
    icon: 'users',
    category: 'Community',
    criteriaSummary:
      'At least 1 verified club/community achievement or verified community project.',
    ruleType: 'CATEGORY_VERIFIED',
    ruleConfig: { keywords: ['community', 'club', 'volunteering', 'social'], minCount: 1 },
    eligibleActivity: 'Community/Club',
    requiredVerification: true,
    sortOrder: 9,
  },
  {
    code: 'CONSISTENT_LEARNER',
    name: 'Consistent Learner',
    description: 'Completed multiple evaluated Learning Hub submissions or pathway milestones.',
    icon: 'book',
    category: 'Learning',
    criteriaSummary: 'At least 3 graded Learning Hub submissions, quizzes, or completed pathways.',
    ruleType: 'LEARNING_MILESTONES',
    ruleConfig: { minCount: 3 },
    eligibleActivity: 'Learning Hub',
    requiredVerification: true,
    sortOrder: 10,
  },
];

const DEFAULT_RECOGNISED_SOURCES = [
  {
    name: 'National Robotics Challenge',
    category: 'Competitions',
    verificationMethod: 'ORGANISER_PORTAL',
  },
  {
    name: 'CBSE Science Exhibition',
    category: 'Academic',
    verificationMethod: 'SCHOOL_AFFILIATION',
  },
  { name: 'Code.org', category: 'Programming', verificationMethod: 'CREDENTIAL_URL' },
  { name: 'Khan Academy', category: 'Academic', verificationMethod: 'CREDENTIAL_URL' },
  { name: 'NPTEL', category: 'Technical', verificationMethod: 'CREDENTIAL_URL' },
  { name: 'Coursera', category: 'External Certifications', verificationMethod: 'CREDENTIAL_URL' },
];

@Injectable()
export class SkillfolioTaxonomyService implements OnModuleInit {
  private seeded = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly superAdminAudit: SuperAdminAuditService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensureDefaultsSeeded().catch(() => undefined);
  }

  async ensureDefaultsSeeded(): Promise<void> {
    if (this.seeded) return;
    const [catCount, ruleCount, badgeCount, srcCount] = await Promise.all([
      this.prisma.skillfolioCategory.count(),
      this.prisma.skillfolioVerificationRule.count(),
      this.prisma.badgeDefinition.count(),
      this.prisma.recognisedSource.count(),
    ]);

    if (catCount === 0) {
      const rows: Prisma.SkillfolioCategoryCreateManyInput[] = [];
      const pushKind = (
        kind: SkillfolioCategoryKind,
        names: string[],
        defaultAuthority: VerificationAuthority,
      ): void => {
        names.forEach((name, idx) => {
          rows.push({
            kind,
            name,
            slug: slugifyName(name),
            defaultAuthority,
            evidenceRequired: kind !== SkillfolioCategoryKind.SKILL,
            sortOrder: idx + 1,
            isActive: true,
          });
        });
      };
      pushKind(
        SkillfolioCategoryKind.SKILL,
        DEFAULT_SKILL_CATEGORIES,
        VerificationAuthority.SELF_ONLY,
      );
      pushKind(
        SkillfolioCategoryKind.PROJECT,
        DEFAULT_PROJECT_CATEGORIES,
        VerificationAuthority.TEACHER,
      );
      pushKind(
        SkillfolioCategoryKind.CERTIFICATE,
        DEFAULT_CERTIFICATE_CATEGORIES,
        VerificationAuthority.SCHOOL_ADMIN,
      );
      pushKind(
        SkillfolioCategoryKind.ACHIEVEMENT,
        DEFAULT_ACHIEVEMENT_CATEGORIES,
        VerificationAuthority.SCHOOL_ADMIN,
      );
      await this.prisma.skillfolioCategory.createMany({ data: rows, skipDuplicates: true });
    }

    if (ruleCount === 0) {
      await this.prisma.skillfolioVerificationRule.createMany({
        data: DEFAULT_VERIFICATION_RULES,
        skipDuplicates: true,
      });
    }

    if (badgeCount === 0) {
      await this.prisma.badgeDefinition.createMany({
        data: DEFAULT_BADGES.map((b) => ({
          ...b,
          ruleConfig: b.ruleConfig as Prisma.InputJsonValue,
        })),
        skipDuplicates: true,
      });
    }

    if (srcCount === 0) {
      await this.prisma.recognisedSource.createMany({
        data: DEFAULT_RECOGNISED_SOURCES.map((s) => ({
          ...s,
          isRecognised: true,
          isActive: true,
        })),
        skipDuplicates: true,
      });
    }
    this.seeded = true;
  }

  async getPublicTaxonomy(includeInactive = false) {
    await this.ensureDefaultsSeeded();
    const catWhere = includeInactive ? undefined : { isActive: true };
    const [categories, controlledSkills, recognisedSources, verificationRules, badgeDefinitions] =
      await Promise.all([
        this.prisma.skillfolioCategory.findMany({
          where: catWhere,
          orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
        }),
        this.prisma.skillCatalogItem.findMany({
          where: includeInactive ? undefined : { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        }),
        this.prisma.recognisedSource.findMany({
          where: includeInactive ? undefined : { isActive: true },
          orderBy: { name: 'asc' },
        }),
        this.prisma.skillfolioVerificationRule.findMany({ orderBy: { recordType: 'asc' } }),
        this.prisma.badgeDefinition.findMany({
          where: includeInactive ? undefined : { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        }),
      ]);

    return {
      skillCategories: categories.filter((c) => c.kind === SkillfolioCategoryKind.SKILL),
      projectCategories: categories.filter((c) => c.kind === SkillfolioCategoryKind.PROJECT),
      certificateCategories: categories.filter(
        (c) => c.kind === SkillfolioCategoryKind.CERTIFICATE,
      ),
      achievementCategories: categories.filter(
        (c) => c.kind === SkillfolioCategoryKind.ACHIEVEMENT,
      ),
      controlledSkills,
      recognisedSources,
      verificationRules,
      badgeDefinitions,
    };
  }

  // ---- Super Admin CRUD ----

  async upsertCategory(actor: SuperAdminContext, dto: UpsertSkillfolioCategoryDto, id?: string) {
    const slug = slugifyName(dto.name);
    if (!slug) throw new BadRequestException('Invalid category name');

    const dup = await this.prisma.skillfolioCategory.findFirst({
      where: {
        kind: dto.kind,
        slug,
        ...(id ? { NOT: { id } } : {}),
      },
    });
    if (dup)
      throw new BadRequestException(`Category "${dto.name.trim()}" already exists for ${dto.kind}`);

    const data = {
      kind: dto.kind,
      name: dto.name.trim(),
      slug,
      description: dto.description?.trim() || null,
      icon: dto.icon?.trim() || null,
      parentCategory: dto.parentCategory?.trim() || null,
      allowedEvidenceTypes: dto.allowedEvidenceTypes ?? [],
      defaultAuthority: dto.defaultAuthority ?? VerificationAuthority.TEACHER,
      evidenceRequired: dto.evidenceRequired ?? dto.kind !== SkillfolioCategoryKind.SKILL,
      sortOrder: dto.sortOrder ?? 50,
      isActive: dto.isActive ?? true,
      createdById: actor.userId,
    };

    const saved = id
      ? await this.prisma.skillfolioCategory.update({ where: { id }, data })
      : await this.prisma.skillfolioCategory.create({ data });

    await this.superAdminAudit.log({
      actor,
      action: id ? 'SKILLFOLIO_CATEGORY_UPDATED' : 'SKILLFOLIO_CATEGORY_CREATED',
      moduleKey: 'talent_passport',
      entityType: 'SkillfolioCategory',
      entityId: saved.id,
      summary: `${id ? 'Updated' : 'Created'} ${saved.kind} category "${saved.name}"`,
    });
    return saved;
  }

  async deleteCategory(actor: SuperAdminContext, id: string) {
    const existing = await this.prisma.skillfolioCategory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Category not found');
    const updated = await this.prisma.skillfolioCategory.update({
      where: { id },
      data: { isActive: !existing.isActive },
    });
    await this.superAdminAudit.log({
      actor,
      action: 'SKILLFOLIO_CATEGORY_TOGGLED',
      moduleKey: 'talent_passport',
      entityType: 'SkillfolioCategory',
      entityId: id,
      summary: `Toggled ${existing.kind} category "${existing.name}" active=${updated.isActive}`,
    });
    return updated;
  }

  async upsertSkillCatalogItem(
    actor: SuperAdminContext,
    dto: UpsertSkillCatalogItemDto,
    id?: string,
  ) {
    const name = dto.name.trim();
    const dup = await this.prisma.skillCatalogItem.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(id ? { NOT: { id } } : {}) },
    });
    if (dup) throw new BadRequestException(`Skill "${name}" already exists in catalog`);

    const data = {
      name,
      categoryName: dto.categoryName.trim(),
      parentCategory: dto.parentCategory?.trim() || null,
      description: dto.description?.trim() || null,
      sortOrder: dto.sortOrder ?? 50,
      isActive: dto.isActive ?? true,
    };

    const saved = id
      ? await this.prisma.skillCatalogItem.update({ where: { id }, data })
      : await this.prisma.skillCatalogItem.create({ data });

    await this.superAdminAudit.log({
      actor,
      action: id ? 'SKILLFOLIO_SKILL_CATALOG_UPDATED' : 'SKILLFOLIO_SKILL_CATALOG_CREATED',
      moduleKey: 'talent_passport',
      entityType: 'SkillCatalogItem',
      entityId: saved.id,
      summary: `${id ? 'Updated' : 'Created'} controlled skill "${saved.name}"`,
    });
    return saved;
  }

  async upsertRecognisedSource(
    actor: SuperAdminContext,
    dto: UpsertRecognisedSourceDto,
    id?: string,
  ) {
    const name = dto.name.trim();
    const dup = await this.prisma.recognisedSource.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(id ? { NOT: { id } } : {}) },
    });
    if (dup) throw new BadRequestException(`Recognised source "${name}" already exists`);

    const data = {
      name,
      category: dto.category.trim(),
      website: dto.website?.trim() || null,
      verificationUrlPattern: dto.verificationUrlPattern?.trim() || null,
      verificationMethod: dto.verificationMethod?.trim() || 'MANUAL_REVIEW',
      isRecognised: dto.isRecognised ?? true,
      isActive: dto.isActive ?? true,
      createdById: actor.userId,
    };

    const saved = id
      ? await this.prisma.recognisedSource.update({ where: { id }, data })
      : await this.prisma.recognisedSource.create({ data });

    await this.superAdminAudit.log({
      actor,
      action: id ? 'SKILLFOLIO_SOURCE_UPDATED' : 'SKILLFOLIO_SOURCE_CREATED',
      moduleKey: 'talent_passport',
      entityType: 'RecognisedSource',
      entityId: saved.id,
      summary: `${id ? 'Updated' : 'Created'} recognised source "${saved.name}"`,
    });
    return saved;
  }

  async upsertBadgeDefinition(
    actor: SuperAdminContext,
    dto: UpsertBadgeDefinitionDto,
    id?: string,
  ) {
    const code = dto.code.trim().toUpperCase().replace(/\s+/g, '_');
    const dup = await this.prisma.badgeDefinition.findFirst({
      where: { code, ...(id ? { NOT: { id } } : {}) },
    });
    if (dup) throw new BadRequestException(`Badge code "${code}" already exists`);

    const data = {
      code,
      name: dto.name.trim(),
      description: dto.description.trim(),
      icon: dto.icon?.trim() || 'award',
      category: dto.category.trim(),
      criteriaSummary: dto.criteriaSummary.trim(),
      ruleType: dto.ruleType.trim(),
      ruleConfig: (dto.ruleConfig ?? {}) as Prisma.InputJsonValue,
      eligibleActivity: dto.eligibleActivity?.trim() || null,
      requiredVerification: dto.requiredVerification ?? true,
      issuingAuthority: dto.issuingAuthority?.trim() || 'Skiilskuul Platform',
      sortOrder: dto.sortOrder ?? 50,
      isActive: dto.isActive ?? true,
    };

    const saved = id
      ? await this.prisma.badgeDefinition.update({ where: { id }, data })
      : await this.prisma.badgeDefinition.create({ data });

    await this.superAdminAudit.log({
      actor,
      action: id ? 'SKILLFOLIO_BADGE_UPDATED' : 'SKILLFOLIO_BADGE_CREATED',
      moduleKey: 'talent_passport',
      entityType: 'BadgeDefinition',
      entityId: saved.id,
      summary: `${id ? 'Updated' : 'Created'} badge rule "${saved.name}" (${saved.ruleType})`,
    });
    return saved;
  }

  async updateVerificationRule(
    actor: SuperAdminContext,
    id: string,
    dto: UpdateVerificationRuleDto,
  ) {
    const existing = await this.prisma.skillfolioVerificationRule.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Verification rule not found');
    const updated = await this.prisma.skillfolioVerificationRule.update({
      where: { id },
      data: {
        normalAuthority: dto.normalAuthority,
        allowTeacher: dto.allowTeacher,
        allowSchoolAdmin: dto.allowSchoolAdmin,
        allowExternal: dto.allowExternal,
        allowSuperAdmin: dto.allowSuperAdmin,
        requireEvidence: dto.requireEvidence,
        notes: dto.notes?.trim() || null,
        updatedById: actor.userId,
      },
    });
    await this.superAdminAudit.log({
      actor,
      action: 'SKILLFOLIO_VERIFICATION_RULE_UPDATED',
      moduleKey: 'talent_passport',
      entityType: 'SkillfolioVerificationRule',
      entityId: updated.id,
      summary: `Updated verification rule for "${updated.recordType}" -> ${updated.normalAuthority}`,
      beforeData: {
        normalAuthority: existing.normalAuthority,
        allowTeacher: existing.allowTeacher,
        allowSchoolAdmin: existing.allowSchoolAdmin,
      },
      afterData: {
        normalAuthority: updated.normalAuthority,
        allowTeacher: updated.allowTeacher,
        allowSchoolAdmin: updated.allowSchoolAdmin,
      },
    });
    return updated;
  }

  // ---- Explicit Auditable Badge Evaluation Engine ----
  // Evaluates strictly verified/structured academic, project, certificate, and competition records.
  // Never awards badges based on Social Feed likes, views, or followers.
  async evaluateAndAwardBadges(studentId: string, schoolId: string): Promise<number> {
    await this.ensureDefaultsSeeded();

    const student = await this.prisma.studentProfile.findUnique({
      where: { id: studentId },
      select: { id: true, userId: true },
    });
    if (!student) return 0;

    const [
      definitions,
      existingAwards,
      projects,
      verifiedCerts,
      verifiedSkills,
      achievements,
      teamEntries,
      compResults,
      gradedSubs,
      completedPathways,
    ] = await Promise.all([
      this.prisma.badgeDefinition.findMany({ where: { isActive: true } }),
      this.prisma.studentBadgeAward.findMany({
        where: { studentId },
        select: { badgeId: true },
      }),
      this.prisma.studentProject.findMany({
        where: { studentId, verificationStatus: { not: ProjectVerificationStatus.ARCHIVED } },
        select: {
          id: true,
          category: true,
          title: true,
          status: true,
          verificationStatus: true,
        },
      }),
      this.prisma.studentCertificate.count({
        where: {
          studentId,
          OR: [{ isVerified: true }, { status: CertificateStatus.VERIFIED }],
        },
      }),
      this.prisma.studentSkill.findMany({
        where: {
          studentId,
          OR: [{ isVerified: true }, { status: SkillVerificationStatus.VERIFIED }],
        },
        select: { id: true, name: true, category: true },
      }),
      this.prisma.achievement.findMany({
        where: { studentId, status: AchievementStatus.VERIFIED },
        select: { id: true, category: true, categoryName: true, title: true },
      }),
      this.prisma.competitionTeamMember.count({
        where: {
          studentId,
          team: {
            participation: {
              status: {
                in: [
                  CompetitionParticipationStatus.CONFIRMED,
                  CompetitionParticipationStatus.SUBMITTED,
                  CompetitionParticipationStatus.APPROVED,
                ],
              },
            },
          },
        },
      }),
      this.prisma.competitionResult.count({ where: { studentId } }),
      this.prisma.learningSubmission.count({ where: { studentId, status: 'GRADED' } }),
      this.prisma.studentPathwayProgress.count({ where: { studentId, status: 'COMPLETED' } }),
    ]);

    const earnedIds = new Set(existingAwards.map((a) => a.badgeId));
    const newlyAwarded: {
      badgeId: string;
      badgeName: string;
      entityType: string;
      entityId?: string;
      reason: string;
    }[] = [];

    const verifiedProjects = projects.filter(
      (p) => p.verificationStatus === ProjectVerificationStatus.VERIFIED,
    );
    const publishedOrVerifiedProjects = projects.filter(
      (p) =>
        p.status === ProjectStatus.PUBLISHED ||
        p.verificationStatus === ProjectVerificationStatus.VERIFIED ||
        p.verificationStatus === ProjectVerificationStatus.PUBLISHED,
    );

    for (const def of definitions) {
      if (earnedIds.has(def.id)) continue;
      const cfg = (def.ruleConfig ?? {}) as { minCount?: number; keywords?: string[] };
      const minCount = Math.max(1, Number(cfg.minCount ?? 1));
      let qualifies = false;
      const reason = def.criteriaSummary;
      let entityType = 'StudentProfile';
      let entityId: string | undefined;

      if (def.ruleType === 'PROJECT_COUNT') {
        const pool = def.requiredVerification ? verifiedProjects : publishedOrVerifiedProjects;
        if (pool.length >= minCount) {
          qualifies = true;
          entityType = 'StudentProject';
          entityId = pool[0]?.id;
        }
      } else if (def.ruleType === 'VERIFIED_CERT_COUNT') {
        if (verifiedCerts + compResults >= minCount) {
          qualifies = true;
          entityType = 'StudentCertificate';
        }
      } else if (def.ruleType === 'CATEGORY_VERIFIED') {
        const keywords = (cfg.keywords ?? []).map((k) => k.toLowerCase());
        const matchesKeywords = (text?: string | null): boolean =>
          Boolean(text && keywords.some((kw) => text.toLowerCase().includes(kw)));

        const matchingProjects = verifiedProjects.filter(
          (p) => matchesKeywords(p.category) || matchesKeywords(p.title),
        );
        const matchingAch = achievements.filter(
          (a) =>
            matchesKeywords(a.category) ||
            matchesKeywords(a.categoryName) ||
            matchesKeywords(a.title),
        );
        const matchingSkills = verifiedSkills.filter(
          (s) => matchesKeywords(s.category) || matchesKeywords(s.name),
        );
        const totalMatch = matchingProjects.length + matchingAch.length + matchingSkills.length;
        if (totalMatch >= minCount) {
          qualifies = true;
          entityType = matchingProjects[0]
            ? 'StudentProject'
            : matchingAch[0]
              ? 'Achievement'
              : 'StudentSkill';
          entityId = matchingProjects[0]?.id ?? matchingAch[0]?.id ?? matchingSkills[0]?.id;
        }
      } else if (def.ruleType === 'COMPETITION_PARTICIPANT') {
        if (teamEntries + compResults >= minCount) {
          qualifies = true;
          entityType = 'Competition';
        }
      } else if (def.ruleType === 'COMPETITION_WINNER') {
        if (compResults >= minCount) {
          qualifies = true;
          entityType = 'CompetitionResult';
        }
      } else if (def.ruleType === 'LEARNING_MILESTONES') {
        if (gradedSubs + completedPathways >= minCount) {
          qualifies = true;
          entityType = 'LearningActivity';
        }
      }

      if (qualifies) {
        newlyAwarded.push({
          badgeId: def.id,
          badgeName: def.name,
          entityType,
          entityId,
          reason,
        });
      }
    }

    if (newlyAwarded.length === 0) return 0;

    for (const item of newlyAwarded) {
      await this.prisma.studentBadgeAward.upsert({
        where: { badgeId_studentId: { badgeId: item.badgeId, studentId } },
        update: {},
        create: {
          badgeId: item.badgeId,
          studentId,
          schoolId,
          relatedEntityType: item.entityType,
          relatedEntityId: item.entityId ?? null,
          verificationStatus: 'VERIFIED',
          awardedReason: item.reason,
        },
      });
    }

    await this.notifications
      .createMany(
        newlyAwarded.map((item) => ({
          schoolId,
          recipientId: student.userId,
          type: 'BADGE_AWARDED',
          title: `New Badge Earned: ${item.badgeName}`,
          message: `Congratulations! Your Skillfolio unlocked "${item.badgeName}". ${item.reason}`,
          entityType: 'BadgeDefinition',
          entityId: item.badgeId,
          actionUrl: '/student/skillfolio',
        })),
      )
      .catch(() => undefined);

    return newlyAwarded.length;
  }
}
