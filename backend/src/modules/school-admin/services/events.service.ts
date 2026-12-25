import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AttendanceStatus,
  EventInvitationStatus,
  EventRegistrationStatus,
  EventStatus,
  EventVisibility,
  ParticipantType,
  Prisma,
  School,
  SchoolStatus,
} from '@prisma/client';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { AuditService } from '../../audit/audit.service';
import { buildCsvBuffer } from '../../../common/utils/spreadsheet.util';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(schoolId: string, params: { status?: EventStatus; search?: string }) {
    const where: Prisma.SchoolEventWhereInput = {
      schoolId,
      ...(params.status ? { status: params.status } : {}),
      ...(params.search
        ? {
            OR: [
              { name: { contains: params.search, mode: 'insensitive' } },
              { category: { contains: params.search, mode: 'insensitive' } },
              { venue: { contains: params.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const events = await this.prisma.schoolEvent.findMany({
      where,
      orderBy: { startDate: 'desc' },
      include: {
        _count: { select: { registrations: true, invitations: true } },
      },
    });
    return { events };
  }

  async getById(schoolId: string, eventId: string) {
    const event = await this.prisma.schoolEvent.findFirst({
      where: { id: eventId, schoolId },
      include: {
        invitations: {
          include: { invitedSchool: { select: { id: true, name: true, code: true } } },
        },
        registrations: {
          orderBy: { createdAt: 'desc' },
          include: {
            student: { include: { user: { select: { fullName: true, email: true } } } },
          },
        },
      },
    });
    if (!event) throw new NotFoundException('Event not found in your school');
    return event;
  }

  async create(
    school: School,
    actor: AuthenticatedUser,
    input: {
      name: string;
      category: string;
      description?: string;
      startDate: string;
      endDate: string;
      startTime?: string;
      endTime?: string;
      venue?: string;
      eligibleParticipants?: string;
      registrationDeadline?: string;
      maxParticipants?: number;
      visibility?: EventVisibility;
      contactPerson?: string;
      status?: EventStatus;
    },
  ) {
    const event = await this.prisma.schoolEvent.create({
      data: {
        schoolId: school.id,
        createdById: actor.id,
        name: input.name.trim(),
        category: input.category.trim(),
        description: input.description?.trim() || null,
        startDate: new Date(input.startDate),
        endDate: new Date(input.endDate),
        startTime: input.startTime?.trim() || null,
        endTime: input.endTime?.trim() || null,
        venue: input.venue?.trim() || null,
        eligibleParticipants: input.eligibleParticipants?.trim() || null,
        registrationDeadline: input.registrationDeadline
          ? new Date(input.registrationDeadline)
          : null,
        maxParticipants: input.maxParticipants ?? null,
        visibility: input.visibility ?? EventVisibility.SCHOOL_ONLY,
        contactPerson: input.contactPerson?.trim() || null,
        status: input.status ?? EventStatus.DRAFT,
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'EVENT_CREATED',
      entityType: 'SchoolEvent',
      entityId: event.id,
      summary: `Created event "${event.name}" (${event.status})`,
    });

    return event;
  }

  async update(
    school: School,
    actor: AuthenticatedUser,
    eventId: string,
    input: Partial<{
      name: string;
      category: string;
      description: string;
      startDate: string;
      endDate: string;
      startTime: string;
      endTime: string;
      venue: string;
      eligibleParticipants: string;
      registrationDeadline: string | null;
      maxParticipants: number | null;
      visibility: EventVisibility;
      contactPerson: string;
      status: EventStatus;
    }>,
  ) {
    const existing = await this.prisma.schoolEvent.findFirst({
      where: { id: eventId, schoolId: school.id },
    });
    if (!existing) throw new NotFoundException('Event not found in your school');

    const updated = await this.prisma.schoolEvent.update({
      where: { id: eventId },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.category !== undefined ? { category: input.category.trim() } : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim() || null }
          : {}),
        ...(input.startDate !== undefined ? { startDate: new Date(input.startDate) } : {}),
        ...(input.endDate !== undefined ? { endDate: new Date(input.endDate) } : {}),
        ...(input.startTime !== undefined ? { startTime: input.startTime.trim() || null } : {}),
        ...(input.endTime !== undefined ? { endTime: input.endTime.trim() || null } : {}),
        ...(input.venue !== undefined ? { venue: input.venue.trim() || null } : {}),
        ...(input.eligibleParticipants !== undefined
          ? { eligibleParticipants: input.eligibleParticipants.trim() || null }
          : {}),
        ...(input.registrationDeadline !== undefined
          ? {
              registrationDeadline: input.registrationDeadline
                ? new Date(input.registrationDeadline)
                : null,
            }
          : {}),
        ...(input.maxParticipants !== undefined ? { maxParticipants: input.maxParticipants } : {}),
        ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
        ...(input.contactPerson !== undefined
          ? { contactPerson: input.contactPerson.trim() || null }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'EVENT_UPDATED',
      entityType: 'SchoolEvent',
      entityId: eventId,
      summary: `Updated event "${updated.name}" (status: ${updated.status})`,
    });

    return updated;
  }

  async listSchoolsDirectory(currentSchoolId: string) {
    const schools = await this.prisma.school.findMany({
      where: { status: SchoolStatus.APPROVED, NOT: { id: currentSchoolId } },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, code: true, city: true, board: true },
    });
    return { schools };
  }

  async inviteSchools(
    school: School,
    actor: AuthenticatedUser,
    eventId: string,
    invitedSchoolIds: string[],
  ) {
    const event = await this.prisma.schoolEvent.findFirst({
      where: { id: eventId, schoolId: school.id },
    });
    if (!event) throw new NotFoundException('Event not found in your school');
    if (event.visibility !== EventVisibility.INTER_SCHOOL) {
      throw new BadRequestException(
        'Event must be INTER_SCHOOL visibility to invite other schools',
      );
    }

    const targets = await this.prisma.school.findMany({
      where: {
        id: { in: invitedSchoolIds.filter((id) => id !== school.id) },
        status: SchoolStatus.APPROVED,
      },
      select: { id: true, name: true, adminId: true },
    });

    let invitedCount = 0;
    for (const target of targets) {
      await this.prisma.eventInvitation.upsert({
        where: {
          hostEventId_invitedSchoolId: { hostEventId: event.id, invitedSchoolId: target.id },
        },
        update: {},
        create: {
          hostEventId: event.id,
          hostSchoolId: school.id,
          invitedSchoolId: target.id,
          status: EventInvitationStatus.PENDING,
        },
      });
      await this.notifications.create({
        schoolId: target.id,
        recipientId: target.adminId,
        type: 'EVENT_INVITATION_RECEIVED',
        title: `Event Invitation: ${event.name}`,
        message: `${school.name} invited your school to "${event.name}".`,
        entityType: 'SchoolEvent',
        entityId: event.id,
      });
      invitedCount++;
    }

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'EVENT_SCHOOLS_INVITED',
      entityType: 'SchoolEvent',
      entityId: event.id,
      summary: `Invited ${invitedCount} school(s) to event "${event.name}"`,
    });

    return { invitedCount };
  }

  async listIncomingInvitations(schoolId: string) {
    const invitations = await this.prisma.eventInvitation.findMany({
      where: { invitedSchoolId: schoolId },
      orderBy: { createdAt: 'desc' },
      include: {
        hostSchool: { select: { id: true, name: true, code: true } },
        hostEvent: {
          select: {
            id: true,
            name: true,
            category: true,
            startDate: true,
            endDate: true,
            venue: true,
            status: true,
          },
        },
      },
    });
    return { invitations };
  }

  async respondToInvitation(
    school: School,
    actor: AuthenticatedUser,
    invitationId: string,
    status: EventInvitationStatus,
    responseNote?: string,
  ) {
    const invitation = await this.prisma.eventInvitation.findFirst({
      where: { id: invitationId, invitedSchoolId: school.id },
      include: {
        hostEvent: { select: { id: true, name: true } },
        hostSchool: { select: { id: true, adminId: true } },
      },
    });
    if (!invitation) throw new NotFoundException('Event invitation not found');

    const updated = await this.prisma.eventInvitation.update({
      where: { id: invitationId },
      data: {
        status,
        responseNote: responseNote?.trim() || null,
        respondedById: actor.id,
        respondedAt: new Date(),
      },
    });

    await this.notifications.create({
      schoolId: invitation.hostSchool.id,
      recipientId: invitation.hostSchool.adminId,
      type: `EVENT_INVITATION_${status}`,
      title: `Invitation ${status}: ${invitation.hostEvent.name}`,
      message: `${school.name} ${status.toLowerCase()} your invitation to "${invitation.hostEvent.name}".`,
      entityType: 'EventInvitation',
      entityId: invitationId,
    });

    return updated;
  }

  async addRegistration(
    school: School,
    actor: AuthenticatedUser,
    eventId: string,
    input: {
      studentId?: string;
      participantName: string;
      participantType?: ParticipantType;
      teamName?: string;
    },
  ) {
    const event = await this.prisma.schoolEvent.findFirst({
      where: { id: eventId, schoolId: school.id },
      include: {
        _count: {
          select: {
            registrations: { where: { status: { in: ['PENDING', 'APPROVED'] } } },
          },
        },
      },
    });
    if (!event) throw new NotFoundException('Event not found in your school');

    if (event.maxParticipants && event._count.registrations >= event.maxParticipants) {
      throw new BadRequestException('Event has reached maximum participant capacity');
    }

    const reg = await this.prisma.eventRegistration.create({
      data: {
        eventId,
        schoolId: school.id,
        studentId: input.studentId || null,
        participantName: input.participantName.trim(),
        participantType: input.participantType ?? ParticipantType.STUDENT,
        teamName: input.teamName?.trim() || null,
        status: EventRegistrationStatus.APPROVED,
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'EVENT_REGISTRATION_ADDED',
      entityType: 'EventRegistration',
      entityId: reg.id,
      summary: `Registered "${reg.participantName}" for event "${event.name}"`,
    });

    return reg;
  }

  async updateRegistration(
    school: School,
    regId: string,
    input: { status?: EventRegistrationStatus; attendanceStatus?: AttendanceStatus },
  ) {
    const existing = await this.prisma.eventRegistration.findFirst({
      where: { id: regId, schoolId: school.id },
    });
    if (!existing) throw new NotFoundException('Event registration not found');

    return this.prisma.eventRegistration.update({
      where: { id: regId },
      data: {
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.attendanceStatus !== undefined
          ? { attendanceStatus: input.attendanceStatus }
          : {}),
      },
    });
  }

  async exportParticipantsCsv(schoolId: string, eventId: string) {
    const event = await this.prisma.schoolEvent.findFirst({
      where: { id: eventId, schoolId },
      include: {
        registrations: {
          orderBy: { createdAt: 'asc' },
          include: { student: { include: { user: { select: { email: true } } } } },
        },
      },
    });
    if (!event) throw new NotFoundException('Event not found in your school');

    const buffer = buildCsvBuffer(
      ['participantName', 'participantType', 'teamName', 'email', 'status', 'attendanceStatus'],
      event.registrations.map((r) => ({
        participantName: r.participantName,
        participantType: r.participantType,
        teamName: r.teamName ?? '',
        email: r.student?.user.email ?? '',
        status: r.status,
        attendanceStatus: r.attendanceStatus,
      })),
    );

    return {
      filename: `event-participants-${event.id.slice(0, 8)}.csv`,
      buffer,
    };
  }
}
