import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';

interface AchievementItem {
  id: string;
  title: string;
  category: string;
  description: string | null;
  achievementDate: string;
  evidenceFileId: string | null;
  verificationLevel: string;
  status: string;
  reviewerRemarks: string | null;
  student: { id: string; studentClass: string | null; section: string | null; user: { fullName: string | null } };
}

export function AchievementVerificationView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [items, setItems] = useState<AchievementItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [target, setTarget] = useState<AchievementItem | null>(null);
  const [action, setAction] = useState<'VERIFIED' | 'REJECTED' | 'INFO_REQUESTED'>('VERIFIED');
  const [remarks, setRemarks] = useState('');

  const load = useCallback(async () => {
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const res = await apiRequest<{ achievements: AchievementItem[] }>(
        `/teacher-portal/achievements${qs}`,
        accessToken,
      );
      setItems(res.achievements);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load achievements', 'error');
    }
  }, [accessToken, onNotify, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function review(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    try {
      await apiRequest(`/teacher-portal/achievements/${target.id}/review`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ action, remarks }),
      });
      setTarget(null);
      setRemarks('');
      onNotify(`Achievement ${action.toLowerCase()}`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Review failed', 'error');
    }
  }

  return (
    <div className="sa-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <h3 className="sa-panel-title">Achievement Verification ({items.length})</h3>
        <select className="sa-input" style={{ maxWidth: 180 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="VERIFIED">Verified</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No achievements to review"
          description="Student-submitted achievements from your assigned classes appear here. External organiser records are locked."
        />
      ) : (
        <div style={{ overflowX: 'auto' }}>
        <table className="sa-table">
          <thead><tr><th>Student</th><th>Achievement</th><th>Category</th><th>Level</th><th>Date</th><th>Status</th><th>Evidence</th><th>Action</th></tr></thead>
          <tbody>
            {items.map((a) => {
              const locked = a.verificationLevel === 'EXTERNAL_ORGANISER';
              return (
                <tr key={a.id}>
                  <td><strong>{a.student.user.fullName || 'Student'}</strong><div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{a.student.studentClass}{a.student.section ? `-${a.student.section}` : ''}</div></td>
                  <td><strong>{a.title}</strong></td>
                  <td>{a.category}</td>
                  <td>{a.verificationLevel}</td>
                  <td>{formatDate(a.achievementDate)}</td>
                  <td><StatusBadge status={a.status} /></td>
                  <td>
                    {a.evidenceFileId ? (
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${a.evidenceFileId}/download`, accessToken, 'evidence')}>View</button>
                    ) : '—'}
                  </td>
                  <td>
                    {locked ? (
                      <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>External Lock</span>
                    ) : (
                      <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => { setTarget(a); setAction('VERIFIED'); setRemarks(a.reviewerRemarks ?? ''); }}>
                        Review
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      )}

      {target && (
        <Modal title={`Review Achievement: ${target.title}`} onClose={() => setTarget(null)}>
          <form onSubmit={(e) => void review(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sa-field">
              <label>Decision</label>
              <select className="sa-input" value={action} onChange={(e) => setAction(e.target.value as typeof action)}>
                <option value="VERIFIED">Verify (Appears in Talent Passport)</option>
                <option value="INFO_REQUESTED">Request More Evidence</option>
                <option value="REJECTED">Reject (Reason Required)</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Remarks</label>
              <textarea className="sa-textarea" required={action === 'REJECTED'} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Submit Review</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
