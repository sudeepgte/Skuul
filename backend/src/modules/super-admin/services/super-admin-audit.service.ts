import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildCsvBuffer } from '../../../common/utils/spreadsheet.util';
import { PrismaService } from '../../database/prisma.service';
import type { SuperAdminContext } from '../super-admin.guard';

export interface AuditEntryInput {
  actor: SuperAdminContext;
  action: string;
  moduleKey: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  reason?: string | null;
  beforeData?: unknown;
  afterData?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

function sanitizeJson(val: unknown): Prisma.InputJsonValue | undefined {
  if (val === undefined || val === null) return undefined;
  const serialized = JSON.stringify(val, (key, v: unknown) => {
    const lk = key.toLowerCase();
    if (
      lk.includes('password') ||
      lk.includes('token') ||
      lk.includes('secret') ||
      lk.includes('hash')
    ) {
      return '[REDACTED]';
    }
    return v;
  });
  return JSON.parse(serialized) as Prisma.InputJsonValue;
}

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

@Injectable()
export class SuperAdminAuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(input: AuditEntryInput): Promise<void> {
    await this.prisma.platformAuditLog.create({
      data: {
        actorId: input.actor.userId,
        actorEmail: input.actor.email,
        actorRole: input.actor.roleCode,
        action: input.action.slice(0, 120),
        moduleKey: input.moduleKey.slice(0, 60),
        entityType: input.entityType.slice(0, 80),
        entityId: input.entityId?.slice(0, 120) ?? null,
        summary: input.summary.slice(0, 500),
        reason: input.reason?.trim() || null,
        beforeData: sanitizeJson(input.beforeData),
        afterData: sanitizeJson(input.afterData),
        ipAddress: input.ipAddress?.slice(0, 45) ?? null,
        userAgent: input.userAgent?.slice(0, 512) ?? null,
        requestId: input.requestId?.slice(0, 100) ?? null,
      },
    });
  }

  async logSecurityEvent(params: {
    userId?: string | null;
    email?: string | null;
    eventType: string;
    severity?: 'INFO' | 'WARNING' | 'CRITICAL';
    description: string;
    metadata?: unknown;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): Promise<void> {
    await this.prisma.securityEvent.create({
      data: {
        userId: params.userId ?? null,
        email: params.email ?? null,
        eventType: params.eventType.slice(0, 80),
        severity: params.severity ?? 'INFO',
        description: params.description,
        metadata: sanitizeJson(params.metadata),
        ipAddress: params.ipAddress?.slice(0, 45) ?? null,
        userAgent: params.userAgent?.slice(0, 512) ?? null,
      },
    });
  }

  buildCsv(columns: string[], rows: Record<string, string | number | boolean | null>[]): Buffer {
    return buildCsvBuffer(columns, rows);
  }

  buildPdfBuffer(title: string, subtitle: string, lines: string[]): Buffer {
    const linesPerPage = 44;
    const pages: string[][] = [];
    const allLines = [title, subtitle, '', ...lines];
    for (let i = 0; i < allLines.length; i += linesPerPage) {
      pages.push(allLines.slice(i, i + linesPerPage));
    }
    if (pages.length === 0) pages.push([title, subtitle]);

    const objects: string[] = [];
    const addObj = (body: string): number => {
      objects.push(body);
      return objects.length;
    };

    const catalogId = addObj('');
    const pagesId = addObj('');
    const fontId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    const pageIds: number[] = [];

    for (const pageLines of pages) {
      const contentLines = ['BT', '/F1 10 Tf', '40 800 Td', '15 TL'];
      pageLines.forEach((line, idx) => {
        const prefix = idx === 0 && pageLines === pages[0] ? '/F1 15 Tf ' : '/F1 9 Tf ';
        contentLines.push(`${prefix}(${escapePdfText(line.slice(0, 120))}) Tj T*`);
      });
      contentLines.push('ET');
      const stream = contentLines.join('\n');
      const contentId = addObj(
        `<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream`,
      );
      const pageId = addObj(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
      );
      pageIds.push(pageId);
    }

    objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] =
      `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [0];
    objects.forEach((obj, idx) => {
      offsets.push(Buffer.byteLength(pdf, 'utf8'));
      pdf += `${idx + 1} 0 obj\n${obj}\nendobj\n`;
    });
    const xrefOffset = Buffer.byteLength(pdf, 'utf8');
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    return Buffer.from(pdf, 'utf8');
  }
}
