import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CompetitionParticipationStatus, CompetitionStatus, Prisma, School } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class CompetitionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async discover(
    schoolId: string,
    params: { search?: string; category?: string; status?: CompetitionStatus },
  ) {
    const where: Prisma.CompetitionWhereInput = {
      status: params.status ?? CompetitionStatus.PUBLISHED,
      ...(params.category ? { category: { contains: params.category, mode: 'insensitive' } } : {}),
      ...(params.search
        ? {
            OR: [
              { name: { contains: params.search, mode: 'insensitive' } },
              { organiserName: { contains: params.search, mode: 'insensitive' } },
              { category: { contains: params.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const competitions = await this.prisma.competition.findMany({
      where,
      orderBy: { competitionDate: 'asc' },
      include: {
        participations: {
          where: { schoolId },
          select: { id: true, status: true, coordinatorTeacherId: true },
        },
      },
    });
    return { competitions };
  }

  async getCompetitionDetails(schoolId: string, competitionId: string) {
    const competition = await this.prisma.competition.findFirst({
      where: { id: competitionId, status: CompetitionStatus.PUBLISHED },
      include: {
        participations: {
          where: { schoolId },
          select: { id: true, status: true, coordinatorTeacherId: true },
        },
      },
    });
    if (!competition) throw new NotFoundException('Published competition not found');
    return { competition };
  }

  async listMyParticipations(schoolId: string) {
    const participations = await this.prisma.competitionParticipation.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
      include: {
        competition: true,
        coordinator: { include: { user: { select: { id: true, fullName: true, email: true } } } },
        teams: {
          include: {
            members: {
              include: {
                student: {
                  include: { user: { select: { id: true, fullName: true, email: true } } },
                },
              },
            },
          },
        },
      },
    });
    return { participations };
  }

  async participate(
    school: School,
    actor: AuthenticatedUser,
    competitionId: string,
    input: {
      coordinatorTeacherId?: string;
      status?: CompetitionParticipationStatus;
      notes?: string;
    },
  ) {
    const competition = await this.prisma.competition.findUnique({
      where: { id: competitionId },
    });
    if (!competition) throw new NotFoundException('Competition not found');
    if (competition.status !== CompetitionStatus.PUBLISHED) {
      throw new BadRequestException('Only published competitions can be confirmed');
    }

    if (input.coordinatorTeacherId) {
      const teacher = await this.prisma.teacherProfile.findFirst({
        where: { id: input.coordinatorTeacherId, schoolId: school.id },
      });
      if (!teacher) throw new BadRequestException('Coordinator teacher not found in your school');
    }

    const nextStatus = input.status ?? CompetitionParticipationStatus.CONFIRMED;
    const participation = await this.prisma.competitionParticipation.upsert({
      where: { competitionId_schoolId: { competitionId, schoolId: school.id } },
      update: {
        ...(input.coordinatorTeacherId !== undefined
          ? { coordinatorTeacherId: input.coordinatorTeacherId || null }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes.trim() || null } : {}),
        status: nextStatus,
        ...(nextStatus === CompetitionParticipationStatus.SUBMITTED
          ? { submittedAt: new Date() }
          : {}),
      },
      create: {
        competitionId,
        schoolId: school.id,
        coordinatorTeacherId: input.coordinatorTeacherId || null,
        notes: input.notes?.trim() || null,
        status: nextStatus,
      },
      include: { competition: true },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'COMPETITION_PARTICIPATION_UPDATED',
      entityType: 'CompetitionParticipation',
      entityId: participation.id,
      summary: `Set participation for "${competition.name}" to ${participation.status}`,
    });

    return participation;
  }

  async createTeam(
    school: School,
    actor: AuthenticatedUser,
    participationId: string,
    input: { name: string; description?: string; studentIds: string[] },
  ) {
    const participation = await this.prisma.competitionParticipation.findFirst({
      where: { id: participationId, schoolId: school.id },
      include: { competition: true },
    });
    if (!participation) throw new NotFoundException('Competition participation not found');

    if (
      participation.competition.maxTeamSize &&
      input.studentIds.length > participation.competition.maxTeamSize
    ) {
      throw new BadRequestException(
        `Team size exceeds maximum allowed (${participation.competition.maxTeamSize})`,
      );
    }

    const validStudents = await this.prisma.studentProfile.findMany({
      where: { id: { in: input.studentIds }, schoolId: school.id },
      select: { id: true },
    });
    if (validStudents.length !== input.studentIds.length) {
      throw new BadRequestException('One or more selected students do not belong to your school');
    }

    const team = await this.prisma.competitionTeam.create({
      data: {
        participationId,
        schoolId: school.id,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        members: {
          createMany: {
            data: validStudents.map((s) => ({ studentId: s.id })),
          },
        },
      },
      include: {
        members: {
          include: {
            student: { include: { user: { select: { fullName: true, email: true } } } },
          },
        },
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'COMPETITION_TEAM_CREATED',
      entityType: 'CompetitionTeam',
      entityId: team.id,
      summary: `Created team "${team.name}" for "${participation.competition.name}"`,
    });

    return team;
  }

  async deleteTeam(school: School, teamId: string) {
    const existing = await this.prisma.competitionTeam.findFirst({
      where: { id: teamId, schoolId: school.id },
    });
    if (!existing) throw new NotFoundException('Team not found in your school');
    await this.prisma.competitionTeam.delete({ where: { id: teamId } });
    return { deleted: true };
  }

  // Strictly READ-ONLY: School Admin cannot alter official organiser results.
  async listResults(schoolId: string) {
    const results = await this.prisma.competitionResult.findMany({
      where: { schoolId },
      orderBy: { publishedAt: 'desc' },
      include: {
        competition: { select: { id: true, name: true, category: true, organiserName: true } },
        student: { include: { user: { select: { fullName: true, email: true } } } },
        team: { select: { id: true, name: true } },
      },
    });
    return { results };
  }
}
