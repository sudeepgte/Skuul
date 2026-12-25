import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';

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
  teacherName: string;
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
  } | null;
  submission: {
    status: string;
    score: number | null;
    feedback: string | null;
    feedbackReleased: boolean;
  } | null;
}

export function LearningHubView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [items, setItems] = useState<LearningItem[]>([]);
  const [progress, setProgress] = useState({ total: 0, completed: 0, pending: 0 });
  const [submitTarget, setSubmitTarget] = useState<LearningItem | null>(null);
  const [submissionText, setSubmissionText] = useState('');
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string | string[]>>({});
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ activities: LearningItem[]; progress: typeof progress }>(
        '/student-portal/learning',
        accessToken,
      );
      setItems(res.activities);
      setProgress(res.progress);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load learning hub', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!submitTarget) return;
    setSubmitting(true);
    try {
      if (submitTarget.activityType === 'QUIZ') {
        const answers =
          (submitTarget.quizQuestions?.length ?? 0) > 0
            ? quizAnswers
            : { response: submissionText };
        await apiRequest(`/student-portal/learning/${submitTarget.id}/quiz-attempt`, accessToken, {
          method: 'POST',
          body: JSON.stringify({ answers }),
        });
      } else {
        await apiRequest(`/student-portal/learning/${submitTarget.id}/submit`, accessToken, {
          method: 'POST',
          body: JSON.stringify({ submissionText }),
        });
      }
      setSubmitTarget(null);
      setSubmissionText('');
      setQuizAnswers({});
      onNotify('Submitted successfully', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Submission failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="sa-panel">
      <div className="sa-kpi-grid" style={{ marginBottom: 16 }}>
        <div className="sa-kpi-card" style={{ cursor: 'default' }}>
          <div className="sa-kpi-label">Total</div>
          <div className="sa-kpi-val">{progress.total}</div>
        </div>
        <div className="sa-kpi-card" style={{ cursor: 'default' }}>
          <div className="sa-kpi-label">Completed</div>
          <div className="sa-kpi-val">{progress.completed}</div>
        </div>
        <div className="sa-kpi-card" style={{ cursor: 'default' }}>
          <div className="sa-kpi-label">Pending</div>
          <div className="sa-kpi-val">{progress.pending}</div>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No assignments available"
          description="Teacher-created materials, assignments, and quizzes for your class and section appear here automatically."
        />
      ) : (
        <table className="sa-table">
          <thead>
            <tr>
              <th>Activity</th>
              <th>Subject</th>
              <th>Teacher</th>
              <th>Deadline / Type</th>
              <th>Status / Result</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {items.map((a) => {
              const isMaterial = a.activityType === 'MATERIAL';
              const isQuiz = a.activityType === 'QUIZ';
              const releasedResult = isQuiz
                ? a.latestQuizAttempt?.isReleased
                  ? `${a.latestQuizAttempt.score ?? 0}/${a.latestQuizAttempt.maxPossibleScore ?? a.maxMarks ?? 0}`
                  : null
                : a.submission?.feedbackReleased
                  ? `${a.submission.score ?? 0}/${a.maxMarks ?? 100}`
                  : null;
              const feedbackText = isQuiz
                ? a.latestQuizAttempt?.isReleased
                  ? a.latestQuizAttempt.feedback
                  : null
                : a.submission?.feedbackReleased
                  ? a.submission.feedback
                  : null;

              return (
                <tr key={a.id}>
                  <td>
                    <strong>{a.title}</strong>
                    <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                      {a.activityType}
                      {a.contentType ? ` · ${a.contentType}` : ''}
                      {a.topic ? ` · ${a.topic}` : ''}
                    </div>
                    {a.description && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                        {a.description}
                      </div>
                    )}
                  </td>
                  <td>{a.subject}</td>
                  <td>{a.teacherName}</td>
                  <td>{isMaterial ? 'Resource' : formatDate(a.deadline)}</td>
                  <td>
                    {isMaterial ? (
                      <StatusBadge status="PUBLISHED" />
                    ) : (
                      <StatusBadge
                        status={a.submission?.status ?? (a.quizAttemptsCount > 0 ? 'SUBMITTED' : 'PENDING')}
                      />
                    )}
                    {releasedResult && (
                      <div style={{ fontSize: '0.78rem', marginTop: 4 }}>
                        <strong>Marks: {releasedResult}</strong>
                        {feedbackText && <div style={{ color: 'var(--muted)' }}>{feedbackText}</div>}
                      </div>
                    )}
                  </td>
                  <td>
                    {isMaterial ? (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {a.materialUrl && (
                          <a
                            href={a.materialUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-secondary sa-btn-sm"
                          >
                            Open Link
                          </a>
                        )}
                        {a.attachmentFileId && (
                          <button
                            type="button"
                            className="btn btn-primary sa-btn-sm"
                            onClick={() =>
                              void apiDownload(
                                `/files/${a.attachmentFileId}/download`,
                                accessToken,
                                `${a.title}.pdf`,
                              ).catch((err) =>
                                onNotify(
                                  err instanceof Error ? err.message : 'Download failed',
                                  'error',
                                ),
                              )
                            }
                          >
                            Download
                          </button>
                        )}
                      </div>
                    ) : a.isPastDeadline ? (
                      <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Deadline Passed</span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary sa-btn-sm"
                        disabled={
                          (isQuiz && a.quizAttemptsCount >= a.maxAttempts) ||
                          a.submission?.status === 'GRADED'
                        }
                        onClick={() => {
                          setSubmitTarget(a);
                          setSubmissionText('');
                          setQuizAnswers({});
                        }}
                      >
                        {isQuiz
                          ? `Attempt (${a.quizAttemptsCount}/${a.maxAttempts})`
                          : a.submission?.status === 'GRADED'
                            ? 'Evaluated'
                            : a.submission?.status === 'RETURNED'
                              ? 'Resubmit'
                              : a.submission?.status === 'SUBMITTED' || a.submission?.status === 'LATE'
                                ? 'Update Submission'
                                : 'Submit'}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {submitTarget && (
        <Modal
          title={`${submitTarget.activityType === 'QUIZ' ? 'Quiz' : 'Submit'}: ${submitTarget.title}`}
          onClose={() => setSubmitTarget(null)}
        >
          <form onSubmit={(e) => void submit(e)}>
            {submitTarget.instructions && (
              <div style={{ fontSize: '0.84rem', marginBottom: 12, color: 'var(--muted)' }}>
                {submitTarget.instructions}
              </div>
            )}

            {submitTarget.activityType === 'QUIZ' && (submitTarget.quizQuestions?.length ?? 0) > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {submitTarget.quizQuestions!.map((q, idx) => (
                  <div
                    key={q.id}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      border: '1px solid rgba(255,255,255,0.12)',
                    }}
                  >
                    <div style={{ fontWeight: 600, marginBottom: 8 }}>
                      Q{idx + 1}. {q.questionText}{' '}
                      <span style={{ fontSize: '0.75rem', opacity: 0.7 }}>({q.marks} marks)</span>
                    </div>

                    {(q.questionType === 'MULTIPLE_CHOICE' || q.questionType === 'TRUE_FALSE') && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {(q.questionType === 'TRUE_FALSE' ? ['True', 'False'] : q.options || []).map(
                          (opt) => (
                            <label key={opt} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                              <input
                                type="radio"
                                name={`q-${q.id}`}
                                value={opt}
                                checked={quizAnswers[q.id] === opt}
                                onChange={() => setQuizAnswers((p) => ({ ...p, [q.id]: opt }))}
                                required
                              />
                              <span>{opt}</span>
                            </label>
                          ),
                        )}
                      </div>
                    )}

                    {q.questionType === 'MULTIPLE_SELECT' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {(q.options || []).map((opt) => {
                          const curr = Array.isArray(quizAnswers[q.id])
                            ? (quizAnswers[q.id] as string[])
                            : [];
                          const checked = curr.includes(opt);
                          return (
                            <label key={opt} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const next = checked
                                    ? curr.filter((x) => x !== opt)
                                    : [...curr, opt];
                                  setQuizAnswers((p) => ({ ...p, [q.id]: next }));
                                }}
                              />
                              <span>{opt}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {(q.questionType === 'SHORT_ANSWER' || q.questionType === 'LONG_ANSWER') && (
                      <textarea
                        className="sa-textarea"
                        required
                        placeholder="Write your answer..."
                        value={typeof quizAnswers[q.id] === 'string' ? (quizAnswers[q.id] as string) : ''}
                        onChange={(e) => setQuizAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                      />
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="sa-field">
                <label>Your Answer / Submission</label>
                <textarea
                  className="sa-textarea"
                  required
                  value={submissionText}
                  onChange={(e) => setSubmissionText(e.target.value)}
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary sa-btn-sm"
              style={{ marginTop: 12 }}
            >
              {submitting ? 'Submitting...' : 'Submit Work'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
