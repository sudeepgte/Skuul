import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class JudgeService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(userId: string) {
    const assignments = await this.prisma.competitionJudge.findMany({
      where: { userId, isActive: true },
      select: { competitionId: true },
    });
    const competitionIds = assignments.map((a) => a.competitionId);

    if (competitionIds.length === 0) {
      return {
        assignedCompetitions: 0,
        totalSubmissions: 0,
        pendingEvaluations: 0,
        completedEvaluations: 0,
      };
    }

    const [totalSubmissions, completedEvaluations] = await Promise.all([
      this.prisma.competitionParticipation.count({
        where: { competitionId: { in: competitionIds } },
      }),
      this.prisma.competitionEvaluation.count({
        where: {
          competitionId: { in: competitionIds },
          judgeId: userId,
          status: 'SUBMITTED',
        },
      }),
    ]);

    return {
      assignedCompetitions: competitionIds.length,
      totalSubmissions,
      pendingEvaluations: Math.max(0, totalSubmissions - completedEvaluations),
      completedEvaluations,
    };
  }

  async listCompetitions(userId: string) {
    const assignments = await this.prisma.competitionJudge.findMany({
      where: { userId, isActive: true },
      include: {
        competition: {
          include: {
            _count: { select: { participations: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const evals = await this.prisma.competitionEvaluation.findMany({
      where: { judgeId: userId, status: 'SUBMITTED' },
      select: { competitionId: true },
    });
    const completedByComp = new Map<string, number>();
    for (const ev of evals) {
      completedByComp.set(ev.competitionId, (completedByComp.get(ev.competitionId) ?? 0) + 1);
    }

    return {
      competitions: assignments.map((a) => {
        const total = a.competition._count.participations;
        const completed = completedByComp.get(a.competitionId) ?? 0;
        return {
          ...a.competition,
          assignmentStatus: a.isActive ? 'ACTIVE' : 'INACTIVE',
          totalSubmissions: total,
          completedEvaluations: completed,
          pendingEvaluations: Math.max(0, total - completed),
        };
      }),
    };
  }

  async listCompetitionSubmissions(userId: string, competitionId: string) {
    const assignment = await this.prisma.competitionJudge.findUnique({
      where: { competitionId_userId: { competitionId, userId } },
    });
    if (!assignment || !assignment.isActive) {
      throw new ForbiddenException('You are not an active judge for this competition');
    }

    const [participations, evaluations] = await Promise.all([
      this.prisma.competitionParticipation.findMany({
        where: { competitionId },
        include: {
          school: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.competitionEvaluation.findMany({
        where: { competitionId, judgeId: userId },
        select: { participantId: true, status: true, totalScore: true },
      }),
    ]);

    const evalMap = new Map(evaluations.map((e) => [e.participantId, e]));

    return {
      submissions: participations.map((p) => {
        const ev = evalMap.get(p.id);
        return {
          id: p.id,
          competitionId: p.competitionId,
          schoolName: p.school.name,
          status: p.status,
          createdAt: p.createdAt,
          evaluationStatus: ev?.status ?? 'NOT_STARTED',
          totalScore: ev?.totalScore ?? null,
        };
      }),
    };
  }

  async getSubmissionDetails(userId: string, submissionId: string) {
    const participation = await this.prisma.competitionParticipation.findUnique({
      where: { id: submissionId },
      include: {
        competition: true,
        school: { select: { id: true, name: true } },
        teams: {
          include: {
            members: {
              include: {
                student: { include: { user: { select: { id: true, fullName: true } } } },
              },
            },
          },
        },
      },
    });
    if (!participation) {
      throw new NotFoundException('Submission not found');
    }

    const assignment = await this.prisma.competitionJudge.findUnique({
      where: { competitionId_userId: { competitionId: participation.competitionId, userId } },
    });
    if (!assignment || !assignment.isActive) {
      throw new ForbiddenException('You are not an active judge for this competition');
    }

    const evaluation = await this.prisma.competitionEvaluation.findUnique({
      where: {
        competitionId_judgeId_participantId: {
          competitionId: participation.competitionId,
          judgeId: userId,
          participantId: participation.id,
        },
      },
      include: { scores: true },
    });

    return {
      submission: participation,
      evaluation: evaluation ?? {
        status: 'NOT_STARTED',
        scores: [],
        feedback: null,
        totalScore: null,
      },
    };
  }
}
