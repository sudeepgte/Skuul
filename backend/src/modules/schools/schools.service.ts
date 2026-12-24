import { Injectable, NotFoundException } from '@nestjs/common';
import { SchoolStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class SchoolsService {
  constructor(private readonly prisma: PrismaService) {}

  async findByCode(code: string) {
    const school = await this.prisma.school.findUnique({
      where: { code: code.trim().toUpperCase() },
      select: { id: true, name: true, code: true, status: true },
    });
    if (!school) {
      throw new NotFoundException('School not found');
    }
    return school;
  }

  async listSchools(status?: SchoolStatus) {
    const [schools, counts] = await Promise.all([
      this.prisma.school.findMany({
        where: status ? { status } : undefined,
        orderBy: { createdAt: 'desc' },
        include: {
          admin: {
            select: {
              id: true,
              email: true,
              fullName: true,
              status: true,
            },
          },
        },
      }),
      this.prisma.school.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    const summary = {
      ALL: 0,
      PENDING_APPROVAL: 0,
      APPROVED: 0,
      REJECTED: 0,
      SUSPENDED: 0,
      INACTIVE: 0,
    };

    for (const row of counts) {
      summary[row.status] = row._count._all;
      summary.ALL += row._count._all;
    }

    return { schools, summary };
  }

  async updateSchoolStatus(id: string, status: SchoolStatus) {
    const existing = await this.prisma.school.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('School not found');
    }

    return this.prisma.school.update({
      where: { id },
      data: { status },
      include: {
        admin: {
          select: {
            id: true,
            email: true,
            fullName: true,
            status: true,
          },
        },
      },
    });
  }
}
