import { useCallback, useEffect, useState } from 'react';
import { apiDownload, apiRequest } from '../api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../components/ui';
import './announcements.css';

interface ConsentItem {
  id: string;
  parentName: string;
  parentContactMasked: string | null;
  consentType: string;
  status: string;
  consentVersion: string;
  consentSource: string;
  submittedAt: string | null;
  withdrawnAt: string | null;
  reminderCount: number;
  student: {
    admissionNumber: string | null;
    studentClass: string | null;
    section: string | null;
    user: { fullName: string | null; email: string };
  };
}

interface ConsentHistoryItem {
  id: string;
  previousStatus: string | null;
  newStatus: string;
  action: string;
  actorRole: string;
  notes: string | null;
  recordedAt: string;
}

export function ParentConsentView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [items, setItems] = useState<ConsentItem[]>([]);
  const [summary, setSummary] = useState({ ALL: 0, PENDING: 0, GRANTED: 0, DENIED: 0, WITHDRAWN: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [history, setHistory] = useState<ConsentHistoryItem[] | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const res = await apiRequest<{ consents: ConsentItem[]; summary: typeof summary }>(
        `/school-admin/consents${qs}`,
        accessToken,
      );
      setItems(res.consents);
      setSummary(res.summary);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load consent records', 'error');
    }
  }, [accessToken, onNotify, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function viewHistory(id: string) {
    try {
      const res = await apiRequest<{ history: ConsentHistoryItem[] }>(
        `/school-admin/consents/${id}/history`,
        accessToken,
      );
      setHistory(res.history);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load history', 'error');
    }
  }

  async function remind(id: string) {
    try {
      await apiRequest(`/school-admin/consents/${id}/remind`, accessToken, { method: 'POST' });
      onNotify('Authorised consent reminder sent', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send reminder', 'error');
    }
  }

  return (
    <div className="sa-panel">
      <div className="sa-panel-head sa-ann-head">
        <div>
          <h3 className="sa-panel-title">Parent &amp; Consent Management</h3>
          <p className="sa-page-sub">
            Privacy-protected read-only view. School Admin cannot create or edit parental consent on behalf of parents.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary sa-btn-sm"
          onClick={() => void apiDownload('/school-admin/consents/export', accessToken, 'consent-report.csv')}
        >
          Export CSV
        </button>
      </div>

      <div className="sa-kpi-grid" style={{ marginBottom: 14 }}>
        <div className="sa-kpi-card" onClick={() => setStatusFilter('')}>
          <div className="sa-kpi-label">Total</div>
          <div className="sa-kpi-val">{summary.ALL}</div>
        </div>
        <div className="sa-kpi-card" onClick={() => setStatusFilter('PENDING')}>
          <div className="sa-kpi-label">Pending</div>
          <div className="sa-kpi-val">{summary.PENDING}</div>
        </div>
        <div className="sa-kpi-card" onClick={() => setStatusFilter('GRANTED')}>
          <div className="sa-kpi-label">Granted</div>
          <div className="sa-kpi-val">{summary.GRANTED}</div>
        </div>
        <div className="sa-kpi-card" onClick={() => setStatusFilter('WITHDRAWN')}>
          <div className="sa-kpi-label">Withdrawn</div>
          <div className="sa-kpi-val">{summary.WITHDRAWN}</div>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No parental consent records yet"
          description="Consent records are created and updated only through verified parent/student consent submissions."
        />
      ) : (
        <>
          <div className="sa-table-wrap sa-ann-desktop-table">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Parent / Guardian</th>
                <th>Consent Type</th>
                <th>Version</th>
                <th>Status</th>
                <th>Submitted</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.student.user.fullName || c.student.user.email}</strong>
                    <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                      Adm: {c.student.admissionNumber ?? '-'} · {c.student.studentClass ?? '-'}
                    </div>
                  </td>
                  <td>
                    {c.parentName}
                    <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                      {c.parentContactMasked ?? 'Protected'}
                    </div>
                  </td>
                  <td>{c.consentType.replace(/_/g, ' ')}</td>
                  <td className="mono">v{c.consentVersion}</td>
                  <td>
                    <StatusBadge status={c.status} />
                  </td>
                  <td>{formatDate(c.submittedAt)}</td>
                  <td>
                    <div className="sa-actions">
                      {c.status === 'PENDING' && (
                        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void remind(c.id)}>
                          Remind ({c.reminderCount})
                        </button>
                      )}
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void viewHistory(c.id)}>
                        History
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>

          <div className="sa-ann-mobile-list">
            {items.map((c) => (
              <article key={`m-${c.id}`} className="sa-ann-card">
                <div className="sa-ann-card-top">
                  <div>
                    <strong style={{ fontSize: '0.98rem', color: '#F5F7F6' }}>
                      {c.student.user.fullName || c.student.user.email}
                    </strong>
                    <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginTop: 2 }}>
                      Adm: {c.student.admissionNumber ?? '-'} · {c.student.studentClass ?? '-'}
                    </div>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
                <div className="sa-ann-card-meta">
                  <span>Parent: <strong>{c.parentName}</strong> ({c.parentContactMasked ?? 'Protected'})</span>
                  <span>Type: <strong>{c.consentType.replace(/_/g, ' ')}</strong></span>
                  <span>Version: <strong className="mono">v{c.consentVersion}</strong></span>
                  <span>Submitted: <strong>{formatDate(c.submittedAt)}</strong></span>
                </div>
                <div className="sa-ann-card-actions">
                  {c.status === 'PENDING' && (
                    <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void remind(c.id)}>
                      Remind ({c.reminderCount})
                    </button>
                  )}
                  <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void viewHistory(c.id)}>
                    History
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {history && (
        <Modal title="Consent Audit History" onClose={() => setHistory(null)}>
          {history.length === 0 ? (
            <EmptyState title="No history recorded" description="No changes or reminders logged yet." />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Status Change</th>
                    <th>Role</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h) => (
                    <tr key={h.id}>
                      <td>{h.action}</td>
                      <td>
                        {h.previousStatus ?? '-'} → {h.newStatus}
                      </td>
                      <td>{h.actorRole}</td>
                      <td>{new Date(h.recordedAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
