import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AccountStatus, StudentStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class StudentsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForSchoolAdmin(adminId: string, status?: StudentStatus) {
    const school = await this.prisma.school.findFirst({
      where: { adminId },
      select: { id: true },
    });

    if (!school) {
      return { students: [] };
    }

    const students = await this.prisma.studentProfile.findMany({
      where: {
        schoolId: school.id,
        ...(status ? { status } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            status: true,
          },
        },
      },
    });

    return { students };
  }

  async updateStudentStatus(adminId: string, studentId: string, status: StudentStatus) {
    const school = await this.prisma.school.findFirst({
      where: { adminId },
      select: { id: true },
    });

    if (!school) {
      throw new ForbiddenException('No school assigned to this admin');
    }

    const student = await this.prisma.studentProfile.findUnique({
      where: { id: studentId },
      select: { id: true, schoolId: true, userId: true },
    });

    if (!student || student.schoolId !== school.id) {
      throw new NotFoundException('Student registration not found for your school');
    }

    const nextAccountStatus =
      status === StudentStatus.APPROVED
        ? AccountStatus.ACTIVE
        : status === StudentStatus.REJECTED
          ? AccountStatus.DISABLED
          : AccountStatus.PENDING;

    return this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: student.userId },
        data: { status: nextAccountStatus },
      });

      return tx.studentProfile.update({
        where: { id: studentId },
        data: { status },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              fullName: true,
              status: true,
            },
          },
        },
      });
    });
  }
}
