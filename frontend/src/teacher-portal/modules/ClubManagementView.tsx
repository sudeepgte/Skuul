import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';
import { ClubCoverImage } from '../../school-admin/components/ClubCoverImage';
import '../../school-admin/modules/clubs-management.css';

interface ClubItem {
  id: string;
  name: string;
  category: string;
  logoFileId?: string | null;
  meetingSchedule: string | null;
  meetingLocation: string | null;
  status: string;
  memberCount: number;
  activitiesCount: number;
}

interface ClubDetail {
  club: {
    id: string;
    name: string;
    category: string;
    logoFileId?: string | null;
    description?: string | null;
    membershipType?: string | null;
    maxMembers?: number | null;
    eligibleClasses?: string[];
    eligibleSections?: string[];
    meetingSchedule?: string | null;
    meetingLocation?: string | null;
    meetingMode?: string | null;
    meetingDetails?: string | null;
    status?: string;
    memberships: {
      id: string;
      status: string;
      student: { id: string; studentClass: string | null; section: string | null; user: { fullName: string | null } };
    }[];
    activities: {
      id: string;
      title: string;
      activityDate: string;
      startTime: string | null;
      endTime?: string | null;
      location: string | null;
      status: string;
      attendances: { studentId: string; status: string }[];
    }[];
  };
  projects: { id: string; title: string; category: string; student: { user: { fullName: string | null } } }[];
}

export function ClubManagementView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [selected, setSelected] = useState<ClubDetail | null>(null);
  const [manageTab, setManageTab] = useState<'ACTIVITIES' | 'REQUESTS' | 'MEMBERS' | 'ATTENDANCE' | 'STATUS'>('ACTIVITIES');
  const [studentStatuses, setStudentStatuses] = useState<Record<string, string>>({});
  const [viewClub, setViewClub] = useState<ClubDetail['club'] | null>(null);
  const [actOpen, setActOpen] = useState(false);
  const [actForm, setActForm] = useState({
    title: '',
    description: '',
    activityDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 16),
    startTime: '15:00',
    endTime: '16:30',
    location: '',
    targetParticipants: 'All Club Members',
  });

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ clubs: ClubItem[] }>('/teacher-portal/clubs', accessToken);
      setClubs(res.clubs);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load clubs', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openClub(id: string) {
    try {
      const res = await apiRequest<ClubDetail>(`/teacher-portal/clubs/${id}`, accessToken);
      setSelected(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load club details', 'error');
    }
  }

  async function createActivity(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    try {
      await apiRequest(`/teacher-portal/clubs/${selected.club.id}/activities`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          ...actForm,
          activityDate: new Date(actForm.activityDate).toISOString(),
        }),
      });
      setActOpen(false);
      setActForm((p) => ({ ...p, title: '', description: '' }));
      onNotify('Club activity scheduled and members notified', 'success');
      await openClub(selected.club.id);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create activity', 'error');
    }
  }

  async function markPresent(activityId: string, studentId: string, status: 'PRESENT' | 'ABSENT' | 'EXCUSED') {
    if (!selected) return;
    try {
      await apiRequest(
        `/teacher-portal/clubs/${selected.club.id}/activities/${activityId}/attendance`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({ records: [{ studentId, status }] }),
        },
      );
      onNotify('Attendance recorded', 'success');
      await openClub(selected.club.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to mark attendance', 'error');
    }
  }

  function canMarkAttendance(activity: ClubDetail['club']['activities'][number]): { allowed: boolean; reason?: string } {
    const now = new Date();
    const actDate = new Date(activity.activityDate);
    const sameDay =
      actDate.getFullYear() === now.getFullYear() &&
      actDate.getMonth() === now.getMonth() &&
      actDate.getDate() === now.getDate();

    if (!sameDay) {
      return { allowed: false, reason: `Attendance can only be marked on ${formatDate(activity.activityDate)}.` };
    }

    const toMinutes = (hhmm: string) => {
      const [h, m] = hhmm.split(':').map(Number);
      return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
    };
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const startMin = activity.startTime ? toMinutes(activity.startTime) : null;
    const endMin = activity.endTime ? toMinutes(activity.endTime) : null;

    if (startMin !== null && nowMinutes < startMin) {
      return { allowed: false, reason: `Attendance opens at ${activity.startTime}.` };
    }
    if (endMin !== null && nowMinutes > endMin) {
      return { allowed: false, reason: `Attendance closed after ${activity.endTime}.` };
    }
    return { allowed: true };
  }

  function canUpdatePerformance(activity?: ClubDetail['club']['activities'][number]): { allowed: boolean; reason?: string } {
    if (!activity) {
      return { allowed: false, reason: 'Schedule an activity first. Performance can be updated after the event is completed.' };
    }
    const now = new Date();
    const actDate = new Date(activity.activityDate);
    const endOfEvent = new Date(actDate.getFullYear(), actDate.getMonth(), actDate.getDate(), 23, 59, 59, 999);
    if (activity.endTime) {
      const [h, m] = activity.endTime.split(':').map(Number);
      if (Number.isFinite(h) && Number.isFinite(m)) {
        endOfEvent.setHours(h, m, 0, 0);
      }
    }
    if (now < endOfEvent) {
      return {
        allowed: false,
        reason: `Performance can only be updated after the event completes (${formatDate(activity.activityDate)}${activity.endTime ? ` at ${activity.endTime}` : ''}).`,
      };
    }
    return { allowed: true };
  }

  async function reviewMembership(membershipId: string, status: 'APPROVED' | 'REJECTED') {
    if (!selected) return;
    const approvedCount = selected.club.memberships.filter((m) => m.status === 'APPROVED').length;
    if (status === 'APPROVED' && selected.club.maxMembers && approvedCount >= selected.club.maxMembers) {
      onNotify(`Club member limit reached (${selected.club.maxMembers} max)`, 'error');
      return;
    }
    try {
      await apiRequest(`/teacher-portal/clubs/${selected.club.id}/memberships/${membershipId}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify(`Membership ${status.toLowerCase()}`, 'success');
      await openClub(selected.club.id);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update membership', 'error');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sa-panel" style={{ padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h3 className="sa-panel-title" style={{ margin: 0 }}>Assigned Clubs</h3>
            <span className="cm-sa-chip" style={{ padding: '2px 10px', fontSize: '0.75rem' }}>{clubs.length}</span>
          </div>
        </div>
        {clubs.length === 0 ? (
          <EmptyState
            title="No clubs assigned"
            description="School Admin assigns teachers as club coordinators. Once assigned, manage members, activities, and attendance here."
          />
        ) : (
          <div style={{ overflowX: 'auto' }}>
          <table className="sa-table">
            <thead>
              <tr>
                <th>Club</th>
                <th>Category</th>
                <th>Schedule</th>
                <th>Location</th>
                <th style={{ textAlign: 'center' }}>Members</th>
                <th style={{ textAlign: 'center' }}>Activities</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {clubs.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {c.logoFileId ? (
                        <ClubCoverImage
                          fileId={c.logoFileId}
                          accessToken={accessToken}
                          alt={c.name}
                          style={{ width: 34, height: 34, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }}
                        />
                      ) : (
                        <div className="cm-sa-avatar" style={{ width: 34, height: 34, fontSize: '0.78rem', flexShrink: 0 }}>
                          {c.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <strong style={{ whiteSpace: 'nowrap' }}>{c.name}</strong>
                    </div>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{c.category}</span>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{c.meetingSchedule ?? '—'}</td>
                  <td>{c.meetingLocation ?? '—'}</td>
                  <td style={{ textAlign: 'center', fontWeight: 600 }}>{c.memberCount}</td>
                  <td style={{ textAlign: 'center', fontWeight: 600 }}>{c.activitiesCount}</td>
                  <td><StatusBadge status={c.status} /></td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'nowrap', whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className="btn btn-secondary sa-btn-sm"
                        style={{ padding: '6px 14px', fontSize: '0.78rem' }}
                        onClick={() => {
                          void apiRequest<ClubDetail>(`/teacher-portal/clubs/${c.id}`, accessToken)
                            .then((res) => setViewClub(res.club))
                            .catch((err: Error) => onNotify(err.message, 'error'));
                        }}
                      >
                        View
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary sa-btn-sm"
                        style={{ padding: '6px 14px', fontSize: '0.78rem' }}
                        onClick={() => void openClub(c.id)}
                      >
                        Manage
                      </button>
                    </div>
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
            <h3 className="sa-panel-title">{selected.club.name} — Members & Activities</h3>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setActOpen(true)}>Schedule Activity</button>
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setSelected(null)}>Close</button>
            </div>
          </div>

          <div className="cm-sa-tabs" role="tablist" style={{ marginBottom: 14 }}>
            {(
              [
                ['ACTIVITIES', `Activities (${selected.club.activities.length})`],
                ['REQUESTS', `Requested Students (${selected.club.memberships.filter((m) => m.status === 'PENDING').length})`],
                ['MEMBERS', `Club Members (${selected.club.memberships.filter((m) => m.status === 'APPROVED').length})`],
                ['ATTENDANCE', 'Attendance'],
                ['STATUS', 'Update Status'],
              ] as ['ACTIVITIES' | 'REQUESTS' | 'MEMBERS' | 'ATTENDANCE' | 'STATUS', string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={manageTab === k}
                className={`cm-sa-tab ${manageTab === k ? 'active' : ''}`}
                onClick={() => setManageTab(k)}
              >
                {label}
              </button>
            ))}
          </div>

          {manageTab === 'ACTIVITIES' && (
            selected.club.activities.length === 0 ? (
              <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>No activities scheduled yet.</div>
            ) : (
              <table className="sa-table">
                <thead><tr><th>Activity</th><th>Date</th><th>Location</th><th>Attendance Marked</th><th>Status</th></tr></thead>
                <tbody>
                  {selected.club.activities.map((a) => (
                    <tr key={a.id}>
                      <td><strong>{a.title}</strong></td>
                      <td>{formatDate(a.activityDate)}{a.startTime ? ` · ${a.startTime}` : ''}</td>
                      <td>{a.location ?? '—'}</td>
                      <td>{a.attendances.length}</td>
                      <td><StatusBadge status={a.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}

          {manageTab === 'REQUESTS' && (
            selected.club.memberships.filter((m) => m.status === 'PENDING').length === 0 ? (
              <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>No pending student requests.</div>
            ) : (
              <table className="sa-table">
                <thead><tr><th>Student</th><th>Class</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {selected.club.memberships
                    .filter((m) => m.status === 'PENDING')
                    .map((m) => (
                      <tr key={m.id}>
                        <td>{m.student.user.fullName ?? 'Student'}</td>
                        <td>{m.student.studentClass ?? '—'} {m.student.section ?? ''}</td>
                        <td><StatusBadge status={m.status} /></td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void reviewMembership(m.id, 'APPROVED')}>Approve</button>
                            <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void reviewMembership(m.id, 'REJECTED')}>Reject</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )
          )}

          {manageTab === 'MEMBERS' && (
            selected.club.memberships.filter((m) => m.status === 'APPROVED').length === 0 ? (
              <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>No members yet.</div>
            ) : (
              <table className="sa-table">
                <thead><tr><th>Student</th><th>Class</th><th>Membership</th></tr></thead>
                <tbody>
                  {selected.club.memberships.filter((m) => m.status === 'APPROVED').map((m) => (
                    <tr key={m.id}>
                      <td>{m.student.user.fullName ?? 'Student'}</td>
                      <td>{m.student.studentClass ?? '—'} {m.student.section ?? ''}</td>
                      <td><StatusBadge status={m.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}

          {manageTab === 'ATTENDANCE' && (
            selected.club.activities.length === 0 ? (
              <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>Schedule an activity first to mark attendance.</div>
            ) : selected.club.memberships.filter((m) => m.status === 'APPROVED').length === 0 ? (
              <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>No approved members to mark attendance for.</div>
            ) : (() => {
              const latestAct = selected.club.activities[0];
              const gate = canMarkAttendance(latestAct);
              return (
                <>
                  {!gate.allowed && (
                    <div className="alert alert-error" style={{ marginBottom: 10 }}>
                      {gate.reason}
                    </div>
                  )}
                  <table className="sa-table">
                    <thead><tr><th>Student</th><th>Class</th><th>Latest Activity ({latestAct.title})</th></tr></thead>
                    <tbody>
                      {selected.club.memberships.filter((m) => m.status === 'APPROVED').map((m) => (
                        <tr key={m.id}>
                          <td>{m.student.user.fullName ?? 'Student'}</td>
                          <td>{m.student.studentClass ?? '—'} {m.student.section ?? ''}</td>
                          <td>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button type="button" className="btn btn-primary sa-btn-sm" disabled={!gate.allowed} onClick={() => void markPresent(latestAct.id, m.student.id, 'PRESENT')}>Present</button>
                              <button type="button" className="btn btn-secondary sa-btn-sm" disabled={!gate.allowed} onClick={() => void markPresent(latestAct.id, m.student.id, 'ABSENT')}>Absent</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              );
            })()
          )}

          {manageTab === 'STATUS' && (
            selected.club.memberships.filter((m) => m.status === 'APPROVED').length === 0 ? (
              <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>No approved members to update status for.</div>
            ) : (() => {
              const gate = canUpdatePerformance(selected.club.activities[0]);
              return (
                <>
                  {!gate.allowed && (
                    <div className="alert alert-error" style={{ marginBottom: 10 }}>
                      {gate.reason}
                    </div>
                  )}
                  <table className="sa-table">
                    <thead><tr><th>Student</th><th>Class</th><th>Performance Description</th><th>Action</th></tr></thead>
                    <tbody>
                      {selected.club.memberships.filter((m) => m.status === 'APPROVED').map((m) => {
                        const key = `skuul_club_status_${selected.club.id}_${m.student.id}`;
                        const current = studentStatuses[m.student.id] ?? localStorage.getItem(key) ?? '';
                        return (
                          <tr key={m.id}>
                            <td>{m.student.user.fullName ?? 'Student'}</td>
                            <td>{m.student.studentClass ?? '—'} {m.student.section ?? ''}</td>
                            <td>
                              <input
                                className="sa-input"
                                placeholder="Write student performance description..."
                                disabled={!gate.allowed}
                                value={current}
                                onChange={(e) => setStudentStatuses((prev) => ({ ...prev, [m.student.id]: e.target.value }))}
                              />
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-primary sa-btn-sm"
                                disabled={!gate.allowed || !current.trim()}
                                onClick={() => {
                                  const trimmed = current.trim();
                                  localStorage.setItem(key, trimmed);
                                  onNotify(`Saved performance for ${m.student.user.fullName ?? 'student'}`, 'success');
                                }}
                              >
                                Save
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </>
              );
            })()
          )}
        </div>
      )}

      {actOpen && selected && (
        <Modal title={`Schedule Activity for ${selected.club.name}`} onClose={() => setActOpen(false)}>
          <form onSubmit={(e) => void createActivity(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sa-field"><label>Title</label><input className="sa-input" required value={actForm.title} onChange={(e) => setActForm({ ...actForm, title: e.target.value })} /></div>
            <div className="sa-field"><label>Description</label><textarea className="sa-textarea" value={actForm.description} onChange={(e) => setActForm({ ...actForm, description: e.target.value })} /></div>
            <div className="sa-field"><label>Date & Time</label><input type="datetime-local" className="sa-input" required value={actForm.activityDate} onChange={(e) => setActForm({ ...actForm, activityDate: e.target.value })} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="sa-field"><label>Start Time</label><input className="sa-input" value={actForm.startTime} onChange={(e) => setActForm({ ...actForm, startTime: e.target.value })} /></div>
              <div className="sa-field"><label>End Time</label><input className="sa-input" value={actForm.endTime} onChange={(e) => setActForm({ ...actForm, endTime: e.target.value })} /></div>
            </div>
            <div className="sa-field"><label>Location</label><input className="sa-input" value={actForm.location} onChange={(e) => setActForm({ ...actForm, location: e.target.value })} /></div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Create Activity</button>
          </form>
        </Modal>
      )}
      {viewClub && (
        <Modal title={`Club Details — ${viewClub.name}`} onClose={() => setViewClub(null)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {viewClub.logoFileId && (
              <ClubCoverImage
                fileId={viewClub.logoFileId}
                accessToken={accessToken}
                alt={viewClub.name}
                style={{ width: '100%', maxHeight: 190, objectFit: 'cover', borderRadius: 12, border: '1px solid var(--border)' }}
              />
            )}

            <div className="cm-sa-section" style={{ padding: 14 }}>
              <h4 className="cm-sa-section-title" style={{ marginBottom: 10 }}>Basic Information</h4>
              <div className="sa-form-grid" style={{ gap: 12 }}>
                <div className="sa-field">
                  <label style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Club Name</label>
                  <div style={{ fontWeight: 600 }}>{viewClub.name}</div>
                </div>
                <div className="sa-field">
                  <label style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Category</label>
                  <div style={{ fontWeight: 500 }}>{viewClub.category}</div>
                </div>
                <div className="sa-field">
                  <label style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Status</label>
                  <div>{viewClub.status ? <StatusBadge status={viewClub.status} /> : '—'}</div>
                </div>
                <div className="sa-field">
                  <label style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Membership Type</label>
                  <div style={{ fontWeight: 500 }}>{viewClub.membershipType?.replace(/_/g, ' ') ?? '—'}</div>
                </div>
              </div>
            </div>

            <div className="cm-sa-section" style={{ padding: 14 }}>
              <h4 className="cm-sa-section-title" style={{ marginBottom: 10 }}>Eligibility &amp; Schedule</h4>
              <div className="sa-form-grid" style={{ gap: 12 }}>
                <div className="sa-field">
                  <label style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Max Members</label>
                  <div style={{ fontWeight: 600 }}>{viewClub.maxMembers ?? 'Unlimited'}</div>
                </div>
                <div className="sa-field">
                  <label style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Meeting Mode</label>
                  <div style={{ fontWeight: 500 }}>{viewClub.meetingMode?.replace(/_/g, ' ') ?? '—'}</div>
                </div>
                <div className="sa-field">
                  <label style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Eligible Classes</label>
                  <div>{viewClub.eligibleClasses?.length ? viewClub.eligibleClasses.join(', ') : 'All'}</div>
                </div>
                <div className="sa-field">
                  <label style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Eligible Sections</label>
                  <div>{viewClub.eligibleSections?.length ? viewClub.eligibleSections.join(', ') : 'All'}</div>
                </div>
                <div className="sa-field">
                  <label style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Schedule</label>
                  <div>{viewClub.meetingSchedule ?? '—'}</div>
                </div>
                <div className="sa-field">
                  <label style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Location / Link</label>
                  <div>{viewClub.meetingLocation ?? '—'}</div>
                </div>
              </div>
            </div>

            <div className="cm-sa-section" style={{ padding: 14 }}>
              <h4 className="cm-sa-section-title" style={{ marginBottom: 6 }}>Description</h4>
              <div style={{ fontSize: '0.88rem', lineHeight: 1.6, color: 'var(--text)' }}>{viewClub.description ?? '—'}</div>
            </div>

            {viewClub.meetingDetails && (
              <div className="cm-sa-section" style={{ padding: 14 }}>
                <h4 className="cm-sa-section-title" style={{ marginBottom: 6 }}>Meeting Details / Instructions</h4>
                <div style={{ fontSize: '0.86rem', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{viewClub.meetingDetails}</div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
              <button type="button" className="btn btn-primary sa-btn-sm" style={{ padding: '7px 18px' }} onClick={() => setViewClub(null)}>Close</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
