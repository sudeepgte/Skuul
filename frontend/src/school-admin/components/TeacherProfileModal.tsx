import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../api';
import type { TeacherRecord } from '../types';
import './school-admin-student-modal.css';

type TeacherProfileTab =
  | 'overview'
  | 'personal'
  | 'professional'
  | 'qualifications'
  | 'assignments'
  | 'documents'
  | 'activity';

interface TeacherDetailResponse {
  id: string;
  mobileNumber: string | null;
  employeeId: string | null;
  department: string | null;
  subject: string | null;
  qualification: string | null;
  designation: string | null;
  experience: string | null;
  supportingDocuments: string[];
  bio: string | null;
  status: string;
  rejectionReason: string | null;
  infoRequestNote: string | null;
  isActiveInSchool: boolean;
  reviewedById: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
  user: {
    id: string;
    email: string;
    fullName: string | null;
    mobileNumber: string | null;
    profilePictureFileId: string | null;
    status: string;
    createdAt: string;
    updatedAt: string;
  };
  school: {
    id: string;
    name: string;
    code: string;
    city: string | null;
    state: string | null;
    board: string | null;
    status: string;
  } | null;
  assignments: {
    id: string;
    className: string;
    section: string | null;
    subject: string;
    roleLabel: string;
    isActive: boolean;
    createdAt: string;
    academicYear: { id: string; name: string } | null;
  }[];
  coordinatedClubs: {
    id: string;
    name: string;
    category: string;
    status: string;
  }[];
  matchedReferences: {
    id: string;
    employeeId: string;
    fullName: string;
    email: string;
    department: string | null;
    matchStatus: string;
    createdAt: string;
  }[];
  _count: {
    learningActivities: number;
    coordinatedClubs: number;
    assignments: number;
  };
  reviewer: {
    id: string;
    fullName: string | null;
    email: string;
    role: string;
  } | null;
  activityHistory: {
    id: string;
    actorEmail: string;
    actorRole: string;
    action: string;
    summary: string;
    createdAt: string;
  }[];
}

const TABS: { key: TeacherProfileTab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'personal', label: 'Personal Information' },
  { key: 'professional', label: 'Professional Details' },
  { key: 'qualifications', label: 'Qualifications' },
  { key: 'assignments', label: 'Subjects & Classes' },
  { key: 'documents', label: 'Documents' },
  { key: 'activity', label: 'Activity History' },
];

function initialsOf(name: string | null | undefined, email: string | undefined): string {
  const src = (name ?? email ?? 'TR').trim();
  const parts = src.split(/[\s.@_-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

function fmtDate(val: string | null | undefined, fallback = 'Not provided'): string {
  if (!val) return fallback;
  try {
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return val;
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return val;
  }
}

function fmtDateTime(val: string | null | undefined, fallback = 'Not recorded'): string {
  if (!val) return fallback;
  try {
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return val;
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return val;
  }
}

function Badge({ label, prefix }: { label: string; prefix?: string }) {
  const u = label.toUpperCase();
  const cls = ['APPROVED', 'ACTIVE', 'MATCHED', 'VERIFIED'].includes(u)
    ? 'sam-badge sam-badge-teal'
    : ['PENDING', 'MORE_INFO_REQUIRED', 'INFO_REQUIRED'].includes(u)
      ? 'sam-badge sam-badge-rose'
      : ['REJECTED', 'SUSPENDED', 'DISABLED', 'INACTIVE'].includes(u)
        ? 'sam-badge sam-badge-warn'
        : 'sam-badge';
  return (
    <span className={cls}>
      {prefix ? `${prefix}: ` : ''}
      {label.replace(/_/g, ' ')}
    </span>
  );
}

function Field({
  label,
  value,
  fallback = 'Not provided',
  wide = false,
}: {
  label: string;
  value: string | null | undefined;
  fallback?: string;
  wide?: boolean;
}) {
  const clean = typeof value === 'string' ? value.trim() : value;
  return (
    <div className={`sam-field ${wide ? 'sam-field-wide' : ''}`}>
      <span className="sam-label">{label}</span>
      <span className={`sam-value ${!clean ? 'sam-muted' : ''}`}>{clean || fallback}</span>
    </div>
  );
}

export function TeacherProfileModal({
  teacher,
  accessToken,
  onClose,
  onChanged,
  onNotify,
}: {
  teacher: TeacherRecord;
  accessToken: string;
  onClose: () => void;
  onChanged: () => Promise<void>;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<TeacherProfileTab>('overview');
  const [data, setData] = useState<TeacherDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionMode, setActionMode] = useState<'none' | 'approve' | 'info' | 'reject'>('none');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiRequest<TeacherDetailResponse>(`/teachers/${teacher.id}`, accessToken);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load teacher profile');
    } finally {
      setLoading(false);
    }
  }, [accessToken, teacher.id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  async function submitApprove() {
    if (submitting) return;
    try {
      setSubmitting(true);
      await apiRequest(`/teachers/${teacher.id}/status`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'APPROVED' }),
      });
      setActionMode('none');
      onNotify('Teacher approved and notified via email & Inbox', 'success');
      await Promise.all([load(), onChanged()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Approval failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function submitInfoRequest(e: FormEvent) {
    e.preventDefault();
    if (submitting || !note.trim()) return;
    try {
      setSubmitting(true);
      await apiRequest(`/teachers/${teacher.id}/status`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'PENDING', infoRequestNote: note.trim() }),
      });
      setActionMode('none');
      setNote('');
      onNotify('Additional information requested from teacher', 'success');
      await Promise.all([load(), onChanged()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Request failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function submitReject(e: FormEvent) {
    e.preventDefault();
    if (submitting || !note.trim()) return;
    try {
      setSubmitting(true);
      await apiRequest(`/teachers/${teacher.id}/status`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'REJECTED', rejectionReason: note.trim() }),
      });
      setActionMode('none');
      setNote('');
      onNotify('Teacher registration rejected and notified', 'success');
      await Promise.all([load(), onChanged()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Rejection failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  const timeline = useMemo(() => {
    if (!data) return [];
    const items: { id: string; title: string; date: string; desc: string; tone: 'teal' | 'rose'; ms: number }[] = [];

    items.push({
      id: 'submitted',
      title: 'Registration Submitted',
      date: fmtDateTime(data.createdAt),
      desc: data.school
        ? `Submitted to ${data.school.name} (${data.school.code})${data.employeeId ? ` · Employee ID: ${data.employeeId}` : ''}.`
        : 'Teacher registration record created.',
      tone: 'teal',
      ms: new Date(data.createdAt).getTime(),
    });

    for (const ref of data.matchedReferences) {
      items.push({
        id: `ref-${ref.id}`,
        title: `School Reference Roster ${ref.matchStatus.replace(/_/g, ' ')}`,
        date: fmtDateTime(ref.createdAt),
        desc: `Matched Employee ID ${ref.employeeId} (${ref.fullName}).`,
        tone: 'teal',
        ms: new Date(ref.createdAt).getTime(),
      });
    }

    if (data.reviewedAt) {
      items.push({
        id: 'reviewed',
        title: `Application ${data.status.replace(/_/g, ' ')}`,
        date: fmtDateTime(data.reviewedAt),
        desc: data.reviewer
          ? `Reviewed by ${data.reviewer.fullName ?? data.reviewer.email}.`
          : 'Review recorded.',
        tone: data.status === 'APPROVED' ? 'teal' : 'rose',
        ms: new Date(data.reviewedAt).getTime(),
      });
    }

    for (const log of data.activityHistory) {
      items.push({
        id: `log-${log.id}`,
        title: log.action.replace(/_/g, ' '),
        date: fmtDateTime(log.createdAt),
        desc: `${log.summary} · ${log.actorEmail}`,
        tone: log.action.includes('REJECT') ? 'rose' : 'teal',
        ms: new Date(log.createdAt).getTime(),
      });
    }

    return items.sort((a, b) => b.ms - a.ms);
  }, [data]);

  const currentStatus = data?.status ?? teacher.status;
  const displayName = data?.user.fullName ?? teacher.user.fullName ?? data?.user.email ?? teacher.user.email;
  const displayEmail = data?.user.email ?? teacher.user.email;
  const displayMobile = data?.mobileNumber ?? data?.user.mobileNumber ?? teacher.mobileNumber ?? null;
  const displayEmpId = data?.employeeId ?? teacher.employeeId ?? null;
  const verificationPct = useMemo(() => {
    if (!data) return 0;
    const checks = [
      Boolean(data.employeeId),
      Boolean(data.department),
      Boolean(data.subject),
      Boolean(data.qualification),
      data.matchedReferences.length > 0,
      data.status === 'APPROVED',
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [data]);

  const isUuid = (val: string) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

  return (
    <div
      className="sam-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tam-teacher-title"
      onClick={onClose}
    >
      <div className="sam-dialog tam-dialog" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <header className="sam-header">
          <div className="sam-identity">
            <div className="sam-avatar" aria-hidden="true">
              {initialsOf(displayName, displayEmail)}
            </div>
            <div className="sam-id-text">
              <h2 id="tam-teacher-title" className="sam-name">{displayName}</h2>
              <div className="sam-meta">
                <span className="sam-meta-item">{displayEmail}</span>
                {displayMobile && <span className="sam-meta-item">{displayMobile}</span>}
                {displayEmpId && (
                  <span className="sam-meta-item">Emp ID: <strong>{displayEmpId}</strong></span>
                )}
                {data?.school?.name && <span className="sam-meta-item">{data.school.name}</span>}
                {data && (
                  <span className="sam-meta-item">Applied <strong>{fmtDate(data.createdAt)}</strong></span>
                )}
              </div>
              <div className="sam-badges">
                <Badge label={currentStatus} prefix="Status" />
                {data && data.infoRequestNote && currentStatus === 'PENDING' && (
                  <Badge label="INFO REQUESTED" />
                )}
                {data && data.matchedReferences.length > 0 && (
                  <Badge label="ROSTER MATCHED" />
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="sam-close"
            onClick={onClose}
            aria-label="Close teacher profile modal"
          >
            ×
          </button>
        </header>

        {/* 7 Tabs */}
        <nav className="sam-tabs" role="tablist" aria-label="Teacher profile sections">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`sam-tab ${tab === t.key ? 'active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {/* Scrollable Body */}
        <div className="sam-body" role="tabpanel">
          {loading ? (
            <div className="sam-grid">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="sam-card">
                  <div className="sam-skel" style={{ width: '44%', height: 16 }} />
                  <div className="sam-skel" style={{ width: '88%', height: 14 }} />
                  <div className="sam-skel" style={{ width: '68%', height: 14 }} />
                </div>
              ))}
            </div>
          ) : error || !data ? (
            <div className="sam-card sam-card-rose">
              <strong style={{ fontSize: '0.94rem' }}>Unable to load teacher profile</strong>
              <p style={{ margin: 0, fontSize: '0.84rem', color: '#ffdce5' }}>
                {error ?? 'The teacher record could not be retrieved.'}
              </p>
              <div>
                <button type="button" className="sam-btn sam-btn-rose" onClick={() => void load()}>
                  Retry
                </button>
              </div>
            </div>
          ) : (
            <>
              {(data.rejectionReason || data.infoRequestNote) && (
                <div className="sam-note">
                  <strong>{data.rejectionReason ? 'Rejection Reason: ' : 'Requested Information: '}</strong>
                  {data.rejectionReason ?? data.infoRequestNote}
                </div>
              )}

              {actionMode === 'approve' && (
                <div className="tam-confirm-box">
                  <strong style={{ fontSize: '0.9rem' }}>Confirm Teacher Approval</strong>
                  <p style={{ margin: 0, fontSize: '0.83rem', color: '#d7ecec' }}>
                    Approving <strong>{displayName}</strong> grants access to the Teacher Dashboard for{' '}
                    <strong>{data.school?.name ?? 'your school'}</strong> and sends an approval email and Inbox notification.
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" className="sam-btn" onClick={() => setActionMode('none')}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="sam-btn sam-btn-teal"
                      disabled={submitting}
                      onClick={() => void submitApprove()}
                    >
                      {submitting ? 'Approving…' : 'Confirm Approve'}
                    </button>
                  </div>
                </div>
              )}

              {actionMode === 'info' && (
                <form className="tam-confirm-box" onSubmit={(e) => void submitInfoRequest(e)}>
                  <strong style={{ fontSize: '0.9rem' }}>Request Additional Information</strong>
                  <label className="sam-label" htmlFor="tam-info-note">Message to Teacher</label>
                  <textarea
                    id="tam-info-note"
                    className="sa-textarea"
                    required
                    placeholder="Specify what documents or details the teacher should provide…"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" className="sam-btn" onClick={() => { setActionMode('none'); setNote(''); }}>
                      Cancel
                    </button>
                    <button type="submit" className="sam-btn sam-btn-rose" disabled={submitting}>
                      {submitting ? 'Sending…' : 'Send Request'}
                    </button>
                  </div>
                </form>
              )}

              {actionMode === 'reject' && (
                <form className="sam-reject-box" onSubmit={(e) => void submitReject(e)}>
                  <strong style={{ fontSize: '0.9rem', color: '#ffe3ea' }}>Confirm Teacher Rejection</strong>
                  <label className="sam-label" htmlFor="tam-reject-reason">Rejection Reason (Mandatory)</label>
                  <textarea
                    id="tam-reject-reason"
                    className="sa-textarea"
                    required
                    placeholder="Provide a respectful, clear reason for rejecting this application…"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" className="sam-btn" onClick={() => { setActionMode('none'); setNote(''); }}>
                      Cancel
                    </button>
                    <button type="submit" className="sam-btn sam-btn-danger" disabled={submitting}>
                      {submitting ? 'Rejecting…' : 'Confirm Reject'}
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 1: OVERVIEW */}
              {tab === 'overview' && (
                <>
                  <div className="tam-kpi-grid">
                    <div className="tam-kpi rose">
                      <span className="tam-kpi-label">Registration Status</span>
                      <span className="tam-kpi-value">{data.status.replace(/_/g, ' ')}</span>
                    </div>
                    <div className="tam-kpi teal">
                      <span className="tam-kpi-label">Verification Progress</span>
                      <span className="tam-kpi-value">{verificationPct}% Complete</span>
                    </div>
                    <div className="tam-kpi">
                      <span className="tam-kpi-label">Experience</span>
                      <span className="tam-kpi-value">{data.experience ?? 'Not provided'}</span>
                    </div>
                    <div className="tam-kpi">
                      <span className="tam-kpi-label">Qualification</span>
                      <span className="tam-kpi-value">{data.qualification ?? 'Not provided'}</span>
                    </div>
                    <div className="tam-kpi">
                      <span className="tam-kpi-label">Submitted Subject</span>
                      <span className="tam-kpi-value">{data.subject ?? 'Not provided'}</span>
                    </div>
                    <div className="tam-kpi teal">
                      <span className="tam-kpi-label">Assigned Classes</span>
                      <span className="tam-kpi-value">{data._count.assignments} Official</span>
                    </div>
                  </div>

                  <div className="sam-grid">
                    <section className="sam-card">
                      <div className="sam-card-head">
                        <h3 className="sam-card-title">Submitted by Teacher</h3>
                        <Badge label="SELF-SUBMITTED" />
                      </div>
                      <div className="sam-fields">
                        <Field label="Employee ID" value={data.employeeId} />
                        <Field label="Department" value={data.department} />
                        <Field label="Primary Subject" value={data.subject} />
                        <Field label="Designation" value={data.designation} />
                      </div>
                    </section>

                    <section className="sam-card sam-card-rose">
                      <div className="sam-card-head">
                        <h3 className="sam-card-title">Verified by School</h3>
                        <Badge label={data.matchedReferences.length > 0 ? 'MATCHED' : 'PENDING'} />
                      </div>
                      <div className="sam-fields">
                        <Field
                          label="Roster Verification"
                          value={
                            data.matchedReferences.length > 0
                              ? `Matched (${data.matchedReferences[0].matchStatus.replace(/_/g, ' ')})`
                              : null
                          }
                          fallback="Pending verification"
                        />
                        <Field
                          label="Reviewed By"
                          value={data.reviewer ? data.reviewer.fullName ?? data.reviewer.email : null}
                          fallback="Pending review"
                        />
                        <Field
                          label="Reviewed Date"
                          value={data.reviewedAt ? fmtDate(data.reviewedAt) : null}
                          fallback="Not yet reviewed"
                        />
                        <Field label="Active in School" value={data.isActiveInSchool ? 'Yes' : 'No'} />
                      </div>
                    </section>
                  </div>
                </>
              )}

              {/* TAB 2: PERSONAL INFORMATION */}
              {tab === 'personal' && (
                <section className="sam-card">
                  <div className="sam-card-head">
                    <h3 className="sam-card-title">Personal Information</h3>
                  </div>
                  <div className="sam-fields">
                    <Field label="Full Name" value={data.user.fullName} />
                    <Field label="Email Address" value={data.user.email} />
                    <Field label="Mobile Number" value={data.mobileNumber ?? data.user.mobileNumber} />
                    <Field label="Account Status" value={data.user.status} />
                    <Field label="Account Created" value={fmtDateTime(data.user.createdAt)} />
                    <Field
                      label="Last Login"
                      value={data.lastLoginAt ? fmtDateTime(data.lastLoginAt) : null}
                      fallback="Never signed in"
                    />
                    <Field label="Profile Bio" value={data.bio} wide />
                  </div>
                </section>
              )}

              {/* TAB 3: PROFESSIONAL DETAILS */}
              {tab === 'professional' && (
                <section className="sam-card">
                  <div className="sam-card-head">
                    <h3 className="sam-card-title">Professional Profile</h3>
                    <Badge label={data.status} />
                  </div>
                  <div className="sam-fields">
                    <Field label="Employee ID" value={data.employeeId} />
                    <Field label="Designation" value={data.designation} />
                    <Field label="Department" value={data.department} />
                    <Field label="Teaching Experience" value={data.experience} />
                    <Field label="Primary Subject (Submitted)" value={data.subject} />
                    <Field
                      label="Employment Status"
                      value={data.isActiveInSchool ? data.status.replace(/_/g, ' ') : 'INACTIVE'}
                    />
                    <Field label="School Name" value={data.school?.name} />
                    <Field label="Application Date" value={fmtDate(data.createdAt)} />
                    <Field label="Learning Activities Created" value={String(data._count.learningActivities)} />
                    <Field label="Coordinated Clubs" value={String(data._count.coordinatedClubs)} />
                  </div>
                </section>
              )}

              {/* TAB 4: QUALIFICATIONS */}
              {tab === 'qualifications' && (
                <section className="sam-card">
                  <div className="sam-card-head">
                    <h3 className="sam-card-title">Qualifications &amp; Background</h3>
                  </div>
                  <div className="sam-fields">
                    <Field label="Highest Qualification" value={data.qualification} />
                    <Field label="Department / Specialization" value={data.department} />
                    <Field label="Teaching Experience" value={data.experience} />
                    <Field label="Designation" value={data.designation} />
                  </div>
                  <div className="sam-empty" style={{ marginTop: 6 }}>
                    <strong>No additional degree breakdown stored</strong>
                    Institution name, graduation year, and extra certifications are not currently collected in the registration schema.
                  </div>
                </section>
              )}

              {/* TAB 5: SUBJECTS & CLASSES */}
              {tab === 'assignments' && (
                <div className="sam-grid">
                  <section className="sam-card sam-card-rose">
                    <div className="sam-card-head">
                      <h3 className="sam-card-title">Teacher-Submitted Preference</h3>
                      <Badge label="NOT AUTO-ASSIGNED" />
                    </div>
                    <div className="sam-fields">
                      <Field label="Preferred / Primary Subject" value={data.subject} />
                      <Field label="Department" value={data.department} />
                    </div>
                  </section>

                  <section className="sam-card">
                    <div className="sam-card-head">
                      <h3 className="sam-card-title">Coordinated Clubs ({data.coordinatedClubs.length})</h3>
                    </div>
                    {data.coordinatedClubs.length === 0 ? (
                      <div className="sam-empty">No clubs assigned yet.</div>
                    ) : (
                      <div className="sam-list">
                        {data.coordinatedClubs.map((c) => (
                          <div key={c.id} className="sam-list-row">
                            <div>
                              <div style={{ fontWeight: 700 }}>{c.name}</div>
                              <div style={{ fontSize: '0.73rem', color: '#9bb6ba' }}>{c.category}</div>
                            </div>
                            <Badge label={c.status} />
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="sam-card sam-card-full">
                    <div className="sam-card-head">
                      <h3 className="sam-card-title">
                        School Admin-Approved Class Assignments ({data.assignments.length})
                      </h3>
                    </div>
                    {data.assignments.length === 0 ? (
                      <div className="sam-empty">
                        <strong>No official class assignments yet</strong>
                        Use the Assignments tab in Teacher Management to officially assign classes and subjects.
                      </div>
                    ) : (
                      <div className="sam-list">
                        {data.assignments.map((a) => (
                          <div key={a.id} className="sam-list-row" style={{ flexWrap: 'wrap' }}>
                            <div>
                              <div style={{ fontWeight: 700 }}>
                                {a.subject} — Class {a.className}
                                {a.section ? `-${a.section}` : ''}
                              </div>
                              <div style={{ fontSize: '0.74rem', color: '#9bb6ba' }}>
                                Role: {a.roleLabel.replace(/_/g, ' ')} · Academic Year:{' '}
                                {a.academicYear?.name ?? 'Unassigned'}
                              </div>
                            </div>
                            <Badge label={a.isActive ? 'ACTIVE' : 'INACTIVE'} />
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* TAB 6: DOCUMENTS */}
              {tab === 'documents' && (
                <section className="sam-card">
                  <div className="sam-card-head">
                    <h3 className="sam-card-title">
                      Supporting Documents ({data.supportingDocuments.length})
                    </h3>
                  </div>
                  {data.supportingDocuments.length === 0 ? (
                    <div className="sam-empty">
                      <strong>No supporting documents uploaded</strong>
                      When teachers attach resumes, degree certificates, or ID proofs during registration, they will appear here securely.
                    </div>
                  ) : (
                    <div className="sam-list">
                      {data.supportingDocuments.map((doc, idx) => (
                        <div key={`${doc}-${idx}`} className="sam-list-row" style={{ flexWrap: 'wrap' }}>
                          <div>
                            <div style={{ fontWeight: 700 }}>Supporting Document #{idx + 1}</div>
                            <div style={{ fontSize: '0.74rem', color: '#9bb6ba' }} className="mono">
                              {doc}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                            <Badge label={data.status === 'APPROVED' ? 'VERIFIED' : 'PENDING'} />
                            {isUuid(doc) && (
                              <button
                                type="button"
                                className="sam-btn sam-btn-teal"
                                onClick={() =>
                                  void apiDownload(`/files/${doc}/download`, accessToken, `teacher-doc-${idx + 1}`)
                                }
                              >
                                Download
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* TAB 7: ACTIVITY HISTORY */}
              {tab === 'activity' && (
                <section className="sam-card">
                  <div className="sam-card-head">
                    <h3 className="sam-card-title">Registration &amp; Verification Timeline</h3>
                  </div>
                  {timeline.length === 0 ? (
                    <div className="sam-empty">
                      <strong>No historical activity found</strong>
                      Lifecycle events for this teacher will appear here automatically.
                    </div>
                  ) : (
                    <div className="sam-timeline">
                      {timeline.map((item) => (
                        <div key={item.id} className="sam-tl-row">
                          <div className="sam-tl-rail">
                            <span className={`sam-tl-dot ${item.tone}`} />
                            <span className="sam-tl-line" />
                          </div>
                          <div>
                            <div className="sam-tl-top">
                              <span className="sam-tl-title">{item.title}</span>
                              <span className="sam-tl-date">{item.date}</span>
                            </div>
                            <div className="sam-tl-desc">{item.desc}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <footer className="sam-footer">
          <div className="sam-footer-left">
            {currentStatus === 'PENDING' && actionMode === 'none' && (
              <button
                type="button"
                className="sam-btn"
                disabled={submitting}
                onClick={() => {
                  setNote('');
                  setActionMode('info');
                }}
              >
                Request Information
              </button>
            )}
          </div>
          <div className="sam-footer-right">
            {currentStatus === 'PENDING' && actionMode === 'none' && (
              <button
                type="button"
                className="sam-btn sam-btn-danger"
                disabled={submitting}
                onClick={() => {
                  setNote('');
                  setActionMode('reject');
                }}
              >
                Reject
              </button>
            )}
            {currentStatus !== 'APPROVED' && actionMode === 'none' && (
              <button
                type="button"
                className="sam-btn sam-btn-teal"
                disabled={submitting}
                onClick={() => setActionMode('approve')}
              >
                Approve
              </button>
            )}
            <button type="button" className="sam-btn sam-btn-rose" onClick={onClose}>
              Close
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
