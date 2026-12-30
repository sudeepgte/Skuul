import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AchievementStatus,
  CertificateStatus,
  Prisma,
  ProjectVerificationStatus,
  School,
  StudentStatus,
} from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { ReviewCertificateDto, ReviewProjectDto } from '../dto/skillfolio.dto';
import {
  exportSkillfolioReportBuffer,
  SkillfolioReportPayload,
} from '../utils/skillfolio-export.util';
import { logPortfolioAudit } from '../utils/skillfolio-helpers.util';
import { SkillfolioTaxonomyService } from './skillfolio-taxonomy.service';

export type SchoolSkillfolioReportType =
  | 'student-portfolio'
  | 'project-participation'
  | 'verified-achievements'
  | 'certificates'
  | 'class-summary'
  | 'achievement-categories';

@Injectable()
export class SkillfolioSchoolService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly taxonomy: SkillfolioTaxonomyService,
  ) {}

  async getOverview(schoolId: string) {
    const [
      totalPortfolios,
      totalProjects,
      pendingProjects,
      pendingAchievements,
      pendingCertificates,
      verifiedAchievements,
      certificatesSubmitted,
      compCertsCount,
      recentProjects,
      recentPendingAch,
      recentVerifiedAch,
      updatedStudents,
      achCategories,
    ] = await Promise.all([
      this.prisma.studentProfile.count({
        where: { schoolId, status: StudentStatus.APPROVED, isActiveInSchool: true },
      }),
      this.prisma.studentProject.count({
        where: { schoolId, verificationStatus: { not: ProjectVerificationStatus.DRAFT } },
      }),
      this.prisma.studentProject.count({
        where: { schoolId, verificationStatus: ProjectVerificationStatus.PENDING_REVIEW },
      }),
      this.prisma.achievement.count({
        where: {
          schoolId,
          status: AchievementStatus.PENDING,
          NOT: { title: { startsWith: '[CERTIFICATE] ' } },
        },
      }),
      this.prisma.studentCertificate.count({
        where: { schoolId, status: CertificateStatus.PENDING_VERIFICATION },
      }),
      this.prisma.achievement.count({
        where: {
          schoolId,
          status: AchievementStatus.VERIFIED,
          NOT: { title: { startsWith: '[CERTIFICATE] ' } },
        },
      }),
      this.prisma.studentCertificate.count({ where: { schoolId } }),
      this.prisma.competitionResult.count({
        where: { schoolId, certificateFileId: { not: null } },
      }),
      this.prisma.studentProject.findMany({
        where: { schoolId, verificationStatus: { not: ProjectVerificationStatus.DRAFT } },
        orderBy: { createdAt: 'desc' },
        take: 6,
        include: {
          student: {
            select: { studentClass: true, section: true, user: { select: { fullName: true } } },
          },
        },
      }),
      this.prisma.achievement.findMany({
        where: {
          schoolId,
          status: AchievementStatus.PENDING,
          NOT: { title: { startsWith: '[CERTIFICATE] ' } },
        },
        orderBy: { createdAt: 'desc' },
        take: 6,
        include: {
          student: {
            select: { studentClass: true, section: true, user: { select: { fullName: true } } },
          },
        },
      }),
      this.prisma.achievement.findMany({
        where: {
          schoolId,
          status: AchievementStatus.VERIFIED,
          NOT: { title: { startsWith: '[CERTIFICATE] ' } },
        },
        orderBy: { verifiedAt: 'desc' },
        take: 6,
        include: {
          student: {
            select: { studentClass: true, section: true, user: { select: { fullName: true } } },
          },
        },
      }),
      this.prisma.studentProfile.findMany({
        where: { schoolId, status: StudentStatus.APPROVED, portfolioUpdatedAt: { not: null } },
        orderBy: { portfolioUpdatedAt: 'desc' },
        take: 6,
        select: {
          id: true,
          studentClass: true,
          section: true,
          portfolioUpdatedAt: true,
          user: { select: { fullName: true } },
        },
      }),
      this.prisma.achievement.groupBy({
        by: ['category'],
        where: { schoolId, NOT: { title: { startsWith: '[CERTIFICATE] ' } } },
        _count: { _all: true },
      }),
    ]);

    const activeStudentPortfolios = await this.prisma.studentProfile.count({
      where: {
        schoolId,
        status: StudentStatus.APPROVED,
        OR: [
          { projects: { some: {} } },
          { skills: { some: {} } },
          { achievements: { some: {} } },
          { certificates: { some: {} } },
        ],
      },
    });

    return {
      kpis: {
        totalPortfolios,
        totalProjects,
        pendingVerification: pendingProjects + pendingAchievements + pendingCertificates,
        verifiedAchievements,
        certificatesSubmitted: certificatesSubmitted + compCertsCount,
        activeStudentPortfolios,
      },
      recentProjects,
      pendingItems: recentPendingAch,
      recentAchievements: recentVerifiedAch,
      updatedPortfolios: updatedStudents,
      achievementTrends: achCategories.map((c) => ({ category: c.category, count: c._count._all })),
    };
  }

  async listStudentPortfolios(
    schoolId: string,
    filters: { studentClass?: string; section?: string; visibility?: string; search?: string },
  ) {
    const where: Prisma.StudentProfileWhereInput = {
      schoolId,
      status: StudentStatus.APPROVED,
      ...(filters.studentClass?.trim()
        ? { studentClass: { equals: filters.studentClass.trim(), mode: 'insensitive' } }
        : {}),
      ...(filters.section?.trim()
        ? { section: { equals: filters.section.trim(), mode: 'insensitive' } }
        : {}),
      ...(filters.visibility ? { profileVisibility: filters.visibility as never } : {}),
      ...(filters.search?.trim()
        ? {
            OR: [
              { user: { fullName: { contains: filters.search.trim(), mode: 'insensitive' } } },
              { admissionNumber: { contains: filters.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const students = await this.prisma.studentProfile.findMany({
      where,
      orderBy: [{ studentClass: 'asc' }, { user: { fullName: 'asc' } }],
      select: {
        id: true,
        admissionNumber: true,
        studentClass: true,
        section: true,
        bio: true,
        profileVisibility: true,
        portfolioUpdatedAt: true,
        updatedAt: true,
        user: { select: { fullName: true, email: true } },
        skills: { select: { id: true, isVerified: true } },
        projects: { select: { id: true, verificationStatus: true } },
        certificates: { select: { id: true, isVerified: true } },
        achievements: {
          where: { NOT: { title: { startsWith: '[CERTIFICATE] ' } } },
          select: { id: true, status: true },
        },
        badgeAwards: { select: { id: true } },
      },
    });

    return {
      portfolios: students.map((s) => {
        const checks = [
          Boolean(s.bio?.trim()),
          s.skills.length >= 2,
          s.projects.length >= 1,
          s.certificates.length >= 1,
          s.achievements.some((a) => a.status === 'VERIFIED'),
          s.badgeAwards.length >= 1,
        ];
        const completionPercent = Math.round((checks.filter(Boolean).length / checks.length) * 100);
        return {
          id: s.id,
          fullName: s.user.fullName || 'Student',
          email: s.user.email,
          admissionNumber: s.admissionNumber,
          studentClass: s.studentClass,
          section: s.section,
          completionPercent,
          skillsCount: s.skills.length,
          projectsCount: s.projects.length,
          certificatesCount: s.certificates.length,
          verifiedAchievementCount: s.achievements.filter((a) => a.status === 'VERIFIED').length,
          visibility: s.profileVisibility,
          lastUpdated: s.portfolioUpdatedAt ?? s.updatedAt,
        };
      }),
    };
  }

  async getStudentPortfolioDetail(schoolId: string, studentId: string) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: studentId, schoolId },
      include: {
        user: { select: { fullName: true, email: true, profilePictureFileId: true } },
        interests: { select: { interest: true } },
        skills: { orderBy: { name: 'asc' } },
        projects: {
          include: { reviews: { orderBy: { createdAt: 'desc' } } },
          orderBy: { updatedAt: 'desc' },
        },
        certificates: {
          include: { reviews: { orderBy: { createdAt: 'desc' } } },
          orderBy: { issueDate: 'desc' },
        },
        achievements: {
          include: {
            verifications: {
              orderBy: { createdAt: 'desc' },
              include: { reviewer: { select: { fullName: true, role: true } } },
            },
          },
          orderBy: { achievementDate: 'desc' },
        },
        badgeAwards: { include: { badge: true } },
      },
    });
    if (!student) throw new NotFoundException('Student not found in your school');
    return student;
  }

  async getVerificationQueue(schoolId: string, filters: { status?: string; search?: string }) {
    const [achievements, projects, certificates, skills] = await Promise.all([
      this.prisma.achievement.findMany({
        where: {
          schoolId,
          NOT: { title: { startsWith: '[CERTIFICATE] ' } },
          ...(filters.status ? { status: filters.status as AchievementStatus } : {}),
          ...(filters.search?.trim()
            ? {
                OR: [
                  { title: { contains: filters.search.trim(), mode: 'insensitive' } },
                  {
                    student: {
                      user: { fullName: { contains: filters.search.trim(), mode: 'insensitive' } },
                    },
                  },
                ],
              }
            : {}),
        },
        include: {
          student: {
            select: {
              id: true,
              studentClass: true,
              section: true,
              user: { select: { fullName: true, email: true } },
            },
          },
          verifications: { orderBy: { createdAt: 'desc' } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.studentProject.findMany({
        where: {
          schoolId,
          verificationStatus: filters.status
            ? (filters.status as ProjectVerificationStatus)
            : { not: ProjectVerificationStatus.DRAFT },
          ...(filters.search?.trim()
            ? {
                OR: [
                  { title: { contains: filters.search.trim(), mode: 'insensitive' } },
                  {
                    student: {
                      user: { fullName: { contains: filters.search.trim(), mode: 'insensitive' } },
                    },
                  },
                ],
              }
            : {}),
        },
        include: {
          student: {
            select: {
              id: true,
              studentClass: true,
              section: true,
              user: { select: { fullName: true, email: true } },
            },
          },
          reviews: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.studentCertificate.findMany({
        where: {
          schoolId,
          status: filters.status
            ? (filters.status as CertificateStatus)
            : { not: CertificateStatus.DRAFT },
          ...(filters.search?.trim()
            ? {
                OR: [
                  { title: { contains: filters.search.trim(), mode: 'insensitive' } },
                  { issuingOrganization: { contains: filters.search.trim(), mode: 'insensitive' } },
                  {
                    student: {
                      user: { fullName: { contains: filters.search.trim(), mode: 'insensitive' } },
                    },
                  },
                ],
              }
            : {}),
        },
        include: {
          student: {
            select: {
              id: true,
              studentClass: true,
              section: true,
              user: { select: { fullName: true, email: true } },
            },
          },
          reviews: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.studentSkill.findMany({
        where: {
          student: { schoolId },
          ...(filters.status && ['PENDING', 'VERIFIED', 'REJECTED'].includes(filters.status)
            ? { status: filters.status as 'PENDING' | 'VERIFIED' | 'REJECTED' }
            : {}),
          ...(filters.search?.trim()
            ? {
                OR: [
                  { name: { contains: filters.search.trim(), mode: 'insensitive' } },
                  {
                    student: {
                      user: { fullName: { contains: filters.search.trim(), mode: 'insensitive' } },
                    },
                  },
                ],
              }
            : {}),
        },
        include: {
          student: {
            select: {
              id: true,
              studentClass: true,
              section: true,
              user: { select: { fullName: true, email: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return { achievements, projects, certificates, skills };
  }

  async reviewSkill(
    school: School,
    actor: AuthenticatedUser,
    skillId: string,
    dto: { action: 'VERIFIED' | 'REJECTED'; remarks?: string },
  ) {
    const skill = await this.prisma.studentSkill.findFirst({
      where: { id: skillId, student: { schoolId: school.id } },
      include: { student: { select: { userId: true } } },
    });
    if (!skill) {
      throw new NotFoundException('Skill not found in your school');
    }

    const isVerified = dto.action === 'VERIFIED';
    const updated = await this.prisma.studentSkill.update({
      where: { id: skillId },
      data: {
        status: dto.action,
        isVerified,
        verifiedAt: isVerified ? new Date() : null,
        verifiedById: actor.id,
        reviewerRemarks: dto.remarks?.trim() || null,
      },
    });

    await this.notifications
      .create({
        schoolId: school.id,
        recipientId: skill.student.userId,
        type: 'SKILL_REVIEWED',
        title: `Skill ${dto.action}: ${skill.name}`,
        message: dto.remarks?.trim()
          ? `School Admin remarks: ${dto.remarks.trim()}`
          : `Your skill "${skill.name}" has been marked ${dto.action}.`,
        entityType: 'StudentSkill',
        entityId: skill.id,
        actionUrl: '/student/skillfolio',
      })
      .catch(() => undefined);

    return updated;
  }

  async reviewProject(
    school: School,
    actor: AuthenticatedUser,
    projectId: string,
    dto: ReviewProjectDto,
  ) {
    const project = await this.prisma.studentProject.findFirst({
      where: { id: projectId, schoolId: school.id },
      include: { student: { select: { id: true, userId: true } } },
    });
    if (!project) throw new NotFoundException('Project not found in your school');

    if (
      (dto.action === 'REJECTED' || dto.action === 'ADDITIONAL_EVIDENCE_REQUIRED') &&
      !dto.remarks?.trim()
    ) {
      throw new BadRequestException('Reviewer remarks are required');
    }

    const nextStatus =
      dto.action === 'VERIFIED'
        ? ProjectVerificationStatus.VERIFIED
        : dto.action === 'REJECTED'
          ? ProjectVerificationStatus.REJECTED
          : ProjectVerificationStatus.ADDITIONAL_EVIDENCE_REQUIRED;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.studentProjectReview.create({
        data: {
          projectId: project.id,
          reviewerId: actor.id,
          reviewerRole: actor.role,
          action: nextStatus,
          evidenceQuality: dto.evidenceQuality?.trim() || null,
          learningOutcomesNote: dto.learningOutcomesNote?.trim() || null,
          verificationScope: dto.verificationScope?.trim() || 'SCHOOL_LEVEL',
          remarks: dto.remarks?.trim() || null,
        },
      });
      const saved = await tx.studentProject.update({
        where: { id: project.id },
        data: {
          verificationStatus: nextStatus,
          verifiedById: dto.action === 'VERIFIED' ? actor.id : project.verifiedById,
          verifiedByRole: dto.action === 'VERIFIED' ? actor.role : project.verifiedByRole,
          verifiedAt: dto.action === 'VERIFIED' ? new Date() : project.verifiedAt,
          reviewerRemarks: dto.remarks?.trim() || project.reviewerRemarks,
          verificationScope: dto.verificationScope?.trim() || 'SCHOOL_LEVEL',
          evidenceReviewed: true,
        },
      });
      await logPortfolioAudit(tx, {
        schoolId: school.id,
        studentId: project.studentId,
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: `SCHOOL_PROJECT_${nextStatus}`,
        entityType: 'StudentProject',
        entityId: project.id,
        summary: `School Admin reviewed project "${project.title}" -> ${nextStatus}`,
        remarks: dto.remarks?.trim() || null,
      });
      return saved;
    });

    await this.notifications
      .create({
        schoolId: school.id,
        recipientId: project.student.userId,
        type: `PROJECT_${nextStatus}`,
        title: `Project ${nextStatus.replace(/_/g, ' ')}: ${project.title}`,
        message: dto.remarks?.trim()
          ? `School Admin remarks: ${dto.remarks.trim()}`
          : `Your project "${project.title}" is now ${nextStatus.replace(/_/g, ' ')}.`,
        entityType: 'StudentProject',
        entityId: project.id,
        actionUrl: '/student/skillfolio',
      })
      .catch(() => undefined);

    if (dto.action === 'VERIFIED') {
      await this.taxonomy.evaluateAndAwardBadges(project.studentId, school.id).catch(() => 0);
    }

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `SKILLFOLIO_PROJECT_${nextStatus}`,
      entityType: 'StudentProject',
      entityId: project.id,
      summary: `School Admin set project "${project.title}" to ${nextStatus}`,
    });

    return updated;
  }

  async reviewCertificate(
    school: School,
    actor: AuthenticatedUser,
    certId: string,
    dto: ReviewCertificateDto,
  ) {
    const cert = await this.prisma.studentCertificate.findFirst({
      where: { id: certId, schoolId: school.id },
      include: { student: { select: { id: true, userId: true } } },
    });
    if (!cert) throw new NotFoundException('Certificate not found in your school');

    if (cert.competitionResultId) {
      throw new ForbiddenException(
        'Official competition organiser certificates cannot be altered by School Admin',
      );
    }
    if (
      (dto.action === 'REJECTED' || dto.action === 'ADDITIONAL_EVIDENCE_REQUIRED') &&
      !dto.remarks?.trim()
    ) {
      throw new BadRequestException('Remarks are required when rejecting or requesting evidence');
    }

    const nextStatus =
      dto.action === 'VERIFIED'
        ? CertificateStatus.VERIFIED
        : dto.action === 'REJECTED'
          ? CertificateStatus.REJECTED
          : CertificateStatus.ADDITIONAL_EVIDENCE_REQUIRED;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.certificateReview.create({
        data: {
          certificateId: cert.id,
          reviewerId: actor.id,
          reviewerRole: actor.role,
          action: nextStatus,
          remarks: dto.remarks?.trim() || null,
        },
      });
      const saved = await tx.studentCertificate.update({
        where: { id: cert.id },
        data: {
          status: nextStatus,
          isVerified: dto.action === 'VERIFIED',
          verifiedById: dto.action === 'VERIFIED' ? actor.id : null,
          verifiedByRole: dto.action === 'VERIFIED' ? actor.role : null,
          verifiedAt: dto.action === 'VERIFIED' ? new Date() : null,
          reviewerRemarks: dto.remarks?.trim() || cert.reviewerRemarks,
        },
      });
      await logPortfolioAudit(tx, {
        schoolId: school.id,
        studentId: cert.studentId,
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: `SCHOOL_CERTIFICATE_${nextStatus}`,
        entityType: 'StudentCertificate',
        entityId: cert.id,
        summary: `School Admin reviewed certificate "${cert.title}" -> ${nextStatus}`,
        remarks: dto.remarks?.trim() || null,
      });
      return saved;
    });

    await this.notifications
      .create({
        schoolId: school.id,
        recipientId: cert.student.userId,
        type: `CERTIFICATE_${nextStatus}`,
        title: `Certificate ${nextStatus.replace(/_/g, ' ')}: ${cert.title}`,
        message: dto.remarks?.trim()
          ? `School Admin remarks: ${dto.remarks.trim()}`
          : `Your certificate "${cert.title}" status is now ${nextStatus.replace(/_/g, ' ')}.`,
        entityType: 'StudentCertificate',
        entityId: cert.id,
        actionUrl: '/student/skillfolio',
      })
      .catch(() => undefined);

    if (dto.action === 'VERIFIED') {
      await this.taxonomy.evaluateAndAwardBadges(cert.studentId, school.id).catch(() => 0);
    }

    return updated;
  }

  async generateReport(
    schoolId: string,
    type: SchoolSkillfolioReportType,
    filters: { studentClass?: string; section?: string; status?: string },
  ): Promise<SkillfolioReportPayload> {
    const generatedAt = new Date().toISOString();

    if (type === 'student-portfolio' || type === 'class-summary') {
      const { portfolios } = await this.listStudentPortfolios(schoolId, filters);
      if (type === 'student-portfolio') {
        const rows = portfolios.map((p) => ({
          student: p.fullName,
          admissionNumber: p.admissionNumber || '-',
          class: `${p.studentClass || '-'}${p.section ? `-${p.section}` : ''}`,
          completionPercent: p.completionPercent,
          skills: p.skillsCount,
          projects: p.projectsCount,
          certificates: p.certificatesCount,
          verifiedAchievements: p.verifiedAchievementCount,
          visibility: p.visibility,
        }));
        return {
          reportType: type,
          title: 'School Student Portfolio Report',
          generatedAt,
          totalRecords: rows.length,
          columns: [
            'student',
            'admissionNumber',
            'class',
            'completionPercent',
            'skills',
            'projects',
            'certificates',
            'verifiedAchievements',
            'visibility',
          ],
          rows,
        };
      }

      const grouped = new Map<
        string,
        { students: number; projects: number; certs: number; verifiedAch: number }
      >();
      for (const p of portfolios) {
        const key = `${p.studentClass || 'Unassigned'}${p.section ? `-${p.section}` : ''}`;
        const curr = grouped.get(key) ?? { students: 0, projects: 0, certs: 0, verifiedAch: 0 };
        curr.students += 1;
        curr.projects += p.projectsCount;
        curr.certs += p.certificatesCount;
        curr.verifiedAch += p.verifiedAchievementCount;
        grouped.set(key, curr);
      }
      const rows = Array.from(grouped.entries()).map(([classLabel, stats]) => ({
        class: classLabel,
        students: stats.students,
        totalProjects: stats.projects,
        totalCertificates: stats.certs,
        verifiedAchievements: stats.verifiedAch,
      }));
      return {
        reportType: type,
        title: 'Class-wise Skillfolio Summary',
        generatedAt,
        totalRecords: rows.length,
        columns: [
          'class',
          'students',
          'totalProjects',
          'totalCertificates',
          'verifiedAchievements',
        ],
        rows,
      };
    }

    if (type === 'project-participation') {
      const projects = await this.prisma.studentProject.findMany({
        where: {
          schoolId,
          verificationStatus: filters.status
            ? (filters.status as ProjectVerificationStatus)
            : { not: ProjectVerificationStatus.DRAFT },
        },
        include: {
          student: { select: { studentClass: true, user: { select: { fullName: true } } } },
        },
        orderBy: { createdAt: 'desc' },
      });
      const rows = projects.map((p) => ({
        title: p.title,
        student: p.student.user.fullName || 'Student',
        class: p.student.studentClass || '-',
        category: p.category,
        source: p.projectSource,
        verificationStatus: p.verificationStatus,
      }));
      return {
        reportType: type,
        title: 'School Project Participation Report',
        generatedAt,
        totalRecords: rows.length,
        columns: ['title', 'student', 'class', 'category', 'source', 'verificationStatus'],
        rows,
      };
    }

    if (type === 'certificates') {
      const certs = await this.prisma.studentCertificate.findMany({
        where: {
          schoolId,
          ...(filters.status ? { status: filters.status as CertificateStatus } : {}),
        },
        include: {
          student: { select: { studentClass: true, user: { select: { fullName: true } } } },
        },
        orderBy: { issueDate: 'desc' },
      });
      const rows = certs.map((c) => ({
        title: c.title,
        student: c.student.user.fullName || 'Student',
        class: c.student.studentClass || '-',
        issuer: c.issuingOrganization,
        credentialId: c.credentialId || '-',
        issueDate: c.issueDate.toISOString().slice(0, 10),
        status: c.status,
      }));
      return {
        reportType: type,
        title: 'School Certificate Report',
        generatedAt,
        totalRecords: rows.length,
        columns: ['title', 'student', 'class', 'issuer', 'credentialId', 'issueDate', 'status'],
        rows,
      };
    }

    if (type === 'achievement-categories') {
      const groups = await this.prisma.achievement.groupBy({
        by: ['category', 'status'],
        where: { schoolId, NOT: { title: { startsWith: '[CERTIFICATE] ' } } },
        _count: { _all: true },
      });
      const rows = groups.map((g) => ({
        category: g.category,
        status: g.status,
        count: g._count._all,
      }));
      return {
        reportType: type,
        title: 'Achievement Category Breakdown Report',
        generatedAt,
        totalRecords: rows.length,
        columns: ['category', 'status', 'count'],
        rows,
      };
    }

    const verifiedAch = await this.prisma.achievement.findMany({
      where: {
        schoolId,
        status: AchievementStatus.VERIFIED,
        NOT: { title: { startsWith: '[CERTIFICATE] ' } },
      },
      include: {
        student: { select: { studentClass: true, user: { select: { fullName: true } } } },
      },
      orderBy: { achievementDate: 'desc' },
    });
    const rows = verifiedAch.map((a) => ({
      title: a.title,
      student: a.student.user.fullName || 'Student',
      class: a.student.studentClass || '-',
      category: a.categoryName || a.category,
      date: a.achievementDate.toISOString().slice(0, 10),
      level: a.verificationLevel,
    }));
    return {
      reportType: 'verified-achievements',
      title: 'School Verified Achievements Report',
      generatedAt,
      totalRecords: rows.length,
      columns: ['title', 'student', 'class', 'category', 'date', 'level'],
      rows,
    };
  }

  async exportReport(
    schoolId: string,
    type: SchoolSkillfolioReportType,
    format: 'csv' | 'xlsx' | 'pdf',
    filters: { studentClass?: string; section?: string; status?: string },
  ) {
    const report = await this.generateReport(schoolId, type, filters);
    return exportSkillfolioReportBuffer(report, format, 'school-skillfolio');
  }
}
