import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AchievementCategory,
  AchievementStatus,
  AchievementVerificationAction,
  AchievementVerificationLevel,
  CertificateStatus,
  DisputeStatus,
  Prisma,
  ProjectVerificationStatus,
  SkillfolioEntityType,
  SkillVerificationStatus,
  StudentStatus,
  VisibilityScope,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import type { SuperAdminContext } from '../../super-admin/super-admin.guard';
import { SuperAdminAuditService } from '../../super-admin/services/super-admin-audit.service';
import { PublishCompetitionAwardDto, ResolveDisputeDto } from '../dto/skillfolio.dto';
import { logPortfolioAudit, sanitizeHttpUrl } from '../utils/skillfolio-helpers.util';
import { SkillfolioTaxonomyService } from './skillfolio-taxonomy.service';

@Injectable()
export class SkillfolioAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: SuperAdminAuditService,
    private readonly taxonomy: SkillfolioTaxonomyService,
  ) {}

  async getAnalytics() {
    const [
      totalSkillfolios,
      totalProjects,
      totalCertificates,
      totalAchievements,
      verifiedProjects,
      verifiedCertificates,
      verifiedAchievements,
      pendingProjects,
      pendingCertificates,
      pendingAchievements,
      rejectedProjects,
      rejectedCertificates,
      rejectedAchievements,
      activeSchoolsGroup,
      projectCats,
      achievementCats,
      verifiedSamples,
    ] = await Promise.all([
      this.prisma.studentProfile.count({ where: { status: StudentStatus.APPROVED } }),
      this.prisma.studentProject.count({
        where: { verificationStatus: { not: ProjectVerificationStatus.DRAFT } },
      }),
      this.prisma.studentCertificate.count({
        where: { status: { not: CertificateStatus.DRAFT } },
      }),
      this.prisma.achievement.count({
        where: { NOT: { title: { startsWith: '[CERTIFICATE] ' } } },
      }),
      this.prisma.studentProject.count({
        where: { verificationStatus: ProjectVerificationStatus.VERIFIED },
      }),
      this.prisma.studentCertificate.count({ where: { status: CertificateStatus.VERIFIED } }),
      this.prisma.achievement.count({
        where: {
          status: AchievementStatus.VERIFIED,
          NOT: { title: { startsWith: '[CERTIFICATE] ' } },
        },
      }),
      this.prisma.studentProject.count({
        where: { verificationStatus: ProjectVerificationStatus.PENDING_REVIEW },
      }),
      this.prisma.studentCertificate.count({
        where: { status: CertificateStatus.PENDING_VERIFICATION },
      }),
      this.prisma.achievement.count({
        where: {
          status: AchievementStatus.PENDING,
          NOT: { title: { startsWith: '[CERTIFICATE] ' } },
        },
      }),
      this.prisma.studentProject.count({
        where: { verificationStatus: ProjectVerificationStatus.REJECTED },
      }),
      this.prisma.studentCertificate.count({ where: { status: CertificateStatus.REJECTED } }),
      this.prisma.achievement.count({
        where: {
          status: AchievementStatus.REJECTED,
          NOT: { title: { startsWith: '[CERTIFICATE] ' } },
        },
      }),
      this.prisma.studentProject.groupBy({ by: ['schoolId'] }),
      this.prisma.studentProject.groupBy({
        by: ['category'],
        where: { verificationStatus: { not: ProjectVerificationStatus.DRAFT } },
        _count: { _all: true },
      }),
      this.prisma.achievement.groupBy({
        by: ['category'],
        where: { NOT: { title: { startsWith: '[CERTIFICATE] ' } } },
        _count: { _all: true },
      }),
      this.prisma.achievement.findMany({
        where: { status: AchievementStatus.VERIFIED, verifiedAt: { not: null } },
        select: { createdAt: true, verifiedAt: true },
        take: 100,
        orderBy: { verifiedAt: 'desc' },
      }),
    ]);

    let turnaroundHours = 0;
    if (verifiedSamples.length > 0) {
      const totalHrs = verifiedSamples.reduce((acc, row) => {
        const diff = (row.verifiedAt!.getTime() - row.createdAt.getTime()) / (1000 * 60 * 60);
        return acc + Math.max(0, diff);
      }, 0);
      turnaroundHours = Number((totalHrs / verifiedSamples.length).toFixed(1));
    }

    return {
      kpis: {
        totalSkillfolios,
        totalProjects,
        totalCertificates,
        totalAchievements,
        verifiedRecords: verifiedProjects + verifiedCertificates + verifiedAchievements,
        pendingVerification: pendingProjects + pendingCertificates + pendingAchievements,
        rejectedRecords: rejectedProjects + rejectedCertificates + rejectedAchievements,
        activeSchools: activeSchoolsGroup.length,
        avgVerificationTurnaroundHours: turnaroundHours,
      },
      projectCategoryDistribution: projectCats.map((p) => ({
        category: p.category,
        count: p._count._all,
      })),
      achievementCategoryDistribution: achievementCats.map((a) => ({
        category: a.category,
        count: a._count._all,
      })),
    };
  }

  async listPortfolios(params: {
    schoolId?: string;
    studentClass?: string;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(100, Math.max(1, params.limit ?? 20));
    const where: Prisma.StudentProfileWhereInput = {
      status: StudentStatus.APPROVED,
      ...(params.schoolId ? { schoolId: params.schoolId } : {}),
      ...(params.studentClass?.trim()
        ? { studentClass: { equals: params.studentClass.trim(), mode: 'insensitive' } }
        : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { user: { fullName: { contains: params.search.trim(), mode: 'insensitive' } } },
              { school: { name: { contains: params.search.trim(), mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total, schools] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          studentClass: true,
          section: true,
          profileVisibility: true,
          isActiveInSchool: true,
          school: { select: { id: true, name: true, code: true } },
          user: { select: { id: true, fullName: true, status: true } },
          _count: {
            select: {
              skills: true,
              projects: true,
              certificates: true,
              achievements: true,
            },
          },
          achievements: { where: { status: AchievementStatus.VERIFIED }, select: { id: true } },
        },
      }),
      this.prisma.studentProfile.count({ where }),
      this.prisma.school.findMany({
        where: { status: 'APPROVED' },
        select: { id: true, name: true, code: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    return {
      items: items.map((s) => ({
        portfolioId: s.id,
        studentName: s.user.fullName || 'Student',
        school: s.school,
        studentClass: s.studentClass,
        section: s.section,
        visibility: s.profileVisibility,
        accountStatus: s.user.status,
        skillsCount: s._count.skills,
        projectsCount: s._count.projects,
        certificatesCount: s._count.certificates,
        achievementsCount: s._count.achievements,
        verifiedAchievementsCount: s.achievements.length,
      })),
      schools,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async listEscalationsAndVerifications(
    section: 'PENDING' | 'ESCALATED' | 'FRAUD' | 'VERIFIED' | 'REJECTED',
  ) {
    if (section === 'ESCALATED' || section === 'FRAUD') {
      const disputes = await this.prisma.verificationDispute.findMany({
        where:
          section === 'FRAUD'
            ? { isSuspectedFraud: true }
            : {
                status: {
                  in: [DisputeStatus.OPEN, DisputeStatus.UNDER_REVIEW, DisputeStatus.ESCALATED],
                },
              },
        include: {
          school: { select: { id: true, name: true } },
          student: {
            select: { id: true, studentClass: true, user: { select: { fullName: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 60,
      });
      return { disputes, achievements: [], projects: [], certificates: [] };
    }

    const achStatus =
      section === 'PENDING'
        ? AchievementStatus.PENDING
        : section === 'VERIFIED'
          ? AchievementStatus.VERIFIED
          : AchievementStatus.REJECTED;
    const projStatus =
      section === 'PENDING'
        ? ProjectVerificationStatus.PENDING_REVIEW
        : section === 'VERIFIED'
          ? ProjectVerificationStatus.VERIFIED
          : ProjectVerificationStatus.REJECTED;
    const certStatus =
      section === 'PENDING'
        ? CertificateStatus.PENDING_VERIFICATION
        : section === 'VERIFIED'
          ? CertificateStatus.VERIFIED
          : CertificateStatus.REJECTED;

    const [achievements, projects, certificates] = await Promise.all([
      this.prisma.achievement.findMany({
        where: { status: achStatus, NOT: { title: { startsWith: '[CERTIFICATE] ' } } },
        include: {
          school: { select: { name: true } },
          student: { select: { studentClass: true, user: { select: { fullName: true } } } },
          verifications: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
      this.prisma.studentProject.findMany({
        where: { verificationStatus: projStatus },
        include: {
          student: {
            select: {
              studentClass: true,
              school: { select: { name: true } },
              user: { select: { fullName: true } },
            },
          },
          reviews: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
        orderBy: { updatedAt: 'desc' },
        take: 40,
      }),
      this.prisma.studentCertificate.findMany({
        where: { status: certStatus },
        include: {
          school: { select: { name: true } },
          student: { select: { studentClass: true, user: { select: { fullName: true } } } },
          reviews: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
    ]);

    return { disputes: [], achievements, projects, certificates };
  }

  async resolveDispute(actor: SuperAdminContext, disputeId: string, dto: ResolveDisputeDto) {
    const dispute = await this.prisma.verificationDispute.findUnique({
      where: { id: disputeId },
      include: {
        school: { select: { id: true, adminId: true } },
        student: { select: { id: true, userId: true } },
      },
    });
    if (!dispute) throw new NotFoundException('Verification dispute not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.verificationDispute.update({
        where: { id: disputeId },
        data: {
          status: dto.status,
          resolutionNote: dto.resolutionNote.trim(),
          ...(dto.isSuspectedFraud !== undefined ? { isSuspectedFraud: dto.isSuspectedFraud } : {}),
          resolvedById: actor.userId,
          resolvedAt: new Date(),
        },
      });

      if (dto.suspendRecord) {
        if (dispute.entityType === SkillfolioEntityType.ACHIEVEMENT) {
          await tx.achievement.update({
            where: { id: dispute.entityId },
            data: {
              status: AchievementStatus.REJECTED,
              reviewerRemarks: `Suspended: ${dto.resolutionNote.trim()}`,
            },
          });
        } else if (dispute.entityType === SkillfolioEntityType.CERTIFICATE) {
          await tx.studentCertificate.update({
            where: { id: dispute.entityId },
            data: {
              status: CertificateStatus.REJECTED,
              isVerified: false,
              reviewerRemarks: `Suspended: ${dto.resolutionNote.trim()}`,
            },
          });
        } else if (dispute.entityType === SkillfolioEntityType.PROJECT) {
          await tx.studentProject.update({
            where: { id: dispute.entityId },
            data: {
              verificationStatus: ProjectVerificationStatus.REJECTED,
              reviewerRemarks: `Suspended: ${dto.resolutionNote.trim()}`,
            },
          });
        } else if (dispute.entityType === SkillfolioEntityType.SKILL) {
          await tx.studentSkill.update({
            where: { id: dispute.entityId },
            data: {
              status: SkillVerificationStatus.REJECTED,
              isVerified: false,
              reviewerRemarks: `Suspended: ${dto.resolutionNote.trim()}`,
            },
          });
        }
      } else if (dto.applyVerifiedOverride && dto.status === DisputeStatus.RESOLVED) {
        if (dispute.entityType === SkillfolioEntityType.ACHIEVEMENT) {
          await tx.achievement.update({
            where: { id: dispute.entityId },
            data: {
              status: AchievementStatus.VERIFIED,
              verifiedAt: new Date(),
              reviewerRemarks: `Dispute resolved: ${dto.resolutionNote.trim()}`,
            },
          });
          await tx.achievementVerification.create({
            data: {
              achievementId: dispute.entityId,
              reviewerId: actor.userId,
              action: AchievementVerificationAction.VERIFIED,
              remarks: `Super Admin dispute resolution: ${dto.resolutionNote.trim()}`,
            },
          });
        } else if (dispute.entityType === SkillfolioEntityType.PROJECT) {
          await tx.studentProject.update({
            where: { id: dispute.entityId },
            data: {
              verificationStatus: ProjectVerificationStatus.VERIFIED,
              verifiedById: actor.userId,
              verifiedByRole: 'SUPER_ADMIN',
              verifiedAt: new Date(),
              reviewerRemarks: `Dispute resolved: ${dto.resolutionNote.trim()}`,
            },
          });
        } else if (dispute.entityType === SkillfolioEntityType.CERTIFICATE) {
          await tx.studentCertificate.update({
            where: { id: dispute.entityId },
            data: {
              status: CertificateStatus.VERIFIED,
              isVerified: true,
              verifiedById: actor.userId,
              verifiedByRole: 'SUPER_ADMIN',
              verifiedAt: new Date(),
              reviewerRemarks: `Dispute resolved: ${dto.resolutionNote.trim()}`,
            },
          });
        }
      }

      await logPortfolioAudit(tx, {
        schoolId: dispute.schoolId,
        studentId: dispute.studentId,
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.roleCode,
        action: `DISPUTE_${dto.status}`,
        entityType: 'VerificationDispute',
        entityId: dispute.id,
        summary: `Resolved dispute on ${dispute.entityType} "${dispute.recordTitle}" -> ${dto.status}`,
        remarks: dto.resolutionNote.trim(),
        beforeData: { status: dispute.status, originalRecordStatus: dispute.originalStatus },
        afterData: {
          status: dto.status,
          suspendRecord: Boolean(dto.suspendRecord),
          override: Boolean(dto.applyVerifiedOverride),
        },
      });

      return saved;
    });

    await this.audit.log({
      actor,
      action: `SKILLFOLIO_DISPUTE_${dto.status}`,
      moduleKey: 'talent_passport',
      entityType: 'VerificationDispute',
      entityId: dispute.id,
      summary: `Resolved Skillfolio dispute "${dispute.recordTitle}" -> ${dto.status}`,
      reason: dto.resolutionNote,
    });

    const recipientIds = Array.from(new Set([dispute.student.userId, dispute.school.adminId]));
    await this.notifications
      .createMany(
        recipientIds.map((recipientId) => ({
          schoolId: dispute.schoolId,
          recipientId,
          type: 'SKILLFOLIO_DISPUTE_RESOLVED',
          title: `Verification Dispute ${dto.status}: ${dispute.recordTitle}`,
          message: dto.resolutionNote.trim(),
          entityType: 'VerificationDispute',
          entityId: dispute.id,
          actionUrl:
            recipientId === dispute.student.userId
              ? '/student/skillfolio'
              : '/school-admin/skillfolio',
        })),
      )
      .catch(() => undefined);

    if (dto.applyVerifiedOverride) {
      await this.taxonomy
        .evaluateAndAwardBadges(dispute.studentId, dispute.schoolId)
        .catch(() => 0);
    }

    return updated;
  }

  // ---- Official Competition Result -> Auto-Verified Skillfolio Achievement & Certificate ----
  async publishOfficialCompetitionAward(actor: SuperAdminContext, dto: PublishCompetitionAwardDto) {
    const [competition, student] = await Promise.all([
      this.prisma.competition.findUnique({ where: { id: dto.competitionId } }),
      this.prisma.studentProfile.findUnique({
        where: { id: dto.studentId },
        include: { school: true, user: { select: { id: true, fullName: true } } },
      }),
    ]);
    if (!competition) throw new NotFoundException('Competition not found');
    if (!student || !student.schoolId) throw new NotFoundException('Student not found');

    const result = await this.prisma.$transaction(async (tx) => {
      const compResult = await tx.competitionResult.create({
        data: {
          competitionId: competition.id,
          schoolId: student.schoolId!,
          studentId: student.id,
          rankOrAward: dto.rankOrAward.trim(),
          score: dto.score ?? null,
          remarks: dto.remarks?.trim() || null,
          certificateFileId: dto.certificateFileId || null,
        },
      });

      await tx.competition.update({
        where: { id: competition.id },
        data: { isResultPublished: true },
      });

      // Automatically link verified Achievement from trusted Competition Organiser source (no teacher re-verification needed)
      const achievement = await tx.achievement.create({
        data: {
          schoolId: student.schoolId!,
          studentId: student.id,
          title: `${competition.name} — ${dto.rankOrAward.trim()}`,
          category: AchievementCategory.COMPETITION,
          categoryName: 'Competition Award',
          relatedCompetitionId: competition.id,
          awardPosition: dto.rankOrAward.trim(),
          achievementDate: competition.competitionDate,
          issuingOrganization: competition.organiserName,
          description:
            dto.remarks?.trim() || `Official result published by ${competition.organiserName}.`,
          evidenceFileId: dto.certificateFileId || null,
          evidenceUrl: sanitizeHttpUrl(dto.credentialUrl),
          submittedById: actor.userId,
          verificationLevel: AchievementVerificationLevel.EXTERNAL_ORGANISER,
          status: AchievementStatus.VERIFIED,
          visibility: VisibilityScope.SCHOOL,
          verifiedAt: new Date(),
          reviewerRemarks: `Official verified result from ${competition.organiserName}`,
          verifications: {
            create: {
              reviewerId: actor.userId,
              action: AchievementVerificationAction.VERIFIED,
              remarks: `Official organiser result published (${dto.rankOrAward.trim()})`,
            },
          },
        },
      });

      if (dto.certificateFileId || dto.credentialUrl) {
        await tx.studentCertificate.create({
          data: {
            schoolId: student.schoolId!,
            studentId: student.id,
            title: `${competition.name} — ${dto.rankOrAward.trim()}`,
            category: 'Competitions',
            issuingOrganization: competition.organiserName,
            issuerName: competition.organiserName,
            credentialId: `COMP-${compResult.id.slice(0, 8).toUpperCase()}`,
            issueDate: new Date(),
            certificateLevel: dto.rankOrAward.trim(),
            relatedCompetitionId: competition.id,
            competitionResultId: compResult.id,
            certificateFileId: dto.certificateFileId || null,
            credentialUrl: sanitizeHttpUrl(dto.credentialUrl),
            description: dto.remarks?.trim() || null,
            visibility: VisibilityScope.SCHOOL,
            declarationAccepted: true,
            status: CertificateStatus.VERIFIED,
            isVerified: true,
            verifiedById: actor.userId,
            verifiedByRole: actor.roleCode,
            verifiedAt: new Date(),
            reviewerRemarks: 'Official verified competition certificate',
          },
        });
      }

      await logPortfolioAudit(tx, {
        schoolId: student.schoolId,
        studentId: student.id,
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.roleCode,
        action: 'OFFICIAL_COMPETITION_AWARD_PUBLISHED',
        entityType: 'CompetitionResult',
        entityId: compResult.id,
        summary: `Published official competition result "${dto.rankOrAward.trim()}" for ${student.user.fullName || student.id}`,
      });

      return { compResult, achievement };
    });

    await this.taxonomy.evaluateAndAwardBadges(student.id, student.schoolId).catch(() => 0);

    await this.notifications
      .create({
        schoolId: student.schoolId,
        recipientId: student.userId,
        type: 'COMPETITION_RESULT_PUBLISHED',
        title: `Competition Award Added to Skillfolio: ${competition.name}`,
        message: `Official result "${dto.rankOrAward.trim()}" from ${competition.organiserName} is now verified in your Skillfolio.`,
        entityType: 'Achievement',
        entityId: result.achievement.id,
        actionUrl: '/student/skillfolio',
      })
      .catch(() => undefined);

    return result;
  }

  async listAuditLogs() {
    const items = await this.prisma.portfolioAuditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { items };
  }
}
