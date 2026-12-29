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
  SkillVerificationStatus,
  VisibilityScope,
} from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { TeacherContext } from '../../teacher-portal/teacher-context.decorators';
import { TeacherScopeService } from '../../teacher-portal/services/teacher-scope.service';
import {
  CreateStudentRecommendationDto,
  ReviewCertificateDto,
  ReviewProjectDto,
} from '../dto/skillfolio.dto';
import {
  exportSkillfolioReportBuffer,
  SkillfolioReportPayload,
} from '../utils/skillfolio-export.util';
import { logPortfolioAudit } from '../utils/skillfolio-helpers.util';
import { SkillfolioTaxonomyService } from './skillfolio-taxonomy.service';

export type TeacherSkillfolioReportType =
  'portfolio-summary' | 'project-reviews' | 'achievement-verification' | 'verified-certificates';

@Injectable()
export class SkillfolioTeacherService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeacherScopeService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly taxonomy: SkillfolioTaxonomyService,
  ) {}

  async listStudentPortfolios(
    teacher: TeacherContext,
    filters: {
      className?: string;
      section?: string;
      subject?: string;
      category?: string;
      verificationStatus?: string;
      search?: string;
    },
  ) {
    if (filters.subject?.trim()) {
      const assignments = await this.scope.getActiveAssignments(teacher);
      const hasSubject = assignments.some(
        (a) => a.subject.trim().toLowerCase() === filters.subject!.trim().toLowerCase(),
      );
      if (!hasSubject) {
        return { students: [], assignments };
      }
    }

    const where = await this.scope.buildAssignedStudentsWhere(teacher, {
      studentClass: filters.className,
      section: filters.section,
      search: filters.search,
    });

    const [assignments, students] = await Promise.all([
      this.scope.getActiveAssignments(teacher),
      this.prisma.studentProfile.findMany({
        where,
        orderBy: [{ studentClass: 'asc' }, { user: { fullName: 'asc' } }],
        select: {
          id: true,
          studentId: true,
          studentClass: true,
          section: true,
          academicYear: true,
          profileVisibility: true,
          portfolioUpdatedAt: true,
          user: { select: { id: true, fullName: true, profilePictureFileId: true } },
          interests: { select: { interest: true } },
          skills: {
            select: {
              id: true,
              name: true,
              category: true,
              proficiencyLevel: true,
              isVerified: true,
              status: true,
            },
          },
          projects: {
            where: {
              ...(filters.category ? { category: filters.category } : {}),
              ...(filters.verificationStatus
                ? { verificationStatus: filters.verificationStatus as ProjectVerificationStatus }
                : {}),
            },
            select: { id: true, title: true, category: true, verificationStatus: true },
          },
          certificates: {
            select: { id: true, status: true, isVerified: true },
          },
          achievements: {
            where: { NOT: { title: { startsWith: '[CERTIFICATE] ' } } },
            select: { id: true, status: true },
          },
          badgeAwards: { select: { id: true } },
        },
      }),
    ]);

    return {
      assignments,
      students: students.map((s) => {
        const isPrivate = s.profileVisibility === VisibilityScope.PRIVATE;
        return {
          id: s.id,
          fullName: s.user.fullName || 'Student',
          studentClass: s.studentClass,
          section: s.section,
          academicYear: s.academicYear,
          profileVisibility: s.profileVisibility,
          portfolioUpdatedAt: s.portfolioUpdatedAt,
          interests: isPrivate ? [] : s.interests.map((i) => i.interest),
          skills: isPrivate ? s.skills.filter((sk) => sk.isVerified) : s.skills,
          counts: {
            skills: s.skills.length,
            verifiedSkills: s.skills.filter((sk) => sk.isVerified).length,
            projects: s.projects.length,
            verifiedProjects: s.projects.filter(
              (p) => p.verificationStatus === ProjectVerificationStatus.VERIFIED,
            ).length,
            pendingProjects: s.projects.filter(
              (p) => p.verificationStatus === ProjectVerificationStatus.PENDING_REVIEW,
            ).length,
            certificates: s.certificates.length,
            verifiedAchievements: s.achievements.filter(
              (a) => a.status === AchievementStatus.VERIFIED,
            ).length,
            pendingAchievements: s.achievements.filter(
              (a) => a.status === AchievementStatus.PENDING,
            ).length,
            badges: s.badgeAwards.length,
          },
        };
      }),
    };
  }

  async getStudentPortfolio(teacher: TeacherContext, studentId: string) {
    const student = await this.scope.getStudentInScopeOrThrow(teacher, studentId);
    const isPrivate = student.profileVisibility === VisibilityScope.PRIVATE;
    const canSeeProjects = student.projectVisibility !== VisibilityScope.PRIVATE;
    const canSeeAchievements = student.achievementVisibility !== VisibilityScope.PRIVATE;

    const [
      interests,
      skills,
      projects,
      certificates,
      achievements,
      badgeAwards,
      submissions,
      recommendations,
    ] = await Promise.all([
      isPrivate
        ? Promise.resolve([])
        : this.prisma.studentInterest.findMany({ where: { studentId: student.id } }),
      this.prisma.studentSkill.findMany({
        where: {
          studentId: student.id,
          ...(isPrivate ? { status: { not: SkillVerificationStatus.SELF_DECLARED } } : {}),
        },
        orderBy: [{ isVerified: 'desc' }, { name: 'asc' }],
      }),
      this.prisma.studentProject.findMany({
        where: {
          studentId: student.id,
          ...(canSeeProjects
            ? {}
            : {
                verificationStatus: {
                  in: [
                    ProjectVerificationStatus.PENDING_REVIEW,
                    ProjectVerificationStatus.VERIFIED,
                    ProjectVerificationStatus.ADDITIONAL_EVIDENCE_REQUIRED,
                  ],
                },
              }),
        },
        include: { reviews: { orderBy: { createdAt: 'desc' } } },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.studentCertificate.findMany({
        where: { studentId: student.id, status: { not: CertificateStatus.DRAFT } },
        include: { reviews: { orderBy: { createdAt: 'desc' } } },
        orderBy: { issueDate: 'desc' },
      }),
      canSeeAchievements
        ? this.prisma.achievement.findMany({
            where: { studentId: student.id, schoolId: teacher.schoolId },
            orderBy: { achievementDate: 'desc' },
          })
        : Promise.resolve([]),
      this.prisma.studentBadgeAward.findMany({
        where: { studentId: student.id },
        include: { badge: true },
        orderBy: { issuedAt: 'desc' },
      }),
      this.prisma.learningSubmission.findMany({
        where: { studentId: student.id, activity: { teacherId: teacher.id } },
        include: {
          activity: { select: { title: true, subject: true, activityType: true, maxMarks: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 15,
      }),
      this.prisma.studentRecommendation.findMany({
        where: { studentId: student.id, schoolId: teacher.schoolId, teacherId: teacher.id },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      student: {
        id: student.id,
        fullName: student.user.fullName || 'Student',
        studentClass: student.studentClass,
        section: student.section,
        academicYear: student.academicYear,
        bio: isPrivate ? null : student.bio,
        careerInterests: isPrivate ? [] : student.careerInterests,
        profileVisibility: student.profileVisibility,
      },
      interests: interests.map((i) => i.interest),
      skills,
      projects,
      certificates,
      achievements,
      badges: badgeAwards,
      learningActivities: submissions,
      recommendations,
    };
  }

  async getReviewQueues(
    teacher: TeacherContext,
    actorId: string,
    filters: { status?: string; category?: string; myVerifiedOnly?: boolean },
  ) {
    const assignedStudentIds = await this.scope.getAssignedStudentIds(teacher);
    if (assignedStudentIds.length === 0) {
      return { projects: [], achievements: [], skills: [], certificates: [] };
    }

    const [projects, achievements, skills, certificates] = await Promise.all([
      this.prisma.studentProject.findMany({
        where: {
          schoolId: teacher.schoolId,
          studentId: { in: assignedStudentIds },
          verificationStatus: filters.status
            ? (filters.status as ProjectVerificationStatus)
            : { not: ProjectVerificationStatus.DRAFT },
          ...(filters.category ? { category: filters.category } : {}),
          ...(filters.myVerifiedOnly ? { verifiedById: actorId } : {}),
        },
        include: {
          student: {
            select: {
              id: true,
              studentClass: true,
              section: true,
              user: { select: { id: true, fullName: true } },
            },
          },
          reviews: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.achievement.findMany({
        where: {
          schoolId: teacher.schoolId,
          studentId: { in: assignedStudentIds },
          NOT: { title: { startsWith: '[CERTIFICATE] ' } },
          status: filters.status
            ? (filters.status as AchievementStatus)
            : { not: AchievementStatus.DRAFT },
          ...(filters.myVerifiedOnly
            ? { verifications: { some: { reviewerId: actorId, action: 'VERIFIED' } } }
            : {}),
        },
        include: {
          student: {
            select: {
              id: true,
              studentClass: true,
              section: true,
              user: { select: { id: true, fullName: true } },
            },
          },
          verifications: {
            orderBy: { createdAt: 'desc' },
            include: { reviewer: { select: { id: true, fullName: true, role: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.studentSkill.findMany({
        where: {
          studentId: { in: assignedStudentIds },
          ...(filters.status
            ? { status: filters.status as SkillVerificationStatus }
            : { status: { not: SkillVerificationStatus.SELF_DECLARED } }),
          ...(filters.myVerifiedOnly ? { verifiedById: actorId } : {}),
        },
        include: {
          student: {
            select: {
              id: true,
              studentClass: true,
              section: true,
              user: { select: { id: true, fullName: true } },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.studentCertificate.findMany({
        where: {
          schoolId: teacher.schoolId,
          studentId: { in: assignedStudentIds },
          status: filters.status
            ? (filters.status as CertificateStatus)
            : { not: CertificateStatus.DRAFT },
          ...(filters.myVerifiedOnly ? { verifiedById: actorId } : {}),
        },
        include: {
          student: {
            select: {
              id: true,
              studentClass: true,
              section: true,
              user: { select: { id: true, fullName: true } },
            },
          },
          reviews: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return { projects, achievements, skills, certificates };
  }

  async reviewProject(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    projectId: string,
    dto: ReviewProjectDto,
  ) {
    const project = await this.prisma.studentProject.findFirst({
      where: { id: projectId, schoolId: teacher.schoolId },
      include: {
        student: { select: { id: true, userId: true, user: { select: { fullName: true } } } },
      },
    });
    if (!project) throw new NotFoundException('Project not found in your school');

    await this.scope.getStudentInScopeOrThrow(teacher, project.studentId);

    if (
      (dto.action === 'REJECTED' || dto.action === 'ADDITIONAL_EVIDENCE_REQUIRED') &&
      !dto.remarks?.trim()
    ) {
      throw new BadRequestException(
        'Reviewer remarks are required when rejecting or requesting evidence',
      );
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
          verificationScope: dto.verificationScope?.trim() || 'CLASSROOM_WORK',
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
          verificationScope: dto.verificationScope?.trim() || 'CLASSROOM_WORK',
          evidenceReviewed: true,
        },
      });

      await logPortfolioAudit(tx, {
        schoolId: teacher.schoolId,
        studentId: project.studentId,
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: `TEACHER_PROJECT_${nextStatus}`,
        entityType: 'StudentProject',
        entityId: project.id,
        summary: `Teacher reviewed project "${project.title}" -> ${nextStatus}`,
        remarks: dto.remarks?.trim() || null,
      });

      return saved;
    });

    await this.notifications
      .create({
        schoolId: teacher.schoolId,
        recipientId: project.student.userId,
        type: `PROJECT_${nextStatus}`,
        title: `Project ${nextStatus.replace(/_/g, ' ')}: ${project.title}`,
        message: dto.remarks?.trim()
          ? `Teacher remarks: ${dto.remarks.trim()}`
          : `Your project "${project.title}" review status is now ${nextStatus.replace(/_/g, ' ')}.`,
        entityType: 'StudentProject',
        entityId: project.id,
        actionUrl: '/student/skillfolio',
      })
      .catch(() => undefined);

    if (dto.action === 'VERIFIED') {
      await this.taxonomy
        .evaluateAndAwardBadges(project.studentId, teacher.schoolId)
        .catch(() => 0);
    }

    return updated;
  }

  async reviewCertificate(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    certId: string,
    dto: ReviewCertificateDto,
  ) {
    const cert = await this.prisma.studentCertificate.findFirst({
      where: { id: certId, schoolId: teacher.schoolId },
      include: { student: { select: { id: true, userId: true } } },
    });
    if (!cert) throw new NotFoundException('Certificate not found in your school');

    await this.scope.getStudentInScopeOrThrow(teacher, cert.studentId);

    if (cert.competitionResultId) {
      throw new ForbiddenException(
        'Official competition certificates are managed by the competition organiser and cannot be overridden',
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
        schoolId: teacher.schoolId,
        studentId: cert.studentId,
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: `TEACHER_CERTIFICATE_${nextStatus}`,
        entityType: 'StudentCertificate',
        entityId: cert.id,
        summary: `Teacher reviewed certificate "${cert.title}" -> ${nextStatus}`,
        remarks: dto.remarks?.trim() || null,
      });
      return saved;
    });

    await this.notifications
      .create({
        schoolId: teacher.schoolId,
        recipientId: cert.student.userId,
        type: `CERTIFICATE_${nextStatus}`,
        title: `Certificate ${nextStatus.replace(/_/g, ' ')}: ${cert.title}`,
        message: dto.remarks?.trim()
          ? `Teacher remarks: ${dto.remarks.trim()}`
          : `Your certificate "${cert.title}" is now ${nextStatus.replace(/_/g, ' ')}.`,
        entityType: 'StudentCertificate',
        entityId: cert.id,
        actionUrl: '/student/skillfolio',
      })
      .catch(() => undefined);

    if (dto.action === 'VERIFIED') {
      await this.taxonomy.evaluateAndAwardBadges(cert.studentId, teacher.schoolId).catch(() => 0);
    }

    return updated;
  }

  // ---- Student Recommendations ----

  async listRecommendations(teacher: TeacherContext) {
    const [recommendations, competitions, events, clubs, pathways] = await Promise.all([
      this.prisma.studentRecommendation.findMany({
        where: { schoolId: teacher.schoolId, teacherId: teacher.id },
        orderBy: { createdAt: 'desc' },
        include: {
          student: {
            select: {
              id: true,
              studentClass: true,
              section: true,
              user: { select: { fullName: true } },
            },
          },
        },
      }),
      this.prisma.competition.findMany({
        where: { status: 'PUBLISHED' },
        select: { id: true, name: true, category: true },
        orderBy: { competitionDate: 'asc' },
        take: 30,
      }),
      this.prisma.schoolEvent.findMany({
        where: { schoolId: teacher.schoolId, status: { in: ['PUBLISHED', 'ONGOING'] } },
        select: { id: true, name: true, category: true },
        orderBy: { startDate: 'asc' },
        take: 30,
      }),
      this.prisma.schoolClub.findMany({
        where: { schoolId: teacher.schoolId, status: 'ACTIVE' },
        select: { id: true, name: true, category: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.learningPathway.findMany({
        where: { status: 'PUBLISHED' },
        select: { id: true, title: true, categoryName: true },
        take: 30,
      }),
    ]);

    return { recommendations, opportunities: { competitions, events, clubs, pathways } };
  }

  async createRecommendation(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    dto: CreateStudentRecommendationDto,
  ) {
    const student = await this.scope.getStudentInScopeOrThrow(teacher, dto.studentId);

    const rec = await this.prisma.studentRecommendation.create({
      data: {
        schoolId: teacher.schoolId,
        teacherId: teacher.id,
        studentId: student.id,
        targetType: dto.targetType,
        targetId: dto.targetId || null,
        opportunityName: dto.opportunityName.trim(),
        reason: dto.reason.trim(),
        relatedSkills: (dto.relevantSkills ?? []).map((x) => x.trim()).filter(Boolean),
        relatedProjectId: dto.relatedProjectId || null,
      },
    });

    await this.notifications
      .create({
        schoolId: teacher.schoolId,
        recipientId: student.userId,
        type: 'SKILLFOLIO_RECOMMENDATION',
        title: `New Teacher Recommendation: ${rec.opportunityName}`,
        message: `${teacher.user.fullName || 'Your teacher'} recommended you for "${rec.opportunityName}". ${rec.reason.slice(0, 120)}`,
        entityType: 'StudentRecommendation',
        entityId: rec.id,
        actionUrl: '/student/skillfolio',
      })
      .catch(() => undefined);

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_RECOMMENDATION_CREATED',
      entityType: 'StudentRecommendation',
      entityId: rec.id,
      summary: `Recommended ${student.user.fullName || student.id} for ${rec.targetType}: "${rec.opportunityName}"`,
    });

    return rec;
  }

  // ---- Reports ----

  async generateReport(
    teacher: TeacherContext,
    type: TeacherSkillfolioReportType,
    filters: {
      className?: string;
      section?: string;
      status?: string;
      studentId?: string;
      dateFrom?: string;
      dateTo?: string;
    },
  ): Promise<SkillfolioReportPayload> {
    const generatedAt = new Date().toISOString();
    const studentWhere = await this.scope.buildAssignedStudentsWhere(teacher, {
      studentClass: filters.className,
      section: filters.section,
    });
    const scopedStudents = await this.prisma.studentProfile.findMany({
      where: {
        AND: [studentWhere, ...(filters.studentId ? [{ id: filters.studentId }] : [])],
      },
      select: {
        id: true,
        studentClass: true,
        section: true,
        user: { select: { fullName: true } },
        skills: { select: { id: true, isVerified: true } },
        projects: { select: { id: true, verificationStatus: true } },
        achievements: {
          where: { NOT: { title: { startsWith: '[CERTIFICATE] ' } } },
          select: { id: true, status: true },
        },
        certificates: { select: { id: true, isVerified: true } },
      },
    });
    const studentIds = scopedStudents.map((s) => s.id);
    const dateRange: Prisma.DateTimeFilter | undefined =
      filters.dateFrom || filters.dateTo
        ? {
            ...(filters.dateFrom ? { gte: new Date(filters.dateFrom) } : {}),
            ...(filters.dateTo ? { lte: new Date(filters.dateTo) } : {}),
          }
        : undefined;

    if (type === 'portfolio-summary') {
      const rows = scopedStudents.map((s) => ({
        student: s.user.fullName || 'Student',
        class: `${s.studentClass || '-'}${s.section ? `-${s.section}` : ''}`,
        totalSkills: s.skills.length,
        verifiedSkills: s.skills.filter((k) => k.isVerified).length,
        totalProjects: s.projects.length,
        verifiedProjects: s.projects.filter((p) => p.verificationStatus === 'VERIFIED').length,
        verifiedAchievements: s.achievements.filter((a) => a.status === 'VERIFIED').length,
        certificates: s.certificates.length,
      }));
      return {
        reportType: type,
        title: 'Teacher Student Portfolio Summary',
        generatedAt,
        totalRecords: rows.length,
        columns: [
          'student',
          'class',
          'totalSkills',
          'verifiedSkills',
          'totalProjects',
          'verifiedProjects',
          'verifiedAchievements',
          'certificates',
        ],
        rows,
      };
    }

    if (type === 'project-reviews') {
      const projects = studentIds.length
        ? await this.prisma.studentProject.findMany({
            where: {
              studentId: { in: studentIds },
              ...(filters.status
                ? { verificationStatus: filters.status as ProjectVerificationStatus }
                : {}),
              ...(dateRange ? { updatedAt: dateRange } : {}),
            },
            include: {
              student: {
                select: { studentClass: true, section: true, user: { select: { fullName: true } } },
              },
            },
            orderBy: { updatedAt: 'desc' },
          })
        : [];
      const rows = projects.map((p) => ({
        student: p.student.user.fullName || 'Student',
        class: `${p.student.studentClass || '-'}${p.student.section ? `-${p.student.section}` : ''}`,
        projectTitle: p.title,
        category: p.category,
        source: p.projectSource,
        verificationStatus: p.verificationStatus,
        remarks: p.reviewerRemarks || '-',
      }));
      return {
        reportType: type,
        title: 'Teacher Project Review Report',
        generatedAt,
        totalRecords: rows.length,
        columns: [
          'student',
          'class',
          'projectTitle',
          'category',
          'source',
          'verificationStatus',
          'remarks',
        ],
        rows,
      };
    }

    if (type === 'achievement-verification') {
      const achievements = studentIds.length
        ? await this.prisma.achievement.findMany({
            where: {
              studentId: { in: studentIds },
              NOT: { title: { startsWith: '[CERTIFICATE] ' } },
              ...(filters.status ? { status: filters.status as AchievementStatus } : {}),
              ...(dateRange ? { achievementDate: dateRange } : {}),
            },
            include: {
              student: {
                select: { studentClass: true, section: true, user: { select: { fullName: true } } },
              },
            },
            orderBy: { achievementDate: 'desc' },
          })
        : [];
      const rows = achievements.map((a) => ({
        student: a.student.user.fullName || 'Student',
        class: `${a.student.studentClass || '-'}${a.student.section ? `-${a.student.section}` : ''}`,
        title: a.title,
        category: a.categoryName || a.category,
        date: a.achievementDate.toISOString().slice(0, 10),
        status: a.status,
        level: a.verificationLevel,
      }));
      return {
        reportType: type,
        title: 'Teacher Achievement Verification Report',
        generatedAt,
        totalRecords: rows.length,
        columns: ['student', 'class', 'title', 'category', 'date', 'status', 'level'],
        rows,
      };
    }

    const certs = studentIds.length
      ? await this.prisma.studentCertificate.findMany({
          where: {
            studentId: { in: studentIds },
            ...(filters.status ? { status: filters.status as CertificateStatus } : {}),
            ...(dateRange ? { issueDate: dateRange } : {}),
          },
          include: {
            student: {
              select: { studentClass: true, section: true, user: { select: { fullName: true } } },
            },
          },
          orderBy: { issueDate: 'desc' },
        })
      : [];
    const rows = certs.map((c) => ({
      student: c.student.user.fullName || 'Student',
      class: `${c.student.studentClass || '-'}${c.student.section ? `-${c.student.section}` : ''}`,
      certificate: c.title,
      issuer: c.issuingOrganization,
      category: c.category,
      issueDate: c.issueDate.toISOString().slice(0, 10),
      status: c.status,
    }));
    return {
      reportType: type,
      title: 'Teacher Verified Certificate Report',
      generatedAt,
      totalRecords: rows.length,
      columns: ['student', 'class', 'certificate', 'issuer', 'category', 'issueDate', 'status'],
      rows,
    };
  }

  async exportReport(
    teacher: TeacherContext,
    type: TeacherSkillfolioReportType,
    format: 'csv' | 'xlsx' | 'pdf',
    filters: {
      className?: string;
      section?: string;
      status?: string;
      studentId?: string;
      dateFrom?: string;
      dateTo?: string;
    },
  ) {
    const report = await this.generateReport(teacher, type, filters);
    return exportSkillfolioReportBuffer(report, format, 'teacher-skillfolio');
  }
}
