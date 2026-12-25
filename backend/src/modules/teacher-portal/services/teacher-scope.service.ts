import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, StudentStatus, TeacherSchoolAssignment } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { TeacherContext } from '../teacher-context.decorators';

const IMPOSSIBLE_UUID = '00000000-0000-0000-0000-000000000000';

@Injectable()
export class TeacherScopeService {
  constructor(private readonly prisma: PrismaService) {}

  async getActiveAssignments(teacher: TeacherContext): Promise<
    (TeacherSchoolAssignment & {
      academicYear: { id: string; name: string; isCurrent: boolean } | null;
    })[]
  > {
    return this.prisma.teacherSchoolAssignment.findMany({
      where: {
        schoolId: teacher.schoolId,
        teacherId: teacher.id,
        isActive: true,
      },
      include: {
        academicYear: { select: { id: true, name: true, isCurrent: true } },
      },
      orderBy: [{ className: 'asc' }, { section: 'asc' }, { subject: 'asc' }],
    });
  }

  async assertAssignedClass(
    teacher: TeacherContext,
    className: string,
    section?: string | null,
    subject?: string | null,
  ): Promise<TeacherSchoolAssignment> {
    const assignments = await this.getActiveAssignments(teacher);
    const normalizedClass = className.trim().toLowerCase();
    const normalizedSection = section?.trim().toLowerCase() || null;
    const normalizedSubject = subject?.trim().toLowerCase() || null;

    const match = assignments.find((a) => {
      if (a.className.trim().toLowerCase() !== normalizedClass) return false;
      const aSec = a.section?.trim().toLowerCase() || null;
      // If assignment has a specific section, target must match that section.
      if (aSec && normalizedSection && aSec !== normalizedSection) return false;
      if (aSec && !normalizedSection) return false;
      if (normalizedSubject && a.subject.trim().toLowerCase() !== normalizedSubject) return false;
      return true;
    });

    if (!match) {
      throw new ForbiddenException(
        `You are not assigned to class "${className}"${section ? ` section "${section}"` : ''}${subject ? ` for subject "${subject}"` : ''}`,
      );
    }

    return match;
  }

  async buildAssignedStudentsWhere(
    teacher: TeacherContext,
    extra?: {
      studentClass?: string;
      section?: string;
      search?: string;
      academicYear?: string;
    },
  ): Promise<Prisma.StudentProfileWhereInput> {
    const assignments = await this.getActiveAssignments(teacher);
    if (assignments.length === 0) {
      return { id: IMPOSSIBLE_UUID };
    }

    const scopeOr: Prisma.StudentProfileWhereInput[] = assignments.map((a) => ({
      studentClass: { equals: a.className, mode: 'insensitive' },
      ...(a.section ? { section: { equals: a.section, mode: 'insensitive' } } : {}),
    }));

    const andConditions: Prisma.StudentProfileWhereInput[] = [
      { schoolId: teacher.schoolId },
      { status: StudentStatus.APPROVED },
      { isActiveInSchool: true },
      { OR: scopeOr },
    ];

    if (extra?.studentClass?.trim()) {
      andConditions.push({
        studentClass: { equals: extra.studentClass.trim(), mode: 'insensitive' },
      });
    }
    if (extra?.section?.trim()) {
      andConditions.push({
        section: { equals: extra.section.trim(), mode: 'insensitive' },
      });
    }
    if (extra?.academicYear?.trim()) {
      andConditions.push({
        academicYear: { equals: extra.academicYear.trim(), mode: 'insensitive' },
      });
    }
    if (extra?.search?.trim()) {
      const q = extra.search.trim();
      andConditions.push({
        OR: [
          { user: { fullName: { contains: q, mode: 'insensitive' } } },
          { admissionNumber: { contains: q, mode: 'insensitive' } },
          { studentId: { contains: q, mode: 'insensitive' } },
        ],
      });
    }

    return { AND: andConditions };
  }

  async getStudentInScopeOrThrow(teacher: TeacherContext, studentId: string) {
    const where = await this.buildAssignedStudentsWhere(teacher);
    const student = await this.prisma.studentProfile.findFirst({
      where: {
        AND: [{ id: studentId }, where],
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            profilePictureFileId: true,
            status: true,
          },
        },
      },
    });
    if (!student) {
      throw new ForbiddenException('Student is not in your assigned classes or does not exist');
    }
    return student;
  }

  async getAssignedStudentIds(teacher: TeacherContext): Promise<string[]> {
    const where = await this.buildAssignedStudentsWhere(teacher);
    const rows = await this.prisma.studentProfile.findMany({
      where,
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  async getAssignedStudentUserIdsForTarget(
    schoolId: string,
    targetClass: string,
    targetSection?: string | null,
  ): Promise<string[]> {
    const students = await this.prisma.studentProfile.findMany({
      where: {
        schoolId,
        status: StudentStatus.APPROVED,
        isActiveInSchool: true,
        studentClass: { equals: targetClass, mode: 'insensitive' },
        ...(targetSection ? { section: { equals: targetSection, mode: 'insensitive' } } : {}),
      },
      select: { userId: true },
    });
    return students.map((s) => s.userId);
  }

  async countEligibleStudents(
    schoolId: string,
    targetClass: string,
    targetSection?: string | null,
  ): Promise<number> {
    return this.prisma.studentProfile.count({
      where: {
        schoolId,
        status: StudentStatus.APPROVED,
        isActiveInSchool: true,
        studentClass: { equals: targetClass, mode: 'insensitive' },
        ...(targetSection ? { section: { equals: targetSection, mode: 'insensitive' } } : {}),
      },
    });
  }

  async assertClubCoordinator(teacher: TeacherContext, clubId: string) {
    const club = await this.prisma.schoolClub.findFirst({
      where: {
        id: clubId,
        schoolId: teacher.schoolId,
        coordinatorId: teacher.id,
      },
    });
    if (!club) {
      throw new ForbiddenException('You are not assigned as coordinator for this club');
    }
    return club;
  }

  async assertActivityOwner(teacher: TeacherContext, activityId: string) {
    const activity = await this.prisma.learningActivity.findFirst({
      where: {
        id: activityId,
        schoolId: teacher.schoolId,
      },
    });
    if (!activity) {
      throw new NotFoundException('Learning activity not found');
    }
    if (activity.teacherId !== teacher.id) {
      throw new ForbiddenException('You can only manage or evaluate your own learning activities');
    }
    return activity;
  }
}
