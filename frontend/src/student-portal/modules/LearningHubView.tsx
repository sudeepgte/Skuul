import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';
import './learning-hub.css';

type Tab = 'OVERVIEW' | 'MATERIALS' | 'ASSIGNMENTS' | 'QUIZZES' | 'GRADES' | 'BOOKMARKS' | 'CALENDAR';

interface QuizQuestionItem {
  id: string;
  questionText: string;
  questionType: 'MULTIPLE_CHOICE' | 'MULTIPLE_SELECT' | 'TRUE_FALSE' | 'SHORT_ANSWER' | 'LONG_ANSWER';
  options: string[];
  marks: number;
  sortOrder: number;
}

interface LearningItem {
  id: string;
  title: string;
  activityType: string;
  subject: string;
  topic?: string | null;
  contentType?: string | null;
  description: string | null;
  instructions?: string | null;
  materialUrl?: string | null;
  attachmentFileId?: string | null;
  maxMarks?: number | null;
  durationMinutes?: number | null;
  lateSubmissionPolicy?: string;
  isBookmarked: boolean;
  teacherName: string;
  startDate: string;
  deadline: string;
  isPastDeadline: boolean;
  maxAttempts: number;
  resultsReleased?: boolean;
  quizAttemptsCount: number;
  quizQuestions?: QuizQuestionItem[];
  latestQuizAttempt?: {
    id: string;
    attemptNumber: number;
    status: string;
    isReleased: boolean;
    score: number | null;
    maxPossibleScore: number | null;
    feedback: string | null;
    submittedAt: string | null;
  } | null;
  submission: {
    status: string;
    submissionText?: string | null;
    attachmentFileId?: string | null;
    isLate?: boolean;
    submittedAt?: string | null;
    score: number | null;
    feedback: string | null;
    feedbackReleased: boolean;
    evaluatedAt?: string | null;
  } | null;
}

interface ProgressStats {
  total: number;
  completed: number;
  pending: number;
  totalMaterials: number;
  totalAssignments: number;
  completedAssignments: number;
  pendingAssignments: number;
  overdueAssignments: number;
  totalQuizzes: number;
  completedQuizzes: number;
  averageQuizScore: number | null;
  bookmarkedCount: number;
  subjectProgress: { subject: string; total: number; completed: number }[];
}

interface CalendarRow {
  id: string;
  title: string;
  activityType: string;
  subject: string;
  deadline: string;
  isPastDeadline: boolean;
  status: string;
}

export function LearningHubView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<Tab>('OVERVIEW');
  const [items, setItems] = useState<LearningItem[]>([]);
  const [calendar, setCalendar] = useState<CalendarRow[]>([]);
  const [progress, setProgress] = useState<ProgressStats>({
    total: 0, completed: 0, pending: 0, totalMaterials: 0, totalAssignments: 0,
    completedAssignments: 0, pendingAssignments: 0, overdueAssignments: 0,
    totalQuizzes: 0, completedQuizzes: 0, averageQuizScore: null, bookmarkedCount: 0, subjectProgress: [],
  });
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [submitTarget, setSubmitTarget] = useState<LearningItem | null>(null);
  const [submissionText, setSubmissionText] = useState('');
  const [submissionFileId, setSubmissionFileId] = useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string | string[]>>({});
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{
        activities: LearningItem[];
        calendar: CalendarRow[];
        progress: ProgressStats;
      }>('/student-portal/learning', accessToken);
      setItems(res.activities);
      setCalendar(res.calendar ?? []);
      setProgress(res.progress);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load learning hub', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!submitTarget || submitTarget.activityType !== 'QUIZ' || secondsLeft === null || secondsLeft <= 0) return;
    const t = window.setInterval(() => setSecondsLeft((s) => (s && s > 0 ? s - 1 : 0)), 1000);
    return () => window.clearInterval(t);
  }, [submitTarget, secondsLeft]);

  const subjects = useMemo(() => Array.from(new Set(items.map((i) => i.subject))).sort(), [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((a) => {
      if (subjectFilter && a.subject !== subjectFilter) return false;
      if (q && !`${a.title} ${a.subject} ${a.teacherName} ${a.description ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, search, subjectFilter]);

  const materials = useMemo(() => filtered.filter((i) => i.activityType === 'MATERIAL'), [filtered]);
  const assignments = useMemo(
    () => filtered.filter((i) => i.activityType === 'ASSIGNMENT' || i.activityType === 'PROJECT' || i.activityType === 'WORKSHEET'),
    [filtered],
  );
  const quizzes = useMemo(() => filtered.filter((i) => i.activityType === 'QUIZ'), [filtered]);
  const bookmarks = useMemo(() => filtered.filter((i) => i.isBookmarked), [filtered]);
  const grades = useMemo(
    () =>
      items.filter(
        (i) =>
          (i.activityType === 'QUIZ' && i.latestQuizAttempt?.isReleased) ||
          (i.activityType !== 'MATERIAL' && i.submission?.feedbackReleased),
      ),
    [items],
  );

  async function toggleBookmark(item: LearningItem) {
    try {
      await apiRequest(`/student-portal/learning/${item.id}/bookmark`, accessToken, {
        method: item.isBookmarked ? 'DELETE' : 'POST',
      });
      onNotify(item.isBookmarked ? 'Bookmark removed' : 'Material bookmarked', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bookmark update failed', 'error');
    }
  }

  async function uploadSubmissionFile(file: File | undefined) {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'SUBMISSION_ATTACHMENT');
      const saved = await apiRequest<{ id: string }>('/files/upload', accessToken, { method: 'POST', body: fd });
      setSubmissionFileId(saved.id);
      onNotify('Submission file attached', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'File upload failed', 'error');
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!submitTarget) return;
    setSubmitting(true);
    try {
      if (submitTarget.activityType === 'QUIZ') {
        const answers = (submitTarget.quizQuestions?.length ?? 0) > 0 ? quizAnswers : { response: submissionText };
        await apiRequest(`/student-portal/learning/${submitTarget.id}/quiz-attempt`, accessToken, {
          method: 'POST',
          body: JSON.stringify({ answers }),
        });
      } else {
        await apiRequest(`/student-portal/learning/${submitTarget.id}/submit`, accessToken, {
          method: 'POST',
          body: JSON.stringify({ submissionText, attachmentFileId: submissionFileId ?? undefined }),
        });
      }
      setSubmitTarget(null);
      setSubmissionText('');
      setSubmissionFileId(null);
      setQuizAnswers({});
      setSecondsLeft(null);
      onNotify('Submitted successfully', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Submission failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  function openSubmitModal(a: LearningItem) {
    setSubmitTarget(a);
    setSubmissionText(a.submission?.submissionText ?? '');
    setSubmissionFileId(a.submission?.attachmentFileId ?? null);
    setQuizAnswers({});
    setSecondsLeft(a.activityType === 'QUIZ' && a.durationMinutes ? a.durationMinutes * 60 : null);
  }

  function renderCard(a: LearningItem) {
    const isMaterial = a.activityType === 'MATERIAL';
    const isQuiz = a.activityType === 'QUIZ';
    const canSubmitLate = a.lateSubmissionPolicy !== 'DISALLOWED';
    const closed = a.isPastDeadline && !canSubmitLate;
    const status = isMaterial
      ? 'PUBLISHED'
      : a.submission?.status ?? (a.quizAttemptsCount > 0 ? 'SUBMITTED' : a.isPastDeadline ? 'OVERDUE' : 'PENDING');

    return (
      <div key={a.id} className="lh-card">
        <div className="lh-card-head">
          <div>
            <strong>{a.title}</strong>
            <div className="lh-card-meta">
              {a.subject} · {a.teacherName}
              {a.contentType ? ` · ${a.contentType}` : ''}
            </div>
          </div>
          <button
            type="button"
            className={`lh-bookmark-btn ${a.isBookmarked ? 'saved' : ''}`}
            onClick={() => void toggleBookmark(a)}
          >
            {a.isBookmarked ? 'Saved' : 'Save'}
          </button>
        </div>
        {a.description && <p style={{ fontSize: '0.82rem', margin: 0, color: '#d7e5e5' }}>{a.description}</p>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: '0.76rem', color: '#b2c6c5' }}>
          <StatusBadge status={status} />
          {!isMaterial && <span>Due: {formatDate(a.deadline)}</span>}
          {isQuiz && a.durationMinutes && <span>{a.durationMinutes} min</span>}
          {a.maxMarks && <span>{a.maxMarks} marks</span>}
        </div>
        <div className="lh-card-actions">
          {a.materialUrl && (
            <a href={a.materialUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm">
              Open Link
            </a>
          )}
          {a.attachmentFileId && (
            <button
              type="button"
              className="btn btn-secondary sa-btn-sm"
              onClick={() => void apiDownload(`/files/${a.attachmentFileId}/download`, accessToken, a.title)}
            >
              Download
            </button>
          )}
          {!isMaterial && (
            <button
              type="button"
              className="btn btn-primary sa-btn-sm"
              disabled={
                closed ||
                (isQuiz && a.quizAttemptsCount >= a.maxAttempts) ||
                a.submission?.status === 'GRADED'
              }
              onClick={() => openSubmitModal(a)}
            >
              {isQuiz
                ? `Attempt (${a.quizAttemptsCount}/${a.maxAttempts})`
                : a.submission?.status === 'GRADED'
                  ? 'Evaluated'
                  : a.submission?.status === 'RETURNED'
                    ? 'Resubmit'
                    : a.submission?.status === 'SUBMITTED' || a.submission?.status === 'LATE'
                      ? 'Update'
                      : closed
                        ? 'Closed'
                        : 'Submit'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="lh-wrap">
      <div className="lh-kpi-grid">
        <div className="lh-kpi"><div className="lh-kpi-val">{progress.totalMaterials}</div><div className="lh-kpi-label">Materials</div></div>
        <div className="lh-kpi"><div className="lh-kpi-val">{progress.totalAssignments}</div><div className="lh-kpi-label">Assignments</div></div>
        <div className="lh-kpi accent"><div className="lh-kpi-val">{progress.completedAssignments}</div><div className="lh-kpi-label">Completed</div></div>
        <div className="lh-kpi"><div className="lh-kpi-val">{progress.pendingAssignments}</div><div className="lh-kpi-label">Pending</div></div>
        <div className={`lh-kpi ${progress.overdueAssignments > 0 ? 'warn' : ''}`}><div className="lh-kpi-val">{progress.overdueAssignments}</div><div className="lh-kpi-label">Overdue</div></div>
        <div className="lh-kpi"><div className="lh-kpi-val">{progress.completedQuizzes}/{progress.totalQuizzes}</div><div className="lh-kpi-label">Quizzes</div></div>
        <div className="lh-kpi accent"><div className="lh-kpi-val">{progress.averageQuizScore !== null ? `${progress.averageQuizScore}%` : '—'}</div><div className="lh-kpi-label">Avg Quiz Score</div></div>
        <div className="lh-kpi"><div className="lh-kpi-val">{progress.bookmarkedCount}</div><div className="lh-kpi-label">Bookmarked</div></div>
      </div>

      <div className="lh-tabs" role="tablist">
        {(
          [
            ['OVERVIEW', 'Overview'],
            ['MATERIALS', `Materials (${materials.length})`],
            ['ASSIGNMENTS', `Assignments (${assignments.length})`],
            ['QUIZZES', `Quizzes (${quizzes.length})`],
            ['GRADES', `Grades & Feedback (${grades.length})`],
            ['BOOKMARKS', `Bookmarks (${bookmarks.length})`],
            ['CALENDAR', 'Calendar'],
          ] as [Tab, string][]
        ).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={`lh-tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>

      {(tab === 'MATERIALS' || tab === 'ASSIGNMENTS' || tab === 'QUIZZES' || tab === 'BOOKMARKS') && (
        <div className="lh-toolbar">
          <input className="sa-input" style={{ flex: '1 1 240px', maxWidth: 360 }} placeholder="Search title, subject, or teacher…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="sa-select" style={{ maxWidth: 200 }} value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
            <option value="">All Subjects</option>
            {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      )}

      {tab === 'OVERVIEW' && (
        <div className="sa-grid-2">
          <div className="sa-panel">
            <h3 className="sa-panel-title" style={{ marginBottom: 12 }}>Subject-Wise Progress</h3>
            {progress.subjectProgress.length === 0 ? (
              <EmptyState title="No learning tasks yet" description="Assigned materials, assignments, and quizzes will appear here automatically." />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {progress.subjectProgress.map((sp) => {
                  const pct = sp.total > 0 ? Math.round((sp.completed / sp.total) * 100) : 0;
                  return (
                    <div key={sp.subject}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                        <strong>{sp.subject}</strong>
                        <span style={{ color: '#b2c6c5' }}>{sp.completed}/{sp.total} ({pct}%)</span>
                      </div>
                      <div className="lh-bar-track"><div className="lh-bar-fill" style={{ width: `${pct}%` }} /></div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <div className="sa-panel">
            <h3 className="sa-panel-title" style={{ marginBottom: 12 }}>Upcoming Deadlines</h3>
            {calendar.length === 0 ? (
              <EmptyState title="No deadlines" description="Upcoming assignment and quiz deadlines show here." />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {calendar.slice(0, 5).map((c) => (
                  <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem' }}>
                    <div><strong>{c.title}</strong><div className="lh-card-meta">{c.subject} · {formatDate(c.deadline)}</div></div>
                    <StatusBadge status={c.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'MATERIALS' && (materials.length === 0 ? <EmptyState title="No materials found" description="Published resources for your class and section appear here." /> : <div className="lh-card-grid">{materials.map(renderCard)}</div>)}
      {tab === 'ASSIGNMENTS' && (assignments.length === 0 ? <EmptyState title="No assignments found" description="Assignments assigned to your class appear here." /> : <div className="lh-card-grid">{assignments.map(renderCard)}</div>)}
      {tab === 'QUIZZES' && (quizzes.length === 0 ? <EmptyState title="No quizzes found" description="Published quizzes assigned to your class appear here." /> : <div className="lh-card-grid">{quizzes.map(renderCard)}</div>)}
      {tab === 'BOOKMARKS' && (bookmarks.length === 0 ? <EmptyState title="No bookmarks yet" description="Click Save on any material, assignment, or quiz to keep it here." /> : <div className="lh-card-grid">{bookmarks.map(renderCard)}</div>)}

      {tab === 'GRADES' && (
        <div className="sa-panel">
          <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Released Grades &amp; Teacher Feedback</h3>
          {grades.length === 0 ? (
            <EmptyState title="No released grades yet" description="Marks and feedback appear here only after your teacher releases them." />
          ) : (
            <table className="sa-table">
              <thead><tr><th>Activity</th><th>Type</th><th>Subject</th><th>Score</th><th>Feedback</th></tr></thead>
              <tbody>
                {grades.map((g) => {
                  const isQuiz = g.activityType === 'QUIZ';
                  const score = isQuiz
                    ? `${g.latestQuizAttempt?.score ?? 0}/${g.latestQuizAttempt?.maxPossibleScore ?? g.maxMarks ?? 0}`
                    : `${g.submission?.score ?? 0}/${g.maxMarks ?? 100}`;
                  const fb = isQuiz ? g.latestQuizAttempt?.feedback : g.submission?.feedback;
                  return (
                    <tr key={g.id}>
                      <td><strong>{g.title}</strong></td>
                      <td>{g.activityType}</td>
                      <td>{g.subject}</td>
                      <td><strong>{score}</strong></td>
                      <td>{fb || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'CALENDAR' && (
        <div className="sa-panel">
          <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Learning Calendar &amp; Deadlines</h3>
          {calendar.length === 0 ? (
            <EmptyState title="No scheduled deadlines" description="Upcoming assignments and quizzes appear here chronologically." />
          ) : (
            <table className="sa-table">
              <thead><tr><th>Deadline</th><th>Activity</th><th>Type</th><th>Subject</th><th>Status</th></tr></thead>
              <tbody>
                {calendar.map((c) => (
                  <tr key={c.id}>
                    <td>{formatDate(c.deadline)}</td>
                    <td><strong>{c.title}</strong></td>
                    <td>{c.activityType}</td>
                    <td>{c.subject}</td>
                    <td><StatusBadge status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {submitTarget && (
        <Modal
          title={`${submitTarget.activityType === 'QUIZ' ? 'Quiz' : 'Submit'}: ${submitTarget.title}`}
          onClose={() => { setSubmitTarget(null); setSecondsLeft(null); }}
        >
          <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {submitTarget.activityType === 'QUIZ' && secondsLeft !== null && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="lh-card-meta">Questions: {submitTarget.quizQuestions?.length ?? 0}</span>
                <span className="lh-quiz-timer">
                  {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')} remaining
                </span>
              </div>
            )}
            {submitTarget.instructions && <p style={{ fontSize: '0.84rem', margin: 0, color: '#d7e5e5' }}>{submitTarget.instructions}</p>}

            {submitTarget.activityType === 'QUIZ' && (submitTarget.quizQuestions?.length ?? 0) > 0 ? (
              submitTarget.quizQuestions!.map((q, idx) => (
                <div key={q.id} className="lh-q-card">
                  <div style={{ fontSize: '0.86rem', fontWeight: 700 }}>
                    Q{idx + 1}. {q.questionText} <span className="lh-card-meta">({q.marks} pts)</span>
                  </div>
                  {(q.questionType === 'MULTIPLE_CHOICE' || q.questionType === 'TRUE_FALSE') && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {(q.questionType === 'TRUE_FALSE' && q.options.length === 0 ? ['True', 'False'] : q.options).map((opt) => (
                        <label key={opt} style={{ display: 'flex', gap: 8, fontSize: '0.84rem', alignItems: 'center' }}>
                          <input
                            type="radio"
                            name={q.id}
                            checked={quizAnswers[q.id] === opt}
                            onChange={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          />
                          {opt}
                        </label>
                      ))}
                    </div>
                  )}
                  {(q.questionType === 'SHORT_ANSWER' || q.questionType === 'LONG_ANSWER') && (
                    <textarea
                      className="sa-textarea"
                      value={typeof quizAnswers[q.id] === 'string' ? (quizAnswers[q.id] as string) : ''}
                      onChange={(e) => setQuizAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    />
                  )}
                </div>
              ))
            ) : (
              <>
                <div className="sa-field">
                  <label>Written Response</label>
                  <textarea className="sa-textarea" rows={5} value={submissionText} onChange={(e) => setSubmissionText(e.target.value)} placeholder="Type your answer or submission notes…" />
                </div>
                {submitTarget.activityType !== 'QUIZ' && (
                  <div className="sa-field">
                    <label>Attach File (PDF, Doc, Image, ZIP)</label>
                    <input className="sa-input" type="file" onChange={(e) => void uploadSubmissionFile(e.target.files?.[0])} />
                    {submissionFileId && <span style={{ fontSize: '0.76rem', color: '#35c99a' }}>Attachment ready</span>}
                  </div>
                )}
              </>
            )}

            <button type="submit" className="btn btn-primary sa-btn-sm" disabled={submitting}>
              {submitting ? 'Submitting…' : submitTarget.activityType === 'QUIZ' ? 'Submit Quiz' : 'Submit Assignment'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
