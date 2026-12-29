import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  EventApprovalMode,
  EventApprovalStatus,
  EventInvitationStatus,
  EventRegistrationStatus,
  EventStatus,
  EventVenueType,
  EventVisibility,
  ParticipantType,
  Prisma,
  School,
  SchoolStatus,
  UserRole,
} from '@prisma/client';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { AuditService } from '../../audit/audit.service';
import { buildCsvBuffer } from '../../../common/utils/spreadsheet.util';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import {
  dispatchEventLifecycleNotifications,
  isStudentEligibleForEvent,
} from './event-notifications.util';

export const DEFAULT_EVENT_CATEGORIES = [
  'School Events',
  'Inter-School Events',
  'Cultural Events',
  'Academic Events',
  'Sports Events',
  'Workshops & Seminars',
  'Science & Technology',
  'Arts & Creativity',
  'Health & Wellness',
  'Career Guidance',
  'Community & Social Service',
  'Educational Trips & Excursions',
  'Other',
];

const EVENT_APPROVAL_POLICY_KEY = 'events.require_approval';

const PERMITTED_STATUS_TRANSITIONS: Record<EventStatus, EventStatus[]> = {
  [EventStatus.DRAFT]: [EventStatus.DRAFT, EventStatus.PENDING_APPROVAL, EventStatus.PUBLISHED],
  [EventStatus.REJECTED]: [EventStatus.DRAFT, EventStatus.PENDING_APPROVAL, EventStatus.PUBLISHED],
  [EventStatus.PENDING_APPROVAL]: [
    EventStatus.PENDING_APPROVAL,
    EventStatus.PUBLISHED,
    EventStatus.REJECTED,
    EventStatus.CANCELLED,
  ],
  [EventStatus.PUBLISHED]: [
    EventStatus.PUBLISHED,
    EventStatus.ONGOING,
    EventStatus.CANCELLED,
    EventStatus.COMPLETED,
  ],
  [EventStatus.ONGOING]: [EventStatus.ONGOING, EventStatus.COMPLETED, EventStatus.CANCELLED],
  [EventStatus.CANCELLED]: [EventStatus.CANCELLED],
  [EventStatus.COMPLETED]: [EventStatus.COMPLETED],
};

function slugifyCategory(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
}

export interface EventPayloadInput {
  name?: string;
  category?: string;
  description?: string | null;
  bannerFileId?: string | null;
  attachmentFileId?: string | null;
  startDate?: string;
  endDate?: string;
  startTime?: string | null;
  endTime?: string | null;
  venue?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  pinCode?: string | null;
  country?: string | null;
  venueType?: EventVenueType | 'PHYSICAL' | 'ONLINE' | 'HYBRID';
  meetingPlatform?: string | null;
  onlineLink?: string | null;
  joiningInstructions?: string | null;
  eligibleParticipants?: string | null;
  gradeEligibility?: string | null;
  registrationRequired?: boolean;
  registrationDeadline?: string | null;
  maxParticipants?: number | null;
  approvalMode?: EventApprovalMode | 'AUTOMATIC' | 'MANUAL';
  allowWaitlist?: boolean;
  instructions?: string | null;
  visibility?: EventVisibility;
  invitedSchoolIds?: string[];
  contactPerson?: string | null;
  contactDesignation?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  status?: EventStatus;
}

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async ensureDefaultCategories() {
    const existingCount = await this.prisma.eventCategory.count({
      where: { schoolId: null, isDefault: true },
    });
    if (existingCount >= DEFAULT_EVENT_CATEGORIES.length) return;

    const existing = await this.prisma.eventCategory.findMany({
      where: { schoolId: null },
      select: { name: true },
    });
    const existingLower = new Set(existing.map((c) => c.name.trim().toLowerCase()));
    const toCreate = DEFAULT_EVENT_CATEGORIES.filter(
      (name) => !existingLower.has(name.toLowerCase()),
    );
    if (toCreate.length > 0) {
      await this.prisma.eventCategory.createMany({
        data: toCreate.map((name) => ({
          name,
          slug: slugifyCategory(name),
          schoolId: null,
          isDefault: true,
          isActive: true,
        })),
      });
    }
  }

  async listCategories(schoolId: string) {
    await this.ensureDefaultCategories();
    const categories = await this.prisma.eventCategory.findMany({
      where: {
        isActive: true,
        OR: [{ schoolId: null }, { schoolId }],
      },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
    return { categories };
  }

  async createCategory(school: School, actor: AuthenticatedUser, rawName: string) {
    await this.ensureDefaultCategories();
    const name = rawName.trim();
    if (name.length < 2 || name.length > 80) {
      throw new BadRequestException('Category name must be between 2 and 80 characters');
    }
    const existing = await this.prisma.eventCategory.findFirst({
      where: {
        isActive: true,
        name: { equals: name, mode: 'insensitive' },
        OR: [{ schoolId: null }, { schoolId: school.id }],
      },
    });
    if (existing) {
      throw new ConflictException(`Category "${existing.name}" already exists`);
    }

    const category = await this.prisma.eventCategory.create({
      data: {
        name,
        slug: slugifyCategory(name),
        schoolId: school.id,
        createdById: actor.id,
        isDefault: false,
        isActive: true,
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'EVENT_CATEGORY_CREATED',
      entityType: 'EventCategory',
      entityId: category.id,
      summary: `Created custom event category "${category.name}"`,
    });

    return { category };
  }

  async isApprovalRequired(): Promise<boolean> {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: EVENT_APPROVAL_POLICY_KEY },
    });
    if (!setting) return false;
    const val = setting.value as { requireApproval?: boolean } | boolean | null;
    if (typeof val === 'boolean') return val;
    if (val && typeof val === 'object' && typeof val.requireApproval === 'boolean') {
      return val.requireApproval;
    }
    return false;
  }

  async getFormConfig(school: School) {
    const [requireApproval, catRes] = await Promise.all([
      this.isApprovalRequired(),
      this.listCategories(school.id),
    ]);
    return {
      requireApproval,
      school: {
        id: school.id,
        name: school.name,
        code: school.code,
        city: school.city,
        state: school.state,
        country: school.country,
      },
      categories: catRes.categories,
    };
  }

  private validateEventData(input: EventPayloadInput, requireComplete: boolean) {
    if (requireComplete) {
      if (!input.name?.trim()) throw new BadRequestException('Event Name is required');
      if (!input.category?.trim()) throw new BadRequestException('Event Category is required');
      if (!input.startDate) throw new BadRequestException('Start Date is required');
      if (!input.endDate) throw new BadRequestException('End Date is required');
    }

    if (input.startDate && input.endDate) {
      const start = new Date(input.startDate);
      const end = new Date(input.endDate);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        throw new BadRequestException('Invalid start or end date');
      }
      if (end < start) {
        throw new BadRequestException('End Date cannot be before Start Date');
      }
      if (
        input.startDate.slice(0, 10) === input.endDate.slice(0, 10) &&
        input.startTime &&
        input.endTime &&
        input.endTime <= input.startTime
      ) {
        throw new BadRequestException('For a single-day event, End Time must be after Start Time');
      }
    }

    if (input.registrationDeadline && input.startDate) {
      const deadline = new Date(input.registrationDeadline);
      const startBoundary = new Date(`${input.startDate.slice(0, 10)}T23:59:59.999Z`);
      if (Number.isNaN(deadline.getTime())) {
        throw new BadRequestException('Invalid registration deadline');
      }
      if (deadline > startBoundary) {
        throw new BadRequestException('Registration Deadline must not be after the event starts');
      }
    }

    const mode = input.venueType ?? 'PHYSICAL';
    if (requireComplete && (mode === 'ONLINE' || mode === 'HYBRID')) {
      if (!input.onlineLink?.trim()) {
        throw new BadRequestException('Meeting URL is required for online/hybrid events');
      }
    }
    if (input.onlineLink?.trim()) {
      try {
        const parsed = new URL(input.onlineLink.trim());
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          throw new Error('Invalid protocol');
        }
      } catch {
        throw new BadRequestException(
          'Please provide a valid Meeting URL (starting with http:// or https://)',
        );
      }
    }

    if (input.contactEmail?.trim()) {
      const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRe.test(input.contactEmail.trim())) {
        throw new BadRequestException('Invalid contact email address');
      }
    }
    if (input.contactPhone?.trim()) {
      const phoneRe = /^[+\d][\d\s\-()]{6,25}$/;
      if (!phoneRe.test(input.contactPhone.trim())) {
        throw new BadRequestException('Invalid contact mobile number');
      }
    }
  }

  private async syncInterSchoolInvitations(
    school: School,
    event: { id: string; name: string; visibility: EventVisibility; status: EventStatus },
    invitedSchoolIds?: string[],
    notifyImmediately = false,
  ) {
    if (event.visibility !== EventVisibility.INTER_SCHOOL || !invitedSchoolIds) return;
    const cleanIds = Array.from(new Set(invitedSchoolIds.filter((id) => id && id !== school.id)));
    if (cleanIds.length === 0) return;

    const targets = await this.prisma.school.findMany({
      where: { id: { in: cleanIds }, status: SchoolStatus.APPROVED },
      select: { id: true, name: true, adminId: true },
    });

    for (const target of targets) {
      const existing = await this.prisma.eventInvitation.findUnique({
        where: {
          hostEventId_invitedSchoolId: { hostEventId: event.id, invitedSchoolId: target.id },
        },
      });
      if (!existing) {
        await this.prisma.eventInvitation.create({
          data: {
            hostEventId: event.id,
            hostSchoolId: school.id,
            invitedSchoolId: target.id,
            status: EventInvitationStatus.PENDING,
          },
        });
        if (notifyImmediately && event.status === EventStatus.PUBLISHED) {
          await this.notifications.create({
            schoolId: target.id,
            recipientId: target.adminId,
            type: 'EVENT_INVITATION_RECEIVED',
            title: `Event Invitation: ${event.name}`,
            message: `Event Invitation: ${school.name} has invited your school to participate in ${event.name}.`,
            entityType: 'SchoolEvent',
            entityId: event.id,
            actionUrl: '/school-admin/events/invitations',
          });
        }
      }
    }
  }

  private async notifySuperAdminsPendingApproval(
    school: School,
    event: { id: string; name: string },
  ) {
    const superAdmins = await this.prisma.user.findMany({
      where: { role: UserRole.SUPER_ADMIN, status: 'ACTIVE' },
      select: { id: true },
    });
    if (superAdmins.length === 0) return;
    await this.prisma.notification.createMany({
      data: superAdmins.map((sa) => ({
        recipientId: sa.id,
        type: 'EVENT_APPROVAL_REQUESTED',
        title: `Event Approval Requested: ${event.name}`,
        message: `${school.name} submitted "${event.name}" for platform approval.`,
        entityType: 'SchoolEvent',
        entityId: event.id,
        actionUrl: '/super-admin/events',
      })),
    });
  }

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
        school: {
          select: { id: true, name: true, code: true, city: true, state: true, country: true },
        },
        invitations: {
          include: { invitedSchool: { select: { id: true, name: true, code: true, city: true } } },
        },
        registrations: {
          orderBy: { createdAt: 'desc' },
          include: {
            student: { include: { user: { select: { fullName: true, email: true } } } },
          },
        },
        coordinators: true,
        announcements: { orderBy: { createdAt: 'desc' } },
        auditLogs: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!event) throw new NotFoundException('Event not found in your school');
    return event;
  }

  private buildEventWriteData(input: EventPayloadInput, isDraftFallback = false) {
    const todayIso = new Date().toISOString().slice(0, 10);
    return {
      ...(input.name !== undefined || isDraftFallback
        ? { name: input.name?.trim() || 'Untitled Event' }
        : {}),
      ...(input.category !== undefined || isDraftFallback
        ? { category: input.category?.trim() || 'School Events' }
        : {}),
      ...(input.description !== undefined
        ? { description: input.description?.trim() || null }
        : {}),
      ...(input.bannerFileId !== undefined ? { bannerFileId: input.bannerFileId || null } : {}),
      ...(input.attachmentFileId !== undefined
        ? { attachmentFileId: input.attachmentFileId || null }
        : {}),
      ...(input.startDate !== undefined || isDraftFallback
        ? { startDate: new Date(input.startDate || todayIso) }
        : {}),
      ...(input.endDate !== undefined || isDraftFallback
        ? { endDate: new Date(input.endDate || input.startDate || todayIso) }
        : {}),
      ...(input.startTime !== undefined ? { startTime: input.startTime?.trim() || null } : {}),
      ...(input.endTime !== undefined ? { endTime: input.endTime?.trim() || null } : {}),
      ...(input.venue !== undefined ? { venue: input.venue?.trim() || null } : {}),
      ...(input.addressLine1 !== undefined
        ? { addressLine1: input.addressLine1?.trim() || null }
        : {}),
      ...(input.addressLine2 !== undefined
        ? { addressLine2: input.addressLine2?.trim() || null }
        : {}),
      ...(input.city !== undefined ? { city: input.city?.trim() || null } : {}),
      ...(input.state !== undefined ? { state: input.state?.trim() || null } : {}),
      ...(input.pinCode !== undefined ? { pinCode: input.pinCode?.trim() || null } : {}),
      ...(input.country !== undefined ? { country: input.country?.trim() || null } : {}),
      ...(input.venueType !== undefined ? { venueType: input.venueType } : {}),
      ...(input.meetingPlatform !== undefined
        ? { meetingPlatform: input.meetingPlatform?.trim() || null }
        : {}),
      ...(input.onlineLink !== undefined ? { onlineLink: input.onlineLink?.trim() || null } : {}),
      ...(input.joiningInstructions !== undefined
        ? { joiningInstructions: input.joiningInstructions?.trim() || null }
        : {}),
      ...(input.eligibleParticipants !== undefined
        ? { eligibleParticipants: input.eligibleParticipants?.trim() || null }
        : {}),
      ...(input.gradeEligibility !== undefined
        ? { gradeEligibility: input.gradeEligibility?.trim() || null }
        : {}),
      ...(input.registrationRequired !== undefined
        ? { registrationRequired: input.registrationRequired }
        : {}),
      ...(input.registrationDeadline !== undefined
        ? {
            registrationDeadline: input.registrationDeadline
              ? new Date(input.registrationDeadline)
              : null,
          }
        : {}),
      ...(input.maxParticipants !== undefined ? { maxParticipants: input.maxParticipants } : {}),
      ...(input.approvalMode !== undefined ? { approvalMode: input.approvalMode } : {}),
      ...(input.allowWaitlist !== undefined ? { allowWaitlist: input.allowWaitlist } : {}),
      ...(input.instructions !== undefined
        ? { instructions: input.instructions?.trim() || null }
        : {}),
      ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
      ...(input.contactPerson !== undefined
        ? { contactPerson: input.contactPerson?.trim() || null }
        : {}),
      ...(input.contactDesignation !== undefined
        ? { contactDesignation: input.contactDesignation?.trim() || null }
        : {}),
      ...(input.contactEmail !== undefined
        ? { contactEmail: input.contactEmail?.trim() || null }
        : {}),
      ...(input.contactPhone !== undefined
        ? { contactPhone: input.contactPhone?.trim() || null }
        : {}),
    };
  }

  async saveDraft(
    school: School,
    actor: AuthenticatedUser,
    eventId: string | undefined,
    input: EventPayloadInput,
  ) {
    this.validateEventData(input, false);

    if (eventId) {
      const existing = await this.prisma.schoolEvent.findFirst({
        where: { id: eventId, schoolId: school.id },
      });
      if (!existing) throw new NotFoundException('Draft event not found in your school');
      if (existing.status !== EventStatus.DRAFT && existing.status !== EventStatus.REJECTED) {
        throw new BadRequestException('Only draft or rejected events can be autosaved as draft');
      }

      const updated = await this.prisma.schoolEvent.update({
        where: { id: existing.id },
        data: {
          ...this.buildEventWriteData(input, false),
          lastAutosavedAt: new Date(),
        },
        include: {
          invitations: {
            include: { invitedSchool: { select: { id: true, name: true, code: true } } },
          },
        },
      });
      await this.syncInterSchoolInvitations(school, updated, input.invitedSchoolIds);
      return updated;
    }

    const created = await this.prisma.schoolEvent.create({
      data: {
        ...(this.buildEventWriteData(input, true) as Omit<
          Prisma.SchoolEventUncheckedCreateInput,
          'schoolId' | 'createdById'
        >),
        schoolId: school.id,
        createdById: actor.id,
        status: EventStatus.DRAFT,
        approvalStatus: EventApprovalStatus.NOT_REQUIRED,
        lastAutosavedAt: new Date(),
      },
      include: {
        invitations: {
          include: { invitedSchool: { select: { id: true, name: true, code: true } } },
        },
      },
    });
    await this.syncInterSchoolInvitations(school, created, input.invitedSchoolIds);
    return created;
  }

  async create(school: School, actor: AuthenticatedUser, input: EventPayloadInput) {
    const requestedStatus = input.status ?? EventStatus.DRAFT;
    const isPublishing =
      requestedStatus === EventStatus.PUBLISHED || requestedStatus === EventStatus.PENDING_APPROVAL;

    this.validateEventData(input, isPublishing);

    const finalStatus = requestedStatus;
    let approvalStatus: EventApprovalStatus = EventApprovalStatus.NOT_REQUIRED;
    if (requestedStatus === EventStatus.PUBLISHED) {
      const requireApproval = await this.isApprovalRequired();
      if (requireApproval) {
        throw new BadRequestException(
          'Platform policy requires Super Admin approval before publishing. Please submit for approval.',
        );
      }
    } else if (requestedStatus === EventStatus.PENDING_APPROVAL) {
      approvalStatus = EventApprovalStatus.PENDING;
    }

    const event = await this.prisma.schoolEvent.create({
      data: {
        ...(this.buildEventWriteData(input, true) as Omit<
          Prisma.SchoolEventUncheckedCreateInput,
          'schoolId' | 'createdById'
        >),
        schoolId: school.id,
        createdById: actor.id,
        status: finalStatus,
        approvalStatus,
        lastAutosavedAt: finalStatus === EventStatus.DRAFT ? new Date() : null,
      },
    });

    await this.syncInterSchoolInvitations(school, event, input.invitedSchoolIds, false);
    if (finalStatus === EventStatus.PENDING_APPROVAL) {
      await this.notifySuperAdminsPendingApproval(school, event);
    } else if (finalStatus === EventStatus.PUBLISHED) {
      await dispatchEventLifecycleNotifications(this.prisma, this.notifications, {
        event,
        school,
        previousStatus: null,
        nextStatus: EventStatus.PUBLISHED,
      });
    }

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

    await this.prisma.eventAuditLog.create({
      data: {
        eventId: event.id,
        actorId: actor.id,
        action: 'EVENT_CREATED',
        details: { status: event.status },
      },
    });

    return event;
  }

  async update(
    school: School,
    actor: AuthenticatedUser,
    eventId: string,
    input: EventPayloadInput,
  ) {
    const existing = await this.prisma.schoolEvent.findFirst({
      where: { id: eventId, schoolId: school.id },
    });
    if (!existing) throw new NotFoundException('Event not found in your school');

    const nextStatus = input.status ?? existing.status;
    if (input.status !== undefined) {
      const allowed = PERMITTED_STATUS_TRANSITIONS[existing.status] ?? [];
      if (!allowed.includes(nextStatus)) {
        throw new BadRequestException(
          `Invalid event status transition from ${existing.status} to ${nextStatus}`,
        );
      }
      if (
        nextStatus === EventStatus.PUBLISHED &&
        existing.status !== EventStatus.PUBLISHED &&
        existing.approvalStatus !== EventApprovalStatus.APPROVED
      ) {
        const requireApproval = await this.isApprovalRequired();
        if (requireApproval) {
          throw new BadRequestException(
            'Platform policy requires Super Admin approval before publishing. Please submit for approval.',
          );
        }
      }
    }

    const mergedForValidation: EventPayloadInput = {
      name: input.name ?? existing.name,
      category: input.category ?? existing.category,
      description: input.description !== undefined ? input.description : existing.description,
      startDate: input.startDate ?? existing.startDate.toISOString().slice(0, 10),
      endDate: input.endDate ?? existing.endDate.toISOString().slice(0, 10),
      startTime: input.startTime !== undefined ? input.startTime : existing.startTime,
      endTime: input.endTime !== undefined ? input.endTime : existing.endTime,
      registrationDeadline:
        input.registrationDeadline !== undefined
          ? input.registrationDeadline
          : (existing.registrationDeadline?.toISOString() ?? null),
      venueType: input.venueType ?? existing.venueType,
      venue: input.venue !== undefined ? input.venue : existing.venue,
      addressLine1: input.addressLine1 !== undefined ? input.addressLine1 : existing.addressLine1,
      onlineLink: input.onlineLink !== undefined ? input.onlineLink : existing.onlineLink,
      contactEmail: input.contactEmail !== undefined ? input.contactEmail : existing.contactEmail,
      contactPhone: input.contactPhone !== undefined ? input.contactPhone : existing.contactPhone,
    };

    const isPublishing =
      nextStatus === EventStatus.PUBLISHED || nextStatus === EventStatus.PENDING_APPROVAL;
    this.validateEventData(mergedForValidation, isPublishing);

    const approvalStatusUpdate: Partial<{ approvalStatus: EventApprovalStatus }> =
      nextStatus === EventStatus.PENDING_APPROVAL
        ? { approvalStatus: EventApprovalStatus.PENDING }
        : {};

    const updated = await this.prisma.schoolEvent.update({
      where: { id: eventId },
      data: {
        ...this.buildEventWriteData(input, false),
        ...(input.status !== undefined ? { status: nextStatus } : {}),
        ...approvalStatusUpdate,
        ...(nextStatus === EventStatus.DRAFT ? { lastAutosavedAt: new Date() } : {}),
      },
    });

    await this.syncInterSchoolInvitations(
      school,
      updated,
      input.invitedSchoolIds,
      existing.status === EventStatus.PUBLISHED,
    );
    if (
      nextStatus === EventStatus.PENDING_APPROVAL &&
      existing.status !== EventStatus.PENDING_APPROVAL
    ) {
      await this.notifySuperAdminsPendingApproval(school, updated);
    } else if (existing.status !== updated.status) {
      await dispatchEventLifecycleNotifications(this.prisma, this.notifications, {
        event: updated,
        school,
        previousStatus: existing.status,
        nextStatus: updated.status,
      });
    }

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
        message: `Event Invitation: ${school.name} has invited your school to participate in ${event.name}.`,
        entityType: 'SchoolEvent',
        entityId: event.id,
        actionUrl: '/school-admin/events/invitations',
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
            description: true,
            bannerFileId: true,
            attachmentFileId: true,
            startDate: true,
            endDate: true,
            startTime: true,
            endTime: true,
            venue: true,
            venueType: true,
            addressLine1: true,
            addressLine2: true,
            city: true,
            state: true,
            pinCode: true,
            country: true,
            meetingPlatform: true,
            onlineLink: true,
            joiningInstructions: true,
            registrationRequired: true,
            registrationDeadline: true,
            approvalMode: true,
            allowWaitlist: true,
            maxParticipants: true,
            eligibleParticipants: true,
            gradeEligibility: true,
            instructions: true,
            contactPerson: true,
            contactDesignation: true,
            contactEmail: true,
            contactPhone: true,
            visibility: true,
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
        hostEvent: {
          select: {
            id: true,
            name: true,
            status: true,
            eligibleParticipants: true,
            gradeEligibility: true,
          },
        },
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

    if (
      status === EventInvitationStatus.ACCEPTED &&
      invitation.hostEvent.status === EventStatus.PUBLISHED
    ) {
      const [students, teachers] = await Promise.all([
        this.prisma.studentProfile.findMany({
          where: { schoolId: school.id, status: 'APPROVED', isActiveInSchool: true },
          select: { userId: true, studentClass: true },
        }),
        this.prisma.teacherProfile.findMany({
          where: { schoolId: school.id, status: 'APPROVED', isActiveInSchool: true },
          select: { userId: true },
        }),
      ]);

      const eligibleStudents = students.filter((s) =>
        isStudentEligibleForEvent(
          s.studentClass,
          invitation.hostEvent.eligibleParticipants,
          invitation.hostEvent.gradeEligibility,
        ),
      );

      await this.notifications.createMany([
        ...eligibleStudents.map((s) => ({
          schoolId: school.id,
          recipientId: s.userId,
          type: 'EVENT_INVITATION_ACCEPTED',
          title: `New Inter-School Event: ${invitation.hostEvent.name}`,
          message: `${school.name} accepted an invitation to "${invitation.hostEvent.name}". You can now view details and register in Events.`,
          entityType: 'SchoolEvent',
          entityId: invitation.hostEvent.id,
          actionUrl: '/student/events',
        })),
        ...teachers.map((t) => ({
          schoolId: school.id,
          recipientId: t.userId,
          type: 'EVENT_INVITATION_ACCEPTED',
          title: `Inter-School Event: ${invitation.hostEvent.name}`,
          message: `${school.name} accepted an invitation to "${invitation.hostEvent.name}". Review participation details for your students.`,
          entityType: 'SchoolEvent',
          entityId: invitation.hostEvent.id,
          actionUrl: '/teacher/events',
        })),
      ]);
    }

    await this.notifications.create({
      schoolId: invitation.hostSchool.id,
      recipientId: invitation.hostSchool.adminId,
      type: `EVENT_INVITATION_${status}`,
      title: `Invitation ${status}: ${invitation.hostEvent.name}`,
      message: `${school.name} ${status.toLowerCase()} your invitation to "${invitation.hostEvent.name}".`,
      entityType: 'EventInvitation',
      entityId: invitationId,
      actionUrl: '/school-admin/events',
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

  async getOverview(schoolId: string) {
    const now = new Date();
    const [
      events,
      totalRegistrations,
      pendingRegistrations,
      acceptedInvitations,
      recentInvitations,
    ] = await Promise.all([
      this.prisma.schoolEvent.findMany({
        where: { schoolId },
        select: {
          id: true,
          name: true,
          category: true,
          status: true,
          startDate: true,
          endDate: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.eventRegistration.count({ where: { event: { schoolId } } }),
      this.prisma.eventRegistration.count({
        where: { event: { schoolId }, status: EventRegistrationStatus.PENDING },
      }),
      this.prisma.eventInvitation.count({
        where: { hostSchoolId: schoolId, status: EventInvitationStatus.ACCEPTED },
      }),
      this.prisma.eventInvitation.findMany({
        where: { hostSchoolId: schoolId },
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: {
          hostEvent: { select: { id: true, name: true } },
          invitedSchool: { select: { id: true, name: true, code: true } },
        },
      }),
    ]);

    const categoryMap = new Map<string, number>();
    let published = 0;
    let upcoming = 0;
    let ongoing = 0;
    let completed = 0;
    let draft = 0;
    let pendingApprovals = 0;

    for (const ev of events) {
      categoryMap.set(ev.category, (categoryMap.get(ev.category) ?? 0) + 1);
      if (ev.status === EventStatus.PUBLISHED) {
        published++;
        if (ev.startDate > now) upcoming++;
      } else if (ev.status === EventStatus.ONGOING) {
        ongoing++;
      } else if (ev.status === EventStatus.COMPLETED) {
        completed++;
      } else if (ev.status === EventStatus.DRAFT) {
        draft++;
      } else if (ev.status === EventStatus.PENDING_APPROVAL) {
        pendingApprovals++;
      }
    }

    return {
      totalEvents: events.length,
      publishedEvents: published,
      upcomingEvents: upcoming,
      ongoingEvents: ongoing,
      completedEvents: completed,
      draftEvents: draft,
      pendingApprovals,
      totalRegistrations,
      pendingRegistrations,
      participatingSchools: acceptedInvitations,
      categoryDistribution: Array.from(categoryMap.entries()).map(([category, count]) => ({
        category,
        count,
      })),
      recentEvents: events.slice(0, 5),
      recentInvitations,
    };
  }

  async deleteDraft(school: School, user: AuthenticatedUser, eventId: string) {
    const event = await this.prisma.schoolEvent.findFirst({
      where: { id: eventId, schoolId: school.id },
    });
    if (!event) throw new NotFoundException('Event not found');
    await this.prisma.schoolEvent.delete({ where: { id: event.id } });
    await this.audit.log({
      schoolId: school.id,
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'DELETE_EVENT_DRAFT',
      entityType: 'SchoolEvent',
      entityId: event.id,
      summary: `Deleted draft event "${event.name}"`,
    });
    return { deleted: true };
  }

  async duplicate(school: School, user: AuthenticatedUser, eventId: string) {
    const event = await this.prisma.schoolEvent.findFirst({
      where: { id: eventId, schoolId: school.id },
    });
    if (!event) throw new NotFoundException('Event not found');
    const copy = await this.prisma.schoolEvent.create({
      data: {
        schoolId: school.id,
        createdById: user.id,
        name: `${event.name} (Copy)`,
        category: event.category,
        description: event.description,
        bannerFileId: event.bannerFileId,
        startDate: event.startDate,
        endDate: event.endDate,
        startTime: event.startTime,
        endTime: event.endTime,
        venue: event.venue,
        venueType: event.venueType,
        onlineLink: event.onlineLink,
        eligibleParticipants: event.eligibleParticipants,
        gradeEligibility: event.gradeEligibility,
        registrationRequired: event.registrationRequired,
        registrationDeadline: event.registrationDeadline,
        maxParticipants: event.maxParticipants,
        approvalMode: event.approvalMode,
        allowWaitlist: event.allowWaitlist,
        instructions: event.instructions,
        visibility: event.visibility,
        contactPerson: event.contactPerson,
        status: EventStatus.DRAFT,
      },
    });
    return copy;
  }

  async transitionStatus(
    school: School,
    user: AuthenticatedUser,
    eventId: string,
    nextStatus: EventStatus,
  ) {
    const updated = await this.update(school, user, eventId, { status: nextStatus });
    await this.prisma.eventAuditLog.create({
      data: {
        eventId: updated.id,
        actorId: user.id,
        action: `STATUS_${nextStatus}`,
        details: { to: nextStatus },
      },
    });
    return updated;
  }

  async reviewRegistration(
    school: School,
    user: AuthenticatedUser,
    regId: string,
    action: 'APPROVE' | 'REJECT' | 'WAITLIST' | 'CANCEL',
    rejectionReason?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const reg = await tx.eventRegistration.findFirst({
        where: { id: regId, event: { schoolId: school.id } },
        include: { event: true },
      });
      if (!reg) throw new NotFoundException('Registration not found');

      if (action === 'APPROVE' && reg.event.maxParticipants) {
        const approvedCount = await tx.eventRegistration.count({
          where: { eventId: reg.eventId, status: EventRegistrationStatus.APPROVED },
        });
        if (approvedCount >= reg.event.maxParticipants) {
          throw new BadRequestException('Event has reached maximum participant capacity');
        }
      }

      const statusMap: Record<typeof action, EventRegistrationStatus> = {
        APPROVE: EventRegistrationStatus.APPROVED,
        REJECT: EventRegistrationStatus.REJECTED,
        WAITLIST: EventRegistrationStatus.WAITLISTED,
        CANCEL: EventRegistrationStatus.CANCELLED,
      };

      const updated = await tx.eventRegistration.update({
        where: { id: reg.id },
        data: {
          status: statusMap[action],
          rejectionReason: action === 'REJECT' ? (rejectionReason ?? null) : null,
        },
      });

      await tx.eventAuditLog.create({
        data: {
          eventId: reg.eventId,
          actorId: user.id,
          action: `REGISTRATION_${action}`,
          details: { registrationId: reg.id, rejectionReason: rejectionReason ?? null },
        },
      });

      return updated;
    });
  }

  async bulkAttendance(
    school: School,
    user: AuthenticatedUser,
    eventId: string,
    records: { registrationId: string; attendanceStatus: AttendanceStatus }[],
  ) {
    const event = await this.prisma.schoolEvent.findFirst({
      where: { id: eventId, schoolId: school.id },
    });
    if (!event) throw new NotFoundException('Event not found');

    const now = new Date();
    await this.prisma.$transaction(
      records.map((rec) =>
        this.prisma.eventRegistration.updateMany({
          where: { id: rec.registrationId, eventId: event.id },
          data: {
            attendanceStatus: rec.attendanceStatus,
            attendanceMarkedById: user.id,
            attendanceMarkedAt: now,
          },
        }),
      ),
    );

    await this.prisma.eventAuditLog.create({
      data: {
        eventId: event.id,
        actorId: user.id,
        action: 'ATTENDANCE_BULK_UPDATE',
        details: { count: records.length },
      },
    });

    return { updated: records.length };
  }

  async listAnnouncements(schoolId: string, eventId: string) {
    const event = await this.prisma.schoolEvent.findFirst({ where: { id: eventId, schoolId } });
    if (!event) throw new NotFoundException('Event not found');
    return this.prisma.eventAnnouncement.findMany({
      where: { eventId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createAnnouncement(
    school: School,
    user: AuthenticatedUser,
    eventId: string,
    title: string,
    body: string,
  ) {
    const event = await this.prisma.schoolEvent.findFirst({
      where: { id: eventId, schoolId: school.id },
    });
    if (!event) throw new NotFoundException('Event not found');
    const announcement = await this.prisma.eventAnnouncement.create({
      data: { eventId: event.id, createdById: user.id, title: title.trim(), body: body.trim() },
    });
    await this.prisma.eventAuditLog.create({
      data: {
        eventId: event.id,
        actorId: user.id,
        action: 'ANNOUNCEMENT_PUBLISHED',
        details: { title },
      },
    });
    return announcement;
  }

  async exportAttendanceCsv(schoolId: string, eventId: string) {
    const event = await this.prisma.schoolEvent.findFirst({
      where: { id: eventId, schoolId },
      include: {
        registrations: {
          where: { status: EventRegistrationStatus.APPROVED },
          orderBy: { participantName: 'asc' },
          include: { school: { select: { name: true } } },
        },
      },
    });
    if (!event) throw new NotFoundException('Event not found');
    const buffer = buildCsvBuffer(
      ['participantName', 'school', 'attendanceStatus', 'markedAt'],
      event.registrations.map((r) => ({
        participantName: r.participantName,
        school: r.school.name,
        attendanceStatus: r.attendanceStatus,
        markedAt: r.attendanceMarkedAt?.toISOString() ?? '',
      })),
    );
    return { filename: `event-attendance-${event.id.slice(0, 8)}.csv`, buffer };
  }
}
