import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConsentStatus, ConsentType, Prisma, PrismaClient } from '@prisma/client';

export function slugifyName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 110);
}

export function sanitizeHttpUrl(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new BadRequestException('Only http:// and https:// URLs are allowed');
    }
    return parsed.toString();
  } catch {
    throw new BadRequestException(`Invalid URL format: ${trimmed}`);
  }
}

export interface ParentalConsentSummary {
  canPublishPublicPortfolio: boolean;
  canSharePublicMedia: boolean;
  reason: string | null;
  consents: { consentType: ConsentType; status: ConsentStatus }[];
}

/**
 * Evaluates whether a student is permitted to publish a PUBLIC portfolio or public media.
 * Respects ParentConsent records as well as general guardian consent accepted at onboarding.
 */
export async function checkParentalPublicConsent(
  prisma: PrismaClient,
  studentId: string,
  consentAccepted: boolean,
): Promise<ParentalConsentSummary> {
  const consents = await prisma.parentConsent.findMany({
    where: { studentId },
    select: { consentType: true, status: true },
  });

  const deniedOrWithdrawn = consents.find(
    (c) =>
      (c.consentType === ConsentType.PROFILE_VISIBILITY ||
        c.consentType === ConsentType.DATA_PROCESSING ||
        c.consentType === ConsentType.ACCOUNT_REGISTRATION) &&
      (c.status === ConsentStatus.DENIED || c.status === ConsentStatus.WITHDRAWN),
  );

  const profileConsent = consents.find((c) => c.consentType === ConsentType.PROFILE_VISIBILITY);
  const mediaConsent = consents.find((c) => c.consentType === ConsentType.MEDIA_SHARING);

  if (deniedOrWithdrawn) {
    return {
      canPublishPublicPortfolio: false,
      canSharePublicMedia: false,
      reason: `Guardian consent for ${deniedOrWithdrawn.consentType.toLowerCase().replace(/_/g, ' ')} is ${deniedOrWithdrawn.status.toLowerCase()}. Public sharing is disabled.`,
      consents,
    };
  }

  if (!consentAccepted) {
    return {
      canPublishPublicPortfolio: false,
      canSharePublicMedia: false,
      reason:
        'Guardian registration consent has not been accepted yet. Portfolio visibility is restricted.',
      consents,
    };
  }

  if (profileConsent && profileConsent.status !== ConsentStatus.GRANTED) {
    return {
      canPublishPublicPortfolio: false,
      canSharePublicMedia: mediaConsent ? mediaConsent.status === ConsentStatus.GRANTED : false,
      reason: 'Explicit guardian consent for public profile visibility is still pending.',
      consents,
    };
  }

  const canSharePublicMedia =
    mediaConsent !== undefined ? mediaConsent.status === ConsentStatus.GRANTED : consentAccepted;

  return {
    canPublishPublicPortfolio: true,
    canSharePublicMedia,
    reason: null,
    consents,
  };
}

export async function assertPublicPortfolioAllowed(
  prisma: PrismaClient,
  studentId: string,
  consentAccepted: boolean,
): Promise<ParentalConsentSummary> {
  const summary = await checkParentalPublicConsent(prisma, studentId, consentAccepted);
  if (!summary.canPublishPublicPortfolio) {
    throw new ForbiddenException(
      summary.reason ?? 'Guardian consent is required before publishing a public Skillfolio',
    );
  }
  return summary;
}

export async function logPortfolioAudit(
  prisma: PrismaClient | Prisma.TransactionClient,
  input: {
    schoolId?: string | null;
    studentId?: string | null;
    actorId: string;
    actorEmail: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    remarks?: string | null;
    beforeData?: Prisma.InputJsonValue;
    afterData?: Prisma.InputJsonValue;
  },
): Promise<void> {
  await prisma.portfolioAuditLog.create({
    data: {
      schoolId: input.schoolId ?? null,
      studentId: input.studentId ?? null,
      actorId: input.actorId,
      actorEmail: input.actorEmail,
      actorRole: input.actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      summary: input.summary.slice(0, 500),
      remarks: input.remarks ?? null,
      beforeData: input.beforeData,
      afterData: input.afterData,
    },
  });
}
