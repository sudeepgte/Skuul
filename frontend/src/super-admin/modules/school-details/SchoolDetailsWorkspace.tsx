import { useMemo, useState, type FormEvent } from 'react';
import { apiRequest } from '../../../school-admin/api';
import { EmptyPanel, Pager, Pill, SaModal, fmtDate } from '../../components/SuperAdminUi';
import { StudentDetailsModal } from '../../components/StudentDetailsModal';
import type { NotifyFn } from '../../types';
import './school-details.css';
import type { SchoolDetailRecord, SchoolDetailTabKey } from './school-details.types';

const PAGE_SIZE = 10;

function paginate<T>(items: T[], page: number) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  return {
    rows: items.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    meta: { page: safePage, limit: PAGE_SIZE, total, totalPages },
  };
}

function schoolInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'SC'
  );
}

export function SchoolDetailsWorkspace({
  school,
  accessToken,
  onBack,
  onReload,
  onNotify,
}: {
  school: SchoolDetailRecord;
  accessToken: string;
  onBack: () => void;
  onReload: () => Promise<void>;
  onNotify: NotifyFn;
}) {
  const [tab, setTab] = useState<SchoolDetailTabKey>('overview');
  const [statusModal, setStatusModal] = useState<{ next: string; label: string } | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);

  // Edit School Info state
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    name: school.name,
    schoolType: school.schoolType ?? '',
    board: school.board ?? '',
    contactEmail: school.contactEmail ?? '',
    contactNumber: school.contactNumber ?? '',
    city: school.city ?? '',
    state: school.state ?? '',
    principalName: school.principalName ?? '',
    website: school.website ?? '',
    description: school.description ?? '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Tab search/filter/pagination states
  const [q, setQ] = useState('');
  const [filterA, setFilterA] = useState('');
  const [filterB, setFilterB] = useState('');
  const [page, setPage] = useState(1);
  const [clubView, setClubView] = useState<'cards' | 'table'>('cards');
  const [selectedTeacher, setSelectedTeacher] = useState<SchoolDetailRecord['teachers'][number] | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<SchoolDetailRecord['students'][number] | null>(null);

  function switchTab(next: SchoolDetailTabKey) {
    setTab(next);
    setQ('');
    setFilterA('');
    setFilterB('');
    setPage(1);
  }

  async function submitStatus() {
    if (!statusModal) return;
    try {
      setSavingStatus(true);
      await apiRequest(`/super-admin/schools/${school.id}/status`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: statusModal.next, reason: statusReason || undefined }),
      });
      onNotify(`${school.name} marked ${statusModal.next.replace(/_/g, ' ')}`, 'success');
      setStatusModal(null);
      setStatusReason('');
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Status update failed', 'error');
    } finally {
      setSavingStatus(false);
    }
  }

  async function saveSchoolInfo(e: FormEvent) {
    e.preventDefault();
    try {
      setSavingEdit(true);
      await apiRequest(`/super-admin/schools/${school.id}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify(editForm),
      });
      onNotify('School profile updated successfully', 'success');
      setEditing(false);
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update school info', 'error');
    } finally {
      setSavingEdit(false);
    }
  }

  const statCards: { key: SchoolDetailTabKey; label: string; value: number; badge: string; tone?: string }[] = [
    { key: 'admins', label: 'Administrators', value: 1, badge: 'AD', tone: 'accent-pink' },
    { key: 'teachers', label: 'Teachers', value: school._count.teachers, badge: 'TC', tone: 'accent-teal' },
    { key: 'students', label: 'Students', value: school._count.students, badge: 'ST', tone: 'accent-pink' },
    { key: 'parents', label: 'Parent Consents', value: school._count.parentConsents, badge: 'PR', tone: 'accent-teal' },
    { key: 'clubs', label: 'Clubs', value: school._count.clubs, badge: 'CL' },
    { key: 'events', label: 'Events', value: school._count.events, badge: 'EV' },
    { key: 'competitions', label: 'Competitions', value: school._count.competitionEntries, badge: 'CP' },
    { key: 'learning', label: 'Learning Items', value: school._count.learningActivities, badge: 'LA' },
  ];

  const tabs: { key: SchoolDetailTabKey; label: string; count?: number }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'info', label: 'School Information' },
    { key: 'admins', label: 'Administrators', count: 1 },
    { key: 'teachers', label: 'Teachers', count: school._count.teachers },
    { key: 'students', label: 'Students', count: school._count.students },
    { key: 'parents', label: 'Parents', count: school._count.parentConsents },
    { key: 'clubs', label: 'Clubs', count: school._count.clubs },
    { key: 'events', label: 'Events', count: school._count.events },
    { key: 'competitions', label: 'Competitions', count: school._count.competitionEntries },
    { key: 'learning', label: 'Learning Activities', count: school._count.learningActivities },
    { key: 'subscription', label: 'Subscription', count: school._count.subscriptions },
    { key: 'history', label: 'Activity History', count: school.activityHistory.length },
  ];

  const ql = q.trim().toLowerCase();

  const filteredTeachers = useMemo(
    () =>
      school.teachers.filter((t) => {
        if (filterA && t.status !== filterA) return false;
        if (ql) {
          const hay = `${t.user.fullName ?? ''} ${t.user.email} ${t.employeeId ?? ''} ${t.subject ?? ''}`.toLowerCase();
          if (!hay.includes(ql)) return false;
        }
        return true;
      }),
    [school.teachers, ql, filterA],
  );

  const uniqueClasses = useMemo(
    () => Array.from(new Set(school.students.map((s) => s.studentClass).filter(Boolean) as string[])).sort(),
    [school.students],
  );

  const filteredStudents = useMemo(
    () =>
      school.students.filter((s) => {
        if (filterA && s.status !== filterA) return false;
        if (filterB && s.studentClass !== filterB) return false;
        if (ql) {
          const hay = `${s.user.fullName ?? ''} ${s.user.email} ${s.admissionNumber ?? ''} ${s.studentId ?? ''}`.toLowerCase();
          if (!hay.includes(ql)) return false;
        }
        return true;
      }),
    [school.students, ql, filterA, filterB],
  );

  const filteredParents = useMemo(
    () =>
      school.parentConsents.filter((p) => {
        if (filterA && p.status !== filterA) return false;
        if (ql) {
          const hay = `${p.parentName} ${p.student.user.fullName ?? ''} ${p.consentType}`.toLowerCase();
          if (!hay.includes(ql)) return false;
        }
        return true;
      }),
    [school.parentConsents, ql, filterA],
  );

  const filteredClubs = useMemo(
    () =>
      school.clubs.filter((c) => {
        if (filterA && c.status !== filterA) return false;
        if (ql) {
          const hay = `${c.name} ${c.category} ${c.coordinator?.user.fullName ?? ''}`.toLowerCase();
          if (!hay.includes(ql)) return false;
        }
        return true;
      }),
    [school.clubs, ql, filterA],
  );

  const filteredEvents = useMemo(
    () =>
      school.events.filter((ev) => {
        if (filterA && ev.status !== filterA) return false;
        if (ql && !`${ev.name} ${ev.category}`.toLowerCase().includes(ql)) return false;
        return true;
      }),
    [school.events, ql, filterA],
  );

  const filteredCompetitions = useMemo(
    () =>
      school.competitionEntries.filter((c) => {
        if (filterA && c.status !== filterA) return false;
        if (ql && !`${c.competition.name} ${c.competition.category}`.toLowerCase().includes(ql)) return false;
        return true;
      }),
    [school.competitionEntries, ql, filterA],
  );

  const filteredLearning = useMemo(
    () =>
      school.learningActivities.filter((l) => {
        if (filterA && l.activityType !== filterA) return false;
        if (filterB && l.status !== filterB) return false;
        if (ql && !`${l.title} ${l.subject} ${l.teacher.user.fullName ?? ''}`.toLowerCase().includes(ql)) return false;
        return true;
      }),
    [school.learningActivities, ql, filterA, filterB],
  );

  const filteredHistory = useMemo(
    () =>
      school.activityHistory.filter((h) => {
        if (filterA && h.source !== filterA) return false;
        if (ql && !`${h.actorEmail} ${h.action} ${h.summary}`.toLowerCase().includes(ql)) return false;
        return true;
      }),
    [school.activityHistory, ql, filterA],
  );

  const isPending = school.status === 'PENDING_APPROVAL';
  const isApproved = school.status === 'APPROVED';
  const activeSub = school.subscriptions[0] ?? null;

  return (
    <div className="sd-wrap">
      {/* A. SPACIOUS SCHOOL DETAILS HEADER */}
      <header className="sd-header">
        <div className="sd-header-top">
          <button type="button" className="sd-back-btn" onClick={onBack}>
            <span aria-hidden="true">←</span>
            <span>Back to Schools</span>
          </button>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Pill label={school.status} />
            <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => void onReload()}>
              Refresh
            </button>
          </div>
        </div>

        <div className="sd-identity">
          <div className="sd-identity-left">
            <div className="sd-emblem" aria-hidden="true">{schoolInitials(school.name)}</div>
            <div className="sd-title-block">
              <h2 className="sd-school-name">{school.name}</h2>
              <div className="sd-meta-chips">
                <span className="sd-chip">Code: <strong>{school.code}</strong></span>
                {school.schoolType && <span className="sd-chip">{school.schoolType}</span>}
                {school.board && <span className="sd-chip">Board: {school.board}</span>}
                <span className="sd-chip">Registered {fmtDate(school.createdAt)}</span>
                {([school.city, school.state].filter(Boolean).length > 0) && (
                  <span className="sd-chip">{[school.city, school.state].filter(Boolean).join(', ')}</span>
                )}
              </div>
            </div>
          </div>

          <div className="sd-actions">
            {isPending && (
              <>
                <button
                  type="button"
                  className="sap-btn sap-btn-teal"
                  onClick={() => setStatusModal({ next: 'APPROVED', label: 'Approve School' })}
                >
                  Approve School
                </button>
                <button
                  type="button"
                  className="sap-btn sap-btn-danger"
                  onClick={() => setStatusModal({ next: 'REJECTED', label: 'Reject School' })}
                >
                  Reject School
                </button>
              </>
            )}
            {isApproved && (
              <button
                type="button"
                className="sap-btn sap-btn-danger sap-btn-sm"
                onClick={() => setStatusModal({ next: 'SUSPENDED', label: 'Suspend School' })}
              >
                Suspend School
              </button>
            )}
            {!isPending && !isApproved && (
              <button
                type="button"
                className="sap-btn sap-btn-teal sap-btn-sm"
                onClick={() => setStatusModal({ next: 'APPROVED', label: 'Reactivate School' })}
              >
                Reactivate School
              </button>
            )}
            <button
              type="button"
              className="sap-btn sap-btn-primary sap-btn-sm"
              onClick={() => {
                setEditForm({
                  name: school.name,
                  schoolType: school.schoolType ?? '',
                  board: school.board ?? '',
                  contactEmail: school.contactEmail ?? '',
                  contactNumber: school.contactNumber ?? '',
                  city: school.city ?? '',
                  state: school.state ?? '',
                  principalName: school.principalName ?? '',
                  website: school.website ?? '',
                  description: school.description ?? '',
                });
                switchTab('info');
                setEditing(true);
              }}
            >
              Edit School
            </button>
          </div>
        </div>
      </header>

      {/* B. 8 INTERACTIVE SUMMARY STAT CARDS */}
      <section className="sd-stats-grid" aria-label="School summary counts">
        {statCards.map((c) => (
          <button
            key={c.key}
            type="button"
            className={`sd-stat-card ${c.tone ?? ''} ${tab === c.key ? 'active-stat' : ''}`}
            onClick={() => switchTab(c.key)}
          >
            <div>
              <div className="sd-stat-label">{c.label}</div>
              <div className="sd-stat-val">{c.value.toLocaleString()}</div>
            </div>
            <span className="sd-stat-badge" aria-hidden="true">{c.badge}</span>
          </button>
        ))}
      </section>

      {/* C. 12-TAB NAVIGATION BAR */}
      <nav className="sd-tabs-bar" aria-label="School details sections">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`sd-tab-btn ${tab === t.key ? 'active' : ''}`}
            onClick={() => switchTab(t.key)}
          >
            <span>{t.label}</span>
            {t.count !== undefined && <span className="sd-tab-count">{t.count}</span>}
          </button>
        ))}
      </nav>

      {/* D. TAB CONTENT */}
      {tab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="sap-panel">
            <div className="sap-panel-head">
              <div>
                <h3 className="sap-panel-title">Onboarding &amp; Approval Progress</h3>
                <div className="sap-panel-sub">Live lifecycle state of {school.name}</div>
              </div>
              <Pill label={school.status} />
            </div>
            <div className="sd-progress">
              <div className="sd-step done">
                <div className="sd-step-num">Step 1</div>
                <div className="sd-step-title">School Registered</div>
                <div style={{ color: 'var(--sap-muted)', marginTop: 2 }}>{fmtDate(school.createdAt)}</div>
              </div>
              <div className={`sd-step ${isPending ? 'current' : 'done'}`}>
                <div className="sd-step-num">Step 2</div>
                <div className="sd-step-title">Admin Verification</div>
                <div style={{ color: 'var(--sap-muted)', marginTop: 2 }}>
                  {school.approvedAt ? `Approved ${fmtDate(school.approvedAt)}` : isPending ? 'Awaiting Super Admin' : school.status.replace(/_/g, ' ')}
                </div>
              </div>
              <div className={`sd-step ${school._count.teachers + school._count.students > 0 ? 'done' : isApproved ? 'current' : ''}`}>
                <div className="sd-step-num">Step 3</div>
                <div className="sd-step-title">Staff &amp; Students</div>
                <div style={{ color: 'var(--sap-muted)', marginTop: 2 }}>
                  {school._count.teachers} teachers · {school._count.students} students
                </div>
              </div>
              <div className={`sd-step ${activeSub ? 'done' : ''}`}>
                <div className="sd-step-num">Step 4</div>
                <div className="sd-step-title">Subscription Plan</div>
                <div style={{ color: 'var(--sap-muted)', marginTop: 2 }}>
                  {activeSub ? activeSub.plan.name : 'No active plan'}
                </div>
              </div>
            </div>
            {school.platformRemarks && (
              <div style={{ marginTop: 12, padding: '10px 14px', borderRadius: 12, background: 'rgba(46,21,27,0.52)', border: '1px solid rgba(218,123,147,0.28)', fontSize: '0.82rem' }}>
                <strong>Platform Remarks:</strong> {school.platformRemarks}
              </div>
            )}
          </section>

          <div className="sap-grid-2">
            <section className="sap-panel">
              <div className="sap-panel-head">
                <h3 className="sap-panel-title">School Profile &amp; Admin</h3>
                <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => switchTab('info')}>Full Details →</button>
              </div>
              <div className="sd-kv-list">
                <div className="sd-kv"><span className="sd-kv-k">Primary Admin</span><span className="sd-kv-v">{school.admin.fullName ?? '—'} ({school.admin.email})</span></div>
                <div className="sd-kv"><span className="sd-kv-k">School Code</span><span className="sd-kv-v"><code>{school.code}</code></span></div>
                <div className="sd-kv"><span className="sd-kv-k">Contact</span><span className="sd-kv-v">{school.contactEmail ?? '—'} · {school.contactNumber ?? '—'}</span></div>
                <div className="sd-kv"><span className="sd-kv-k">Location</span><span className="sd-kv-v">{[school.city, school.state, school.country].filter(Boolean).join(', ') || '—'}</span></div>
                <div className="sd-kv"><span className="sd-kv-k">Board / Type</span><span className="sd-kv-v">{[school.board, school.schoolType].filter(Boolean).join(' · ') || '—'}</span></div>
              </div>
            </section>

            <section className="sap-panel">
              <div className="sap-panel-head">
                <h3 className="sap-panel-title">Recent School Activity</h3>
                <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => switchTab('history')}>View All →</button>
              </div>
              {school.activityHistory.length === 0 ? (
                <EmptyPanel title="No activity recorded yet" description="Approvals, profile edits, and school admin actions will appear here." />
              ) : (
                <div className="sd-kv-list">
                  {school.activityHistory.slice(0, 5).map((h) => (
                    <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, paddingBottom: 8, borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: '0.8rem' }}>
                      <div>
                        <div style={{ fontWeight: 600, color: '#FFFFFF' }}>{h.summary}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--sap-muted)' }}>{h.actorEmail} · {h.source}</div>
                      </div>
                      <span style={{ color: 'var(--sap-muted)', whiteSpace: 'nowrap', fontSize: '0.72rem' }}>{fmtDate(h.createdAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <div className="sap-grid-3">
            <section className="sap-panel">
              <div className="sap-panel-head">
                <h3 className="sap-panel-title">Recent Events</h3>
                <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => switchTab('events')}>Open</button>
              </div>
              {school.events.length === 0 ? (
                <EmptyPanel title="No events yet" description="Published campus events appear here." />
              ) : (
                school.events.slice(0, 3).map((ev) => (
                  <div key={ev.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '7px 0', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: '0.8rem' }}>
                    <span>{ev.name}</span><Pill label={ev.status} />
                  </div>
                ))
              )}
            </section>

            <section className="sap-panel">
              <div className="sap-panel-head">
                <h3 className="sap-panel-title">Competitions</h3>
                <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => switchTab('competitions')}>Open</button>
              </div>
              {school.competitionEntries.length === 0 ? (
                <EmptyPanel title="No entries yet" description="School competition entries appear here." />
              ) : (
                school.competitionEntries.slice(0, 3).map((c) => (
                  <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '7px 0', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: '0.8rem' }}>
                    <span>{c.competition.name}</span><Pill label={c.status} />
                  </div>
                ))
              )}
            </section>

            <section className="sap-panel">
              <div className="sap-panel-head">
                <h3 className="sap-panel-title">Learning Activities</h3>
                <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => switchTab('learning')}>Open</button>
              </div>
              {school.learningActivities.length === 0 ? (
                <EmptyPanel title="No learning items yet" description="Teacher assignments and quizzes appear here." />
              ) : (
                school.learningActivities.slice(0, 3).map((l) => (
                  <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '7px 0', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: '0.8rem' }}>
                    <span>{l.title}</span><Pill label={l.activityType} />
                  </div>
                ))
              )}
            </section>
          </div>
        </div>
      )}

      {tab === 'info' && (
        <section className="sap-panel">
          <div className="sap-panel-head">
            <div>
              <h3 className="sap-panel-title">School Information</h3>
              <div className="sap-panel-sub">Structured identity, contact, location, affiliation, and registration details</div>
            </div>
            {!editing ? (
              <button
                type="button"
                className="sap-btn sap-btn-primary sap-btn-sm"
                onClick={() => setEditing(true)}
              >
                Edit Information
              </button>
            ) : (
              <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => setEditing(false)}>
                Cancel Editing
              </button>
            )}
          </div>

          {editing ? (
            <form onSubmit={(e) => void saveSchoolInfo(e)} className="sap-grid-2">
              <div className="sap-field"><label>School Name *</label><input className="sap-input" required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} /></div>
              <div className="sap-field"><label>School Type</label><input className="sap-input" value={editForm.schoolType} onChange={(e) => setEditForm({ ...editForm, schoolType: e.target.value })} /></div>
              <div className="sap-field"><label>Board Affiliation</label><input className="sap-input" value={editForm.board} onChange={(e) => setEditForm({ ...editForm, board: e.target.value })} /></div>
              <div className="sap-field"><label>Principal Name</label><input className="sap-input" value={editForm.principalName} onChange={(e) => setEditForm({ ...editForm, principalName: e.target.value })} /></div>
              <div className="sap-field"><label>Contact Email</label><input type="email" className="sap-input" value={editForm.contactEmail} onChange={(e) => setEditForm({ ...editForm, contactEmail: e.target.value })} /></div>
              <div className="sap-field"><label>Contact Number</label><input className="sap-input" value={editForm.contactNumber} onChange={(e) => setEditForm({ ...editForm, contactNumber: e.target.value })} /></div>
              <div className="sap-field"><label>City</label><input className="sap-input" value={editForm.city} onChange={(e) => setEditForm({ ...editForm, city: e.target.value })} /></div>
              <div className="sap-field"><label>State</label><input className="sap-input" value={editForm.state} onChange={(e) => setEditForm({ ...editForm, state: e.target.value })} /></div>
              <div className="sap-field"><label>Website</label><input className="sap-input" value={editForm.website} onChange={(e) => setEditForm({ ...editForm, website: e.target.value })} /></div>
              <div className="sap-field" style={{ gridColumn: '1 / -1' }}><label>Description</label><textarea className="sap-textarea" value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} /></div>
              <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="sap-btn sap-btn-secondary" onClick={() => setEditing(false)}>Cancel</button>
                <button type="submit" className="sap-btn sap-btn-primary" disabled={savingEdit}>{savingEdit ? 'Saving…' : 'Save Changes'}</button>
              </div>
            </form>
          ) : (
            <div className="sd-info-grid">
              <div className="sd-info-card">
                <h4 className="sd-info-card-title">Basic Identity</h4>
                <div className="sd-kv-list">
                  <div className="sd-kv"><span className="sd-kv-k">School Name</span><span className="sd-kv-v">{school.name}</span></div>
                  <div className="sd-kv"><span className="sd-kv-k">School Code</span><span className="sd-kv-v"><code>{school.code}</code></span></div>
                  <div className="sd-kv"><span className="sd-kv-k">Reg. Number</span><span className="sd-kv-v">{school.registrationNumber ?? '—'}</span></div>
                  <div className="sd-kv"><span className="sd-kv-k">Established</span><span className="sd-kv-v">{school.establishedYear ?? '—'}</span></div>
                </div>
              </div>
              <div className="sd-info-card">
                <h4 className="sd-info-card-title">Board &amp; Affiliation</h4>
                <div className="sd-kv-list">
                  <div className="sd-kv"><span className="sd-kv-k">School Type</span><span className="sd-kv-v">{school.schoolType ?? '—'}</span></div>
                  <div className="sd-kv"><span className="sd-kv-k">Board</span><span className="sd-kv-v">{school.board ?? '—'}</span></div>
                  <div className="sd-kv"><span className="sd-kv-k">Status</span><span className="sd-kv-v"><Pill label={school.status} /></span></div>
                  <div className="sd-kv"><span className="sd-kv-k">Approved At</span><span className="sd-kv-v">{fmtDate(school.approvedAt)}</span></div>
                </div>
              </div>
              <div className="sd-info-card">
                <h4 className="sd-info-card-title">Contact Details</h4>
                <div className="sd-kv-list">
                  <div className="sd-kv"><span className="sd-kv-k">Email</span><span className="sd-kv-v">{school.contactEmail ?? '—'}</span></div>
                  <div className="sd-kv"><span className="sd-kv-k">Phone</span><span className="sd-kv-v">{school.contactNumber ?? '—'}</span></div>
                  <div className="sd-kv"><span className="sd-kv-k">Alternate Phone</span><span className="sd-kv-v">{school.alternatePhone ?? '—'}</span></div>
                  <div className="sd-kv"><span className="sd-kv-k">Website</span><span className="sd-kv-v">{school.website ?? '—'}</span></div>
                </div>
              </div>
              <div className="sd-info-card">
                <h4 className="sd-info-card-title">Address &amp; Location</h4>
                <div className="sd-kv-list">
                  <div className="sd-kv"><span className="sd-kv-k">Address</span><span className="sd-kv-v">{[school.addressLine1, school.addressLine2, school.address].filter(Boolean).join(', ') || '—'}</span></div>
                  <div className="sd-kv"><span className="sd-kv-k">City / State</span><span className="sd-kv-v">{[school.city, school.state].filter(Boolean).join(', ') || '—'}</span></div>
                  <div className="sd-kv"><span className="sd-kv-k">PIN Code</span><span className="sd-kv-v">{school.pinCode ?? '—'}</span></div>
                  <div className="sd-kv"><span className="sd-kv-k">Country</span><span className="sd-kv-v">{school.country ?? 'India'}</span></div>
                </div>
              </div>
              <div className="sd-info-card">
                <h4 className="sd-info-card-title">Principal Information</h4>
                <div className="sd-kv-list">
                  <div className="sd-kv"><span className="sd-kv-k">Principal Name</span><span className="sd-kv-v">{school.principalName ?? '—'}</span></div>
                  <div className="sd-kv"><span className="sd-kv-k">Principal Email</span><span className="sd-kv-v">{school.principalEmail ?? '—'}</span></div>
                  <div className="sd-kv"><span className="sd-kv-k">Principal Phone</span><span className="sd-kv-v">{school.principalPhone ?? '—'}</span></div>
                </div>
              </div>
              <div className="sd-info-card">
                <h4 className="sd-info-card-title">Registration Info</h4>
                <div className="sd-kv-list">
                  <div className="sd-kv"><span className="sd-kv-k">Registered On</span><span className="sd-kv-v">{fmtDate(school.createdAt)}</span></div>
                  <div className="sd-kv"><span className="sd-kv-k">Last Updated</span><span className="sd-kv-v">{fmtDate(school.updatedAt)}</span></div>
                  <div className="sd-kv"><span className="sd-kv-k">About</span><span className="sd-kv-v">{school.description ?? 'No description provided.'}</span></div>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {tab === 'admins' && (
        <section className="sap-panel">
          <div className="sap-panel-head">
            <div><h3 className="sap-panel-title">Administrators</h3><div className="sap-panel-sub">School-scoped administrator assigned to {school.name}</div></div>
          </div>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>Administrator</th><th>Email</th><th>Mobile</th><th>Role</th><th>Status</th><th>Joined</th></tr></thead>
              <tbody>
                <tr>
                  <td style={{ fontWeight: 700 }}>{school.admin.fullName ?? '—'}</td>
                  <td>{school.admin.email}</td>
                  <td>{school.admin.mobileNumber ?? '—'}</td>
                  <td><Pill label="SCHOOL_ADMIN" /></td>
                  <td><Pill label={school.admin.status} /></td>
                  <td>{fmtDate(school.admin.createdAt)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'teachers' && (() => {
        const paged = paginate(filteredTeachers, page);
        return (
          <section className="sap-panel">
            <div className="sap-panel-head">
              <div><h3 className="sap-panel-title">Teachers</h3><div className="sap-panel-sub">Faculty members registered under {school.name}</div></div>
            </div>
            <div className="sap-toolbar">
              <input className="sap-input" placeholder="Search name, email, employee ID, subject…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} style={{ minWidth: 250 }} />
              <select className="sap-select" value={filterA} onChange={(e) => { setFilterA(e.target.value); setPage(1); }}>
                <option value="">All Statuses</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option>
              </select>
            </div>
            {paged.rows.length === 0 ? (
              <EmptyPanel title="No teachers registered yet." description="Teachers added or approved for this school will appear here." />
            ) : (
              <>
                <div className="sap-table-wrap">
                  <table className="sap-table">
                    <thead><tr><th>Teacher</th><th>Employee ID</th><th>Subject</th><th>Assigned Classes</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {paged.rows.map((t) => (
                        <tr key={t.id}>
                          <td><div style={{ fontWeight: 700 }}>{t.user.fullName ?? '—'}</div><div style={{ fontSize: '0.72rem', color: 'var(--sap-muted)' }}>{t.user.email}</div></td>
                          <td>{t.employeeId ?? '—'}</td>
                          <td>{t.subject ?? '—'}</td>
                          <td>{t.assignments.length > 0 ? t.assignments.map((a) => `${a.className}${a.section ? `-${a.section}` : ''}`).join(', ') : 'Unassigned'}</td>
                          <td><Pill label={t.status} /></td>
                          <td><button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => setSelectedTeacher(t)}>View</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager meta={paged.meta} onPage={setPage} />
              </>
            )}
          </section>
        );
      })()}

      {tab === 'students' && (() => {
        const paged = paginate(filteredStudents, page);
        return (
          <section className="sap-panel">
            <div className="sap-panel-head">
              <div><h3 className="sap-panel-title">Students</h3><div className="sap-panel-sub">Enrolled student directory for {school.name}</div></div>
            </div>
            <div className="sap-toolbar">
              <input className="sap-input" placeholder="Search name, email, admission #…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} style={{ minWidth: 250 }} />
              <select className="sap-select" value={filterB} onChange={(e) => { setFilterB(e.target.value); setPage(1); }}>
                <option value="">All Classes</option>{uniqueClasses.map((c) => <option key={c} value={c}>Class {c}</option>)}
              </select>
              <select className="sap-select" value={filterA} onChange={(e) => { setFilterA(e.target.value); setPage(1); }}>
                <option value="">All Statuses</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option>
              </select>
            </div>
            {paged.rows.length === 0 ? (
              <EmptyPanel title="No students enrolled yet." description="Students registered and linked to this school will appear here." />
            ) : (
              <>
                <div className="sap-table-wrap">
                  <table className="sap-table">
                    <thead><tr><th>Student</th><th>Admission #</th><th>Class / Section</th><th>Academic Year</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {paged.rows.map((s) => (
                        <tr key={s.id}>
                          <td><div style={{ fontWeight: 700 }}>{s.user.fullName ?? '—'}</div><div style={{ fontSize: '0.72rem', color: 'var(--sap-muted)' }}>{s.user.email}</div></td>
                          <td>{s.admissionNumber ?? s.studentId ?? '—'}</td>
                          <td>{s.studentClass ?? '-'}{s.section ? `-${s.section}` : ''}</td>
                          <td>{s.academicYear ?? '—'}</td>
                          <td><Pill label={s.status} /></td>
                          <td><button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => setSelectedStudent(s)}>View Details</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager meta={paged.meta} onPage={setPage} />
              </>
            )}
          </section>
        );
      })()}

      {tab === 'parents' && (() => {
        const paged = paginate(filteredParents, page);
        return (
          <section className="sap-panel">
            <div className="sap-panel-head">
              <div><h3 className="sap-panel-title">Parents &amp; Guardian Consents</h3><div className="sap-panel-sub">Auditable guardian consent records linked to students at {school.name}</div></div>
            </div>
            <div className="sap-toolbar">
              <input className="sap-input" placeholder="Search guardian or student…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} style={{ minWidth: 240 }} />
              <select className="sap-select" value={filterA} onChange={(e) => { setFilterA(e.target.value); setPage(1); }}>
                <option value="">All Statuses</option><option value="PENDING">Pending</option><option value="GRANTED">Granted</option><option value="DENIED">Denied</option><option value="WITHDRAWN">Withdrawn</option>
              </select>
            </div>
            {paged.rows.length === 0 ? (
              <EmptyPanel title="No guardian consent records yet." description="Consent records created during student onboarding will appear here." />
            ) : (
              <>
                <div className="sap-table-wrap">
                  <table className="sap-table">
                    <thead><tr><th>Guardian</th><th>Associated Student</th><th>Consent Type</th><th>Status</th><th>Date</th></tr></thead>
                    <tbody>
                      {paged.rows.map((p) => (
                        <tr key={p.id}>
                          <td style={{ fontWeight: 700 }}>{p.parentName}</td>
                          <td>{p.student.user.fullName ?? p.student.user.email} ({p.student.studentClass ?? '-'}{p.student.section ? `-${p.student.section}` : ''})</td>
                          <td>{p.consentType.replace(/_/g, ' ')}</td>
                          <td><Pill label={p.status} /></td>
                          <td>{fmtDate(p.submittedAt ?? p.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager meta={paged.meta} onPage={setPage} />
              </>
            )}
          </section>
        );
      })()}

      {tab === 'clubs' && (() => {
        const paged = paginate(filteredClubs, page);
        return (
          <section className="sap-panel">
            <div className="sap-panel-head">
              <div><h3 className="sap-panel-title">Clubs</h3><div className="sap-panel-sub">Extracurricular clubs managed within {school.name}</div></div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className={`sap-btn sap-btn-sm ${clubView === 'cards' ? 'sap-btn-primary' : 'sap-btn-secondary'}`} onClick={() => setClubView('cards')}>Cards</button>
                <button type="button" className={`sap-btn sap-btn-sm ${clubView === 'table' ? 'sap-btn-primary' : 'sap-btn-secondary'}`} onClick={() => setClubView('table')}>Table</button>
              </div>
            </div>
            <div className="sap-toolbar">
              <input className="sap-input" placeholder="Search club or coordinator…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} style={{ minWidth: 240 }} />
              <select className="sap-select" value={filterA} onChange={(e) => { setFilterA(e.target.value); setPage(1); }}>
                <option value="">All Statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="CLOSED">Closed</option>
              </select>
            </div>
            {paged.rows.length === 0 ? (
              <EmptyPanel title="No clubs created yet." description="School clubs created by the School Admin will appear here." />
            ) : clubView === 'cards' ? (
              <div className="sd-club-grid">
                {paged.rows.map((c) => (
                  <div key={c.id} className="sd-club-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.94rem' }}>{c.name}</strong>
                      <Pill label={c.status} />
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#DA7B93', fontWeight: 600 }}>{c.category}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--sap-muted)' }}>Coordinator: {c.coordinator?.user.fullName ?? 'Unassigned'}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#CFE0E3', marginTop: 4 }}>
                      <span>{c._count.memberships} member{c._count.memberships === 1 ? '' : 's'}</span>
                      <span>{fmtDate(c.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="sap-table-wrap">
                <table className="sap-table">
                  <thead><tr><th>Club</th><th>Category</th><th>Coordinator</th><th>Members</th><th>Status</th><th>Created</th></tr></thead>
                  <tbody>
                    {paged.rows.map((c) => (
                      <tr key={c.id}><td style={{ fontWeight: 700 }}>{c.name}</td><td>{c.category}</td><td>{c.coordinator?.user.fullName ?? 'Unassigned'}</td><td>{c._count.memberships}</td><td><Pill label={c.status} /></td><td>{fmtDate(c.createdAt)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {paged.meta.total > PAGE_SIZE && <Pager meta={paged.meta} onPage={setPage} />}
          </section>
        );
      })()}

      {tab === 'events' && (() => {
        const paged = paginate(filteredEvents, page);
        return (
          <section className="sap-panel">
            <div className="sap-panel-head">
              <div><h3 className="sap-panel-title">Events</h3><div className="sap-panel-sub">School and inter-school events hosted by {school.name}</div></div>
            </div>
            <div className="sap-toolbar">
              <input className="sap-input" placeholder="Search event name or category…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} style={{ minWidth: 240 }} />
              <select className="sap-select" value={filterA} onChange={(e) => { setFilterA(e.target.value); setPage(1); }}>
                <option value="">All Statuses</option><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option>
              </select>
            </div>
            {paged.rows.length === 0 ? (
              <EmptyPanel title="No events scheduled yet." description="Events created by this school will appear here." />
            ) : (
              <>
                <div className="sap-table-wrap">
                  <table className="sap-table">
                    <thead><tr><th>Event</th><th>Category</th><th>Event Date</th><th>Reg. Deadline</th><th>Participants</th><th>Status</th></tr></thead>
                    <tbody>
                      {paged.rows.map((ev) => (
                        <tr key={ev.id}>
                          <td style={{ fontWeight: 700 }}>{ev.name}</td><td>{ev.category}</td><td>{fmtDate(ev.startDate)}</td>
                          <td>{fmtDate(ev.registrationDeadline)}</td><td>{ev._count.registrations}</td><td><Pill label={ev.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager meta={paged.meta} onPage={setPage} />
              </>
            )}
          </section>
        );
      })()}

      {tab === 'competitions' && (() => {
        const paged = paginate(filteredCompetitions, page);
        return (
          <section className="sap-panel">
            <div className="sap-panel-head">
              <div><h3 className="sap-panel-title">Competitions</h3><div className="sap-panel-sub">Official competitions and {school.name} participation records</div></div>
            </div>
            <div className="sap-toolbar">
              <input className="sap-input" placeholder="Search competition…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} style={{ minWidth: 240 }} />
              <select className="sap-select" value={filterA} onChange={(e) => { setFilterA(e.target.value); setPage(1); }}>
                <option value="">All Participation States</option><option value="INTERESTED">Interested</option><option value="CONFIRMED">Confirmed</option><option value="SUBMITTED">Submitted</option><option value="APPROVED">Approved</option>
              </select>
            </div>
            {paged.rows.length === 0 ? (
              <EmptyPanel title="No competition participations yet." description="When this school participates in published competitions, entries will appear here." />
            ) : (
              <>
                <div className="sap-table-wrap">
                  <table className="sap-table">
                    <thead><tr><th>Competition</th><th>Category</th><th>Deadline</th><th>Teams</th><th>Results</th><th>Participation</th></tr></thead>
                    <tbody>
                      {paged.rows.map((c) => (
                        <tr key={c.id}>
                          <td style={{ fontWeight: 700 }}>{c.competition.name}</td>
                          <td>{c.competition.category}</td>
                          <td>{fmtDate(c.competition.registrationDeadline)}</td>
                          <td>{c._count.teams}</td>
                          <td><Pill label={c.competition.isResultPublished ? 'PUBLISHED' : 'PENDING'} /></td>
                          <td><Pill label={c.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager meta={paged.meta} onPage={setPage} />
              </>
            )}
          </section>
        );
      })()}

      {tab === 'learning' && (() => {
        const paged = paginate(filteredLearning, page);
        return (
          <section className="sap-panel">
            <div className="sap-panel-head">
              <div><h3 className="sap-panel-title">Learning Activities</h3><div className="sap-panel-sub">Read-only overview of teacher-published materials, assignments, and quizzes</div></div>
            </div>
            <div className="sap-toolbar">
              <input className="sap-input" placeholder="Search title, subject, teacher…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} style={{ minWidth: 240 }} />
              <select className="sap-select" value={filterA} onChange={(e) => { setFilterA(e.target.value); setPage(1); }}>
                <option value="">All Types</option><option value="MATERIAL">Material</option><option value="ASSIGNMENT">Assignment</option><option value="QUIZ">Quiz</option><option value="PROJECT">Project</option>
              </select>
              <select className="sap-select" value={filterB} onChange={(e) => { setFilterB(e.target.value); setPage(1); }}>
                <option value="">All Statuses</option><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="ACTIVE">Active</option><option value="CLOSED">Closed</option>
              </select>
            </div>
            {paged.rows.length === 0 ? (
              <EmptyPanel title="No learning activities published yet." description="Materials, assignments, and quizzes created by teachers will appear here." />
            ) : (
              <>
                <div className="sap-table-wrap">
                  <table className="sap-table">
                    <thead><tr><th>Activity Title</th><th>Type</th><th>Teacher</th><th>Target Class</th><th>Created</th><th>Status</th></tr></thead>
                    <tbody>
                      {paged.rows.map((l) => (
                        <tr key={l.id}>
                          <td style={{ fontWeight: 700 }}>{l.title}</td>
                          <td><Pill label={l.activityType} /></td>
                          <td>{l.teacher.user.fullName ?? l.teacher.user.email}</td>
                          <td>Class {l.targetClass}{l.targetSection ? `-${l.targetSection}` : ''}</td>
                          <td>{fmtDate(l.createdAt)}</td>
                          <td><Pill label={l.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager meta={paged.meta} onPage={setPage} />
              </>
            )}
          </section>
        );
      })()}

      {tab === 'subscription' && (
        <section className="sap-panel">
          <div className="sap-panel-head">
            <div><h3 className="sap-panel-title">Subscription &amp; Billing</h3><div className="sap-panel-sub">Real plan assignments and gateway-verified transactions only</div></div>
          </div>
          {school.subscriptions.length === 0 ? (
            <EmptyPanel title="No active subscription plan" description="Assign a plan from the Subscriptions module when billing is configured for this school." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {school.subscriptions.map((sub) => (
                <div key={sub.id} className="sd-info-card">
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
                    <div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#FFFFFF' }}>{sub.plan.name} <code style={{ fontSize: '0.78rem', marginLeft: 6 }}>{sub.plan.code}</code></div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--sap-muted)', marginTop: 2 }}>
                        {sub.plan.currency} {Number(sub.plan.priceAmount).toLocaleString()} / {sub.plan.billingCycle} · Started {fmtDate(sub.startedAt)}{sub.expiresAt ? ` · Expires ${fmtDate(sub.expiresAt)}` : ''}
                      </div>
                    </div>
                    <Pill label={sub.status} />
                  </div>
                  {sub.transactions.length > 0 && (
                    <div className="sap-table-wrap">
                      <table className="sap-table">
                        <thead><tr><th>Transaction Ref</th><th>Amount</th><th>Gateway Verified</th><th>Status</th><th>Date</th></tr></thead>
                        <tbody>
                          {sub.transactions.map((tx) => (
                            <tr key={tx.id}>
                              <td><code>{tx.transactionRef}</code></td>
                              <td>{tx.currency} {Number(tx.amount).toLocaleString()}</td>
                              <td><Pill label={tx.verifiedByGateway ? 'VERIFIED' : 'PENDING'} /></td>
                              <td><Pill label={tx.status} /></td>
                              <td>{fmtDate(tx.paidAt ?? tx.createdAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'history' && (() => {
        const paged = paginate(filteredHistory, page);
        return (
          <section className="sap-panel">
            <div className="sap-panel-head">
              <div><h3 className="sap-panel-title">Activity &amp; Audit History</h3><div className="sap-panel-sub">Merged school and platform immutable audit records</div></div>
            </div>
            <div className="sap-toolbar">
              <input className="sap-input" placeholder="Search actor, action, description…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} style={{ minWidth: 250 }} />
              <select className="sap-select" value={filterA} onChange={(e) => { setFilterA(e.target.value); setPage(1); }}>
                <option value="">All Sources</option><option value="PLATFORM">Platform Audit</option><option value="SCHOOL">School Audit</option>
              </select>
            </div>
            {paged.rows.length === 0 ? (
              <EmptyPanel title="No audit records yet." description="School actions and Super Admin governance updates will appear here." />
            ) : (
              <>
                <div className="sap-table-wrap">
                  <table className="sap-table">
                    <thead><tr><th>Actor</th><th>Source</th><th>Action</th><th>Description</th><th>Date</th></tr></thead>
                    <tbody>
                      {paged.rows.map((h) => (
                        <tr key={h.id}>
                          <td><div style={{ fontWeight: 600 }}>{h.actorEmail}</div><div style={{ fontSize: '0.7rem', color: 'var(--sap-muted)' }}>{h.actorRole}</div></td>
                          <td><Pill label={h.source} /></td>
                          <td><code>{h.action}</code></td>
                          <td>{h.summary}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(h.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager meta={paged.meta} onPage={setPage} />
              </>
            )}
          </section>
        );
      })()}

      {/* Confirmation Dialog for Approve / Reject / Suspend / Reactivate */}
      {statusModal && (
        <SaModal title={statusModal.label} onClose={() => setStatusModal(null)}>
          <p style={{ fontSize: '0.88rem', marginTop: 0 }}>
            Confirm changing <strong>{school.name}</strong> to <Pill label={statusModal.next} />. All existing school data is preserved and this decision is permanently logged in the audit trail.
          </p>
          <div className="sap-field">
            <label>Remarks / Reason (optional)</label>
            <textarea className="sap-textarea" value={statusReason} onChange={(e) => setStatusReason(e.target.value)} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
            <button type="button" className="sap-btn sap-btn-secondary" onClick={() => setStatusModal(null)}>Cancel</button>
            <button type="button" className="sap-btn sap-btn-primary" disabled={savingStatus} onClick={() => void submitStatus()}>
              {savingStatus ? 'Updating…' : `Confirm ${statusModal.label}`}
            </button>
          </div>
        </SaModal>
      )}

      {selectedTeacher && (
        <SaModal title={selectedTeacher.user.fullName ?? selectedTeacher.user.email} onClose={() => setSelectedTeacher(null)}>
          <div className="sd-kv-list">
            <div className="sd-kv"><span className="sd-kv-k">Email</span><span className="sd-kv-v">{selectedTeacher.user.email}</span></div>
            <div className="sd-kv"><span className="sd-kv-k">Employee ID</span><span className="sd-kv-v">{selectedTeacher.employeeId ?? '—'}</span></div>
            <div className="sd-kv"><span className="sd-kv-k">Department</span><span className="sd-kv-v">{selectedTeacher.department ?? '—'}</span></div>
            <div className="sd-kv"><span className="sd-kv-k">Subject</span><span className="sd-kv-v">{selectedTeacher.subject ?? '—'}</span></div>
            <div className="sd-kv"><span className="sd-kv-k">Designation</span><span className="sd-kv-v">{selectedTeacher.designation ?? '—'}</span></div>
            <div className="sd-kv"><span className="sd-kv-k">Status</span><span className="sd-kv-v"><Pill label={selectedTeacher.status} /></span></div>
            <div className="sd-kv"><span className="sd-kv-k">Assigned Classes</span><span className="sd-kv-v">{selectedTeacher.assignments.length > 0 ? selectedTeacher.assignments.map((a) => `Class ${a.className}${a.section ? `-${a.section}` : ''} (${a.subject})`).join(', ') : 'None'}</span></div>
          </div>
        </SaModal>
      )}

      {selectedStudent && (
        <StudentDetailsModal
          studentId={selectedStudent.id}
          accessToken={accessToken}
          initialStudent={{
            fullName: selectedStudent.user.fullName,
            email: selectedStudent.user.email,
            admissionNumber: selectedStudent.admissionNumber ?? selectedStudent.studentId,
            studentClass: selectedStudent.studentClass,
            section: selectedStudent.section,
            schoolName: school.name,
            status: selectedStudent.status,
          }}
          onClose={() => setSelectedStudent(null)}
        />
      )}
    </div>
  );
}
