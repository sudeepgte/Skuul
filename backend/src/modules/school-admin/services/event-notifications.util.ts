import {
  EventInvitationStatus,
  EventStatus,
  EventVisibility,
  School,
  SchoolEvent,
  SchoolStatus,
  UserRole,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateNotificationInput,
  NotificationsService,
} from '../../notifications/notifications.service';

export function isStudentEligibleForEvent(
  studentClass: string | null | undefined,
  eligibleParticipants?: string | null,
  gradeEligibility?: string | null,
): boolean {
  const ep = (eligibleParticipants || '').trim().toLowerCase();
  if (ep === 'teachers' || ep === 'teachers only') {
    return false;
  }
  const gradesRaw = (gradeEligibility || '').trim();
  if (!gradesRaw || gradesRaw.toLowerCase() === 'all' || gradesRaw.toLowerCase() === 'all grades') {
    return true;
  }
  if (!studentClass) return false;

  const tokens = gradesRaw
    .split(/[,;/]+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const cls = studentClass.trim().toLowerCase();
  const num = cls.replace(/\D/g, '');

  return tokens.some((tok) => {
    if (tok === cls || (num && tok === num)) return true;
    const rangeMatch = tok.match(/(\d+)\s*[-–to]+\s*(\d+)/);
    if (rangeMatch && num) {
      const min = Number(rangeMatch[1]);
      const max = Number(rangeMatch[2]);
      const n = Number(num);
      return n >= min && n <= max;
    }
    return cls.includes(tok) || tok.includes(cls);
  });
}

export async function dispatchEventLifecycleNotifications(
  prisma: PrismaService,
  notifications: NotificationsService,
  params: {
    event: SchoolEvent;
    school: Pick<School, 'id' | 'name'>;
    previousStatus: EventStatus | null;
    nextStatus: EventStatus;
  },
): Promise<void> {
  const { event, school, previousStatus, nextStatus } = params;
  if (previousStatus === nextStatus) return;

  try {
    if (nextStatus === EventStatus.PUBLISHED) {
      // Idempotency: avoid duplicate publication notifications if already dispatched
      const alreadySent = await prisma.notification.findFirst({
        where: {
          entityType: 'SchoolEvent',
          entityId: event.id,
          type: 'EVENT_PUBLISHED',
        },
        select: { id: true },
      });
      if (alreadySent) return;

      const batch: CreateNotificationInput[] = [];
      const seenUserIds = new Set<string>();

      const isWider = event.visibility === EventVisibility.WIDER_AUDIENCE;

      // 1. Eligible students (organising school, or all approved schools for WIDER_AUDIENCE)
      const students = await prisma.studentProfile.findMany({
        where: {
          status: 'APPROVED',
          isActiveInSchool: true,
          ...(isWider ? { school: { status: SchoolStatus.APPROVED } } : { schoolId: school.id }),
        },
        select: { userId: true, schoolId: true, studentClass: true },
      });

      for (const s of students) {
        if (seenUserIds.has(s.userId)) continue;
        if (
          !isStudentEligibleForEvent(
            s.studentClass,
            event.eligibleParticipants,
            event.gradeEligibility,
          )
        ) {
          continue;
        }
        seenUserIds.add(s.userId);
        batch.push({
          schoolId: s.schoolId,
          recipientId: s.userId,
          type: 'EVENT_PUBLISHED',
          title: `New Event Published: ${event.name}`,
          message: `New Event Published: ${event.name}. ${school.name} has published a new event. View details and registration eligibility.`,
          entityType: 'SchoolEvent',
          entityId: event.id,
          actionUrl: '/student/events',
        });
      }

      // 2. Active teachers (organising school, or all approved schools for WIDER_AUDIENCE)
      const teachers = await prisma.teacherProfile.findMany({
        where: {
          status: 'APPROVED',
          isActiveInSchool: true,
          ...(isWider ? { school: { status: SchoolStatus.APPROVED } } : { schoolId: school.id }),
        },
        select: { userId: true, schoolId: true },
      });

      for (const t of teachers) {
        if (seenUserIds.has(t.userId)) continue;
        seenUserIds.add(t.userId);
        batch.push({
          schoolId: t.schoolId,
          recipientId: t.userId,
          type: 'EVENT_PUBLISHED',
          title: `New School Event: ${event.name}`,
          message: `New School Event: ${event.name}. Check the event details and participation instructions for your assigned classes.`,
          entityType: 'SchoolEvent',
          entityId: event.id,
          actionUrl: '/teacher/events',
        });
      }

      // 3. Invited School Admins (if INTER_SCHOOL)
      if (event.visibility === EventVisibility.INTER_SCHOOL) {
        const invitations = await prisma.eventInvitation.findMany({
          where: { hostEventId: event.id, status: EventInvitationStatus.PENDING },
          include: { invitedSchool: { select: { id: true, adminId: true } } },
        });
        const deadlineStr = event.registrationDeadline
          ? ` Registration deadline: ${event.registrationDeadline.toISOString().slice(0, 10)}.`
          : '';
        for (const inv of invitations) {
          const adminId = inv.invitedSchool.adminId;
          if (!adminId || seenUserIds.has(adminId)) continue;
          seenUserIds.add(adminId);
          batch.push({
            schoolId: inv.invitedSchool.id,
            recipientId: adminId,
            type: 'EVENT_INVITATION_RECEIVED',
            title: `Event Invitation: ${event.name}`,
            message: `Event Invitation: ${school.name} has invited your school to participate in ${event.name} (${event.startDate.toISOString().slice(0, 10)}).${deadlineStr}`,
            entityType: 'SchoolEvent',
            entityId: event.id,
            actionUrl: '/school-admin/events/invitations',
          });
        }
      }

      // 4. Super Admins (platform-level publication record)
      const superAdmins = await prisma.user.findMany({
        where: { role: UserRole.SUPER_ADMIN, status: 'ACTIVE' },
        select: { id: true },
      });
      for (const sa of superAdmins) {
        if (seenUserIds.has(sa.id)) continue;
        seenUserIds.add(sa.id);
        batch.push({
          schoolId: school.id,
          recipientId: sa.id,
          type: 'EVENT_PUBLISHED',
          title: `School Event Published: ${event.name}`,
          message: `School Event Published: ${school.name} has published ${event.name} (${event.category}, ${event.visibility.replace(/_/g, ' ')}).`,
          entityType: 'SchoolEvent',
          entityId: event.id,
          actionUrl: '/super-admin/events',
        });
      }

      await notifications.createMany(batch);
      return;
    }

    if (nextStatus === EventStatus.CANCELLED) {
      const alreadySent = await prisma.notification.findFirst({
        where: { entityType: 'SchoolEvent', entityId: event.id, type: 'EVENT_CANCELLED' },
        select: { id: true },
      });
      if (alreadySent) return;

      const batch: CreateNotificationInput[] = [];
      const seenUserIds = new Set<string>();

      const registrations = await prisma.eventRegistration.findMany({
        where: { eventId: event.id, status: { in: ['PENDING', 'APPROVED', 'WAITLISTED'] } },
        include: { student: { select: { userId: true, schoolId: true } } },
      });
      for (const r of registrations) {
        if (!r.student?.userId || seenUserIds.has(r.student.userId)) continue;
        seenUserIds.add(r.student.userId);
        batch.push({
          schoolId: r.student.schoolId,
          recipientId: r.student.userId,
          type: 'EVENT_CANCELLED',
          title: `Event Cancelled: ${event.name}`,
          message: `"${event.name}" organised by ${school.name} has been cancelled.`,
          entityType: 'SchoolEvent',
          entityId: event.id,
          actionUrl: '/student/events',
        });
      }

      if (event.visibility === EventVisibility.INTER_SCHOOL) {
        const invitations = await prisma.eventInvitation.findMany({
          where: {
            hostEventId: event.id,
            status: { in: [EventInvitationStatus.PENDING, EventInvitationStatus.ACCEPTED] },
          },
          include: { invitedSchool: { select: { id: true, adminId: true } } },
        });
        for (const inv of invitations) {
          const adminId = inv.invitedSchool.adminId;
          if (!adminId || seenUserIds.has(adminId)) continue;
          seenUserIds.add(adminId);
          batch.push({
            schoolId: inv.invitedSchool.id,
            recipientId: adminId,
            type: 'EVENT_CANCELLED',
            title: `Invited Event Cancelled: ${event.name}`,
            message: `${school.name} has cancelled the inter-school event "${event.name}".`,
            entityType: 'SchoolEvent',
            entityId: event.id,
            actionUrl: '/school-admin/events/invitations',
          });
        }
      }

      const superAdmins = await prisma.user.findMany({
        where: { role: UserRole.SUPER_ADMIN, status: 'ACTIVE' },
        select: { id: true },
      });
      for (const sa of superAdmins) {
        if (seenUserIds.has(sa.id)) continue;
        seenUserIds.add(sa.id);
        batch.push({
          schoolId: school.id,
          recipientId: sa.id,
          type: 'EVENT_CANCELLED',
          title: `School Event Cancelled: ${event.name}`,
          message: `${school.name} cancelled event "${event.name}".`,
          entityType: 'SchoolEvent',
          entityId: event.id,
          actionUrl: '/super-admin/events',
        });
      }

      await notifications.createMany(batch);
      return;
    }

    if (nextStatus === EventStatus.COMPLETED) {
      const alreadySent = await prisma.notification.findFirst({
        where: { entityType: 'SchoolEvent', entityId: event.id, type: 'EVENT_COMPLETED' },
        select: { id: true },
      });
      if (alreadySent) return;

      const superAdmins = await prisma.user.findMany({
        where: { role: UserRole.SUPER_ADMIN, status: 'ACTIVE' },
        select: { id: true },
      });
      await notifications.createMany(
        superAdmins.map((sa) => ({
          schoolId: school.id,
          recipientId: sa.id,
          type: 'EVENT_COMPLETED',
          title: `School Event Completed: ${event.name}`,
          message: `${school.name} marked event "${event.name}" as completed.`,
          entityType: 'SchoolEvent',
          entityId: event.id,
          actionUrl: '/super-admin/events',
        })),
      );
    }
  } catch (err) {
    console.error('Failed to dispatch event lifecycle notifications:', err);
  }
}
