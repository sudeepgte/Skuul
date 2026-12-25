import { BadRequestException, Injectable } from '@nestjs/common';
import { LearningActivityType, LearningSubmissionStatus } from '@prisma/client';
import ExcelJS from 'exceljs';
import { buildCsvBuffer } from '../../../common/utils/spreadsheet.util';
import { PrismaService } from '../../database/prisma.service';
import { TeacherContext } from '../teacher-context.decorators';
import { TeacherProgressService } from './teacher-progress.service';
import { TeacherScopeService } from './teacher-scope.service';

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

export type TeacherReportType =
  | 'class-summary'
  | 'student-progress'
  | 'assignment-completion'
  | 'pending-submissions'
  | 'quiz-performance'
  | 'club-participation'
  | 'achievement-verification'
  | 'competition-recommendations';

export interface TeacherReportFilter {
  className?: string;
  section?: string;
  subject?: string;
  academicYear?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface TeacherGeneratedReport {
  reportType: TeacherReportType;
  title: string;
  generatedAt: string;
  totalRecords: number;
  columns: string[];
  rows: Record<string, string | number | null>[];
}

@Injectable()
export class TeacherReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeacherScopeService,
    private readonly progress: TeacherProgressService,
  ) {}

  async generate(
    teacher: TeacherContext,
    reportType: TeacherReportType,
    filters: TeacherReportFilter,
  ): Promise<TeacherGeneratedReport> {
    const generatedAt = new Date().toISOString();

    switch (reportType) {
      case 'class-summary': {
        const assignments = await this.scope.getActiveAssignments(teacher);
        const filtered = assignments.filter(
          (a) =>
            (!filters.className || a.className.toLowerCase() === filters.className.toLowerCase()) &&
            (!filters.section ||
              (a.section ?? '').toLowerCase() === filters.section.toLowerCase()) &&
            (!filters.subject || a.subject.toLowerCase().includes(filters.subject.toLowerCase())),
        );
        const rows = await Promise.all(
          filtered.map(async (a) => ({
            class: a.className,
            section: a.section ?? '-',
            subject: a.subject,
            academicYear: a.academicYear?.name ?? '-',
            role: a.roleLabel,
            studentCount: await this.scope.countEligibleStudents(
              teacher.schoolId,
              a.className,
              a.section,
            ),
          })),
        );
        return {
          reportType,
          title: 'Class Summary Report',
          generatedAt,
          totalRecords: rows.length,
          columns: ['class', 'section', 'subject', 'academicYear', 'role', 'studentCount'],
          rows,
        };
      }

      case 'student-progress': {
        const data = await this.progress.getOverview(teacher, {
          studentClass: filters.className,
          section: filters.section,
          subject: filters.subject,
          academicYear: filters.academicYear,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
        });
        const rows = data.students.map((s) => ({
          student: s.fullName,
          class: s.studentClass ?? '-',
          section: s.section ?? '-',
          assignmentsCompleted: s.assignmentsCompleted,
          assignmentsTotal: s.assignmentsTotal,
          completionRatePct: s.assignmentCompletionRate ?? 0,
          quizAttempts: s.quizAttemptsCount,
          avgQuizPct: s.averageQuizPercentage ?? 0,
          projects: s.projectsCount,
        }));
        return {
          reportType,
          title: 'Student Learning Progress Report',
          generatedAt,
          totalRecords: rows.length,
          columns: [
            'student',
            'class',
            'section',
            'assignmentsCompleted',
            'assignmentsTotal',
            'completionRatePct',
            'quizAttempts',
            'avgQuizPct',
            'projects',
          ],
          rows,
        };
      }

      case 'assignment-completion': {
        const activities = await this.prisma.learningActivity.findMany({
          where: {
            schoolId: teacher.schoolId,
            teacherId: teacher.id,
            activityType: LearningActivityType.ASSIGNMENT,
            ...(filters.className
              ? { targetClass: { equals: filters.className, mode: 'insensitive' } }
              : {}),
            ...(filters.subject
              ? { subject: { contains: filters.subject, mode: 'insensitive' } }
              : {}),
          },
          include: { submissions: { select: { status: true, score: true } } },
          orderBy: { deadline: 'desc' },
        });
        const rows = activities.map((a) => {
          const submitted = a.submissions.filter(
            (s) => s.status !== LearningSubmissionStatus.PENDING,
          ).length;
          const graded = a.submissions.filter(
            (s) => s.status === LearningSubmissionStatus.GRADED,
          ).length;
          const scored = a.submissions.filter((s) => s.score !== null);
          const avgScore =
            scored.length > 0
              ? Math.round((scored.reduce((s, r) => s + (r.score ?? 0), 0) / scored.length) * 10) /
                10
              : null;
          return {
            title: a.title,
            subject: a.subject,
            class: a.targetClass,
            section: a.targetSection ?? '-',
            deadline: a.deadline.toISOString().slice(0, 10),
            eligible: a.totalEligible,
            submitted,
            graded,
            avgScore,
            maxMarks: a.maxMarks ?? 100,
          };
        });
        return {
          reportType,
          title: 'Assignment Completion & Performance Report',
          generatedAt,
          totalRecords: rows.length,
          columns: [
            'title',
            'subject',
            'class',
            'section',
            'deadline',
            'eligible',
            'submitted',
            'graded',
            'avgScore',
            'maxMarks',
          ],
          rows,
        };
      }

      case 'pending-submissions': {
        const pending = await this.prisma.learningSubmission.findMany({
          where: {
            activity: {
              schoolId: teacher.schoolId,
              teacherId: teacher.id,
              ...(filters.className
                ? { targetClass: { equals: filters.className, mode: 'insensitive' } }
                : {}),
              ...(filters.subject
                ? { subject: { contains: filters.subject, mode: 'insensitive' } }
                : {}),
            },
            status: { in: [LearningSubmissionStatus.SUBMITTED, LearningSubmissionStatus.LATE] },
          },
          include: {
            activity: {
              select: { title: true, subject: true, targetClass: true, targetSection: true },
            },
            student: { select: { user: { select: { fullName: true } } } },
          },
          orderBy: { submittedAt: 'asc' },
        });
        const rows = pending.map((s) => ({
          assignment: s.activity.title,
          subject: s.activity.subject,
          class: s.activity.targetClass,
          section: s.activity.targetSection ?? '-',
          student: s.student.user.fullName || 'Student',
          status: s.status,
          submittedAt: s.submittedAt ? s.submittedAt.toISOString().slice(0, 10) : '-',
        }));
        return {
          reportType,
          title: 'Pending Submissions Report',
          generatedAt,
          totalRecords: rows.length,
          columns: [
            'assignment',
            'subject',
            'class',
            'section',
            'student',
            'status',
            'submittedAt',
          ],
          rows,
        };
      }

      case 'quiz-performance': {
        const quizzes = await this.prisma.learningActivity.findMany({
          where: {
            schoolId: teacher.schoolId,
            teacherId: teacher.id,
            activityType: LearningActivityType.QUIZ,
            ...(filters.className
              ? { targetClass: { equals: filters.className, mode: 'insensitive' } }
              : {}),
            ...(filters.subject
              ? { subject: { contains: filters.subject, mode: 'insensitive' } }
              : {}),
          },
          include: {
            quizAttempts: { select: { score: true, maxPossibleScore: true, isReleased: true } },
          },
          orderBy: { createdAt: 'desc' },
        });
        const rows = quizzes.map((q) => {
          const scored = q.quizAttempts.filter((a) => a.score !== null);
          const avgScore =
            scored.length > 0
              ? Math.round((scored.reduce((s, a) => s + (a.score ?? 0), 0) / scored.length) * 10) /
                10
              : null;
          return {
            quiz: q.title,
            subject: q.subject,
            class: q.targetClass,
            section: q.targetSection ?? '-',
            attempts: q.quizAttempts.length,
            evaluated: scored.length,
            released: q.quizAttempts.filter((a) => a.isReleased).length,
            avgScore,
            maxMarks: q.maxMarks ?? 0,
          };
        });
        return {
          reportType,
          title: 'Quiz Performance Report',
          generatedAt,
          totalRecords: rows.length,
          columns: [
            'quiz',
            'subject',
            'class',
            'section',
            'attempts',
            'evaluated',
            'released',
            'avgScore',
            'maxMarks',
          ],
          rows,
        };
      }

      case 'club-participation': {
        const clubs = await this.prisma.schoolClub.findMany({
          where: { schoolId: teacher.schoolId, coordinatorId: teacher.id },
          include: {
            memberships: { where: { status: 'APPROVED' } },
            activities: { include: { attendances: true } },
          },
        });
        const rows = clubs.map((c) => {
          const totalAtt = c.activities.flatMap((a) => a.attendances);
          const present = totalAtt.filter((a) => a.status === 'PRESENT').length;
          return {
            club: c.name,
            category: c.category,
            members: c.memberships.length,
            activities: c.activities.length,
            attendanceRecords: totalAtt.length,
            presentCount: present,
          };
        });
        return {
          reportType,
          title: 'Club Participation Report',
          generatedAt,
          totalRecords: rows.length,
          columns: [
            'club',
            'category',
            'members',
            'activities',
            'attendanceRecords',
            'presentCount',
          ],
          rows,
        };
      }

      case 'achievement-verification': {
        const studentIds = await this.scope.getAssignedStudentIds(teacher);
        const achievements =
          studentIds.length > 0
            ? await this.prisma.achievement.findMany({
                where: { schoolId: teacher.schoolId, studentId: { in: studentIds } },
                include: {
                  student: {
                    select: {
                      studentClass: true,
                      section: true,
                      user: { select: { fullName: true } },
                    },
                  },
                },
                orderBy: { createdAt: 'desc' },
              })
            : [];
        const rows = achievements.map((a) => ({
          student: a.student.user.fullName || 'Student',
          class: a.student.studentClass ?? '-',
          section: a.student.section ?? '-',
          title: a.title,
          category: a.category,
          verificationLevel: a.verificationLevel,
          status: a.status,
          date: a.achievementDate.toISOString().slice(0, 10),
        }));
        return {
          reportType,
          title: 'Achievement Verification Report',
          generatedAt,
          totalRecords: rows.length,
          columns: [
            'student',
            'class',
            'section',
            'title',
            'category',
            'verificationLevel',
            'status',
            'date',
          ],
          rows,
        };
      }

      case 'competition-recommendations': {
        const recs = await this.prisma.competitionRecommendation.findMany({
          where: { schoolId: teacher.schoolId, teacherId: teacher.id },
          include: {
            competition: { select: { name: true, category: true } },
            student: {
              select: { studentClass: true, section: true, user: { select: { fullName: true } } },
            },
          },
          orderBy: { createdAt: 'desc' },
        });
        const rows = recs.map((r) => ({
          competition: r.competition.name,
          category: r.competition.category,
          student: r.student.user.fullName || 'Student',
          class: r.student.studentClass ?? '-',
          section: r.student.section ?? '-',
          status: r.status,
          reason: r.reason,
          date: r.createdAt.toISOString().slice(0, 10),
        }));
        return {
          reportType,
          title: 'Competition Recommendations Report',
          generatedAt,
          totalRecords: rows.length,
          columns: [
            'competition',
            'category',
            'student',
            'class',
            'section',
            'status',
            'reason',
            'date',
          ],
          rows,
        };
      }

      default:
        throw new BadRequestException(`Unsupported report type: ${String(reportType)}`);
    }
  }

  async exportReport(
    teacher: TeacherContext,
    reportType: TeacherReportType,
    format: 'csv' | 'xlsx' | 'pdf',
    filters: TeacherReportFilter,
  ): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    const report = await this.generate(teacher, reportType, filters);
    const stamp = new Date().toISOString().slice(0, 10);

    if (format === 'csv') {
      const buffer = buildCsvBuffer(report.columns, report.rows);
      return {
        buffer,
        contentType: 'text/csv; charset=utf-8',
        filename: `teacher-${reportType}-${stamp}.csv`,
      };
    }

    if (format === 'xlsx') {
      const wb = new ExcelJS.Workbook();
      const sheet = wb.addWorksheet(report.title.slice(0, 31));
      sheet.addRow(report.columns);
      for (const row of report.rows) {
        sheet.addRow(report.columns.map((c) => row[c] ?? ''));
      }
      const arrBuf = await wb.xlsx.writeBuffer();
      return {
        buffer: Buffer.from(arrBuf),
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `teacher-${reportType}-${stamp}.xlsx`,
      };
    }

    const lines =
      report.rows.length === 0
        ? ['No records match the selected filters.']
        : report.rows.map((row) => report.columns.map((c) => `${c}: ${row[c] ?? '-'}`).join(' | '));
    const buffer = buildPdfBuffer(
      report.title,
      `Generated: ${report.generatedAt} | Records: ${report.totalRecords}`,
      lines,
    );

    return {
      buffer,
      contentType: 'application/pdf',
      filename: `teacher-${reportType}-${stamp}.pdf`,
    };
  }
}
