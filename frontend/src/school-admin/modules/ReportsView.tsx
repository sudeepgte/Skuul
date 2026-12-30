import { useCallback, useEffect, useState } from 'react';
import { apiDownload, apiRequest } from '../api';
import { EmptyState } from '../components/ui';
import './reports.css';

export type ReportType =
  | 'students'
  | 'teachers'
  | 'clubs'
  | 'events'
  | 'competitions'
  | 'learning'
  | 'achievements'
  | 'engagement';

interface ReportData {
  reportType: ReportType;
  title: string;
  totalRecords: number;
  completedRecords: number;
  pendingRecords: number;
  participationPercentage: number;
  generatedAt: string;
  columns: string[];
  rows: Record<string, string | number | boolean | null>[];
}

const REPORT_TYPES: { key: ReportType; label: string }[] = [
  { key: 'students', label: 'Student Report' },
  { key: 'teachers', label: 'Teacher Report' },
  { key: 'clubs', label: 'Club Report' },
  { key: 'events', label: 'Event Report' },
  { key: 'competitions', label: 'Competition Report' },
  { key: 'learning', label: 'Learning Report' },
  { key: 'achievements', label: 'Achievement Report' },
  { key: 'engagement', label: 'Engagement Report' },
];

export function ReportsView({
  accessToken,
  onNotify,
  activeReport,
  onReportChange,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  activeReport?: ReportType;
  onReportChange?: (type: ReportType) => void;
}) {
  const [internalType, setInternalType] = useState<ReportType>(activeReport ?? 'students');
  const type = activeReport ?? internalType;
  const setType = useCallback(
    (next: ReportType) => {
      if (onReportChange) onReportChange(next);
      else setInternalType(next);
    },
    [onReportChange],
  );
  const [academicYear, setAcademicYear] = useState('');
  const [studentClass, setStudentClass] = useState('');
  const [report, setReport] = useState<ReportData | null>(null);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (academicYear.trim()) params.set('academicYear', academicYear.trim());
      if (studentClass.trim()) params.set('studentClass', studentClass.trim());
      const res = await apiRequest<ReportData>(
        `/school-admin/reports/${type}?${params.toString()}`,
        accessToken,
      );
      setReport(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load report', 'error');
    }
  }, [academicYear, accessToken, onNotify, studentClass, type]);

  useEffect(() => {
    void load();
  }, [load]);

  function exportFile(format: 'csv' | 'xlsx' | 'pdf') {
    const params = new URLSearchParams({ format });
    if (academicYear.trim()) params.set('academicYear', academicYear.trim());
    if (studentClass.trim()) params.set('studentClass', studentClass.trim());
    void apiDownload(
      `/school-admin/reports/${type}/export?${params.toString()}`,
      accessToken,
      `${type}-report.${format}`,
    ).catch((err: Error) => onNotify(err.message, 'error'));
  }

  return (
    <div className="sa-panel">
      <div className="sa-tabs sa-rep-tabs">
        {REPORT_TYPES.map((rt) => (
          <button
            key={rt.key}
            type="button"
            className={`sa-tab ${type === rt.key ? 'active' : ''}`}
            onClick={() => setType(rt.key)}
          >
            {rt.label}
          </button>
        ))}
      </div>

      <div className="sa-toolbar sa-rep-toolbar">
        <div className="sa-rep-filters">
          <input
            className="sa-input"
            placeholder="Academic Year (e.g. 2026-2027)"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
          />
          <input
            className="sa-input"
            placeholder="Class filter"
            value={studentClass}
            onChange={(e) => setStudentClass(e.target.value)}
          />
        </div>
        <div className="sa-rep-exports">
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => exportFile('csv')}>
            Export CSV
          </button>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => exportFile('xlsx')}>
            Export Excel
          </button>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => exportFile('pdf')}>
            Export PDF
          </button>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => window.print()}>
            Print
          </button>
        </div>
      </div>

      {report && (
        <>
          <div className="sa-kpi-grid" style={{ marginBottom: 16 }}>
            <div className="sa-kpi-card" style={{ cursor: 'default' }}>
              <div className="sa-kpi-label">Total Records</div>
              <div className="sa-kpi-val">{report.totalRecords}</div>
            </div>
            <div className="sa-kpi-card" style={{ cursor: 'default' }}>
              <div className="sa-kpi-label">Completed</div>
              <div className="sa-kpi-val">{report.completedRecords}</div>
            </div>
            <div className="sa-kpi-card" style={{ cursor: 'default' }}>
              <div className="sa-kpi-label">Pending</div>
              <div className="sa-kpi-val">{report.pendingRecords}</div>
            </div>
            <div className="sa-kpi-card" style={{ cursor: 'default' }}>
              <div className="sa-kpi-label">Completion / Rate</div>
              <div className="sa-kpi-val">{report.participationPercentage}%</div>
            </div>
          </div>

          {report.rows.length === 0 ? (
            <EmptyState
              title="No records for selected filters"
              description="All report metrics are calculated directly from PostgreSQL records."
            />
          ) : (
            <>
              <div className="sa-table-wrap sa-rep-desktop-table">
                <table className="sa-table">
                  <thead>
                    <tr>
                      {report.columns.map((c) => (
                        <th key={c}>{c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.rows.map((row, idx) => (
                      <tr key={idx}>
                        {report.columns.map((c) => (
                          <td key={c}>{String(row[c] ?? '-')}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="sa-rep-mobile-list">
                {report.rows.map((row, idx) => (
                  <article key={`m-${idx}`} className="sa-rep-card">
                    {report.columns.map((c) => (
                      <div key={c} className="sa-rep-card-item">
                        <span className="sa-rep-card-label">{c}</span>
                        <span>{String(row[c] ?? '-')}</span>
                      </div>
                    ))}
                  </article>
                ))}
              </div>
            </>
          )}
          <p style={{ fontSize: '0.76rem', color: 'var(--muted)', marginTop: 10 }}>
            Generated at: {new Date(report.generatedAt).toLocaleString()}
          </p>
        </>
      )}
    </div>
  );
}
