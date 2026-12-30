import { Injectable, NotFoundException } from '@nestjs/common';
import { CompetitionStatus } from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { RecommendStudentCompetitionDto } from '../dto/teacher-portal.dto';
import { TeacherContext } from '../teacher-context.decorators';
import { TeacherScopeService } from './teacher-scope.service';

@Injectable()
export class TeacherCompetitionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeacherScopeService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async listCompetitions(teacher: TeacherContext) {
    const assignedStudentIds = await this.scope.getAssignedStudentIds(teacher);

    const [competitions, myRecommendations, schoolResults] = await Promise.all([
      this.prisma.competition.findMany({
        where: {
          status: {
            in: [
              CompetitionStatus.PUBLISHED,
              CompetitionStatus.CLOSED,
              CompetitionStatus.COMPLETED,
            ],
          },
        },
        orderBy: { registrationDeadline: 'asc' },
        include: {
          participations: {
            where: { schoolId: teacher.schoolId },
            include: {
              teams: {
                include: {
                  members: {
                    where:
                      assignedStudentIds.length > 0
                        ? { studentId: { in: assignedStudentIds } }
                        : { studentId: '00000000-0000-0000-0000-000000000000' },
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
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.competitionRecommendation.findMany({
        where: { schoolId: teacher.schoolId, teacherId: teacher.id },
        orderBy: { createdAt: 'desc' },
        include: {
          competition: {
            select: { id: true, name: true, category: true, registrationDeadline: true },
          },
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
      this.prisma.competitionResult.findMany({
        where: { schoolId: teacher.schoolId },
        orderBy: { publishedAt: 'desc' },
        include: {
          competition: { select: { id: true, name: true, organiserName: true } },
          student: { select: { id: true, user: { select: { fullName: true } } } },
          team: { select: { id: true, name: true } },
        },
      }),
    ]);

    return {
      competitions: competitions.map((c) => ({
        id: c.id,
        name: c.name,
        organiserName: c.organiserName,
        category: c.category,
        description: c.description,
        rules: c.rules,
        eligibility: c.eligibility,
        participationType: c.participationType,
        registrationDeadline: c.registrationDeadline,
        competitionDate: c.competitionDate,
        venueOrLink: c.venueOrLink,
        maxTeamSize: c.maxTeamSize,
        prizes: c.prizes,
        metadata: c.metadata,
        status: c.status,
        isResultPublished: c.isResultPublished,
        isAssignedToMe: c.participations[0]?.coordinatorTeacherId === teacher.id,
        schoolParticipation: c.participations[0] ?? null,
      })),
      recommendations: myRecommendations,
      officialResults: schoolResults,
    };
  }

  async updateAssignmentStatus(
    teacher: TeacherContext,
    competitionId: string,
    assignmentStatus: string,
  ) {
    const allowed = ['Assigned', 'In Progress', 'Completed', 'Pending Approval'];
    if (!allowed.includes(assignmentStatus)) {
      throw new NotFoundException('Invalid assignment status');
    }
    const participation = await this.prisma.competitionParticipation.findUnique({
      where: {
        competitionId_schoolId: { competitionId, schoolId: teacher.schoolId },
      },
    });
    if (!participation || participation.coordinatorTeacherId !== teacher.id) {
      throw new NotFoundException('Assigned competition not found for this teacher');
    }
    const cleanedNotes = (participation.notes ?? '')
      .replace(/\[AssignmentStatus:[^\]]+\]\s*/g, '')
      .trim();
    const nextNotes = `[AssignmentStatus:${assignmentStatus}]${cleanedNotes ? ` ${cleanedNotes}` : ''}`;
    const updated = await this.prisma.competitionParticipation.update({
      where: { id: participation.id },
      data: { notes: nextNotes },
    });
    return { participation: updated, assignmentStatus };
  }

  async recommendStudent(
    teacher: TeacherContext,
    actor: AuthenticatedUser,
    competitionId: string,
    dto: RecommendStudentCompetitionDto,
  ) {
    const competition = await this.prisma.competition.findUnique({
      where: { id: competitionId },
    });
    if (!competition || competition.status !== CompetitionStatus.PUBLISHED) {
      throw new NotFoundException('Published competition not found');
    }

    const student = await this.scope.getStudentInScopeOrThrow(teacher, dto.studentId);

    const recommendation = await this.prisma.competitionRecommendation.upsert({
      where: {
        competitionId_studentId_teacherId: {
          competitionId,
          studentId: student.id,
          teacherId: teacher.id,
        },
      },
      update: {
        reason: dto.reason.trim(),
        supportingNotes: dto.supportingNotes?.trim() || null,
        relevantSkills: dto.relevantSkills ?? [],
        evidenceFileId: dto.evidenceFileId || null,
      },
      create: {
        schoolId: teacher.schoolId,
        competitionId,
        studentId: student.id,
        teacherId: teacher.id,
        reason: dto.reason.trim(),
        supportingNotes: dto.supportingNotes?.trim() || null,
        relevantSkills: dto.relevantSkills ?? [],
        evidenceFileId: dto.evidenceFileId || null,
      },
    });

    await this.notifications.create({
      schoolId: teacher.schoolId,
      recipientId: student.userId,
      type: 'COMPETITION_RECOMMENDATION',
      title: `Competition Recommendation: ${competition.name}`,
      message: `${teacher.user.fullName || 'Your teacher'} recommended you for "${competition.name}". Reason: ${dto.reason.trim()}`,
      entityType: 'CompetitionRecommendation',
      entityId: recommendation.id,
    });

    await this.audit.log({
      schoolId: teacher.schoolId,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'COMPETITION_STUDENT_RECOMMENDED',
      entityType: 'CompetitionRecommendation',
      entityId: recommendation.id,
      summary: `Recommended ${student.user.fullName || student.id} for "${competition.name}"`,
    });

    return recommendation;
  }
}
