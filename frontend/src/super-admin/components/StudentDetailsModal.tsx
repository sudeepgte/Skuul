import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import './student-details-modal.css';

export interface StudentDetailApiRecord {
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
  deactivatedAt: string | null;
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
    schoolType: string | null;
    city: string | null;
    state: string | null;
    status: string;
    approvedAt: string | null;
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
    updatedAt: string;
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
  _count: {
    achievements: number;
    learningSubmissions: number;
    quizAttempts: number;
    clubMemberships: number;
    eventRegistrations: number;
    projects: number;
  };
  registrationHistory: {
    id: string;
    actorEmail: string;
    actorRole: string;
    action: string;
    summary: string;
    createdAt: string;
  }[];
}

export interface StudentDetailsModalProps {
  studentId: string;
  accessToken: string;
  /** Initial summary row so the header immediately shows the selected student while fetching */
  initialStudent?: {
    fullName?: string | null;
    email?: string;
    admissionNumber?: string | null;
    studentClass?: string | null;
    section?: string | null;
    schoolName?: string | null;
    status?: string;
  };
  onClose: () => void;
  onOpenSchool?: (schoolId: string) => void;
}

function initialsOf(name: string | null | undefined, email: string | undefined): string {
  const src = (name ?? email ?? 'ST').trim();
  const parts = src.split(/[\s.@_-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return 'Not recorded';
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return value;
  }
}

function formatDateOnly(value: string | null | undefined): string {
  if (!value) return 'Not provided';
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return value;
  }
}

function statusTone(status: string | null | undefined): 'teal' | 'pink' | 'burgundy' | 'neutral' {
  const s = (status ?? '').toUpperCase();
  if (['APPROVED', 'ACTIVE', 'GRANTED', 'VERIFIED'].includes(s)) return 'teal';
  if (['PENDING', 'MORE_INFO_REQUIRED', 'INFO_REQUIRED', 'UNDER_REVIEW'].includes(s)) return 'pink';
  if (['REJECTED', 'SUSPENDED', 'DISABLED', 'WITHDRAWN', 'DECLINED'].includes(s)) return 'burgundy';
  return 'neutral';
}

function StatusBadge({ label, prefix }: { label: string; prefix?: string }) {
  const tone = statusTone(label);
  const cls =
    tone === 'teal'
      ? 'sdm-badge sdm-badge-teal'
      : tone === 'pink'
        ? 'sdm-badge sdm-badge-pink'
        : tone === 'burgundy'
          ? 'sdm-badge sdm-badge-burgundy'
          : 'sdm-badge';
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
    <div className={`sdm-field ${wide ? 'sdm-field-wide' : ''}`}>
      <span className="sdm-label">{label}</span>
      <span className={`sdm-value ${!clean ? 'sdm-missing' : ''}`}>{clean || fallback}</span>
    </div>
  );
}

interface TimelineEntry {
  id: string;
  title: string;
  date: string;
  description: string;
  tone: 'done' | 'accent' | 'warn';
  sortMs: number;
}

export function StudentDetailsModal({
  studentId,
  accessToken,
  initialStudent,
  onClose,
  onOpenSchool,
}: StudentDetailsModalProps) {
  const [data, setData] = useState<StudentDetailApiRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiRequest<StudentDetailApiRecord>(`/super-admin/students/${studentId}`, accessToken);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load student details');
    } finally {
      setLoading(false);
    }
  }, [accessToken, studentId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Close on Escape and lock body scroll while modal is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const primaryConsent = data?.consents[0] ?? null;
  const effectiveConsentStatus = primaryConsent?.status ?? (data?.consentAccepted ? 'ACCEPTED' : 'PENDING');

  const guardianContact = data?.parentContact ?? primaryConsent?.parentContact ?? null;
  const guardianEmail = guardianContact && guardianContact.includes('@') ? guardianContact : null;
  const guardianPhone = guardianContact && !guardianContact.includes('@') ? guardianContact : null;

  const timeline = useMemo<TimelineEntry[]>(() => {
    if (!data) return [];
    const entries: TimelineEntry[] = [];

    entries.push({
      id: 'account-created',
      title: 'Account Created',
      date: formatDateTime(data.user.createdAt),
      description: `User account registered with email ${data.user.email}.`,
      tone: 'done',
      sortMs: new Date(data.user.createdAt).getTime(),
    });

    entries.push({
      id: 'profile-submitted',
      title: 'Student Registration Submitted',
      date: formatDateTime(data.createdAt),
      description: data.school
        ? `Linked to ${data.school.name} (${data.school.code})${data.studentClass ? ` · Class ${data.studentClass}${data.section ? `-${data.section}` : ''}` : ''}.`
        : 'Submitted without an assigned school.',
      tone: 'done',
      sortMs: new Date(data.createdAt).getTime(),
    });

    if (primaryConsent?.submittedAt) {
      entries.push({
        id: 'consent-submitted',
        title: `Guardian Consent ${primaryConsent.status.replace(/_/g, ' ')}`,
        date: formatDateTime(primaryConsent.submittedAt),
        description: `${primaryConsent.parentName} · ${primaryConsent.consentType.replace(/_/g, ' ')} (v${primaryConsent.consentVersion})`,
        tone: primaryConsent.status === 'GRANTED' ? 'done' : 'warn',
        sortMs: new Date(primaryConsent.submittedAt).getTime(),
      });
    }

    if (data.reviewedAt) {
      entries.push({
        id: 'reviewed',
        title: `Registration ${data.status.replace(/_/g, ' ')}`,
        date: formatDateTime(data.reviewedAt),
        description: data.reviewer
          ? `Reviewed by ${data.reviewer.fullName ?? data.reviewer.email} (${data.reviewer.role.replace(/_/g, ' ')}).`
          : 'School review recorded.',
        tone: data.status === 'APPROVED' ? 'done' : data.status === 'REJECTED' ? 'warn' : 'accent',
        sortMs: new Date(data.reviewedAt).getTime(),
      });
    } else if (data.status === 'PENDING' || data.status === 'MORE_INFO_REQUIRED') {
      entries.push({
        id: 'awaiting-review',
        title: data.status === 'MORE_INFO_REQUIRED' ? 'Awaiting Additional Information' : 'Pending School Review',
        date: 'Current stage',
        description: data.infoRequestNote ?? 'Awaiting verification from the assigned School Admin.',
        tone: 'accent',
        sortMs: Date.now() + 1,
      });
    }

    for (const log of data.registrationHistory) {
      entries.push({
        id: `audit-${log.id}`,
        title: log.action.replace(/_/g, ' '),
        date: formatDateTime(log.createdAt),
        description: `${log.summary} (${log.actorEmail})`,
        tone: 'done',
        sortMs: new Date(log.createdAt).getTime(),
      });
    }

    return entries.sort((a, b) => b.sortMs - a.sortMs);
  }, [data, primaryConsent]);

  const displayName = data?.user.fullName ?? initialStudent?.fullName ?? data?.user.email ?? initialStudent?.email ?? 'Student Profile';
  const displayEmail = data?.user.email ?? initialStudent?.email ?? '';
  const displayAdmission = data?.admissionNumber ?? initialStudent?.admissionNumber ?? null;
  const displaySchool = data?.school?.name ?? initialStudent?.schoolName ?? null;
  const displayClass = data?.studentClass ?? initialStudent?.studentClass ?? null;
  const displaySection = data?.section ?? initialStudent?.section ?? null;
  const displayStatus = data?.status ?? initialStudent?.status ?? 'PENDING';

  return (
    <div
      className="sdm-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sdm-title"
      onClick={onClose}
    >
      <div className="sdm-dialog" onClick={(e) => e.stopPropagation()}>
        {/* A. Student Profile Header */}
        <header className="sdm-header">
          <div className="sdm-identity">
            <div className="sdm-avatar" aria-hidden="true">
              {initialsOf(displayName, displayEmail)}
            </div>
            <div className="sdm-identity-text">
              <div className="sdm-name-row">
                <h2 id="sdm-title" className="sdm-name">{displayName}</h2>
              </div>
              <div className="sdm-meta-row">
                {displayAdmission && (
                  <span className="sdm-meta-chip">
                    Adm #: <strong>{displayAdmission}</strong>
                  </span>
                )}
                {data?.studentId && (
                  <span className="sdm-meta-chip">
                    Reg ID: <strong>{data.studentId}</strong>
                  </span>
                )}
                {displaySchool && (
                  <span className="sdm-meta-chip">
                    <strong>{displaySchool}</strong>
                  </span>
                )}
                {displayClass && (
                  <span className="sdm-meta-chip">
                    <strong>
                      {/^(class|grade)\b/i.test(displayClass) ? displayClass : `Class ${displayClass}`}
                      {displaySection ? `-${displaySection}` : ''}
                    </strong>
                  </span>
                )}
              </div>
              <div className="sdm-badges-row">
                <StatusBadge label={displayStatus} prefix="Registration" />
                {data && <StatusBadge label={effectiveConsentStatus} prefix="Consent" />}
                {data && !data.isActiveInSchool && <StatusBadge label="INACTIVE IN SCHOOL" />}
              </div>
            </div>
          </div>

          <div className="sdm-header-actions">
            {data?.school && onOpenSchool && (
              <button
                type="button"
                className="sap-btn sap-btn-secondary sap-btn-sm"
                onClick={() => {
                  onClose();
                  onOpenSchool(data.school!.id);
                }}
              >
                View School
              </button>
            )}
            <button
              type="button"
              className="sdm-close-btn"
              onClick={onClose}
              aria-label="Close student details modal"
              title="Close (Esc)"
            >
              ×
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="sdm-body">
          {loading ? (
            <>
              <div className="sdm-stats">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="sdm-stat">
                    <div className="sdm-skel" style={{ width: '55%', height: 12 }} />
                    <div className="sdm-skel" style={{ width: 28, height: 22 }} />
                  </div>
                ))}
              </div>
              <div className="sdm-grid">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="sdm-card">
                    <div className="sdm-skel" style={{ width: '42%', height: 16 }} />
                    <div className="sdm-skel" style={{ width: '88%', height: 14 }} />
                    <div className="sdm-skel" style={{ width: '74%', height: 14 }} />
                    <div className="sdm-skel" style={{ width: '65%', height: 14 }} />
                  </div>
                ))}
              </div>
            </>
          ) : error || !data ? (
            <div className="sdm-card sdm-card-accent">
              <div className="sdm-card-head">
                <h3 className="sdm-card-title">Unable to load student profile</h3>
              </div>
              <p style={{ margin: 0, fontSize: '0.86rem', color: '#f3cfd8' }}>
                {error ?? 'The student record could not be retrieved.'}
              </p>
              <div>
                <button type="button" className="sap-btn sap-btn-primary sap-btn-sm" onClick={() => void load()}>
                  Retry
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Compact Activity Counts */}
              <div className="sdm-stats">
                <div className="sdm-stat sdm-stat-pink">
                  <span className="sdm-stat-label">Submissions</span>
                  <span className="sdm-stat-value">{data._count.learningSubmissions}</span>
                </div>
                <div className="sdm-stat sdm-stat-teal">
                  <span className="sdm-stat-label">Achievements</span>
                  <span className="sdm-stat-value">{data._count.achievements}</span>
                </div>
                <div className="sdm-stat">
                  <span className="sdm-stat-label">Clubs</span>
                  <span className="sdm-stat-value">{data._count.clubMemberships}</span>
                </div>
                <div className="sdm-stat">
                  <span className="sdm-stat-label">Events</span>
                  <span className="sdm-stat-value">{data._count.eventRegistrations}</span>
                </div>
              </div>

              {(data.rejectionReason || data.infoRequestNote) && (
                <div className="sdm-note-box">
                  <strong>{data.rejectionReason ? 'Rejection Reason: ' : 'Information Requested: '}</strong>
                  {data.rejectionReason ?? data.infoRequestNote}
                </div>
              )}

              <div className="sdm-grid">
                {/* B. Personal Information */}
                <section className="sdm-card" aria-label="Personal Information">
                  <div className="sdm-card-head">
                    <h3 className="sdm-card-title">
                      <span className="sdm-icon-badge sdm-icon-badge-pink" aria-hidden="true">👤</span>
                      Personal Information
                    </h3>
                  </div>
                  <div className="sdm-fields">
                    <Field label="Full Name" value={data.user.fullName} />
                    <Field label="Date of Birth" value={data.dateOfBirth ? formatDateOnly(data.dateOfBirth) : null} />
                    <Field label="Gender" value={null} fallback="Not provided" />
                    <Field label="Phone Number" value={data.mobileNumber ?? data.user.mobileNumber} />
                    <Field label="Email Address" value={data.user.email} wide />
                    <Field label="Address / City" value={data.city} wide />
                  </div>
                </section>

                {/* C. Academic Information */}
                <section className="sdm-card" aria-label="Academic Information">
                  <div className="sdm-card-head">
                    <h3 className="sdm-card-title">
                      <span className="sdm-icon-badge" aria-hidden="true">🎓</span>
                      Academic Information
                    </h3>
                    <StatusBadge label={data.isActiveInSchool ? 'ACTIVE' : 'INACTIVE'} />
                  </div>
                  <div className="sdm-fields">
                    <Field label="School Name" value={data.school?.name} wide />
                    <Field label="School Registration ID" value={data.school?.registrationNumber ?? data.school?.code} />
                    <Field label="Admission Number" value={data.admissionNumber ?? data.studentId} />
                    <Field
                      label="Class"
                      value={
                        data.studentClass
                          ? /^(class|grade)\b/i.test(data.studentClass)
                            ? data.studentClass
                            : `Class ${data.studentClass}`
                          : null
                      }
                    />
                    <Field label="Section" value={data.section} />
                    <Field label="Academic Year" value={data.academicYear} />
                    <Field label="Board" value={data.school?.board} />
                  </div>
                </section>

                {/* D. Parent and Guardian Information */}
                <section className="sdm-card sdm-card-accent" aria-label="Parent and Guardian Information">
                  <div className="sdm-card-head">
                    <h3 className="sdm-card-title">
                      <span className="sdm-icon-badge sdm-icon-badge-pink" aria-hidden="true">🛡</span>
                      Parent &amp; Guardian
                    </h3>
                    <StatusBadge label={effectiveConsentStatus} />
                  </div>
                  <div className="sdm-fields">
                    <Field label="Guardian Name" value={data.parentName ?? primaryConsent?.parentName} />
                    <Field label="Relationship" value={null} fallback="Not provided" />
                    <Field label="Guardian Email" value={guardianEmail} />
                    <Field label="Contact Number" value={guardianPhone} />
                    <Field label="Consent Status" value={effectiveConsentStatus.replace(/_/g, ' ')} />
                    <Field
                      label="Consent Date"
                      value={primaryConsent?.submittedAt ? formatDateOnly(primaryConsent.submittedAt) : null}
                      fallback="Not recorded"
                    />
                  </div>
                  {data.consents.length > 0 && (
                    <div className="sdm-consent-list">
                      {data.consents.map((c) => (
                        <div key={c.id} className="sdm-consent-item">
                          <div>
                            <div style={{ fontWeight: 600, color: '#edf4f5' }}>
                              {c.consentType.replace(/_/g, ' ')}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#9ab4b8' }}>
                              v{c.consentVersion} · {c.consentSource.replace(/_/g, ' ')}
                            </div>
                          </div>
                          <StatusBadge label={c.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* F. Account Information */}
                <section className="sdm-card" aria-label="Account Information">
                  <div className="sdm-card-head">
                    <h3 className="sdm-card-title">
                      <span className="sdm-icon-badge" aria-hidden="true">🔐</span>
                      Account Information
                    </h3>
                    <StatusBadge label={data.user.status} />
                  </div>
                  <div className="sdm-fields">
                    <Field label="Account Status" value={data.user.status.replace(/_/g, ' ')} />
                    <Field label="Account Created" value={formatDateOnly(data.user.createdAt)} />
                    <Field
                      label="Last Login"
                      value={data.lastLoginAt ? formatDateTime(data.lastLoginAt) : null}
                      fallback="Never signed in"
                    />
                    <Field label="Email Verification" value={null} fallback="Not tracked" />
                    <Field label="Username" value={data.username} />
                    <Field label="Student Record ID" value={data.id.slice(0, 8).toUpperCase()} />
                  </div>
                </section>

                {/* E. Registration and Verification Timeline */}
                <section className="sdm-card sdm-card-full" aria-label="Registration and Verification Information">
                  <div className="sdm-card-head">
                    <h3 className="sdm-card-title">
                      <span className="sdm-icon-badge" aria-hidden="true">📋</span>
                      Registration &amp; Verification Timeline
                    </h3>
                    <StatusBadge label={data.status} />
                  </div>
                  <div className="sdm-fields" style={{ marginBottom: 4 }}>
                    <Field label="Registration Submitted" value={formatDateTime(data.createdAt)} />
                    <Field label="Review Status" value={data.status.replace(/_/g, ' ')} />
                    <Field
                      label="School Approved On"
                      value={data.school?.approvedAt ? formatDateOnly(data.school.approvedAt) : null}
                      fallback="Not yet approved"
                    />
                    <Field
                      label="Reviewed By"
                      value={data.reviewer ? `${data.reviewer.fullName ?? data.reviewer.email} (${data.reviewer.role.replace(/_/g, ' ')})` : null}
                      fallback="Pending review"
                    />
                  </div>
                  <div className="sdm-timeline">
                    {timeline.map((item) => (
                      <div key={item.id} className="sdm-tl-item">
                        <div className="sdm-tl-rail">
                          <span className={`sdm-tl-dot ${item.tone}`} />
                          <span className="sdm-tl-line" />
                        </div>
                        <div className="sdm-tl-content">
                          <div className="sdm-tl-top">
                            <span className="sdm-tl-title">{item.title}</span>
                            <span className="sdm-tl-date">{item.date}</span>
                          </div>
                          <div className="sdm-tl-desc">{item.description}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <footer className="sdm-footer">
          <span className="sdm-footer-meta">
            Sensitive authentication data (passwords, tokens, secrets) is strictly excluded.
          </span>
          <div className="sdm-footer-actions">
            {data?.school && onOpenSchool && (
              <button
                type="button"
                className="sap-btn sap-btn-teal sap-btn-sm"
                onClick={() => {
                  onClose();
                  onOpenSchool(data.school!.id);
                }}
              >
                Open School Workspace
              </button>
            )}
            <button type="button" className="sap-btn sap-btn-primary sap-btn-sm" onClick={onClose}>
              Close
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
