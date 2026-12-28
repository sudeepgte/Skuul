import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';
import type { TeacherClassSummary } from '../types';

interface AssignmentItem {
  id: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
  subject: string;
  topic?: string | null;
  targetClass: string;
  targetSection: string | null;
  attachmentFileId?: string | null;
  maxMarks: number | null;
  startDate: string;
  deadline: string;
  status: string;
  stats: { submitted: number; pendingReview: number; graded: number; released: number };
}

interface SubmissionItem {
  id: string;
  status: string;
  submissionText: string | null;
  attachmentFileId: string | null;
  score: number | null;
  feedback: string | null;
  feedbackReleased: boolean;
  submittedAt: string | null;
  isLate: boolean;
  attemptNumber?: number;
  student: { id: string; studentClass: string | null; section: string | null; user: { fullName: string | null } };
  reviews?: { id: string; status: string; score: number | null; feedback: string | null; createdAt: string }[];
}

type StatusTab = 'ALL' | 'PUBLISHED' | 'DRAFT' | 'COMPLETED';

export function AssignmentsView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [classes, setClasses] = useState<TeacherClassSummary[]>([]);
  const [tab, setTab] = useState<StatusTab>('ALL');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<AssignmentItem | null>(null);
  const [refFile, setRefFile] = useState<File | null>(null);
  const [subsTarget, setSubsTarget] = useState<{ activity: { id: string; title: string; maxMarks: number | null }; submissions: SubmissionItem[] } | null>(null);
  const [evalSub, setEvalSub] = useState<SubmissionItem | null>(null);
  const [evalForm, setEvalForm] = useState({ score: '', feedback: '', status: 'GRADED', releaseFeedback: true });

  const nowIso = new Date().toISOString().slice(0, 16);
  const nextWeekIso = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16);
  const [form, setForm] = useState({
    title: '',
    description: '',
    instructions: '',
    subject: '',
    topic: '',
    targetClass: '',
    targetSection: '',
    maxMarks: '100',
    startDate: nowIso,
    deadline: nextWeekIso,
    submissionType: 'TEXT_AND_FILE',
    lateSubmissionPolicy: 'DISALLOWED',
    status: 'PUBLISHED',
  });

  const load = useCallback(async () => {
    try {
      const [aRes, cRes] = await Promise.all([
        apiRequest<{ assignments: AssignmentItem[] }>('/teacher-portal/assignments', accessToken),
        apiRequest<{ classes: TeacherClassSummary[] }>('/teacher-portal/classes', accessToken),
      ]);
      setAssignments(aRes.assignments);
      setClasses(cRes.classes);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load assignments', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignments.filter((a) => {
      if (tab === 'PUBLISHED' && a.status !== 'PUBLISHED' && a.status !== 'ACTIVE') return false;
      if (tab === 'DRAFT' && a.status !== 'DRAFT') return false;
      if (tab === 'COMPLETED' && !['CLOSED', 'EVALUATED', 'RESULTS_RELEASED'].includes(a.status)) return false;
      if (q && !`${a.title} ${a.subject} ${a.targetClass}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [assignments, search, tab]);

  async function saveAssignment(e: FormEvent) {
    e.preventDefault();
    try {
      let attachmentFileId: string | undefined;
      if (refFile) {
        const fd = new FormData();
        fd.append('file', refFile);
        fd.append('category', 'ASSIGNMENT_ATTACHMENT');
        const uploaded = await apiRequest<{ id: string }>('/files/upload', accessToken, {
          method: 'POST',
          body: fd,
        });
        attachmentFileId = uploaded.id;
      }

      if (editTarget) {
        await apiRequest(`/teacher-portal/assignments/${editTarget.id}`, accessToken, {
          method: 'PATCH',
          body: JSON.stringify({
            title: form.title,
            description: form.description,
            instructions: form.instructions,
            topic: form.topic || undefined,
            maxMarks: Number(form.maxMarks) || 100,
            startDate: new Date(form.startDate).toISOString(),
            deadline: new Date(form.deadline).toISOString(),
            submissionType: form.submissionType,
            lateSubmissionPolicy: form.lateSubmissionPolicy,
            status: form.status,
            ...(attachmentFileId ? { attachmentFileId } : {}),
          }),
        });
        onNotify('Assignment updated', 'success');
      } else {
        await apiRequest('/teacher-portal/assignments', accessToken, {
          method: 'POST',
          body: JSON.stringify({
            ...form,
            targetSection: form.targetSection || undefined,
            maxMarks: Number(form.maxMarks) || 100,
            startDate: new Date(form.startDate).toISOString(),
            deadline: new Date(form.deadline).toISOString(),
            attachmentFileId,
          }),
        });
        onNotify('Assignment created', 'success');
      }
      setCreateOpen(false);
      setEditTarget(null);
      setRefFile(null);
      setForm((p) => ({ ...p, title: '', description: '', instructions: '' }));
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save assignment', 'error');
    }
  }

  async function openSubmissions(assignmentId: string) {
    try {
      const res = await apiRequest<{ activity: { id: string; title: string; maxMarks: number | null }; submissions: SubmissionItem[] }>(
        `/teacher-portal/assignments/${assignmentId}/submissions`,
        accessToken,
      );
      setSubsTarget(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load submissions', 'error');
    }
  }

  async function evaluate(e: FormEvent) {
    e.preventDefault();
    if (!subsTarget || !evalSub) return;
    try {
      await apiRequest(
        `/teacher-portal/assignments/${subsTarget.activity.id}/submissions/${evalSub.id}/evaluate`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            score: evalForm.score !== '' ? Number(evalForm.score) : undefined,
            feedback: evalForm.feedback,
            status: evalForm.status,
            releaseFeedback: evalForm.releaseFeedback,
          }),
        },
      );
      setEvalSub(null);
      onNotify('Submission evaluated', 'success');
      await openSubmissions(subsTarget.activity.id);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Evaluation failed', 'error');
    }
  }

  async function releaseAll(id: string) {
    try {
      const res = await apiRequest<{ releasedCount: number }>(`/teacher-portal/assignments/${id}/release-feedback`, accessToken, { method: 'POST' });
      onNotify(`Released feedback for ${res.releasedCount} submission(s)`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to release feedback', 'error');
    }
  }

  async function closeAssignment(id: string) {
    try {
      await apiRequest(`/teacher-portal/assignments/${id}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'CLOSED' }),
      });
      onNotify('Assignment closed', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to close assignment', 'error');
    }
  }

  function openEdit(a: AssignmentItem) {
    setEditTarget(a);
    setRefFile(null);
    setForm({
      title: a.title,
      description: a.description ?? '',
      instructions: a.instructions ?? '',
      subject: a.subject,
      topic: a.topic ?? '',
      targetClass: a.targetClass,
      targetSection: a.targetSection ?? '',
      maxMarks: String(a.maxMarks ?? 100),
      startDate: new Date(a.startDate).toISOString().slice(0, 16),
      deadline: new Date(a.deadline).toISOString().slice(0, 16),
      submissionType: 'TEXT_AND_FILE',
      lateSubmissionPolicy: 'DISALLOWED',
      status: a.status,
    });
    setCreateOpen(true);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sa-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
          <h3 className="sa-panel-title">Assignments ({assignments.length})</h3>
          <button
            type="button"
            className="btn btn-primary sa-btn-sm"
            onClick={() => {
              setEditTarget(null);
              setRefFile(null);
              setCreateOpen(true);
            }}
          >
            Create Assignment
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
          {(['ALL', 'PUBLISHED', 'DRAFT', 'COMPLETED'] as StatusTab[]).map((k) => (
            <button key={k} type="button" className={`sa-tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
              {k === 'ALL' ? 'All' : k === 'PUBLISHED' ? 'Published' : k === 'DRAFT' ? 'Drafts' : 'Completed'}
            </button>
          ))}
          <input
            className="sa-input"
            style={{ marginLeft: 'auto', maxWidth: 240 }}
            placeholder="Search title or subject…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No assignments found"
            description="Create assignments for your assigned classes. Students see published assignments in Learning Hub."
          />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="sa-table">
              <thead>
                <tr><th>Title</th><th>Class / Subject</th><th>Deadline</th><th>Max</th><th>Status</th><th>Submissions</th><th>Action</th></tr>
              </thead>
              <tbody>
                {filtered.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.title}</strong></td>
                    <td>{a.targetClass}{a.targetSection ? `-${a.targetSection}` : ''} · {a.subject}</td>
                    <td>{formatDate(a.deadline)}</td>
                    <td>{a.maxMarks ?? 100}</td>
                    <td><StatusBadge status={a.status} /></td>
                    <td>{a.stats.submitted} submitted · {a.stats.pendingReview} pending · {a.stats.graded} graded</td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void openSubmissions(a.id)}>Submissions</button>
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => openEdit(a)}>Edit</button>
                      {(a.status === 'PUBLISHED' || a.status === 'ACTIVE') && (
                        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void closeAssignment(a.id)}>Close</button>
                      )}
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void releaseAll(a.id)}>Release All</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {subsTarget && (
        <div className="sa-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
            <h3 className="sa-panel-title">Submissions: {subsTarget.activity.title}</h3>
            <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setSubsTarget(null)}>Close</button>
          </div>
          {subsTarget.submissions.length === 0 ? (
            <EmptyState title="No submissions received yet" description="Student submissions appear here immediately once submitted." />
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="sa-table">
                <thead>
                  <tr><th>Student</th><th>Submitted</th><th>Answer</th><th>Status</th><th>Marks</th><th>Reviews</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {subsTarget.submissions.map((s) => (
                    <tr key={s.id}>
                      <td><strong>{s.student.user.fullName || 'Student'}</strong></td>
                      <td>{formatDate(s.submittedAt)}{s.isLate ? ' (Late)' : ''}</td>
                      <td style={{ maxWidth: 260 }}>
                        {s.submissionText || '—'}
                        {s.attachmentFileId && (
                          <div>
                            <button type="button" className="btn btn-secondary sa-btn-sm" style={{ marginTop: 4 }} onClick={() => void apiDownload(`/files/${s.attachmentFileId}/download`, accessToken, 'submission')}>
                              Download Attachment
                            </button>
                          </div>
                        )}
                      </td>
                      <td><StatusBadge status={s.status} /></td>
                      <td>{s.score !== null ? `${s.score}/${subsTarget.activity.maxMarks ?? 100}` : '—'}{s.feedbackReleased ? ' (Released)' : ''}</td>
                      <td style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>{s.reviews?.length ?? 0} recorded</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-primary sa-btn-sm"
                          onClick={() => {
                            setEvalSub(s);
                            setEvalForm({
                              score: s.score !== null ? String(s.score) : '',
                              feedback: s.feedback ?? '',
                              status: 'GRADED',
                              releaseFeedback: true,
                            });
                          }}
                        >
                          Evaluate
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {createOpen && (
        <Modal title={editTarget ? 'Edit Assignment' : 'Create Assignment'} onClose={() => { setCreateOpen(false); setEditTarget(null); }}>
          <form onSubmit={(e) => void saveAssignment(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sa-field"><label>Title</label><input className="sa-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="sa-field"><label>Description</label><textarea className="sa-textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="sa-field"><label>Instructions</label><textarea className="sa-textarea" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} /></div>
            {!editTarget && (
              <div className="sa-field">
                <label>Assigned Class & Subject</label>
                <select
                  className="sa-input"
                  required
                  value={`${form.targetClass}|${form.targetSection}|${form.subject}`}
                  onChange={(e) => {
                    const [cls, sec, sub] = e.target.value.split('|');
                    setForm({ ...form, targetClass: cls, targetSection: sec, subject: sub });
                  }}
                >
                  <option value="||">Select assigned class & subject...</option>
                  {classes.map((c) => (
                    <option key={c.id} value={`${c.className}|${c.section ?? ''}|${c.subject}`}>
                      {c.className}{c.section ? `-${c.section}` : ''} · {c.subject}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="sa-field"><label>Start Date</label><input type="datetime-local" className="sa-input" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></div>
              <div className="sa-field"><label>Due Date</label><input type="datetime-local" className="sa-input" required value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="sa-field"><label>Max Marks</label><input type="number" min="1" className="sa-input" value={form.maxMarks} onChange={(e) => setForm({ ...form, maxMarks: e.target.value })} /></div>
              <div className="sa-field">
                <label>Submission Type</label>
                <select className="sa-input" value={form.submissionType} onChange={(e) => setForm({ ...form, submissionType: e.target.value })}>
                  <option value="TEXT_AND_FILE">Text and File</option>
                  <option value="TEXT">Text Only</option>
                  <option value="FILE">File Upload Only</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="sa-field">
                <label>Late Policy</label>
                <select className="sa-input" value={form.lateSubmissionPolicy} onChange={(e) => setForm({ ...form, lateSubmissionPolicy: e.target.value })}>
                  <option value="DISALLOWED">Disallowed</option>
                  <option value="ALLOWED">Allowed</option>
                  <option value="ALLOWED_WITH_PENALTY">Allowed with Penalty</option>
                </select>
              </div>
              <div className="sa-field">
                <label>Status</label>
                <select className="sa-input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="PUBLISHED">Publish Now</option>
                  <option value="DRAFT">Save Draft</option>
                  {editTarget && <option value="CLOSED">Closed</option>}
                </select>
              </div>
            </div>
            <div className="sa-field">
              <label>Reference Attachment (optional, PDF/DOC/Image)</label>
              <input type="file" onChange={(e) => setRefFile(e.target.files?.[0] ?? null)} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm">
              {editTarget ? 'Update Assignment' : 'Save Assignment'}
            </button>
          </form>
        </Modal>
      )}

      {evalSub && subsTarget && (
        <Modal title={`Evaluate: ${evalSub.student.user.fullName || 'Student'}`} onClose={() => setEvalSub(null)}>
          <form onSubmit={(e) => void evaluate(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sa-field">
              <label>Marks (max {subsTarget.activity.maxMarks ?? 100})</label>
              <input type="number" min="0" max={subsTarget.activity.maxMarks ?? 100} step="0.5" className="sa-input" value={evalForm.score} onChange={(e) => setEvalForm({ ...evalForm, score: e.target.value })} />
            </div>
            <div className="sa-field"><label>Feedback</label><textarea className="sa-textarea" value={evalForm.feedback} onChange={(e) => setEvalForm({ ...evalForm, feedback: e.target.value })} /></div>
            <div className="sa-field">
              <label>Decision</label>
              <select className="sa-input" value={evalForm.status} onChange={(e) => setEvalForm({ ...evalForm, status: e.target.value })}>
                <option value="GRADED">Graded</option>
                <option value="RETURNED">Return for Revision</option>
              </select>
            </div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="checkbox" checked={evalForm.releaseFeedback} onChange={(e) => setEvalForm({ ...evalForm, releaseFeedback: e.target.checked })} />
              Release marks & feedback to student immediately
            </label>
            <button type="submit" className="btn btn-primary sa-btn-sm">Save Evaluation</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
