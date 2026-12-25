import { BadRequestException, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { buildCsvBuffer } from '../../../common/utils/spreadsheet.util';
import { PrismaService } from '../../database/prisma.service';

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function buildPdfBuffer(title: string, subtitle: string, lines: string[]): Buffer {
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
      const prefix = idx === 0 && pageLines === pages[0] ? '/F1 16 Tf ' : '/F1 9 Tf ';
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

export type ReportType =
  | 'students'
  | 'teachers'
  | 'clubs'
  | 'events'
  | 'competitions'
  | 'learning'
  | 'achievements'
  | 'engagement';

export interface ReportFilter {
  academicYear?: string;
  studentClass?: string;
  section?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface GeneratedReport {
  reportType: ReportType;
  title: string;
  filters: ReportFilter;
  totalRecords: number;
  completedRecords: number;
  pendingRecords: number;
  participationPercentage: number;
  generatedAt: string;
  columns: string[];
  rows: Record<string, string | number | boolean | null>[];
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async generate(
    schoolId: string,
    reportType: ReportType,
    filters: ReportFilter,
  ): Promise<GeneratedReport> {
    const generatedAt = new Date().toISOString();

    switch (reportType) {
      case 'students': {
        const rows = await this.prisma.studentProfile.findMany({
          where: {
            schoolId,
            ...(filters.academicYear ? { academicYear: filters.academicYear } : {}),
            ...(filters.studentClass ? { studentClass: filters.studentClass } : {}),
            ...(filters.section ? { section: filters.section } : {}),
          },
          include: { user: { select: { fullName: true, email: true } } },
          orderBy: { createdAt: 'desc' },
        });
        const completed = rows.filter((r) => r.status === 'APPROVED').length;
        const pending = rows.filter((r) => r.status === 'PENDING').length;
        return {
          reportType,
          title: 'Student Report',
          filters,
          totalRecords: rows.length,
          completedRecords: completed,
          pendingRecords: pending,
          participationPercentage: rows.length ? Math.round((completed / rows.length) * 100) : 0,
          generatedAt,
          columns: [
            'name',
            'email',
            'admissionNumber',
            'class',
            'section',
            'academicYear',
            'status',
          ],
          rows: rows.map((r) => ({
            name: r.user.fullName || '-',
            email: r.user.email,
            admissionNumber: r.admissionNumber || '-',
            class: r.studentClass || '-',
            section: r.section || '-',
            academicYear: r.academicYear || '-',
            status: r.status,
          })),
        };
      }

      case 'teachers': {
        const rows = await this.prisma.teacherProfile.findMany({
          where: { schoolId },
          include: { user: { select: { fullName: true, email: true } } },
          orderBy: { createdAt: 'desc' },
        });
        const completed = rows.filter((r) => r.status === 'APPROVED').length;
        const pending = rows.filter((r) => r.status === 'PENDING').length;
        return {
          reportType,
          title: 'Teacher Report',
          filters,
          totalRecords: rows.length,
          completedRecords: completed,
          pendingRecords: pending,
          participationPercentage: rows.length ? Math.round((completed / rows.length) * 100) : 0,
          generatedAt,
          columns: [
            'name',
            'email',
            'employeeId',
            'department',
            'subject',
            'designation',
            'status',
          ],
          rows: rows.map((r) => ({
            name: r.user.fullName || '-',
            email: r.user.email,
            employeeId: r.employeeId || '-',
            department: r.department || '-',
            subject: r.subject || '-',
            designation: r.designation || '-',
            status: r.status,
          })),
        };
      }

      case 'clubs': {
        const clubs = await this.prisma.schoolClub.findMany({
          where: { schoolId },
          include: {
            coordinator: { include: { user: { select: { fullName: true, email: true } } } },
            _count: {
              select: {
                memberships: { where: { status: 'APPROVED' } },
                activities: true,
              },
            },
          },
        });
        const active = clubs.filter((c) => c.status === 'ACTIVE').length;
        return {
          reportType,
          title: 'Club Report',
          filters,
          totalRecords: clubs.length,
          completedRecords: active,
          pendingRecords: clubs.length - active,
          participationPercentage: clubs.length ? Math.round((active / clubs.length) * 100) : 0,
          generatedAt,
          columns: ['name', 'category', 'coordinator', 'approvedMembers', 'activities', 'status'],
          rows: clubs.map((c) => ({
            name: c.name,
            category: c.category,
            coordinator: c.coordinator?.user.fullName || c.coordinator?.user.email || 'Unassigned',
            approvedMembers: c._count.memberships,
            activities: c._count.activities,
            status: c.status,
          })),
        };
      }

      case 'events': {
        const events = await this.prisma.schoolEvent.findMany({
          where: { schoolId },
          include: { _count: { select: { registrations: true } } },
          orderBy: { startDate: 'desc' },
        });
        const completed = events.filter((e) => e.status === 'COMPLETED').length;
        const pending = events.filter(
          (e) => e.status === 'DRAFT' || e.status === 'PUBLISHED',
        ).length;
        return {
          reportType,
          title: 'Event Report',
          filters,
          totalRecords: events.length,
          completedRecords: completed,
          pendingRecords: pending,
          participationPercentage: events.length
            ? Math.round((completed / events.length) * 100)
            : 0,
          generatedAt,
          columns: ['name', 'category', 'startDate', 'visibility', 'registrations', 'status'],
          rows: events.map((e) => ({
            name: e.name,
            category: e.category,
            startDate: e.startDate.toISOString().slice(0, 10),
            visibility: e.visibility,
            registrations: e._count.registrations,
            status: e.status,
          })),
        };
      }

      case 'competitions': {
        const items = await this.prisma.competitionParticipation.findMany({
          where: { schoolId },
          include: { competition: true, _count: { select: { teams: true } } },
        });
        const completed = items.filter(
          (i) => i.status === 'APPROVED' || i.status === 'SUBMITTED',
        ).length;
        const pending = items.filter(
          (i) => i.status === 'INTERESTED' || i.status === 'CONFIRMED',
        ).length;
        return {
          reportType,
          title: 'Competition Report',
          filters,
          totalRecords: items.length,
          completedRecords: completed,
          pendingRecords: pending,
          participationPercentage: items.length ? Math.round((completed / items.length) * 100) : 0,
          generatedAt,
          columns: ['competition', 'category', 'organiser', 'teams', 'status'],
          rows: items.map((i) => ({
            competition: i.competition.name,
            category: i.competition.category,
            organiser: i.competition.organiserName,
            teams: i._count.teams,
            status: i.status,
          })),
        };
      }

      case 'learning': {
        const items = await this.prisma.learningActivity.findMany({
          where: { schoolId },
          include: {
            teacher: { include: { user: { select: { fullName: true, email: true } } } },
            _count: {
              select: { submissions: { where: { status: { in: ['SUBMITTED', 'GRADED'] } } } },
            },
          },
        });
        const closed = items.filter((a) => a.status === 'CLOSED').length;
        return {
          reportType,
          title: 'Learning Activity Report',
          filters,
          totalRecords: items.length,
          completedRecords: closed,
          pendingRecords: items.length - closed,
          participationPercentage: items.length ? Math.round((closed / items.length) * 100) : 0,
          generatedAt,
          columns: ['title', 'type', 'subject', 'teacher', 'eligible', 'submissions', 'status'],
          rows: items.map((a) => ({
            title: a.title,
            type: a.activityType,
            subject: a.subject,
            teacher: a.teacher.user.fullName || a.teacher.user.email,
            eligible: a.totalEligible,
            submissions: a._count.submissions,
            status: a.status,
          })),
        };
      }

      case 'achievements': {
        const items = await this.prisma.achievement.findMany({
          where: { schoolId },
          include: { student: { include: { user: { select: { fullName: true, email: true } } } } },
          orderBy: { achievementDate: 'desc' },
        });
        const verified = items.filter((a) => a.status === 'VERIFIED').length;
        const pending = items.filter((a) => a.status === 'PENDING').length;
        return {
          reportType,
          title: 'Achievement Report',
          filters,
          totalRecords: items.length,
          completedRecords: verified,
          pendingRecords: pending,
          participationPercentage: items.length ? Math.round((verified / items.length) * 100) : 0,
          generatedAt,
          columns: ['title', 'student', 'category', 'date', 'verificationLevel', 'status'],
          rows: items.map((a) => ({
            title: a.title,
            student: a.student.user.fullName || a.student.user.email,
            category: a.category,
            date: a.achievementDate.toISOString().slice(0, 10),
            verificationLevel: a.verificationLevel,
            status: a.status,
          })),
        };
      }

      case 'engagement': {
        const [students, clubMembers, eventRegs, achievements, consents] = await Promise.all([
          this.prisma.studentProfile.count({ where: { schoolId, status: 'APPROVED' } }),
          this.prisma.clubMembership.count({ where: { schoolId, status: 'APPROVED' } }),
          this.prisma.eventRegistration.count({ where: { schoolId, status: 'APPROVED' } }),
          this.prisma.achievement.count({ where: { schoolId, status: 'VERIFIED' } }),
          this.prisma.parentConsent.count({ where: { schoolId, status: 'GRANTED' } }),
        ]);
        return {
          reportType,
          title: 'Engagement Report',
          filters,
          totalRecords: students + clubMembers + eventRegs + achievements + consents,
          completedRecords: clubMembers + eventRegs + achievements,
          pendingRecords: 0,
          participationPercentage: students
            ? Math.min(100, Math.round(((clubMembers + eventRegs) / students) * 100))
            : 0,
          generatedAt,
          columns: ['metric', 'count'],
          rows: [
            { metric: 'Approved Students', count: students },
            { metric: 'Approved Club Memberships', count: clubMembers },
            { metric: 'Approved Event Registrations', count: eventRegs },
            { metric: 'Verified Achievements', count: achievements },
            { metric: 'Granted Parent Consents', count: consents },
          ],
        };
      }

      default:
        throw new BadRequestException(`Unsupported report type "${String(reportType)}"`);
    }
  }

  async exportReport(
    schoolId: string,
    reportType: ReportType,
    format: 'csv' | 'xlsx' | 'pdf',
    filters: ReportFilter,
  ): Promise<{ filename: string; mimeType: string; buffer: Buffer }> {
    const report = await this.generate(schoolId, reportType, filters);
    const base = `skillskuul-${reportType}-report-${new Date().toISOString().slice(0, 10)}`;

    if (format === 'csv') {
      return {
        filename: `${base}.csv`,
        mimeType: 'text/csv; charset=utf-8',
        buffer: buildCsvBuffer(report.columns, report.rows),
      };
    }

    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet(report.title);
      sheet.addRow([report.title]);
      sheet.addRow([
        `Generated: ${report.generatedAt}`,
        `Total: ${report.totalRecords}`,
        `Completed: ${report.completedRecords}`,
        `Pending: ${report.pendingRecords}`,
        `Rate: ${report.participationPercentage}%`,
      ]);
      sheet.addRow([]);
      sheet.addRow(report.columns);
      for (const row of report.rows) {
        sheet.addRow(report.columns.map((c) => row[c] ?? ''));
      }
      const arrayBuf = await workbook.xlsx.writeBuffer();
      return {
        filename: `${base}.xlsx`,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: Buffer.from(arrayBuf),
      };
    }

    if (format === 'pdf') {
      const subtitle = `Generated: ${report.generatedAt} | Total: ${report.totalRecords} | Completed: ${report.completedRecords} | Pending: ${report.pendingRecords} | Rate: ${report.participationPercentage}%`;
      const lines =
        report.rows.length === 0
          ? ['No records found for the selected filters.']
          : [
              report.columns.join(' | '),
              ...report.rows.map((row) =>
                report.columns.map((c) => String(row[c] ?? '-')).join(' | '),
              ),
            ];
      return {
        filename: `${base}.pdf`,
        mimeType: 'application/pdf',
        buffer: buildPdfBuffer(report.title, subtitle, lines),
      };
    }

    throw new BadRequestException('Format must be csv, xlsx, or pdf');
  }
}
