import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AchievementCategory,
  AchievementStatus,
  AchievementVerificationAction,
  AchievementVerificationLevel,
  VisibilityScope,
} from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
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

  // Self-declared skills are always created with isVerified: false.
  async addSkill(student: StudentContext, input: { name: string; description?: string }) {
    const skill = await this.prisma.studentSkill.upsert({
      where: { studentId_name: { studentId: student.id, name: input.name.trim() } },
      update: { description: input.description?.trim() || null },
      create: {
        studentId: student.id,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        isVerified: false,
      },
    });
    return skill;
  }

  async removeSkill(student: StudentContext, skillId: string) {
    const existing = await this.prisma.studentSkill.findFirst({
      where: { id: skillId, studentId: student.id },
    });
    if (!existing) throw new NotFoundException('Skill not found');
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
        skillsUsed: input.skillsUsed ?? [],
        mediaFileIds: input.mediaFileIds ?? [],
        externalUrl: input.externalUrl?.trim() || null,
        visibility: input.visibility ?? student.projectVisibility,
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
}
