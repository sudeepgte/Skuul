import { useCallback, useEffect, useState } from 'react';
import { apiDownload, apiRequest } from '../../school-admin/api';
import { EmptyState } from '../../school-admin/components/ui';

const REPORT_OPTIONS = [
  { key: 'class-summary', label: 'Class Summary' },
  { key: 'student-progress', label: 'Student Learning Progress' },
  { key: 'assignment-completion', label: 'Assignment Completion' },
  { key: 'pending-submissions', label: 'Pending Submissions' },
  { key: 'quiz-performance', label: 'Quiz Performance' },
  { key: 'club-participation', label: 'Club Participation' },
  { key: 'achievement-verification', label: 'Achievement Verification' },
  { key: 'competition-recommendations', label: 'Competition Recommendations' },
] as const;

interface ReportResult {
  title: string;
  generatedAt: string;
  totalRecords: number;
  columns: string[];
  rows: Record<string, string | number | null>[];
}

export function ReportsView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [reportType, setReportType] = useState<string>('class-summary');
  const [className, setClassName] = useState('');
  const [subject, setSubject] = useState('');
  const [report, setReport] = useState<ReportResult | null>(null);
  const [loading, setLoading] = useState(false);

  const buildQuery = useCallback(() => {
    const qs = new URLSearchParams();
    if (className.trim()) qs.set('className', className.trim());
    if (subject.trim()) qs.set('subject', subject.trim());
    return qs.toString();
  }, [className, subject]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQuery();
      const res = await apiRequest<ReportResult>(
        `/teacher-portal/reports/${reportType}${qs ? `?${qs}` : ''}`,
        accessToken,
      );
      setReport(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to generate report', 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, buildQuery, onNotify, reportType]);

  useEffect(() => {
    void load();
  }, [load]);

  function exportAs(format: 'csv' | 'xlsx' | 'pdf') {
    const qs = buildQuery();
    void apiDownload(
      `/teacher-portal/reports/${reportType}/export?format=${format}${qs ? `&${qs}` : ''}`,
      accessToken,
      `teacher-${reportType}.${format}`,
    ).catch((err) => onNotify(err instanceof Error ? err.message : 'Export failed', 'error'));
  }

  return (
    <div className="sa-panel">
      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <select className="sa-input" style={{ maxWidth: 240 }} value={reportType} onChange={(e) => setReportType(e.target.value)}>
          {REPORT_OPTIONS.map((opt) => (
            <option key={opt.key} value={opt.key}>{opt.label}</option>
          ))}
        </select>
        <input className="sa-input" style={{ maxWidth: 140 }} placeholder="Class..." value={className} onChange={(e) => setClassName(e.target.value)} />
        <input className="sa-input" style={{ maxWidth: 160 }} placeholder="Subject..." value={subject} onChange={(e) => setSubject(e.target.value)} />
        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void load()}>Run</button>
        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => exportAs('csv')}>Export CSV</button>
        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => exportAs('xlsx')}>Export XLSX</button>
        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => exportAs('pdf')}>Export PDF</button>
      </div>

      {loading || !report ? (
        <div>Generating report from PostgreSQL...</div>
      ) : report.rows.length === 0 ? (
        <EmptyState title="No records match this report" description="Try clearing filters or completing more teaching activities." />
      ) : (
        <>
          <div style={{ fontSize: '0.82rem', color: 'var(--muted)', marginBottom: 10 }}>
            <strong>{report.title}</strong> · {report.totalRecords} record(s)
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="sa-table">
              <thead>
                <tr>{report.columns.map((c) => <th key={c}>{c}</th>)}</tr>
              </thead>
              <tbody>
                {report.rows.map((row, idx) => (
                  <tr key={idx}>
                    {report.columns.map((c) => <td key={c}>{row[c] ?? '—'}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
