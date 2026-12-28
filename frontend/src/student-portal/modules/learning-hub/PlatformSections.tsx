import { useState } from 'react';
import { apiDownload, apiRequest } from '../../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../../school-admin/components/ui';

export interface PlatformResource {
  id: string;
  title: string;
  description: string;
  resourceType: string;
  subjectName: string;
  topic: string | null;
  chapter: string | null;
  difficulty: string;
  durationMinutes: number | null;
  videoUrl: string | null;
  externalUrl: string | null;
  attachmentFileId: string | null;
  contentBody: string | null;
  isFeatured: boolean;
  isBookmarked?: boolean;
  authorName: string | null;
  recommendationReason?: string;
  progress?: {
    openCount: number;
    videoPositionSec: number;
    isCompleted: boolean;
    lastOpenedAt: string;
  } | null;
}

export interface PracticeQuiz {
  id: string;
  title: string;
  description: string | null;
  instructions: string | null;
  subjectName: string;
  topic: string | null;
  difficulty: string;
  durationMinutes: number | null;
  maxAttempts: number;
  passPercent: number;
  questionCount: number;
  attemptsCount: number;
  latestAttempt: {
    attemptNumber: number;
    score: number | null;
    maxPossibleScore: number | null;
    percentage: number | null;
    passed: boolean | null;
    submittedAt: string | null;
  } | null;
}

export interface SkillPathway {
  id: string;
  title: string;
  description: string;
  categoryName: string;
  difficulty: string;
  estimatedMinutes: number | null;
  myProgress: {
    status: string;
    completedStepsCount: number;
    totalStepsCount: number;
    percentComplete: number;
  } | null;
  steps: {
    id: string;
    title: string;
    description: string | null;
    stepType: string;
    resource?: { id: string; title: string; resourceType: string } | null;
    practiceQuiz?: { id: string; title: string } | null;
    isRequired: boolean;
    isCompleted: boolean;
  }[];
}

export interface StudentCourse {
  id: string;
  title: string;
  shortDescription?: string | null;
  description: string;
  subjectName: string;
  difficulty: string;
  estimatedMinutes: number | null;
  instructorName?: string | null;
  language?: string | null;
  skillsGained?: string[];
  prerequisites?: string[];
  isFeatured: boolean;
  modules: {
    id: string;
    title: string;
    description: string | null;
    sortOrder: number;
    lessons: {
      id: string;
      title: string;
      description: string | null;
      contentType: string;
      videoUrl: string | null;
      externalUrl: string | null;
      contentBody: string | null;
      durationMinutes: number | null;
      sortOrder: number;
    }[];
  }[];
  enrollment: {
    id: string;
    status: string;
    completedLessonIds: string[];
    completedLessonsCount: number;
    totalLessonsCount: number;
  } | null;
}

export interface CareerItem {
  id: string;
  title: string;
  categoryName: string;
  summary: string;
  description: string;
  responsibilities: string[];
  requiredSkills: string[];
  relatedSubjects: string[];
  educationPathways: string[];
  suggestedProjects?: string[];
  certifications?: string[];
  careerOpportunities?: string[];
  isBookmarked: boolean;
}

export function PracticeQuizzesSection({
  quizzes,
  accessToken,
  onRefresh,
  onNotify,
}: {
  quizzes: PracticeQuiz[];
  accessToken: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [active, setActive] = useState<{
    attemptId: string;
    quiz: { id: string; title: string; instructions: string | null; durationMinutes: number | null; passPercent: number; questions: { id: string; questionText: string; questionType: string; options: string[]; marks: number }[] };
  } | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [result, setResult] = useState<{
    score: number;
    maxPossibleScore: number;
    percentage: number;
    passed: boolean;
    review: { id: string; questionText: string; yourAnswer: unknown; correctAnswer: unknown; explanation: string | null }[];
  } | null>(null);

  async function start(quizId: string) {
    try {
      const res = await apiRequest<{
        attempt: { id: string };
        quiz: NonNullable<typeof active>['quiz'];
      }>(`/learning-hub/student/practice-quizzes/${quizId}/start`, accessToken, { method: 'POST' });
      setAnswers({});
      setResult(null);
      setActive({ attemptId: res.attempt.id, quiz: res.quiz });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to start practice quiz', 'error');
    }
  }

  async function submit() {
    if (!active) return;
    try {
      const res = await apiRequest<{
        attempt: { score: number; maxPossibleScore: number; percentage: number; passed: boolean };
        review: NonNullable<typeof result>['review'];
      }>(`/learning-hub/student/practice-quizzes/${active.quiz.id}/submit`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ attemptId: active.attemptId, answers }),
      });
      setResult({ ...res.attempt, review: res.review });
      onNotify('Practice quiz submitted!', 'success');
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Submission failed', 'error');
    }
  }

  if (quizzes.length === 0) {
    return (
      <EmptyState
        title="No practice quizzes published yet"
        description="Self-paced practice quizzes with explanations are separate from formal teacher assessments and appear here once published."
      />
    );
  }

  return (
    <>
      <div className="lh-card-grid">
        {quizzes.map((q) => (
          <div key={q.id} className="lh-card">
            <div className="lh-card-head">
              <div>
                <strong>{q.title}</strong>
                <div className="lh-card-meta">
                  {q.subjectName}{q.topic ? ` · ${q.topic}` : ''} · {q.difficulty}
                </div>
              </div>
              <StatusBadge status={q.latestAttempt?.passed ? 'VERIFIED' : 'PUBLISHED'} />
            </div>
            {q.description && <p style={{ margin: 0, fontSize: '0.82rem', color: '#d7e5e5' }}>{q.description}</p>}
            <div className="lh-card-meta">
              {q.questionCount} questions · Pass {q.passPercent}%
              {q.durationMinutes ? ` · ${q.durationMinutes} min` : ''} · Attempts {q.attemptsCount}/{q.maxAttempts}
            </div>
            {q.latestAttempt && (
              <div style={{ fontSize: '0.78rem', color: q.latestAttempt.passed ? '#35c99a' : '#f4b65d' }}>
                Latest: {q.latestAttempt.score ?? 0}/{q.latestAttempt.maxPossibleScore ?? 0} ({q.latestAttempt.percentage ?? 0}%) · {formatDate(q.latestAttempt.submittedAt)}
              </div>
            )}
            <div className="lh-card-actions">
              <button
                type="button"
                className="btn btn-primary sa-btn-sm"
                disabled={q.attemptsCount >= q.maxAttempts || q.questionCount === 0}
                onClick={() => void start(q.id)}
              >
                {q.attemptsCount >= q.maxAttempts ? 'Limit Reached' : q.attemptsCount > 0 ? 'Practice Again' : 'Start Practice'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {active && (
        <Modal title={`Practice: ${active.quiz.title}`} onClose={() => { setActive(null); setResult(null); }}>
          {result ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ padding: 14, borderRadius: 12, background: result.passed ? 'rgba(53,201,154,0.16)' : 'rgba(244,182,93,0.16)' }}>
                <strong style={{ fontSize: '1.05rem' }}>
                  Score: {result.score}/{result.maxPossibleScore} ({result.percentage}%) — {result.passed ? 'Passed' : 'Keep Practicing'}
                </strong>
                <div className="lh-card-meta">Practice scores do not affect formal classroom grades.</div>
              </div>
              {result.review.map((r, idx) => (
                <div key={r.id} className="lh-q-card">
                  <strong>Q{idx + 1}. {r.questionText}</strong>
                  <div style={{ fontSize: '0.8rem', color: '#d7e5e5' }}>Your answer: {Array.isArray(r.yourAnswer) ? r.yourAnswer.join(', ') : String(r.yourAnswer ?? '—')}</div>
                  <div style={{ fontSize: '0.8rem', color: '#35c99a' }}>Correct answer: {Array.isArray(r.correctAnswer) ? r.correctAnswer.join(', ') : String(r.correctAnswer ?? '—')}</div>
                  {r.explanation && <div style={{ fontSize: '0.78rem', color: '#b2c6c5' }}>Explanation: {r.explanation}</div>}
                </div>
              ))}
              <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => { setActive(null); setResult(null); }}>Done</button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {active.quiz.instructions && <p className="lh-card-meta" style={{ margin: 0 }}>{active.quiz.instructions}</p>}
              {active.quiz.questions.map((q, idx) => (
                <div key={q.id} className="lh-q-card">
                  <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                    Q{idx + 1}. {q.questionText} <span className="lh-card-meta">({q.marks} pt)</span>
                  </div>
                  {(q.questionType === 'MULTIPLE_CHOICE' || q.questionType === 'TRUE_FALSE') && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {(q.questionType === 'TRUE_FALSE' && q.options.length === 0 ? ['True', 'False'] : q.options).map((opt) => (
                        <label key={opt} style={{ display: 'flex', gap: 8, fontSize: '0.84rem', alignItems: 'center' }}>
                          <input type="radio" name={q.id} checked={answers[q.id] === opt} onChange={() => setAnswers((p) => ({ ...p, [q.id]: opt }))} />
                          {opt}
                        </label>
                      ))}
                    </div>
                  )}
                  {q.questionType === 'MULTIPLE_SELECT' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {q.options.map((opt) => {
                        const list = Array.isArray(answers[q.id]) ? (answers[q.id] as string[]) : [];
                        const checked = list.includes(opt);
                        return (
                          <label key={opt} style={{ display: 'flex', gap: 8, fontSize: '0.84rem', alignItems: 'center' }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setAnswers((p) => ({
                                  ...p,
                                  [q.id]: checked ? list.filter((x) => x !== opt) : [...list, opt],
                                }))
                              }
                            />
                            {opt}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
              <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void submit()}>Submit Practice Quiz</button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}

export function PathwaysSection({
  pathways,
  accessToken,
  onOpenResource,
  onRefresh,
  onNotify,
}: {
  pathways: SkillPathway[];
  accessToken: string;
  onOpenResource: (resourceId: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  if (pathways.length === 0) {
    return (
      <EmptyState
        title="No skill pathways published yet"
        description="Structured learning journeys created by Super Admin appear here with persistent step progress."
      />
    );
  }

  async function start(id: string) {
    try {
      await apiRequest(`/learning-hub/student/pathways/${id}/start`, accessToken, { method: 'POST' });
      onNotify('Pathway started!', 'success');
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to start pathway', 'error');
    }
  }

  async function completeStep(pathwayId: string, stepId: string) {
    try {
      await apiRequest(`/learning-hub/student/pathways/${pathwayId}/steps/${stepId}/complete`, accessToken, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      onNotify('Step marked complete', 'success');
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cannot complete step yet', 'error');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {pathways.map((pw) => {
        const pct = pw.myProgress?.percentComplete ?? 0;
        return (
          <div key={pw.id} className="sa-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h3 className="sa-panel-title">{pw.title}</h3>
                <div className="lh-card-meta">
                  {pw.categoryName} · {pw.difficulty} · {pw.steps.length} steps
                  {pw.estimatedMinutes ? ` · ~${pw.estimatedMinutes} min` : ''}
                </div>
              </div>
              {pw.myProgress ? (
                <StatusBadge status={pw.myProgress.status === 'COMPLETED' ? 'VERIFIED' : 'ACTIVE'} />
              ) : (
                <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void start(pw.id)}>
                  Start Pathway
                </button>
              )}
            </div>
            <p style={{ margin: '8px 0', fontSize: '0.84rem', color: '#d7e5e5' }}>{pw.description}</p>
            <div className="lh-bar-track"><div className="lh-bar-fill" style={{ width: `${pct}%` }} /></div>
            <div className="lh-card-meta" style={{ marginTop: 4 }}>{pw.myProgress?.completedStepsCount ?? 0}/{pw.steps.length} steps completed ({pct}%)</div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
              {pw.steps.map((s, idx) => (
                <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: 10, borderRadius: 10, background: 'rgba(16,42,44,0.6)', flexWrap: 'wrap' }}>
                  <div>
                    <strong style={{ fontSize: '0.84rem' }}>{idx + 1}. {s.title}</strong>
                    <div className="lh-card-meta">{s.stepType.replace(/_/g, ' ')}{s.description ? ` · ${s.description}` : ''}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {s.resource && (
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => onOpenResource(s.resource!.id)}>
                        Open Resource
                      </button>
                    )}
                    {s.isCompleted ? (
                      <StatusBadge status="VERIFIED" />
                    ) : (
                      <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void completeStep(pw.id, s.id)}>
                        Mark Complete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CoursesSection({
  courses,
  accessToken,
  onRefresh,
  onNotify,
}: {
  courses: StudentCourse[];
  accessToken: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [selected, setSelected] = useState<StudentCourse | null>(null);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function enroll(c: StudentCourse) {
    setBusy(true);
    try {
      await apiRequest(`/learning-hub/student/courses/${c.id}/enroll`, accessToken, { method: 'POST' });
      onNotify(`Enrolled in "${c.title}"`, 'success');
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to enroll', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function completeLesson(courseId: string, lessonId: string) {
    setBusy(true);
    try {
      const updated = await apiRequest<StudentCourse['enrollment']>(
        `/learning-hub/student/courses/${courseId}/lessons/${lessonId}/complete`,
        accessToken,
        { method: 'POST' },
      );
      onNotify('Lesson marked complete', 'success');
      setSelected((prev) => (prev && prev.id === courseId ? { ...prev, enrollment: updated } : prev));
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not mark lesson complete', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {courses.length === 0 ? (
        <EmptyState
          title="No published courses yet"
          description="Structured courses with modules and lessons published for your class will appear here."
        />
      ) : (
        <div className="lh-card-grid">
          {courses.map((c) => {
            const lessonCount = c.modules.reduce((s, m) => s + m.lessons.length, 0);
            const completedCount = c.enrollment?.completedLessonsCount ?? 0;
            return (
              <div key={c.id} className="lh-card">
                <div className="lh-card-head">
                  <div>
                    <strong>{c.title}</strong>
                    <div className="lh-card-meta">
                      {c.subjectName} · {c.difficulty}
                      {c.estimatedMinutes ? ` · ${c.estimatedMinutes} min` : ''}
                    </div>
                  </div>
                  <StatusBadge status={c.enrollment?.status ?? 'PUBLISHED'} />
                </div>
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#d7e5e5' }}>
                  {c.shortDescription || c.description}
                </p>
                <div className="lh-card-meta">
                  {c.modules.length} module(s) · {lessonCount} lesson(s)
                  {c.enrollment ? ` · ${completedCount}/${lessonCount} completed` : ''}
                </div>
                <div className="lh-card-actions">
                  {!c.enrollment && (
                    <button type="button" className="btn btn-secondary sa-btn-sm" disabled={busy} onClick={() => void enroll(c)}>
                      Enroll
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary sa-btn-sm"
                    onClick={() => {
                      setSelected(c);
                      setActiveLessonId(c.modules[0]?.lessons[0]?.id ?? null);
                    }}
                  >
                    Open Course
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selected && (
        <Modal title={selected.title} onClose={() => { setSelected(null); setActiveLessonId(null); }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="lh-card-meta">
              {selected.subjectName} · {selected.difficulty}
              {selected.instructorName ? ` · Instructor: ${selected.instructorName}` : ''}
              {selected.language ? ` · ${selected.language}` : ''}
            </div>
            <p style={{ margin: 0, fontSize: '0.86rem', lineHeight: 1.5 }}>{selected.description}</p>
            {selected.skillsGained && selected.skillsGained.length > 0 && (
              <div style={{ fontSize: '0.82rem', color: '#8ED4CC' }}>
                <strong>Skills you will gain:</strong> {selected.skillsGained.join(', ')}
              </div>
            )}
            {selected.modules.length === 0 ? (
              <EmptyState title="No modules added yet" description="Modules and lessons for this course will appear here." />
            ) : (
              selected.modules.map((m) => (
                <div key={m.id} style={{ padding: 12, borderRadius: 10, border: '1px solid rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <strong>{m.title}</strong>
                  {m.lessons.map((l) => {
                    const done = selected.enrollment?.completedLessonIds.includes(l.id) ?? false;
                    const expanded = activeLessonId === l.id;
                    return (
                      <div key={l.id} style={{ padding: 10, borderRadius: 8, background: 'rgba(16,33,36,0.65)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <div>
                            <strong>{l.title}</strong>
                            <span className="lh-card-meta" style={{ marginLeft: 8 }}>
                              {l.contentType}{l.durationMinutes ? ` · ${l.durationMinutes} min` : ''}
                            </span>
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setActiveLessonId(expanded ? null : l.id)}>
                              {expanded ? 'Hide' : 'Open Lesson'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary sa-btn-sm"
                              disabled={done || busy}
                              onClick={() => void completeLesson(selected.id, l.id)}
                            >
                              {done ? 'Completed' : 'Mark Complete'}
                            </button>
                          </div>
                        </div>
                        {expanded && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4, fontSize: '0.84rem' }}>
                            {l.description && <p style={{ margin: 0, color: '#CBE0E2' }}>{l.description}</p>}
                            {l.contentBody && <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{l.contentBody}</p>}
                            {l.videoUrl && <a href={l.videoUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ alignSelf: 'start' }}>Watch Video</a>}
                            {l.externalUrl && <a href={l.externalUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ alignSelf: 'start' }}>Open Resource Link</a>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

export function CareersSection({
  careers,
  accessToken,
  onRefresh,
  onNotify,
}: {
  careers: CareerItem[];
  accessToken: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [selected, setSelected] = useState<CareerItem | null>(null);
  const [search, setSearch] = useState('');

  const filtered = careers.filter((c) => {
    const q = search.trim().toLowerCase();
    return !q || `${c.title} ${c.categoryName} ${c.summary} ${c.requiredSkills.join(' ')}`.toLowerCase().includes(q);
  });

  async function toggleSave(c: CareerItem) {
    try {
      await apiRequest(`/learning-hub/student/careers/${c.id}/bookmark`, accessToken, {
        method: c.isBookmarked ? 'DELETE' : 'POST',
      });
      onNotify(c.isBookmarked ? 'Career unsaved' : 'Career saved', 'success');
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bookmark failed', 'error');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <input className="sa-input" style={{ maxWidth: 340 }} placeholder="Search careers or skills…" value={search} onChange={(e) => setSearch(e.target.value)} />
      {filtered.length === 0 ? (
        <EmptyState title="No career guides published yet" description="Career guidance records help you explore subjects, skills, and pathways." />
      ) : (
        <div className="lh-card-grid">
          {filtered.map((c) => (
            <div key={c.id} className="lh-card">
              <div className="lh-card-head">
                <div><strong>{c.title}</strong><div className="lh-card-meta">{c.categoryName}</div></div>
                <button type="button" className={`lh-bookmark-btn ${c.isBookmarked ? 'saved' : ''}`} onClick={() => void toggleSave(c)}>
                  {c.isBookmarked ? 'Saved' : 'Save'}
                </button>
              </div>
              <p style={{ margin: 0, fontSize: '0.82rem', color: '#d7e5e5' }}>{c.summary}</p>
              {c.requiredSkills.length > 0 && <div className="lh-card-meta">Skills: {c.requiredSkills.slice(0, 4).join(', ')}</div>}
              <div className="lh-card-actions">
                <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setSelected(c)}>Explore Career</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <Modal title={selected.title} onClose={() => setSelected(null)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.86rem' }}>
            <div className="lh-card-meta">{selected.categoryName} · Educational career guidance</div>
            <p style={{ margin: 0, lineHeight: 1.5 }}>{selected.description}</p>
            {selected.responsibilities.length > 0 && <div><strong>Responsibilities:</strong> {selected.responsibilities.join(', ')}</div>}
            {selected.requiredSkills.length > 0 && <div><strong>Required Skills:</strong> {selected.requiredSkills.join(', ')}</div>}
            {selected.relatedSubjects.length > 0 && <div><strong>Related Subjects:</strong> {selected.relatedSubjects.join(', ')}</div>}
            {selected.educationPathways.length > 0 && <div><strong>Education Pathways:</strong> {selected.educationPathways.join(', ')}</div>}
            {selected.suggestedProjects && selected.suggestedProjects.length > 0 && <div><strong>Suggested Projects:</strong> {selected.suggestedProjects.join(', ')}</div>}
            {selected.certifications && selected.certifications.length > 0 && <div><strong>Relevant Certifications:</strong> {selected.certifications.join(', ')}</div>}
            {selected.careerOpportunities && selected.careerOpportunities.length > 0 && <div><strong>Career Opportunities:</strong> {selected.careerOpportunities.join(', ')}</div>}
          </div>
        </Modal>
      )}
    </div>
  );
}
