import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../components/ui';
import type { StudentRecord } from '../types';
import './announcements.css';

interface AchievementItem {
  id: string;
  title: string;
  category: string;
  achievementDate: string;
  verificationLevel: 'SCHOOL_LEVEL' | 'EXTERNAL_ORGANISER';
  status: string;
  evidenceFileId: string | null;
  reviewerRemarks: string | null;
  student: { user: { fullName: string | null; email: string } };
}

export function AchievementsView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [items, setItems] = useState<AchievementItem[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<AchievementItem | null>(null);
  const [remarks, setRemarks] = useState('');
  const [form, setForm] = useState({
    studentId: '',
    title: '',
    category: 'ACADEMIC',
    achievementDate: '',
    description: '',
    verificationLevel: 'SCHOOL_LEVEL',
  });
  const [evidenceFileId, setEvidenceFileId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const [aRes, sRes] = await Promise.all([
        apiRequest<{ achievements: AchievementItem[] }>(`/school-admin/achievements${qs}`, accessToken),
        apiRequest<{ students: StudentRecord[] }>('/students?status=APPROVED&limit=100', accessToken),
      ]);
      setItems(aRes.achievements);
      setStudents(sRes.students);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load achievements', 'error');
    }
  }, [accessToken, onNotify, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function uploadEvidence(file: File | undefined) {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'ACHIEVEMENT_EVIDENCE');
      const saved = await apiRequest<{ id: string }>('/files/upload', accessToken, {
        method: 'POST',
        body: fd,
      });
      setEvidenceFileId(saved.id);
      onNotify('Evidence file attached', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed', 'error');
    }
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/school-admin/achievements', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          evidenceFileId: evidenceFileId ?? undefined,
        }),
      });
      setShowCreate(false);
      setEvidenceFileId(null);
      setForm({
        studentId: '',
        title: '',
        category: 'ACADEMIC',
        achievementDate: '',
        description: '',
        verificationLevel: 'SCHOOL_LEVEL',
      });
      onNotify('Achievement submitted for verification', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to submit achievement', 'error');
    }
  }

  async function verify(id: string) {
    try {
      await apiRequest(`/school-admin/achievements/${id}/verify`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'VERIFIED' }),
      });
      onNotify('Achievement verified and added to Skillfolio', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Verification failed', 'error');
    }
  }

  async function reject(e: FormEvent) {
    e.preventDefault();
    if (!rejectTarget) return;
    try {
      await apiRequest(`/school-admin/achievements/${rejectTarget.id}/verify`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'REJECTED', remarks }),
      });
      setRejectTarget(null);
      setRemarks('');
      onNotify('Achievement rejected', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Rejection failed', 'error');
    }
  }

  return (
    <div className="sa-panel">
      <div className="sa-panel-head sa-ann-head">
        <div className="sa-toolbar" style={{ marginBottom: 0 }}>
          <select className="sa-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="VERIFIED">Verified</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setShowCreate(true)}>
          + Submit Achievement
        </button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No achievements recorded"
          description="Submit school awards with evidence. External organiser awards require organiser confirmation."
        />
      ) : (
        <>
          <div className="sa-table-wrap sa-ann-desktop-table">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Achievement</th>
                <th>Student</th>
                <th>Category</th>
                <th>Date</th>
                <th>Verification</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{a.title}</strong>
                    {a.evidenceFileId && (
                      <div>
                        <button
                          type="button"
                          className="btn btn-secondary sa-btn-sm"
                          style={{ marginTop: 4 }}
                          onClick={() =>
                            void apiDownload(`/files/${a.evidenceFileId}/download`, accessToken, 'evidence')
                          }
                        >
                          Evidence
                        </button>
                      </div>
                    )}
                  </td>
                  <td>{a.student.user.fullName || a.student.user.email}</td>
                  <td>{a.category}</td>
                  <td>{formatDate(a.achievementDate)}</td>
                  <td>
                    <StatusBadge status={a.verificationLevel} />
                  </td>
                  <td>
                    <StatusBadge status={a.status} />
                  </td>
                  <td>
                    <div className="sa-actions">
                      {a.status === 'PENDING' && a.verificationLevel === 'SCHOOL_LEVEL' && (
                        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void verify(a.id)}>
                          Verify
                        </button>
                      )}
                      {a.status === 'PENDING' && (
                        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setRejectTarget(a)}>
                          Reject
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>

          <div className="sa-ann-mobile-list">
            {items.map((a) => (
              <article key={`m-${a.id}`} className="sa-ann-card">
                <div className="sa-ann-card-top">
                  <div>
                    <strong style={{ fontSize: '0.98rem', color: '#F5F7F6' }}>{a.title}</strong>
                    <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginTop: 2 }}>
                      {a.student.user.fullName || a.student.user.email}
                    </div>
                  </div>
                  <StatusBadge status={a.status} />
                </div>
                <div className="sa-ann-card-meta">
                  <span>Category: <strong>{a.category}</strong></span>
                  <span>Date: <strong>{formatDate(a.achievementDate)}</strong></span>
                </div>
                <div className="sa-ann-card-badges">
                  <StatusBadge status={a.verificationLevel} />
                </div>
                <div className="sa-ann-card-actions">
                  {a.evidenceFileId && (
                    <button
                      type="button"
                      className="btn btn-secondary sa-btn-sm"
                      onClick={() =>
                        void apiDownload(`/files/${a.evidenceFileId}/download`, accessToken, 'evidence')
                      }
                    >
                      Evidence
                    </button>
                  )}
                  {a.status === 'PENDING' && a.verificationLevel === 'SCHOOL_LEVEL' && (
                    <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void verify(a.id)}>
                      Verify
                    </button>
                  )}
                  {a.status === 'PENDING' && (
                    <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setRejectTarget(a)}>
                      Reject
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {showCreate && (
        <Modal title="Submit Student Achievement" onClose={() => setShowCreate(false)}>
          <form onSubmit={(e) => void create(e)} className="sa-form-grid">
            <div className="sa-field">
              <label>Student</label>
              <select className="sa-select" required value={form.studentId} onChange={(e) => setForm((f) => ({ ...f, studentId: e.target.value }))}>
                <option value="">Select Approved Student</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.user.fullName || s.user.email}
                  </option>
                ))}
              </select>
            </div>
            <div className="sa-field">
              <label>Title</label>
              <input className="sa-input" required value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Category</label>
              <select className="sa-select" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
                <option value="ACADEMIC">Academic</option>
                <option value="SPORTS">Sports</option>
                <option value="CULTURAL">Cultural</option>
                <option value="COMPETITION">Competition</option>
                <option value="PROJECT">Project</option>
                <option value="CLUB">Club</option>
                <option value="EXTERNAL_CERTIFICATE">External Certificate</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Date</label>
              <input className="sa-input" type="date" required value={form.achievementDate} onChange={(e) => setForm((f) => ({ ...f, achievementDate: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Evidence Upload</label>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => void uploadEvidence(e.target.files?.[0])} />
            </div>
            <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
              <label>Description</label>
              <textarea className="sa-textarea" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className="btn btn-primary sa-btn-sm">
                Submit Achievement
              </button>
            </div>
          </form>
        </Modal>
      )}

      {rejectTarget && (
        <Modal title="Reject Achievement" onClose={() => setRejectTarget(null)}>
          <form onSubmit={(e) => void reject(e)}>
            <div className="sa-field">
              <label>Reviewer Remarks (Mandatory)</label>
              <textarea className="sa-textarea" required value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 12 }}>
              Confirm Reject
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
