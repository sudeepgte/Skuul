import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AccountStatus, TeacherStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class TeachersService {
  constructor(private readonly prisma: PrismaService) {}

  async listForSchoolAdmin(adminId: string, status?: TeacherStatus) {
    const school = await this.prisma.school.findFirst({
      where: { adminId },
      select: { id: true },
    });

    if (!school) {
      return { teachers: [] };
    }

    const teachers = await this.prisma.teacherProfile.findMany({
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

    return { teachers };
  }

  async updateTeacherStatus(adminId: string, teacherId: string, status: TeacherStatus) {
    const school = await this.prisma.school.findFirst({
      where: { adminId },
      select: { id: true },
    });

    if (!school) {
      throw new ForbiddenException('No school assigned to this admin');
    }

    const teacher = await this.prisma.teacherProfile.findUnique({
      where: { id: teacherId },
      select: { id: true, schoolId: true, userId: true },
    });

    if (!teacher || teacher.schoolId !== school.id) {
      throw new NotFoundException('Teacher registration not found for your school');
    }

    const nextAccountStatus =
      status === TeacherStatus.APPROVED
        ? AccountStatus.ACTIVE
        : status === TeacherStatus.REJECTED
          ? AccountStatus.DISABLED
          : AccountStatus.PENDING;

    return this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: teacher.userId },
        data: { status: nextAccountStatus },
      });

      return tx.teacherProfile.update({
        where: { id: teacherId },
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
