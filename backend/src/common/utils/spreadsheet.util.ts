import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';

export type ParsedRow = Record<string, string>;

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export async function parseSpreadsheetBuffer(
  buffer: Buffer,
  fileName: string,
): Promise<ParsedRow[]> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.csv')) {
    const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) {
      throw new BadRequestException('CSV file must include a header row and at least one data row');
    }
    const headers = parseCsvLine(lines[0]).map(normalizeHeader);
    return lines.slice(1).map((line) => {
      const values = parseCsvLine(line);
      const row: ParsedRow = {};
      headers.forEach((header, idx) => {
        if (header) {
          row[header] = values[idx] ?? '';
        }
      });
      return row;
    });
  }

  if (lower.endsWith('.xlsx')) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    if (!sheet || sheet.rowCount < 2) {
      throw new BadRequestException(
        'XLSX file must include a header row and at least one data row',
      );
    }

    const headerRow = sheet.getRow(1);
    const headers: string[] = [];
    headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const val = cell.text ?? '';
      headers[colNumber] = normalizeHeader(val);
    });

    const rows: ParsedRow[] = [];
    for (let r = 2; r <= sheet.rowCount; r++) {
      const rowObj = sheet.getRow(r);
      const parsed: ParsedRow = {};
      let hasValue = false;
      for (let c = 1; c < headers.length; c++) {
        const key = headers[c];
        if (!key) continue;
        const val = (rowObj.getCell(c).text ?? '').trim();
        if (val) hasValue = true;
        parsed[key] = val;
      }
      if (hasValue) rows.push(parsed);
    }
    return rows;
  }

  throw new BadRequestException('Only .csv and .xlsx files are supported for bulk import');
}

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str =
    typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : JSON.stringify(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvBuffer(headers: string[], rows: Record<string, unknown>[]): Buffer {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(','));
  return Buffer.from([headerLine, ...dataLines].join('\n'), 'utf8');
}
