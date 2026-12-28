import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';
import type { TeacherClassSummary } from '../types';

interface QuizSummary {
  id: string;
  title: string;
  subject: string;
  targetClass: string;
  targetSection: string | null;
  durationMinutes: number | null;
  maxMarks: number | null;
  maxAttempts: number;
  deadline: string;
  status: string;
  resultsReleased: boolean;
  _count: { quizQuestions: number; quizAttempts: number };
}

interface QuizAttemptRow {
  id: string;
  attemptNumber: number;
  status: string;
  autoScore: number | null;
  manualScore: number | null;
  score: number | null;
  maxPossibleScore: number | null;
  isReleased: boolean;
  feedback?: string | null;
  submittedAt: string | null;
  answers: Record<string, unknown>;
  student: { user: { fullName: string | null } };
}

interface QuizDetail {
  id: string;
  title: string;
  subject: string;
  maxMarks: number | null;
  status: string;
  resultsReleased: boolean;
  quizQuestions: {
    id: string;
    questionText: string;
    questionType: string;
    options: string[];
    correctAnswer: unknown;
    explanation?: string | null;
    marks: number;
  }[];
  quizAttempts: QuizAttemptRow[];
}

type StatusTab = 'ALL' | 'PUBLISHED' | 'DRAFT' | 'COMPLETED';

export function QuizManagerView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [classes, setClasses] = useState<TeacherClassSummary[]>([]);
  const [tab, setTab] = useState<StatusTab>('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<QuizDetail | null>(null);
  const [reviewAttempt, setReviewAttempt] = useState<QuizAttemptRow | null>(null);
  const [reviewScores, setReviewScores] = useState<Record<string, string>>({});
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [reviewRelease, setReviewRelease] = useState(true);
  const [qForm, setQForm] = useState({
    questionText: '',
    questionType: 'MULTIPLE_CHOICE',
    optionsText: 'Option A, Option B, Option C, Option D',
    correctAnswer: 'Option A',
    explanation: '',
    marks: '2',
  });

  const nowIso = new Date().toISOString().slice(0, 16);
  const nextWeekIso = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16);
  const [form, setForm] = useState({
    title: '',
    description: '',
    instructions: '',
    subject: '',
    targetClass: '',
    targetSection: '',
    startDate: nowIso,
    deadline: nextWeekIso,
    durationMinutes: '30',
    maxAttempts: '1',
    resultReleasePolicy: 'MANUAL',
    status: 'DRAFT',
  });

  const load = useCallback(async () => {
    try {
      const [qRes, cRes] = await Promise.all([
        apiRequest<{ quizzes: QuizSummary[] }>('/teacher-portal/quizzes', accessToken),
        apiRequest<{ classes: TeacherClassSummary[] }>('/teacher-portal/classes', accessToken),
      ]);
      setQuizzes(qRes.quizzes);
      setClasses(cRes.classes);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load quizzes', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    return quizzes.filter((q) => {
      if (tab === 'PUBLISHED' && !['PUBLISHED', 'ACTIVE', 'SCHEDULED'].includes(q.status)) return false;
      if (tab === 'DRAFT' && q.status !== 'DRAFT') return false;
      if (tab === 'COMPLETED' && !['CLOSED', 'EVALUATED', 'RESULTS_RELEASED'].includes(q.status)) return false;
      return true;
    });
  }, [quizzes, tab]);

  async function openQuiz(id: string) {
    try {
      const res = await apiRequest<QuizDetail>(`/teacher-portal/quizzes/${id}`, accessToken);
      setSelected(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load quiz details', 'error');
    }
  }

  async function createQuiz(e: FormEvent) {
    e.preventDefault();
    try {
      const created = await apiRequest<{ id: string }>('/teacher-portal/quizzes', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          targetSection: form.targetSection || undefined,
          startDate: new Date(form.startDate).toISOString(),
          deadline: new Date(form.deadline).toISOString(),
          durationMinutes: Number(form.durationMinutes) || 30,
          maxAttempts: Number(form.maxAttempts) || 1,
        }),
      });
      setCreateOpen(false);
      setForm((p) => ({ ...p, title: '', description: '', instructions: '' }));
      onNotify('Quiz created — add questions and publish when ready', 'success');
      await load();
      await openQuiz(created.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create quiz', 'error');
    }
  }

  async function addQuestion(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    try {
      const options =
        qForm.questionType === 'TRUE_FALSE'
          ? ['True', 'False']
          : qForm.questionType === 'MULTIPLE_CHOICE' || qForm.questionType === 'MULTIPLE_SELECT'
            ? qForm.optionsText.split(',').map((s) => s.trim()).filter(Boolean)
            : [];
      const correctAnswer =
        qForm.questionType === 'MULTIPLE_SELECT'
          ? qForm.correctAnswer.split(',').map((s) => s.trim()).filter(Boolean)
          : qForm.correctAnswer.trim();

      await apiRequest(`/teacher-portal/quizzes/${selected.id}/questions`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          questionText: qForm.questionText,
          questionType: qForm.questionType,
          options,
          correctAnswer,
          explanation: qForm.explanation.trim() || undefined,
          marks: Number(qForm.marks) || 1,
        }),
      });
      setQForm((p) => ({ ...p, questionText: '', explanation: '' }));
      onNotify('Question added', 'success');
      await openQuiz(selected.id);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add question', 'error');
    }
  }

  async function deleteQuestion(questionId: string) {
    if (!selected) return;
    try {
      await apiRequest(`/teacher-portal/quizzes/${selected.id}/questions/${questionId}`, accessToken, { method: 'DELETE' });
      onNotify('Question removed', 'success');
      await openQuiz(selected.id);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to remove question', 'error');
    }
  }

  async function submitAttemptReview(e: FormEvent) {
    e.preventDefault();
    if (!selected || !reviewAttempt) return;
    try {
      const subjective = selected.quizQuestions.filter(
        (q) => q.questionType === 'SHORT_ANSWER' || q.questionType === 'LONG_ANSWER',
      );
      const questionReviews = subjective.map((q) => ({
        questionId: q.id,
        awardedMarks: Number(reviewScores[q.id] ?? '0'),
      }));
      await apiRequest(
        `/teacher-portal/quizzes/${selected.id}/attempts/${reviewAttempt.id}/review`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            questionReviews,
            feedback: reviewFeedback,
            releaseResult: reviewRelease,
          }),
        },
      );
      setReviewAttempt(null);
      onNotify('Attempt graded', 'success');
      await openQuiz(selected.id);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to review attempt', 'error');
    }
  }

  async function releaseResults(quizId: string) {
    try {
      const res = await apiRequest<{ releasedCount: number }>(`/teacher-portal/quizzes/${quizId}/release-results`, accessToken, { method: 'POST' });
      onNotify(`Released results for ${res.releasedCount} attempt(s)`, 'success');
      await load();
      if (selected?.id === quizId) await openQuiz(quizId);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to release results', 'error');
    }
  }

  async function setQuizStatus(quizId: string, status: string, msg: string) {
    try {
      await apiRequest(`/teacher-portal/quizzes/${quizId}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify(msg, 'success');
      await load();
      if (selected?.id === quizId) await openQuiz(quizId);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update quiz status', 'error');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sa-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 className="sa-panel-title">Quiz Manager ({quizzes.length})</h3>
          <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setCreateOpen(true)}>
            Create Quiz
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {(['ALL', 'PUBLISHED', 'DRAFT', 'COMPLETED'] as StatusTab[]).map((k) => (
            <button key={k} type="button" className={`sa-tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
              {k === 'ALL' ? 'All' : k === 'PUBLISHED' ? 'Published' : k === 'DRAFT' ? 'Drafts' : 'Completed'}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No quizzes found"
            description="Build formal classroom quizzes with objective or subjective questions. Practice quizzes are managed separately by Super Admin."
          />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="sa-table">
              <thead>
                <tr><th>Title</th><th>Class / Subject</th><th>Questions</th><th>Attempts</th><th>Duration</th><th>Deadline</th><th>Status</th><th>Action</th></tr>
              </thead>
              <tbody>
                {filtered.map((q) => (
                  <tr key={q.id}>
                    <td><strong>{q.title}</strong></td>
                    <td>{q.targetClass}{q.targetSection ? `-${q.targetSection}` : ''} · {q.subject}</td>
                    <td>{q._count.quizQuestions}</td>
                    <td>{q._count.quizAttempts}</td>
                    <td>{q.durationMinutes ?? 30} min</td>
                    <td>{formatDate(q.deadline)}</td>
                    <td><StatusBadge status={q.status} /></td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void openQuiz(q.id)}>Manage</button>
                      {q.status === 'DRAFT' && (
                        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void setQuizStatus(q.id, 'PUBLISHED', 'Quiz published to students')}>Publish</button>
                      )}
                      {(q.status === 'PUBLISHED' || q.status === 'ACTIVE') && (
                        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void setQuizStatus(q.id, 'CLOSED', 'Quiz closed')}>Close</button>
                      )}
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void releaseResults(q.id)}>Release Results</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <div className="sa-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
            <h3 className="sa-panel-title">Quiz: {selected.title} ({selected.quizQuestions.length} Questions · {selected.maxMarks ?? 0} Marks)</h3>
            <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setSelected(null)}>Close</button>
          </div>

          <form onSubmit={(e) => void addQuestion(e)} style={{ marginBottom: 16, padding: 12, borderRadius: 10, border: '1px solid rgba(255,255,255,0.1)', display: 'grid', gap: 8 }}>
            <strong>Add Question</strong>
            <input className="sa-input" required placeholder="Question text..." value={qForm.questionText} onChange={(e) => setQForm({ ...qForm, questionText: e.target.value })} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 120px', gap: 8 }}>
              <select className="sa-input" value={qForm.questionType} onChange={(e) => setQForm({ ...qForm, questionType: e.target.value })}>
                <option value="MULTIPLE_CHOICE">Multiple Choice</option>
                <option value="MULTIPLE_SELECT">Multiple Select</option>
                <option value="TRUE_FALSE">True / False</option>
                <option value="SHORT_ANSWER">Short Answer</option>
                <option value="LONG_ANSWER">Long Answer</option>
              </select>
              <input className="sa-input" placeholder="Correct answer (or comma-sep)" value={qForm.correctAnswer} onChange={(e) => setQForm({ ...qForm, correctAnswer: e.target.value })} />
              <input className="sa-input" type="number" min="0.5" step="0.5" value={qForm.marks} onChange={(e) => setQForm({ ...qForm, marks: e.target.value })} />
            </div>
            {(qForm.questionType === 'MULTIPLE_CHOICE' || qForm.questionType === 'MULTIPLE_SELECT') && (
              <input className="sa-input" placeholder="Comma-separated options..." value={qForm.optionsText} onChange={(e) => setQForm({ ...qForm, optionsText: e.target.value })} />
            )}
            <input className="sa-input" placeholder="Explanation (shown after results are released, optional)" value={qForm.explanation} onChange={(e) => setQForm({ ...qForm, explanation: e.target.value })} />
            <div><button type="submit" className="btn btn-primary sa-btn-sm">Add Question</button></div>
          </form>

          {selected.quizQuestions.length > 0 && (
            <div style={{ overflowX: 'auto', marginBottom: 16 }}>
              <table className="sa-table">
                <thead><tr><th>#</th><th>Question</th><th>Type</th><th>Marks</th><th>Answer Key</th><th>Action</th></tr></thead>
                <tbody>
                  {selected.quizQuestions.map((q, idx) => (
                    <tr key={q.id}>
                      <td>{idx + 1}</td>
                      <td>{q.questionText}</td>
                      <td>{q.questionType}</td>
                      <td>{q.marks}</td>
                      <td>{Array.isArray(q.correctAnswer) ? q.correctAnswer.join(', ') : String(q.correctAnswer ?? '—')}</td>
                      <td><button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void deleteQuestion(q.id)}>Delete</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h4 style={{ marginBottom: 8 }}>Student Attempts ({selected.quizAttempts.length})</h4>
          {selected.quizAttempts.length === 0 ? (
            <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>No student attempts yet.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="sa-table">
                <thead><tr><th>Student</th><th>Attempt</th><th>Status</th><th>Auto</th><th>Manual</th><th>Total</th><th>Released</th><th>Action</th></tr></thead>
                <tbody>
                  {selected.quizAttempts.map((a) => (
                    <tr key={a.id}>
                      <td><strong>{a.student.user.fullName || 'Student'}</strong></td>
                      <td>#{a.attemptNumber}</td>
                      <td><StatusBadge status={a.status} /></td>
                      <td>{a.autoScore ?? '—'}</td>
                      <td>{a.manualScore ?? '—'}</td>
                      <td>{a.score ?? '—'}/{a.maxPossibleScore ?? selected.maxMarks ?? 0}</td>
                      <td>{a.isReleased ? 'Yes' : 'No'}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary sa-btn-sm"
                          onClick={() => {
                            setReviewAttempt(a);
                            setReviewScores({});
                            setReviewFeedback(a.feedback ?? '');
                            setReviewRelease(true);
                          }}
                        >
                          Review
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

      {reviewAttempt && selected && (
        <Modal title={`Review Attempt #${reviewAttempt.attemptNumber}: ${reviewAttempt.student.user.fullName || 'Student'}`} onClose={() => setReviewAttempt(null)}>
          <form onSubmit={(e) => void submitAttemptReview(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {selected.quizQuestions
              .filter((q) => q.questionType === 'SHORT_ANSWER' || q.questionType === 'LONG_ANSWER')
              .map((q) => (
                <div key={q.id} style={{ padding: 10, borderRadius: 10, border: '1px solid rgba(255,255,255,0.1)' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{q.questionText} (max {q.marks})</div>
                  <div style={{ fontSize: '0.8rem', margin: '6px 0', color: '#BFD2D5' }}>
                    Student answer: {String(reviewAttempt.answers[q.id] ?? '—')}
                  </div>
                  <input
                    className="sa-input"
                    type="number"
                    min="0"
                    max={q.marks}
                    step="0.5"
                    placeholder={`Marks (0–${q.marks})`}
                    value={reviewScores[q.id] ?? ''}
                    onChange={(e) => setReviewScores((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  />
                </div>
              ))}
            <div className="sa-field"><label>Overall Feedback</label><textarea className="sa-textarea" value={reviewFeedback} onChange={(e) => setReviewFeedback(e.target.value)} /></div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="checkbox" checked={reviewRelease} onChange={(e) => setReviewRelease(e.target.checked)} />
              Release result to student immediately
            </label>
            <button type="submit" className="btn btn-primary sa-btn-sm">Save Grade</button>
          </form>
        </Modal>
      )}

      {createOpen && (
        <Modal title="Create Quiz" onClose={() => setCreateOpen(false)}>
          <form onSubmit={(e) => void createQuiz(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sa-field"><label>Title</label><input className="sa-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="sa-field"><label>Description</label><textarea className="sa-textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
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
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="sa-field"><label>Start Date</label><input type="datetime-local" className="sa-input" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></div>
              <div className="sa-field"><label>End Date</label><input type="datetime-local" className="sa-input" required value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <div className="sa-field"><label>Duration (min)</label><input type="number" min="1" className="sa-input" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} /></div>
              <div className="sa-field"><label>Max Attempts</label><input type="number" min="1" className="sa-input" value={form.maxAttempts} onChange={(e) => setForm({ ...form, maxAttempts: e.target.value })} /></div>
              <div className="sa-field">
                <label>Result Policy</label>
                <select className="sa-input" value={form.resultReleasePolicy} onChange={(e) => setForm({ ...form, resultReleasePolicy: e.target.value })}>
                  <option value="MANUAL">Manual Release</option>
                  <option value="IMMEDIATE">Immediate (Obj)</option>
                  <option value="AFTER_CLOSE">After Close</option>
                </select>
              </div>
            </div>
            <div className="sa-field">
              <label>Initial Status</label>
              <select className="sa-input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="DRAFT">Save Draft (add questions first)</option>
                <option value="PUBLISHED">Publish Now</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Create Quiz</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
