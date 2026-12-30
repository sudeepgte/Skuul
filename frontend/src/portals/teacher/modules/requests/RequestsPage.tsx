import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { apiRequest } from '../../../../school-admin/api';
import { EmptyState, StatusBadge } from '../../../../school-admin/components/ui';
import type { TeacherOutletContext } from '../../layout/TeacherLayout';

interface FollowRequestRow {
  id: string;
  requesterId: string;
  studentName: string;
  schoolName: string | null;
  studentClass: string | null;
  section: string | null;
  status: string;
  createdAt: string;
}

export function RequestsPage() {
  const { accessToken, notify } = useOutletContext<TeacherOutletContext>();
  const [items, setItems] = useState<FollowRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest<{ requests: FollowRequestRow[] }>(
        '/teacher-portal/follow-requests',
        accessToken,
      );
      setItems(res.requests ?? []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load requests', 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function respond(id: string, action: 'ACCEPTED' | 'REJECTED') {
    if (busyId === id) return;
    try {
      setBusyId(id);
      await apiRequest(`/teacher-portal/follow-requests/${id}/respond`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      notify(
        action === 'ACCEPTED' ? 'Follow request accepted!' : 'Follow request rejected',
        'success',
      );
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update request', 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="sa-panel">
      <div className="sa-panel-head">
        <div>
          <h3 className="sa-panel-title">Student Follow Requests ({items.length})</h3>
          <p className="sa-page-sub">
            Students who send you a follow request appear here. Once you accept, they can view your teacher profile.
          </p>
        </div>
      </div>

      {loading ? (
        <div style={{ padding: 24, opacity: 0.75 }}>Loading requests…</div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No follow requests yet"
          description="When a student sends you a follow request from Explore, it will appear here."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {items.map((r) => (
            <div
              key={r.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
                padding: '12px 14px',
                borderRadius: 12,
                background: 'rgba(16,42,44,0.72)',
                border: '1px solid rgba(255,255,255,0.08)',
              }}
            >
              <div>
                <strong style={{ fontSize: '0.96rem', color: '#F5F7F6' }}>{r.studentName}</strong>
                <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                  {[
                    r.schoolName,
                    r.studentClass ? `Class ${r.studentClass}${r.section ? `-${r.section}` : ''}` : null,
                    new Date(r.createdAt).toLocaleString(),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <StatusBadge status={r.status} />
                {r.status === 'PENDING' && (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary sa-btn-sm"
                      disabled={busyId === r.id}
                      onClick={() => void respond(r.id, 'ACCEPTED')}
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary sa-btn-sm"
                      disabled={busyId === r.id}
                      onClick={() => void respond(r.id, 'REJECTED')}
                    >
                      Reject
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
export default RequestsPage;
