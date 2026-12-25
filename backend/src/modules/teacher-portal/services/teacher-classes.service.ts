import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AchievementStatus,
  LearningActivityStatus,
  LearningSubmissionStatus,
  StudentStatus,
  VisibilityScope,
} from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { CreateStudentObservationDto } from '../dto/teacher-portal.dto';
import { TeacherContext } from '../teacher-context.decorators';
import { TeacherScopeService } from './teacher-scope.service';

@Injectable()
export class TeacherClassesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeacherScopeService,
    private readonly audit: AuditService,
  ) {}

  async listMyClasses(
    teacher: TeacherContext,
    filters: { className?: string; section?: string; subject?: string },
  ) {
    const assignments = await this.scope.getActiveAssignments(teacher);

    const filtered = assignments.filter((a) => {
      if (filters.className && a.className.toLowerCase() !== filters.className.toLowerCase())
        return false;
      if (filters.section && (a.section ?? '').toLowerCase() !== filters.section.toLowerCase())
        return false;
      if (filters.subject && !a.subject.toLowerCase().includes(filters.subject.toLowerCase()))
        return false;
      return true;
    });

    const classes = await Promise.all(
      filtered.map(async (a) => {
        const [studentCount, classTeacher, activityCount] = await Promise.all([
          this.scope.countEligibleStudents(teacher.schoolId, a.className, a.section),
          this.prisma.teacherSchoolAssignment.findFirst({
            where: {
              schoolId: teacher.schoolId,
              className: { equals: a.className, mode: 'insensitive' },
              ...(a.section ? { section: { equals: a.section, mode: 'insensitive' } } : {}),
              roleLabel: 'CLASS_TEACHER',
              isActive: true,
            },
            include: { teacher: { include: { user: { select: { fullName: true } } } } },
          }),
          this.prisma.learningActivity.count({
            where: {
              schoolId: teacher.schoolId,
              teacherId: teacher.id,
              targetClass: { equals: a.className, mode: 'insensitive' },
              ...(a.section ? { targetSection: { equals: a.section, mode: 'insensitive' } } : {}),
              status: { in: [LearningActivityStatus.ACTIVE, LearningActivityStatus.PUBLISHED] },
            },
          }),
        ]);

        return {
          id: a.id,
          className: a.className,
          section: a.section,
          subject: a.subject,
          roleLabel: a.roleLabel,
          academicYear: a.academicYear?.name ?? null,
          studentCount,
          classTeacherName: classTeacher?.teacher.user.fullName ?? null,
          activeActivitiesCount: activityCount,
          status: a.isActive ? 'ACTIVE' : 'INACTIVE',
        };
      }),
    );

    const historyCount = await this.prisma.teacherSchoolAssignment.count({
      where: { schoolId: teacher.schoolId, teacherId: teacher.id, isActive: false },
    });

    return { classes, historicalAssignmentsCount: historyCount };
  }

  async getClassDetails(teacher: TeacherContext, assignmentId: string) {
    const assignment = await this.prisma.teacherSchoolAssignment.findFirst({
      where: { id: assignmentId, schoolId: teacher.schoolId, teacherId: teacher.id },
      include: { academicYear: { select: { id: true, name: true } } },
    });
    if (!assignment || !assignment.isActive) {
      throw new NotFoundException('Active class assignment not found');
    }

    const [students, activities] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where: {
          schoolId: teacher.schoolId,
          status: StudentStatus.APPROVED,
          isActiveInSchool: true,
          studentClass: { equals: assignment.className, mode: 'insensitive' },
          ...(assignment.section
            ? { section: { equals: assignment.section, mode: 'insensitive' } }
            : {}),
        },
        orderBy: { user: { fullName: 'asc' } },
        select: {
          id: true,
          studentId: true,
          admissionNumber: true,
          studentClass: true,
          section: true,
          academicYear: true,
          status: true,
          user: { select: { id: true, fullName: true, profilePictureFileId: true } },
          _count: {
            select: {
              learningSubmissions: {
                where: {
                  activity: { teacherId: teacher.id },
                  status: {
                    in: [
                      LearningSubmissionStatus.SUBMITTED,
                      LearningSubmissionStatus.GRADED,
                      LearningSubmissionStatus.LATE,
                    ],
                  },
                },
              },
              quizAttempts: { where: { activity: { teacherId: teacher.id } } },
              achievements: { where: { status: AchievementStatus.VERIFIED } },
            },
          },
        },
      }),
      this.prisma.learningActivity.findMany({
        where: {
          schoolId: teacher.schoolId,
          teacherId: teacher.id,
          targetClass: { equals: assignment.className, mode: 'insensitive' },
          ...(assignment.section
            ? { targetSection: { equals: assignment.section, mode: 'insensitive' } }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: {
          _count: { select: { submissions: true, quizAttempts: true } },
        },
      }),
    ]);

    return {
      assignment: {
        id: assignment.id,
        className: assignment.className,
        section: assignment.section,
        subject: assignment.subject,
        roleLabel: assignment.roleLabel,
        academicYear: assignment.academicYear?.name ?? null,
        status: assignment.isActive ? 'ACTIVE' : 'INACTIVE',
      },
      // Privacy rule: NEVER include parentName, parentContact, or student mobile/email unnecessarily.
      students: students.map((s) => ({
        id: s.id,
        fullName: s.user.fullName || 'Student',
        studentId: s.studentId,
        admissionNumber: s.admissionNumber,
        studentClass: s.studentClass,
        section: s.section,
        academicYear: s.academicYear,
        profilePictureFileId: s.user.profilePictureFileId,
        status: s.status,
        learningSummary: {
          submissionsCount: s._count.learningSubmissions,
          quizAttemptsCount: s._count.quizAttempts,
          verifiedAchievements: s._count.achievements,
        },
      })),
      activities: activities.map((act) => ({
        id: act.id,
        title: act.title,
        activityType: act.activityType,
        subject: act.subject,
        deadline: act.deadline,
        status: act.status,
        submissionsCount: act._count.submissions,
        quizAttemptsCount: act._count.quizAttempts,
      })),
    };
  }

  // ---- Module 3: Student Profiles (Assigned Scope Only, Zero Parent Contact Leak) ----

  async listStudents(
    teacher: TeacherContext,
    filters: {
      studentClass?: string;
      section?: string;
      search?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters.limit ?? 20));
    const where = await this.scope.buildAssignedStudentsWhere(teacher, filters);

    const [students, total] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ studentClass: 'asc' }, { section: 'asc' }, { user: { fullName: 'asc' } }],
        select: {
          id: true,
          studentId: true,
          admissionNumber: true,
          studentClass: true,
          section: true,
          academicYear: true,
          status: true,
          profileVisibility: true,
          user: { select: { id: true, fullName: true, profilePictureFileId: true } },
          interests: { select: { interest: true }, take: 5 },
          skills: { select: { name: true, isVerified: true }, take: 5 },
          _count: {
            select: {
              projects: {
                where: { visibility: { in: [VisibilityScope.PUBLIC, VisibilityScope.SCHOOL] } },
              },
              achievements: { where: { status: AchievementStatus.VERIFIED } },
              learningSubmissions: {
                where: {
                  activity: { teacherId: teacher.id },
                  status: { not: LearningSubmissionStatus.PENDING },
                },
              },
            },
          },
        },
      }),
      this.prisma.studentProfile.count({ where }),
    ]);

    return {
      students: students.map((s) => ({
        id: s.id,
        fullName: s.user.fullName || 'Student',
        studentId: s.studentId,
        admissionNumber: s.admissionNumber,
        studentClass: s.studentClass,
        section: s.section,
        academicYear: s.academicYear,
        profilePictureFileId: s.user.profilePictureFileId,
        status: s.status,
        interests:
          s.profileVisibility === VisibilityScope.PRIVATE ? [] : s.interests.map((i) => i.interest),
        skills: s.profileVisibility === VisibilityScope.PRIVATE ? [] : s.skills,
        summary: {
          projectsCount: s._count.projects,
          verifiedAchievements: s._count.achievements,
          submissionsCount: s._count.learningSubmissions,
        },
      })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async getStudentProfile(teacher: TeacherContext, studentId: string) {
    const student = await this.scope.getStudentInScopeOrThrow(teacher, studentId);
    const isPrivate = student.profileVisibility === VisibilityScope.PRIVATE;
    const canSeeProjects = student.projectVisibility !== VisibilityScope.PRIVATE;
    const canSeeAchievements = student.achievementVisibility !== VisibilityScope.PRIVATE;

    const [
      interests,
      skills,
      projects,
      achievements,
      certificates,
      submissions,
      quizAttempts,
      observations,
    ] = await Promise.all([
      isPrivate
        ? Promise.resolve([])
        : this.prisma.studentInterest.findMany({
            where: { studentId: student.id },
            orderBy: { interest: 'asc' },
          }),
      isPrivate
        ? Promise.resolve([])
        : this.prisma.studentSkill.findMany({
            where: { studentId: student.id },
            orderBy: { name: 'asc' },
          }),
      canSeeProjects
        ? this.prisma.studentProject.findMany({
            where: {
              studentId: student.id,
              visibility: { in: [VisibilityScope.PUBLIC, VisibilityScope.SCHOOL] },
            },
            orderBy: { createdAt: 'desc' },
          })
        : Promise.resolve([]),
      canSeeAchievements
        ? this.prisma.achievement.findMany({
            where: { studentId: student.id, schoolId: teacher.schoolId },
            orderBy: { achievementDate: 'desc' },
            select: {
              id: true,
              title: true,
              category: true,
              achievementDate: true,
              description: true,
              status: true,
              verificationLevel: true,
              evidenceFileId: true,
            },
          })
        : Promise.resolve([]),
      this.prisma.competitionResult.findMany({
        where: {
          studentId: student.id,
          schoolId: teacher.schoolId,
          certificateFileId: { not: null },
        },
        orderBy: { publishedAt: 'desc' },
        include: { competition: { select: { name: true, organiserName: true } } },
      }),
      this.prisma.learningSubmission.findMany({
        where: { studentId: student.id, activity: { teacherId: teacher.id } },
        orderBy: { updatedAt: 'desc' },
        include: {
          activity: {
            select: { id: true, title: true, activityType: true, subject: true, maxMarks: true },
          },
        },
      }),
      this.prisma.quizAttempt.findMany({
        where: { studentId: student.id, activity: { teacherId: teacher.id } },
        orderBy: { submittedAt: 'desc' },
        include: { activity: { select: { id: true, title: true, subject: true, maxMarks: true } } },
      }),
      this.prisma.teacherProgressObservation.findMany({
        where: { studentId: student.id, schoolId: teacher.schoolId, teacherId: teacher.id },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      // Strictly omit parentName, parentContact, mobileNumber, email, dateOfBirth.
      basicInfo: {
        id: student.id,
        fullName: student.user.fullName || 'Student',
        studentId: student.studentId,
        admissionNumber: student.admissionNumber,
        studentClass: student.studentClass,
        section: student.section,
        academicYear: student.academicYear,
        profilePictureFileId: student.user.profilePictureFileId,
        bio: isPrivate ? null : student.bio,
        city: isPrivate ? null : student.city,
        profileVisibility: student.profileVisibility,
      },
      interests: interests.map((i) => i.interest),
      skills,
      projects,
      achievements,
      certificates,
      learningActivities: {
        submissions,
        quizAttempts,
      },
      observations,
    };
  }

  async addObservation(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    studentId: string,
    dto: CreateStudentObservationDto,
  ) {
    const student = await this.scope.getStudentInScopeOrThrow(teacher, studentId);
    const created = await this.prisma.teacherProgressObservation.create({
      data: {
        schoolId: teacher.schoolId,
        studentId: student.id,
        teacherId: teacher.id,
        subject: dto.subject?.trim() || teacher.subject || null,
        observation: dto.observation.trim(),
      },
    });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TEACHER_OBSERVATION_ADDED',
      entityType: 'TeacherProgressObservation',
      entityId: created.id,
      summary: `Added guidance note for student ${student.user.fullName || student.id}`,
    });

    return created;
  }
}
