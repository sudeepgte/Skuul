import ExcelJS from 'exceljs';
import { buildCsvBuffer } from '../../../common/utils/spreadsheet.util';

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

export interface SkillfolioReportPayload {
  reportType: string;
  title: string;
  generatedAt: string;
  totalRecords: number;
  columns: string[];
  rows: Record<string, string | number | boolean | null>[];
}

export async function exportSkillfolioReportBuffer(
  report: SkillfolioReportPayload,
  format: 'csv' | 'xlsx' | 'pdf',
  prefix: string,
): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
  const safeBase = `${prefix}-${report.reportType}`;

  if (format === 'csv') {
    return {
      buffer: buildCsvBuffer(report.columns, report.rows),
      contentType: 'text/csv; charset=utf-8',
      filename: `${safeBase}.csv`,
    };
  }

  if (format === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(report.title.slice(0, 31));
    sheet.addRow(report.columns);
    for (const row of report.rows) {
      sheet.addRow(report.columns.map((c) => row[c] ?? ''));
    }
    const raw = await workbook.xlsx.writeBuffer();
    return {
      buffer: Buffer.from(raw),
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: `${safeBase}.xlsx`,
    };
  }

  const lines = [
    `Generated: ${report.generatedAt} | Total records: ${report.totalRecords}`,
    '',
    ...report.rows.map((r) =>
      report.columns.map((c) => `${c}: ${String(r[c] ?? '-')}`).join(' | '),
    ),
  ];
  return {
    buffer: buildPdfBuffer(report.title, 'Skiilskuul Skillfolio Report', lines),
    contentType: 'application/pdf',
    filename: `${safeBase}.pdf`,
  };
}
