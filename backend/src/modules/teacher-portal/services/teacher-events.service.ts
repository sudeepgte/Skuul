import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AttendanceStatus, EventRegistrationStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import type { TeacherContext } from '../teacher-context.decorators';

@Injectable()
export class TeacherEventsService {
  constructor(private readonly prisma: PrismaService) {}

  async listAssignedEvents(teacher: TeacherContext) {
    const [assignments, teacherEligibleEvents] = await Promise.all([
      this.prisma.eventCoordinator.findMany({
        where: { teacherId: teacher.id },
        include: {
          event: {
            include: {
              school: { select: { id: true, name: true, code: true } },
              _count: { select: { registrations: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.schoolEvent.findMany({
        where: {
          schoolId: teacher.schoolId,
          suspended: false,
          status: { in: ['PUBLISHED', 'ONGOING', 'COMPLETED'] },
          OR: [
            { eligibleParticipants: { contains: 'teacher', mode: 'insensitive' } },
            { eligibleParticipants: { contains: 'both', mode: 'insensitive' } },
          ],
        },
        include: {
          school: { select: { id: true, name: true, code: true } },
          _count: { select: { registrations: true } },
        },
        orderBy: { startDate: 'asc' },
      }),
    ]);

    const seenIds = new Set<string>();
    const combined = [
      ...assignments.map((a) => {
        seenIds.add(a.event.id);
        return {
          ...a.event,
          permissions: {
            canRecordAttendance: a.canRecordAttendance,
            canPublishAnnouncements: a.canPublishAnnouncements,
            canUpdateInstructions: a.canUpdateInstructions,
          },
        };
      }),
      ...teacherEligibleEvents
        .filter((e) => !seenIds.has(e.id))
        .map((e) => ({
          ...e,
          permissions: {
            canRecordAttendance: false,
            canPublishAnnouncements: false,
            canUpdateInstructions: false,
          },
        })),
    ];

    return { events: combined };
  }

  async getAssignedEventDetails(teacher: TeacherContext, eventId: string) {
    const assignment = await this.prisma.eventCoordinator.findUnique({
      where: { eventId_teacherId: { eventId, teacherId: teacher.id } },
      include: {
        event: {
          include: {
            school: { select: { id: true, name: true, code: true } },
            registrations: {
              orderBy: { participantName: 'asc' },
              include: { school: { select: { id: true, name: true } } },
            },
            announcements: { orderBy: { createdAt: 'desc' } },
          },
        },
      },
    });
    if (!assignment) {
      throw new NotFoundException('Assigned event not found');
    }
    return {
      event: assignment.event,
      permissions: {
        canRecordAttendance: assignment.canRecordAttendance,
        canPublishAnnouncements: assignment.canPublishAnnouncements,
        canUpdateInstructions: assignment.canUpdateInstructions,
      },
    };
  }

  async bulkAttendance(
    teacher: TeacherContext,
    actorUserId: string,
    eventId: string,
    records: { registrationId: string; attendanceStatus: AttendanceStatus }[],
  ) {
    const assignment = await this.prisma.eventCoordinator.findUnique({
      where: { eventId_teacherId: { eventId, teacherId: teacher.id } },
    });
    if (!assignment) throw new NotFoundException('Assigned event not found');
    if (!assignment.canRecordAttendance) {
      throw new ForbiddenException(
        'You do not have permission to record attendance for this event',
      );
    }

    const now = new Date();
    await this.prisma.$transaction(
      records.map((rec) =>
        this.prisma.eventRegistration.updateMany({
          where: {
            id: rec.registrationId,
            eventId,
            status: EventRegistrationStatus.APPROVED,
          },
          data: {
            attendanceStatus: rec.attendanceStatus,
            attendanceMarkedById: actorUserId,
            attendanceMarkedAt: now,
          },
        }),
      ),
    );

    await this.prisma.eventAuditLog.create({
      data: {
        eventId,
        actorId: actorUserId,
        action: 'TEACHER_ATTENDANCE_BULK_UPDATE',
        details: { count: records.length },
      },
    });

    return { updated: records.length };
  }

  async createAnnouncement(
    teacher: TeacherContext,
    actorUserId: string,
    eventId: string,
    title: string,
    body: string,
  ) {
    const assignment = await this.prisma.eventCoordinator.findUnique({
      where: { eventId_teacherId: { eventId, teacherId: teacher.id } },
    });
    if (!assignment) throw new NotFoundException('Assigned event not found');
    if (!assignment.canPublishAnnouncements) {
      throw new ForbiddenException(
        'You do not have permission to publish announcements for this event',
      );
    }

    const announcement = await this.prisma.eventAnnouncement.create({
      data: {
        eventId,
        createdById: actorUserId,
        title: title.trim(),
        body: body.trim(),
      },
    });

    await this.prisma.eventAuditLog.create({
      data: {
        eventId,
        actorId: actorUserId,
        action: 'TEACHER_ANNOUNCEMENT_PUBLISHED',
        details: { title: title.trim() },
      },
    });

    return announcement;
  }
}
