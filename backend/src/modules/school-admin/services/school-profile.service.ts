import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { FileCategory, Prisma, School } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/types/auth.types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../database/prisma.service';
import { StorageService } from '../../storage/storage.service';

export interface UpdateSchoolProfileInput {
  establishedYear?: number | null;
  website?: string | null;
  description?: string | null;
  contactEmail?: string | null;
  contactNumber?: string | null;
  alternatePhone?: string | null;
  contactPerson?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  pinCode?: string | null;
  country?: string | null;
  principalName?: string | null;
  principalEmail?: string | null;
  principalPhone?: string | null;
  logoFileId?: string | null;
}

@Injectable()
export class SchoolProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
  ) {}

  async getProfile(schoolId: string) {
    const [school, files, changeRequests, history] = await Promise.all([
      this.prisma.school.findUnique({
        where: { id: schoolId },
        include: {
          admin: { select: { id: true, email: true, fullName: true } },
        },
      }),
      this.prisma.storedFile.findMany({
        where: {
          schoolId,
          category: { in: [FileCategory.SCHOOL_LOGO, FileCategory.SCHOOL_DOCUMENT] },
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          category: true,
          originalName: true,
          mimeType: true,
          sizeBytes: true,
          createdAt: true,
        },
      }),
      this.prisma.schoolProfileChangeRequest.findMany({
        where: { schoolId },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.schoolAuditLog.findMany({
        where: { schoolId, entityType: 'School' },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    if (!school) {
      throw new NotFoundException('School not found');
    }

    return { school, files, changeRequests, history };
  }

  async updateProfile(school: School, actor: AuthenticatedUser, input: UpdateSchoolProfileInput) {
    const data: Prisma.SchoolUpdateInput = {};
    if (input.establishedYear !== undefined) data.establishedYear = input.establishedYear;
    if (input.website !== undefined) data.website = input.website?.trim() || null;
    if (input.description !== undefined) data.description = input.description?.trim() || null;
    if (input.contactEmail !== undefined)
      data.contactEmail = input.contactEmail?.trim().toLowerCase() || null;
    if (input.contactNumber !== undefined) data.contactNumber = input.contactNumber?.trim() || null;
    if (input.alternatePhone !== undefined)
      data.alternatePhone = input.alternatePhone?.trim() || null;
    if (input.contactPerson !== undefined) data.contactPerson = input.contactPerson?.trim() || null;
    if (input.addressLine1 !== undefined) data.addressLine1 = input.addressLine1?.trim() || null;
    if (input.addressLine2 !== undefined) data.addressLine2 = input.addressLine2?.trim() || null;
    if (input.city !== undefined) data.city = input.city?.trim() || null;
    if (input.state !== undefined) data.state = input.state?.trim() || null;
    if (input.pinCode !== undefined) data.pinCode = input.pinCode?.trim() || null;
    if (input.country !== undefined) data.country = input.country?.trim() || null;
    if (input.principalName !== undefined) data.principalName = input.principalName?.trim() || null;
    if (input.principalEmail !== undefined)
      data.principalEmail = input.principalEmail?.trim().toLowerCase() || null;
    if (input.principalPhone !== undefined)
      data.principalPhone = input.principalPhone?.trim() || null;
    if (input.logoFileId !== undefined) data.logoFileId = input.logoFileId || null;

    // Never allow editing school approval status, name, registrationNumber, board, or schoolType directly.
    const updated = await this.prisma.school.update({
      where: { id: school.id },
      data,
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'SCHOOL_PROFILE_UPDATED',
      entityType: 'School',
      entityId: school.id,
      summary: `Updated school profile fields (${Object.keys(data).join(', ')})`,
      metadata: { updatedFields: Object.keys(data) },
    });

    return updated;
  }

  async createChangeRequest(
    school: School,
    actor: AuthenticatedUser,
    requestedChanges: Record<string, string>,
    reason?: string,
  ) {
    const allowedKeys = new Set(['name', 'registrationNumber', 'board', 'schoolType']);
    const filtered: Record<string, string> = {};
    for (const [k, v] of Object.entries(requestedChanges)) {
      if (allowedKeys.has(k) && typeof v === 'string' && v.trim()) {
        filtered[k] = v.trim();
      }
    }
    if (Object.keys(filtered).length === 0) {
      throw new BadRequestException(
        'Provide at least one sensitive field (name, registrationNumber, board, schoolType)',
      );
    }

    const request = await this.prisma.schoolProfileChangeRequest.create({
      data: {
        schoolId: school.id,
        requestedById: actor.id,
        requestedChanges: filtered,
        reason: reason?.trim() || null,
      },
    });

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'SCHOOL_PROFILE_CHANGE_REQUESTED',
      entityType: 'School',
      entityId: school.id,
      summary: `Submitted sensitive change request (${Object.keys(filtered).join(', ')})`,
      metadata: { requestedChanges: filtered, reason: reason ?? null },
    });

    return request;
  }

  async uploadDocument(
    school: School,
    actor: AuthenticatedUser,
    file: Express.Multer.File,
    isLogo: boolean,
  ) {
    const saved = await this.storage.savePrivateFile({
      file,
      schoolId: school.id,
      uploadedById: actor.id,
      category: isLogo ? FileCategory.SCHOOL_LOGO : FileCategory.SCHOOL_DOCUMENT,
      allowedExtensions: isLogo
        ? new Set(['.jpg', '.jpeg', '.png'])
        : new Set(['.pdf', '.jpg', '.jpeg', '.png']),
    });

    if (isLogo) {
      await this.prisma.school.update({
        where: { id: school.id },
        data: { logoFileId: saved.id },
      });
    }

    await this.audit.log({
      schoolId: school.id,
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: isLogo ? 'SCHOOL_LOGO_UPLOADED' : 'SCHOOL_DOCUMENT_UPLOADED',
      entityType: 'School',
      entityId: school.id,
      summary: `Uploaded ${isLogo ? 'logo' : 'document'}: ${saved.originalName}`,
    });

    return saved;
  }
}
