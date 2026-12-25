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

interface SkillItem {
  id: string;
  name: string;
  category: string;
  proficiencyLevel: string;
  description: string | null;
  evidenceFileId: string | null;
  status: string;
  reviewerRemarks: string | null;
  updatedAt: string;
  student: { id: string; studentClass: string | null; section: string | null; user: { fullName: string | null } };
}

export function AchievementVerificationView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<'ACHIEVEMENTS' | 'SKILLS'>('ACHIEVEMENTS');
  const [items, setItems] = useState<AchievementItem[]>([]);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [target, setTarget] = useState<AchievementItem | null>(null);
  const [skillTarget, setSkillTarget] = useState<SkillItem | null>(null);
  const [action, setAction] = useState<'VERIFIED' | 'REJECTED' | 'INFO_REQUESTED'>('VERIFIED');
  const [skillAction, setSkillAction] = useState<'VERIFIED' | 'REJECTED' | 'RESUBMISSION_REQUIRED'>('VERIFIED');
  const [remarks, setRemarks] = useState('');

  const load = useCallback(async () => {
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const sqs = skillFilter ? `?status=${skillFilter}` : '';
      const [achRes, skillRes] = await Promise.all([
        apiRequest<{ achievements: AchievementItem[] }>(`/teacher-portal/achievements${qs}`, accessToken),
        apiRequest<{ skills: SkillItem[] }>(`/teacher-portal/skills${sqs}`, accessToken),
      ]);
      setItems(achRes.achievements);
      setSkills(skillRes.skills);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load verification queue', 'error');
    }
  }, [accessToken, onNotify, statusFilter, skillFilter]);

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

  async function reviewSkill(e: FormEvent) {
    e.preventDefault();
    if (!skillTarget) return;
    try {
      await apiRequest(`/teacher-portal/skills/${skillTarget.id}/review`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ status: skillAction, remarks }),
      });
      setSkillTarget(null);
      setRemarks('');
      onNotify(`Skill ${skillAction.replace('_', ' ').toLowerCase()}`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Skill review failed', 'error');
    }
  }

  return (
    <div className="sa-panel">
      <div className="sa-tabs" style={{ marginBottom: 14 }}>
        <button
          type="button"
          className={`sa-tab ${tab === 'ACHIEVEMENTS' ? 'active' : ''}`}
          onClick={() => setTab('ACHIEVEMENTS')}
        >
          Achievements ({items.length})
        </button>
        <button
          type="button"
          className={`sa-tab ${tab === 'SKILLS' ? 'active' : ''}`}
          onClick={() => setTab('SKILLS')}
        >
          Skills ({skills.length})
        </button>
      </div>

      {tab === 'ACHIEVEMENTS' && (
        <>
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
        </>
      )}

      {tab === 'SKILLS' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <h3 className="sa-panel-title">Student Skill Verification ({skills.length})</h3>
            <select className="sa-input" style={{ maxWidth: 210 }} value={skillFilter} onChange={(e) => setSkillFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="PENDING">Pending Verification</option>
              <option value="VERIFIED">Verified</option>
              <option value="REJECTED">Rejected</option>
              <option value="RESUBMISSION_REQUIRED">Resubmission Required</option>
              <option value="SELF_DECLARED">Self-Declared</option>
            </select>
          </div>
          {skills.length === 0 ? (
            <EmptyState title="No skills in queue" description="Student skills from your assigned classes appear here for verification." />
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="sa-table">
                <thead><tr><th>Student</th><th>Skill</th><th>Category</th><th>Level</th><th>Status</th><th>Evidence</th><th>Action</th></tr></thead>
                <tbody>
                  {skills.map((s) => (
                    <tr key={s.id}>
                      <td><strong>{s.student.user.fullName || 'Student'}</strong><div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{s.student.studentClass}{s.student.section ? `-${s.student.section}` : ''}</div></td>
                      <td><strong>{s.name}</strong>{s.description && <div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>{s.description.slice(0, 80)}</div>}</td>
                      <td>{s.category}</td>
                      <td>{s.proficiencyLevel}</td>
                      <td><StatusBadge status={s.status} /></td>
                      <td>
                        {s.evidenceFileId ? (
                          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${s.evidenceFileId}/download`, accessToken, 'skill-evidence')}>View</button>
                        ) : '—'}
                      </td>
                      <td>
                        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => { setSkillTarget(s); setSkillAction('VERIFIED'); setRemarks(s.reviewerRemarks ?? ''); }}>
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {skillTarget && (
        <Modal title={`Review Skill: ${skillTarget.name}`} onClose={() => setSkillTarget(null)}>
          <form onSubmit={(e) => void reviewSkill(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
              Student: <strong style={{ color: '#f5f7f6' }}>{skillTarget.student.user.fullName || 'Student'}</strong> · {skillTarget.category} · {skillTarget.proficiencyLevel}
            </div>
            {skillTarget.description && <p style={{ fontSize: '0.86rem', margin: 0 }}>{skillTarget.description}</p>}
            <div className="sa-field">
              <label>Decision</label>
              <select className="sa-input" value={skillAction} onChange={(e) => setSkillAction(e.target.value as typeof skillAction)}>
                <option value="VERIFIED">Verify Skill (Official Badge)</option>
                <option value="RESUBMISSION_REQUIRED">Request Resubmission</option>
                <option value="REJECTED">Reject (Reason Required)</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Reviewer Remarks</label>
              <textarea className="sa-textarea" required={skillAction === 'REJECTED'} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Submit Skill Review</button>
          </form>
        </Modal>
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
