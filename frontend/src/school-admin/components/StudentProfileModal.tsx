import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiRequest } from '../api';
import type { StudentRecord } from '../types';
import './school-admin-student-modal.css';

type ProfileTab =
  | 'overview'
  | 'personal'
  | 'academic'
  | 'guardian'
  | 'consent'
  | 'activity';

interface StudentDetailResponse {
  id: string;
  admissionNumber: string | null;
  studentId: string | null;
  dateOfBirth: string | null;
  mobileNumber: string | null;
  studentClass: string | null;
  section: string | null;
  academicYear: string | null;
  city: string | null;
  username: string | null;
  bio: string | null;
  parentName: string | null;
  parentContact: string | null;
  consentAccepted: boolean;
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
    registrationNumber: string | null;
    board: string | null;
    city: string | null;
    state: string | null;
    status: string;
  } | null;
  reviewer: {
    id: string;
    fullName: string | null;
    email: string;
    role: string;
  } | null;
  consents: {
    id: string;
    parentName: string;
    parentContact: string | null;
    consentType: string;
    status: string;
    consentVersion: string;
    consentSource: string;
    submittedAt: string | null;
    withdrawnAt: string | null;
    createdAt: string;
    history: {
      id: string;
      previousStatus: string | null;
      newStatus: string;
      action: string;
      actorRole: string;
      notes: string | null;
      recordedAt: string;
    }[];
  }[];
  clubMemberships: {
    id: string;
    status: string;
    club: { id: string; name: string; category: string };
  }[];
  achievements: {
    id: string;
    title: string;
    category: string;
    status: string;
    achievementDate: string;
  }[];
  activityHistory: {
    id: string;
    actorEmail: string;
    actorRole: string;
    action: string;
    summary: string;
    createdAt: string;
  }[];
}

const TABS: { key: ProfileTab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'personal', label: 'Personal Information' },
  { key: 'academic', label: 'Academic Information' },
  { key: 'guardian', label: 'Parent / Guardian' },
  { key: 'consent', label: 'Consent & Documents' },
  { key: 'activity', label: 'Activity History' },
];

function initialsOf(name: string | null | undefined, email: string | undefined): string {
  const src = (name ?? email ?? 'ST').trim();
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

function formatClassLabel(studentClass: string | null | undefined, section: string | null | undefined): string {
  if (!studentClass) return 'Not assigned';
  const base = /^(class|grade)\b/i.test(studentClass) ? studentClass : `Class ${studentClass}`;
  return section ? `${base} - ${section}` : base;
}

function Badge({ label, prefix }: { label: string; prefix?: string }) {
  const u = label.toUpperCase();
  const cls = ['APPROVED', 'ACTIVE', 'GRANTED', 'VERIFIED'].includes(u)
    ? 'sam-badge sam-badge-teal'
    : ['PENDING', 'MORE_INFO_REQUIRED', 'INFO_REQUIRED'].includes(u)
      ? 'sam-badge sam-badge-rose'
      : ['REJECTED', 'WITHDRAWN', 'SUSPENDED', 'DISABLED'].includes(u)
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

export function StudentProfileModal({
  student,
  accessToken,
  onClose,
  onChanged,
  onEditAcademic,
  onNotify,
}: {
  student: StudentRecord;
  accessToken: string;
  onClose: () => void;
  onChanged: () => Promise<void>;
  onEditAcademic: (student: StudentRecord) => void;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<ProfileTab>('overview');
  const [data, setData] = useState<StudentDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiRequest<StudentDetailResponse>(`/students/${student.id}`, accessToken);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load student details');
    } finally {
      setLoading(false);
    }
  }, [accessToken, student.id]);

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

  async function handleApprove() {
    if (submitting) return;
    try {
      setSubmitting(true);
      await apiRequest(`/students/${student.id}/status`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'APPROVED' }),
      });
      onNotify('Student registration approved', 'success');
      await Promise.all([load(), onChanged()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Approval failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReject(e: FormEvent) {
    e.preventDefault();
    if (submitting || !rejectReason.trim()) return;
    try {
      setSubmitting(true);
      await apiRequest(`/students/${student.id}/status`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'REJECTED', rejectionReason: rejectReason.trim() }),
      });
      setShowReject(false);
      setRejectReason('');
      onNotify('Student registration rejected', 'success');
      await Promise.all([load(), onChanged()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Rejection failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  const primaryConsent = data?.consents[0] ?? null;
  const effectiveConsentStatus = primaryConsent?.status ?? (data?.consentAccepted ? 'ACCEPTED' : 'PENDING');
  const guardianContact = data?.parentContact ?? primaryConsent?.parentContact ?? null;
  const guardianEmail = guardianContact && guardianContact.includes('@') ? guardianContact : null;
  const guardianPhone = guardianContact && !guardianContact.includes('@') ? guardianContact : null;

  const timeline = useMemo(() => {
    if (!data) return [];
    const items: { id: string; title: string; date: string; desc: string; tone: 'teal' | 'rose'; ms: number }[] = [];

    items.push({
      id: 'reg-submitted',
      title: 'Student Registration Submitted',
      date: fmtDateTime(data.createdAt),
      desc: data.school
        ? `Submitted for ${data.school.name} (${formatClassLabel(data.studentClass, data.section)}).`
        : 'Student registration record created.',
      tone: 'teal',
      ms: new Date(data.createdAt).getTime(),
    });

    for (const c of data.consents) {
      if (c.submittedAt) {
        items.push({
          id: `consent-${c.id}`,
          title: `Consent ${c.status.replace(/_/g, ' ')} — ${c.consentType.replace(/_/g, ' ')}`,
          date: fmtDateTime(c.submittedAt),
          desc: `Guardian: ${c.parentName} (v${c.consentVersion})`,
          tone: c.status === 'GRANTED' ? 'teal' : 'rose',
          ms: new Date(c.submittedAt).getTime(),
        });
      }
      for (const h of c.history) {
        items.push({
          id: `ch-${h.id}`,
          title: `Consent ${h.action.replace(/_/g, ' ')}`,
          date: fmtDateTime(h.recordedAt),
          desc: `${h.previousStatus ? `${h.previousStatus} → ` : ''}${h.newStatus} (${h.actorRole.replace(/_/g, ' ')})${h.notes ? ` · ${h.notes}` : ''}`,
          tone: 'teal',
          ms: new Date(h.recordedAt).getTime(),
        });
      }
    }

    if (data.reviewedAt) {
      items.push({
        id: 'reviewed',
        title: `Registration ${data.status.replace(/_/g, ' ')}`,
        date: fmtDateTime(data.reviewedAt),
        desc: data.reviewer
          ? `Reviewed by ${data.reviewer.fullName ?? data.reviewer.email}.`
          : 'Registration review completed.',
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

  const currentStatus = data?.status ?? student.status;
  const displayName = data?.user.fullName ?? student.user.fullName ?? data?.user.email ?? student.user.email;
  const displayAdmission = data?.admissionNumber ?? student.admissionNumber ?? null;
  const displayClass = data?.studentClass ?? student.studentClass ?? null;
  const displaySection = data?.section ?? student.section ?? null;
  const displayYear = data?.academicYear ?? student.academicYear ?? null;

  return (
    <div className="sam-backdrop" role="dialog" aria-modal="true" aria-labelledby="sam-student-title" onClick={onClose}>
      <div className="sam-dialog" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <header className="sam-header">
          <div className="sam-identity">
            <div className="sam-avatar" aria-hidden="true">
              {initialsOf(displayName, data?.user.email ?? student.user.email)}
            </div>
            <div className="sam-id-text">
              <h2 id="sam-student-title" className="sam-name">{displayName}</h2>
              <div className="sam-meta">
                {displayAdmission && (
                  <span className="sam-meta-item">Adm #: <strong>{displayAdmission}</strong></span>
                )}
                <span className="sam-meta-item"><strong>{formatClassLabel(displayClass, displaySection)}</strong></span>
                {data?.school?.name && <span className="sam-meta-item">{data.school.name}</span>}
                {displayYear && <span className="sam-meta-item">AY <strong>{displayYear}</strong></span>}
              </div>
              <div className="sam-badges">
                <Badge label={currentStatus} prefix="Status" />
                {data && <Badge label={effectiveConsentStatus} prefix="Consent" />}
              </div>
            </div>
          </div>
          <button type="button" className="sam-close" onClick={onClose} aria-label="Close student profile modal">
            ×
          </button>
        </header>

        {/* Navigation Tabs */}
        <nav className="sam-tabs" role="tablist" aria-label="Student profile sections">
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

        {/* Body */}
        <div className="sam-body" role="tabpanel">
          {loading ? (
            <div className="sam-grid">
              {[1, 2].map((i) => (
                <div key={i} className="sam-card">
                  <div className="sam-skel" style={{ width: '44%', height: 16 }} />
                  <div className="sam-skel" style={{ width: '88%', height: 14 }} />
                  <div className="sam-skel" style={{ width: '70%', height: 14 }} />
                  <div className="sam-skel" style={{ width: '62%', height: 14 }} />
                </div>
              ))}
            </div>
          ) : error || !data ? (
            <div className="sam-card sam-card-rose">
              <strong style={{ fontSize: '0.94rem' }}>Unable to load student details</strong>
              <p style={{ margin: 0, fontSize: '0.84rem', color: '#ffdce5' }}>
                {error ?? 'The student record could not be retrieved.'}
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
                  <strong>{data.rejectionReason ? 'Rejection Reason: ' : 'Additional Information Note: '}</strong>
                  {data.rejectionReason ?? data.infoRequestNote}
                </div>
              )}

              {showReject && (
                <form className="sam-reject-box" onSubmit={(e) => void handleReject(e)}>
                  <strong style={{ fontSize: '0.88rem', color: '#ffe3ea' }}>Confirm Student Rejection</strong>
                  <label className="sam-label" htmlFor="sam-reject-reason">Rejection Reason (Mandatory)</label>
                  <textarea
                    id="sam-reject-reason"
                    className="sa-textarea"
                    required
                    placeholder="Provide a clear reason for rejecting this registration…"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" className="sam-btn" onClick={() => setShowReject(false)}>
                      Cancel
                    </button>
                    <button type="submit" className="sam-btn sam-btn-danger" disabled={submitting}>
                      {submitting ? 'Rejecting…' : 'Confirm Reject'}
                    </button>
                  </div>
                </form>
              )}

              {tab === 'overview' && (
                <div className="sam-grid">
                  <section className="sam-card">
                    <div className="sam-card-head">
                      <h3 className="sam-card-title">Student Snapshot</h3>
                      <Badge label={data.status} />
                    </div>
                    <div className="sam-fields">
                      <Field label="Email" value={data.user.email} wide />
                      <Field label="Admission Number" value={data.admissionNumber ?? data.studentId} />
                      <Field label="Date of Birth" value={data.dateOfBirth ? fmtDate(data.dateOfBirth) : null} />
                      <Field label="Class & Section" value={formatClassLabel(data.studentClass, data.section)} />
                      <Field label="Academic Year" value={data.academicYear} />
                    </div>
                  </section>

                  <section className="sam-card sam-card-rose">
                    <div className="sam-card-head">
                      <h3 className="sam-card-title">Registration &amp; Consent</h3>
                      <Badge label={effectiveConsentStatus} />
                    </div>
                    <div className="sam-fields">
                      <Field label="Registration Date" value={fmtDate(data.createdAt)} />
                      <Field label="Registration Status" value={data.status.replace(/_/g, ' ')} />
                      <Field label="Consent Status" value={effectiveConsentStatus.replace(/_/g, ' ')} />
                      <Field label="Reviewed On" value={data.reviewedAt ? fmtDate(data.reviewedAt) : null} fallback="Pending review" />
                      <Field label="Primary Guardian" value={data.parentName ?? primaryConsent?.parentName} wide />
                    </div>
                  </section>
                </div>
              )}

              {tab === 'personal' && (
                <div className="sam-grid">
                  <section className="sam-card sam-card-full">
                    <div className="sam-card-head">
                      <h3 className="sam-card-title">Personal Details</h3>
                    </div>
                    <div className="sam-fields">
                      <Field label="Full Name" value={data.user.fullName} />
                      <Field label="Date of Birth" value={data.dateOfBirth ? fmtDate(data.dateOfBirth) : null} />
                      <Field label="Email Address" value={data.user.email} />
                      <Field label="Mobile Number" value={data.mobileNumber ?? data.user.mobileNumber} />
                      <Field label="City / Address" value={data.city} />
                      <Field label="Username" value={data.username} />
                      <Field label="Bio" value={data.bio} wide />
                      <Field label="Account Created" value={fmtDateTime(data.user.createdAt)} />
                      <Field label="Last Login" value={data.lastLoginAt ? fmtDateTime(data.lastLoginAt) : null} fallback="Never signed in" />
                    </div>
                  </section>
                </div>
              )}

              {tab === 'academic' && (
                <div className="sam-grid">
                  <section className="sam-card sam-card-full">
                    <div className="sam-card-head">
                      <h3 className="sam-card-title">Academic Enrollment</h3>
                      <Badge label={data.isActiveInSchool ? 'ACTIVE' : 'INACTIVE'} />
                    </div>
                    <div className="sam-fields">
                      <Field label="School Name" value={data.school?.name} wide />
                      <Field label="Admission Number" value={data.admissionNumber ?? data.studentId} />
                      <Field label="School Code" value={data.school?.code} />
                      <Field label="Class" value={data.studentClass ? (/^(class|grade)\b/i.test(data.studentClass) ? data.studentClass : `Class ${data.studentClass}`) : null} />
                      <Field label="Section" value={data.section} />
                      <Field label="Academic Year" value={data.academicYear} />
                      <Field label="Board" value={data.school?.board} />
                      <Field label="Enrollment Date" value={fmtDate(data.createdAt)} />
                      <Field label="Student Status" value={data.status.replace(/_/g, ' ')} />
                    </div>
                  </section>

                  <section className="sam-card">
                    <div className="sam-card-head">
                      <h3 className="sam-card-title">Clubs ({data.clubMemberships.length})</h3>
                    </div>
                    {data.clubMemberships.length === 0 ? (
                      <div className="sam-empty">No club memberships recorded yet.</div>
                    ) : (
                      <div className="sam-list">
                        {data.clubMemberships.map((m) => (
                          <div key={m.id} className="sam-list-row">
                            <div>
                              <div style={{ fontWeight: 700 }}>{m.club.name}</div>
                              <div style={{ fontSize: '0.73rem', color: '#9cb7ba' }}>{m.club.category}</div>
                            </div>
                            <Badge label={m.status} />
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="sam-card">
                    <div className="sam-card-head">
                      <h3 className="sam-card-title">Achievements ({data.achievements.length})</h3>
                    </div>
                    {data.achievements.length === 0 ? (
                      <div className="sam-empty">No achievements submitted yet.</div>
                    ) : (
                      <div className="sam-list">
                        {data.achievements.map((a) => (
                          <div key={a.id} className="sam-list-row">
                            <div>
                              <div style={{ fontWeight: 700 }}>{a.title}</div>
                              <div style={{ fontSize: '0.73rem', color: '#9cb7ba' }}>{a.category} · {fmtDate(a.achievementDate)}</div>
                            </div>
                            <Badge label={a.status} />
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {tab === 'guardian' && (
                <div className="sam-grid">
                  <section className="sam-card sam-card-rose sam-card-full">
                    <div className="sam-card-head">
                      <h3 className="sam-card-title">Parent / Guardian Details</h3>
                      <Badge label={effectiveConsentStatus} />
                    </div>
                    <div className="sam-fields">
                      <Field label="Guardian Name" value={data.parentName ?? primaryConsent?.parentName} />
                      <Field label="Relationship" value={null} fallback="Not provided" />
                      <Field label="Guardian Email" value={guardianEmail} />
                      <Field label="Contact Number" value={guardianPhone} />
                      <Field label="Primary Guardian" value={data.parentName || primaryConsent?.parentName ? 'Recorded during registration' : null} fallback="Not provided" />
                      <Field label="Linked Student" value={`${displayName} (${formatClassLabel(data.studentClass, data.section)})`} />
                    </div>
                  </section>
                </div>
              )}

              {tab === 'consent' && (
                <div className="sam-grid">
                  <section className="sam-card sam-card-full">
                    <div className="sam-card-head">
                      <h3 className="sam-card-title">Consent Records ({data.consents.length})</h3>
                      <Badge label={effectiveConsentStatus} />
                    </div>
                    {data.consents.length === 0 ? (
                      <div className="sam-empty">
                        <strong>No formal consent records found</strong>
                        Consent accepted flag during registration: {data.consentAccepted ? 'Yes' : 'No'}.
                      </div>
                    ) : (
                      <div className="sam-list">
                        {data.consents.map((c) => (
                          <div key={c.id} className="sam-list-row" style={{ flexWrap: 'wrap' }}>
                            <div>
                              <div style={{ fontWeight: 700 }}>{c.consentType.replace(/_/g, ' ')}</div>
                              <div style={{ fontSize: '0.75rem', color: '#a9c1c4' }}>
                                Guardian: {c.parentName} · v{c.consentVersion} · {c.consentSource.replace(/_/g, ' ')}
                              </div>
                              <div style={{ fontSize: '0.73rem', color: '#8faeb2', marginTop: 2 }}>
                                Submitted: {c.submittedAt ? fmtDateTime(c.submittedAt) : 'Not submitted'}
                              </div>
                            </div>
                            <Badge label={c.status} />
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="sam-card sam-card-full">
                    <div className="sam-card-head">
                      <h3 className="sam-card-title">Uploaded Documents</h3>
                    </div>
                    <div className="sam-empty">
                      <strong>No uploaded documents attached</strong>
                      Documents uploaded through future student verification flows will appear here for review.
                    </div>
                  </section>
                </div>
              )}

              {tab === 'activity' && (
                <section className="sam-card">
                  <div className="sam-card-head">
                    <h3 className="sam-card-title">Registration &amp; Audit Timeline</h3>
                  </div>
                  {timeline.length === 0 ? (
                    <div className="sam-empty">
                      <strong>No activity recorded yet</strong>
                      Actions taken on this student record will appear here chronologically.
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
            <button
              type="button"
              className="sam-btn"
              onClick={() => {
                onClose();
                onEditAcademic(student);
              }}
            >
              Edit Academic Details
            </button>
          </div>
          <div className="sam-footer-right">
            {currentStatus === 'PENDING' && !showReject && (
              <button
                type="button"
                className="sam-btn sam-btn-danger"
                disabled={submitting}
                onClick={() => setShowReject(true)}
              >
                Reject Registration
              </button>
            )}
            {currentStatus !== 'APPROVED' && (
              <button
                type="button"
                className="sam-btn sam-btn-teal"
                disabled={submitting}
                onClick={() => void handleApprove()}
              >
                {submitting ? 'Updating…' : 'Approve Registration'}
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
