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
      remarks?: string | null;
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
  announcements?: { id: string; title: string; description: string; priority: string; publishedAt: string; targetAudience?: string }[];
  achievements?: {
    id: string;
    title: string;
    description: string | null;
    achievementDate: string;
    status: string;
    student: { id: string; studentClass: string | null; section: string | null; user: { fullName: string | null } };
  }[];
  certificates?: {
    id: string;
    title: string;
    description: string | null;
    achievementDate: string;
    status: string;
    relatedEventId?: string | null;
    evidenceFileId?: string | null;
    student: { id: string; studentClass: string | null; section: string | null; user: { fullName: string | null } };
  }[];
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
  const [manageTab, setManageTab] = useState<'ACTIVITIES' | 'REQUESTS' | 'MEMBERS' | 'ATTENDANCE' | 'STATUS' | 'ANNOUNCEMENTS' | 'ACHIEVEMENTS' | 'CERTIFICATES'>('ACTIVITIES');
  const [certForm, setCertForm] = useState({
    studentId: '',
    activityId: '',
    title: '',
    description: '',
    achievementDate: new Date().toISOString().slice(0, 10),
    evidenceFileId: '',
  });
  const [certPreview, setCertPreview] = useState('');
  const [achForm, setAchForm] = useState({
    studentId: '',
    title: '',
    position: '1st Place (Winner)',
    description: '',
    achievementDate: new Date().toISOString().slice(0, 10),
  });
  const [selectedActivityId, setSelectedActivityId] = useState<string>('');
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

  useEffect(() => {
    const timer = window.setInterval(() => {
      void load();
      if (selected?.club.id) {
        void apiRequest<ClubDetail>(`/teacher-portal/clubs/${selected.club.id}`, accessToken)
          .then((res) => setSelected(res))
          .catch(() => {});
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [load, selected?.club.id, accessToken]);

  function isSameLocalDay(dateStr: string): boolean {
    const now = new Date();
    const d = new Date(dateStr);
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  }

  async function openClub(id: string) {
    try {
      const res = await apiRequest<ClubDetail>(`/teacher-portal/clubs/${id}`, accessToken);
      setSelected(res);
      setSelectedActivityId((prev) => {
        if (prev && res.club.activities.some((a) => a.id === prev)) return prev;
        const todayAct = res.club.activities.find((a) => isSameLocalDay(a.activityDate));
        return todayAct?.id ?? res.club.activities[0]?.id ?? '';
      });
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

  async function deleteActivity(activityId: string, title: string) {
    if (!selected) return;
    if (!window.confirm(`Delete activity "${title}"? This will also remove its attendance records.`)) return;
    try {
      await apiRequest(`/teacher-portal/clubs/${selected.club.id}/activities/${activityId}`, accessToken, {
        method: 'DELETE',
      });
      onNotify('Activity deleted', 'success');
      await openClub(selected.club.id);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete activity', 'error');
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
    const sameDay = isSameLocalDay(activity.activityDate);

    if (!sameDay) {
      return { allowed: false, reason: `Attendance can only be marked on ${formatDate(activity.activityDate)}.` };
    }

    const toMinutes = (hhmm: string) => {
      const [h, m] = hhmm.trim().split(/[:.]/).map(Number);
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
      const [h, m] = activity.endTime.trim().split(/[:.]/).map(Number);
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

  async function savePerformance(studentId: string, remarks: string, studentName: string) {
    if (!selected) return;
    try {
      await apiRequest(
        `/teacher-portal/clubs/${selected.club.id}/members/${studentId}/performance`,
        accessToken,
        {
          method: 'PATCH',
          body: JSON.stringify({ remarks: remarks.trim() }),
        },
      );
      onNotify(`Saved performance for ${studentName}`, 'success');
      await openClub(selected.club.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save performance', 'error');
    }
  }

  async function uploadCertificatePhoto(file: File | null) {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'ACHIEVEMENT_EVIDENCE');
      const saved = await apiRequest<{ id: string }>('/files/upload', accessToken, { method: 'POST', body: fd });
      setCertForm((p) => ({ ...p, evidenceFileId: saved.id }));
      setCertPreview(URL.createObjectURL(file));
      onNotify('Certificate photo uploaded', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Photo upload failed', 'error');
    }
  }

  async function issueCertificate(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    if (!certForm.studentId || !certForm.title.trim()) {
      onNotify('Please select a student and enter the certificate title', 'error');
      return;
    }
    try {
      await apiRequest(`/teacher-portal/clubs/${selected.club.id}/certificates`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          studentId: certForm.studentId,
          activityId: certForm.activityId || undefined,
          title: certForm.title.trim(),
          description: certForm.description.trim() || undefined,
          achievementDate: certForm.achievementDate,
          evidenceFileId: certForm.evidenceFileId || undefined,
        }),
      });
      setCertForm((p) => ({ ...p, title: '', description: '', evidenceFileId: '' }));
      setCertPreview('');
      onNotify('Certificate issued and student notified', 'success');
      await openClub(selected.club.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to issue certificate', 'error');
    }
  }

  async function recordAchievement(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    if (!achForm.studentId || !achForm.title.trim()) {
      onNotify('Please select a student and enter the competition title', 'error');
      return;
    }
    try {
      await apiRequest(`/teacher-portal/clubs/${selected.club.id}/achievements`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          studentId: achForm.studentId,
          title: achForm.title.trim(),
          position: achForm.position,
          description: achForm.description.trim() || undefined,
          achievementDate: achForm.achievementDate,
        }),
      });
      setAchForm((p) => ({ ...p, title: '', description: '' }));
      onNotify('Achievement recorded and student notified', 'success');
      await openClub(selected.club.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to record achievement', 'error');
    }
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
                ['ANNOUNCEMENTS', `Announcements (${selected.announcements?.length ?? 0})`],
                ['ACHIEVEMENTS', `Achievements (${selected.achievements?.length ?? 0})`],
                ['CERTIFICATES', `Certificates (${selected.certificates?.length ?? 0})`],
              ] as ['ACTIVITIES' | 'REQUESTS' | 'MEMBERS' | 'ATTENDANCE' | 'STATUS' | 'ANNOUNCEMENTS' | 'ACHIEVEMENTS' | 'CERTIFICATES', string][]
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
                <thead><tr><th>Activity</th><th>Date</th><th>Location</th><th>Attendance Marked</th><th>Status</th><th style={{ textAlign: 'right' }}>Action</th></tr></thead>
                <tbody>
                  {selected.club.activities.map((a) => (
                    <tr key={a.id}>
                      <td><strong>{a.title}</strong></td>
                      <td>{formatDate(a.activityDate)}{a.startTime ? ` · ${a.startTime}` : ''}</td>
                      <td>{a.location ?? '—'}</td>
                      <td>{a.attendances.length}</td>
                      <td><StatusBadge status={a.status} /></td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-secondary sa-btn-sm"
                          style={{ color: '#ef4444', borderColor: 'rgba(239,68,68,0.35)' }}
                          onClick={() => void deleteActivity(a.id, a.title)}
                        >
                          Delete
                        </button>
                      </td>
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
              const todayActivities = selected.club.activities.filter((a) => isSameLocalDay(a.activityDate));
              const activeAct =
                selected.club.activities.find((a) => a.id === selectedActivityId) ??
                todayActivities[0] ??
                selected.club.activities[0];
              const gate = canMarkAttendance(activeAct);
              return (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                    <div className="sa-field" style={{ minWidth: 280, flex: '1 1 280px', marginBottom: 0 }}>
                      <label>Select Activity</label>
                      <select
                        className="sa-input"
                        value={activeAct.id}
                        onChange={(e) => setSelectedActivityId(e.target.value)}
                      >
                        {selected.club.activities.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.title} — {formatDate(a.activityDate)}{a.startTime ? ` · ${a.startTime}` : ''}{isSameLocalDay(a.activityDate) ? ' (Today)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                      Today&apos;s activities: <strong>{todayActivities.length}</strong> / {selected.club.activities.length} total
                    </div>
                  </div>
                  {!gate.allowed && (
                    <div className="alert alert-error" style={{ marginBottom: 10 }}>
                      {gate.reason}
                    </div>
                  )}
                  <table className="sa-table">
                    <thead><tr><th>Student</th><th>Class</th><th>Status</th><th>Mark Attendance ({activeAct.title})</th></tr></thead>
                    <tbody>
                      {selected.club.memberships.filter((m) => m.status === 'APPROVED').map((m) => {
                        const existing = activeAct.attendances.find((att) => att.studentId === m.student.id);
                        return (
                          <tr key={m.id}>
                            <td>{m.student.user.fullName ?? 'Student'}</td>
                            <td>{m.student.studentClass ?? '—'} {m.student.section ?? ''}</td>
                            <td>
                              {existing ? (
                                <StatusBadge status={existing.status} />
                              ) : (
                                <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Not Marked</span>
                              )}
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button
                                  type="button"
                                  className={`btn sa-btn-sm ${existing?.status === 'PRESENT' ? 'btn-primary' : 'btn-secondary'}`}
                                  disabled={!gate.allowed}
                                  onClick={() => void markPresent(activeAct.id, m.student.id, 'PRESENT')}
                                >
                                  Present
                                </button>
                                <button
                                  type="button"
                                  className={`btn sa-btn-sm ${existing?.status === 'ABSENT' ? 'btn-primary' : 'btn-secondary'}`}
                                  disabled={!gate.allowed}
                                  onClick={() => void markPresent(activeAct.id, m.student.id, 'ABSENT')}
                                >
                                  Absent
                                </button>
                              </div>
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

          {manageTab === 'STATUS' && (
            selected.club.memberships.filter((m) => m.status === 'APPROVED').length === 0 ? (
              <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>No approved members to update status for.</div>
            ) : selected.club.activities.length === 0 ? (
              <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>Schedule an activity first. Performance can be updated after the event is completed.</div>
            ) : (() => {
              const todayActivities = selected.club.activities.filter((a) => isSameLocalDay(a.activityDate));
              const activeAct =
                selected.club.activities.find((a) => a.id === selectedActivityId) ??
                todayActivities[0] ??
                selected.club.activities[0];
              const gate = canUpdatePerformance(activeAct);
              return (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                    <div className="sa-field" style={{ minWidth: 280, flex: '1 1 280px', marginBottom: 0 }}>
                      <label>Select Activity</label>
                      <select
                        className="sa-input"
                        value={activeAct.id}
                        onChange={(e) => setSelectedActivityId(e.target.value)}
                      >
                        {selected.club.activities.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.title} — {formatDate(a.activityDate)}{a.startTime ? ` · ${a.startTime}` : ''}{isSameLocalDay(a.activityDate) ? ' (Today)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                      Today&apos;s activities: <strong>{todayActivities.length}</strong> / {selected.club.activities.length} total
                    </div>
                  </div>
                  {!gate.allowed && (
                    <div className="alert alert-error" style={{ marginBottom: 10 }}>
                      {gate.reason}
                    </div>
                  )}
                  <table className="sa-table">
                    <thead><tr><th>Student</th><th>Class</th><th>Performance Description</th><th>Action</th></tr></thead>
                    <tbody>
                      {selected.club.memberships.filter((m) => m.status === 'APPROVED').map((m) => {
                        const current = studentStatuses[m.student.id] ?? m.remarks ?? '';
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
                                  void savePerformance(m.student.id, current, m.student.user.fullName ?? 'student');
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

          {manageTab === 'ANNOUNCEMENTS' && (
            (selected.announcements?.length ?? 0) === 0 ? (
              <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>No announcements from School Admin yet.</div>
            ) : (
              <table className="sa-table">
                <thead><tr><th>Title</th><th>Description</th><th>Priority</th><th>Published</th></tr></thead>
                <tbody>
                  {(selected.announcements ?? []).map((ann) => (
                    <tr key={ann.id}>
                      <td><strong>{ann.title}</strong></td>
                      <td style={{ maxWidth: 420, whiteSpace: 'pre-wrap' }}>{ann.description}</td>
                      <td><StatusBadge status={ann.priority} /></td>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatDate(ann.publishedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}
          {manageTab === 'ACHIEVEMENTS' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <form
                onSubmit={(e) => void recordAchievement(e)}
                className="cm-sa-section"
                style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <h4 className="cm-sa-section-title" style={{ margin: 0 }}>Record Club Competition Winner / Achievement</h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                  <div className="sa-field">
                    <label>Student</label>
                    <select
                      className="sa-input"
                      required
                      value={achForm.studentId}
                      onChange={(e) => setAchForm({ ...achForm, studentId: e.target.value })}
                    >
                      <option value="">Select student...</option>
                      {selected.club.memberships
                        .filter((m) => m.status === 'APPROVED')
                        .map((m) => (
                          <option key={m.student.id} value={m.student.id}>
                            {m.student.user.fullName ?? 'Student'} ({m.student.studentClass ?? '—'} {m.student.section ?? ''})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="sa-field">
                    <label>Competition / Achievement Title</label>
                    <input
                      className="sa-input"
                      required
                      placeholder="e.g., Robotics Quiz"
                      value={achForm.title}
                      onChange={(e) => setAchForm({ ...achForm, title: e.target.value })}
                    />
                  </div>
                  <div className="sa-field">
                    <label>Position / Rank</label>
                    <select
                      className="sa-input"
                      value={achForm.position}
                      onChange={(e) => setAchForm({ ...achForm, position: e.target.value })}
                    >
                      <option value="1st Place (Winner)">1st Place (Winner)</option>
                      <option value="2nd Place">2nd Place</option>
                      <option value="3rd Place">3rd Place</option>
                      <option value="Participant">Participant</option>
                    </select>
                  </div>
                  <div className="sa-field">
                    <label>Date</label>
                    <input
                      type="date"
                      className="sa-input"
                      required
                      value={achForm.achievementDate}
                      onChange={(e) => setAchForm({ ...achForm, achievementDate: e.target.value })}
                    />
                  </div>
                </div>
                <div className="sa-field">
                  <label>Notes (Optional)</label>
                  <input
                    className="sa-input"
                    placeholder="Additional remarks..."
                    value={achForm.description}
                    onChange={(e) => setAchForm({ ...achForm, description: e.target.value })}
                  />
                </div>
                <div>
                  <button type="submit" className="btn btn-primary sa-btn-sm">Save Achievement</button>
                </div>
              </form>

              {(selected.achievements?.length ?? 0) === 0 ? (
                <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>No achievements recorded yet for this club.</div>
              ) : (
                <table className="sa-table">
                  <thead><tr><th>Student</th><th>Class</th><th>Achievement</th><th>Date</th><th>Status</th></tr></thead>
                  <tbody>
                    {(selected.achievements ?? []).map((ach) => (
                      <tr key={ach.id}>
                        <td><strong>{ach.student.user.fullName ?? 'Student'}</strong></td>
                        <td>{ach.student.studentClass ?? '—'} {ach.student.section ?? ''}</td>
                        <td>
                          <div>{ach.title}</div>
                          {ach.description && <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{ach.description}</div>}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatDate(ach.achievementDate)}</td>
                        <td><StatusBadge status={ach.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {manageTab === 'CERTIFICATES' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <form
                onSubmit={(e) => void issueCertificate(e)}
                className="cm-sa-section"
                style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <h4 className="cm-sa-section-title" style={{ margin: 0 }}>Issue Certificate for Club Event</h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                  <div className="sa-field">
                    <label>Student</label>
                    <select
                      className="sa-input"
                      required
                      value={certForm.studentId}
                      onChange={(e) => setCertForm({ ...certForm, studentId: e.target.value })}
                    >
                      <option value="">Select student...</option>
                      {selected.club.memberships
                        .filter((m) => m.status === 'APPROVED')
                        .map((m) => (
                          <option key={m.student.id} value={m.student.id}>
                            {m.student.user.fullName ?? 'Student'} ({m.student.studentClass ?? '—'} {m.student.section ?? ''})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="sa-field">
                    <label>Club Event / Activity (Optional)</label>
                    <select
                      className="sa-input"
                      value={certForm.activityId}
                      onChange={(e) => setCertForm({ ...certForm, activityId: e.target.value })}
                    >
                      <option value="">General Club Certificate</option>
                      {selected.club.activities.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title} ({formatDate(a.activityDate)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sa-field">
                    <label>Certificate Title</label>
                    <input
                      className="sa-input"
                      required
                      placeholder="e.g., Certificate of Excellence"
                      value={certForm.title}
                      onChange={(e) => setCertForm({ ...certForm, title: e.target.value })}
                    />
                  </div>
                  <div className="sa-field">
                    <label>Issue Date</label>
                    <input
                      type="date"
                      className="sa-input"
                      required
                      value={certForm.achievementDate}
                      onChange={(e) => setCertForm({ ...certForm, achievementDate: e.target.value })}
                    />
                  </div>
                </div>
                <div className="sa-field">
                  <label>Certificate Photo (Optional)</label>
                  <input
                    type="file"
                    accept="image/*"
                    className="sa-input"
                    onChange={(e) => void uploadCertificatePhoto(e.target.files?.[0] ?? null)}
                  />
                  {certPreview && (
                    <img
                      src={certPreview}
                      alt="Certificate preview"
                      style={{ marginTop: 8, maxHeight: 140, borderRadius: 8, border: '1px solid var(--border)', objectFit: 'contain' }}
                    />
                  )}
                </div>
                <div className="sa-field">
                  <label>Notes (Optional)</label>
                  <input
                    className="sa-input"
                    placeholder="Additional remarks..."
                    value={certForm.description}
                    onChange={(e) => setCertForm({ ...certForm, description: e.target.value })}
                  />
                </div>
                <div>
                  <button type="submit" className="btn btn-primary sa-btn-sm">Issue Certificate</button>
                </div>
              </form>

              {(selected.certificates?.length ?? 0) === 0 ? (
                <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>No certificates issued yet for this club.</div>
              ) : (
                <table className="sa-table">
                  <thead><tr><th>Student</th><th>Class</th><th>Certificate</th><th>Photo</th><th>Issue Date</th><th>Status</th></tr></thead>
                  <tbody>
                    {(selected.certificates ?? []).map((cert) => (
                      <tr key={cert.id}>
                        <td><strong>{cert.student.user.fullName ?? 'Student'}</strong></td>
                        <td>{cert.student.studentClass ?? '—'} {cert.student.section ?? ''}</td>
                        <td>
                          <div>{cert.title.replace(/^\[CERTIFICATE\]\s*/, '')}</div>
                          {cert.description && <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{cert.description}</div>}
                        </td>
                        <td>
                          {cert.evidenceFileId ? (
                            <ClubCoverImage
                              fileId={cert.evidenceFileId}
                              accessToken={accessToken}
                              alt={cert.title}
                              style={{ width: 64, height: 44, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border)' }}
                            />
                          ) : (
                            <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>—</span>
                          )}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatDate(cert.achievementDate)}</td>
                        <td><StatusBadge status={cert.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}

      {actOpen && selected && (
        <Modal title={`Schedule Activity for ${selected.club.name}`} onClose={() => setActOpen(false)}>
          <form onSubmit={(e) => void createActivity(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sa-field"><label>Title</label><input className="sa-input" required value={actForm.title} onChange={(e) => setActForm({ ...actForm, title: e.target.value })} /></div>
            <div className="sa-field"><label>Description</label><textarea className="sa-textarea" value={actForm.description} onChange={(e) => setActForm({ ...actForm, description: e.target.value })} /></div>
            <div className="sa-field"><label>📅 Date</label><input type="date" className="sa-input" style={{ colorScheme: 'dark' }} required value={actForm.activityDate ? actForm.activityDate.slice(0, 10) : ''} onChange={(e) => setActForm({ ...actForm, activityDate: e.target.value })} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="sa-field"><label>⏰ Start Time</label><input type="time" className="sa-input" style={{ colorScheme: 'dark' }} value={actForm.startTime} onChange={(e) => setActForm({ ...actForm, startTime: e.target.value })} /></div>
              <div className="sa-field"><label>⏰ End Time</label><input type="time" className="sa-input" style={{ colorScheme: 'dark' }} value={actForm.endTime} onChange={(e) => setActForm({ ...actForm, endTime: e.target.value })} /></div>
            </div>
            <div className="sa-field"><label>Location</label><input className="sa-input" value={actForm.location} onChange={(e) => setActForm({ ...actForm, location: e.target.value })} /></div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Create Activity</button>
          </form>
        </Modal>
      )}
      {viewClub && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setViewClub(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(8, 16, 20, 0.78)',
            backdropFilter: 'blur(6px)',
            overflowY: 'auto',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            padding: '24px 16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '96vw',
              maxWidth: 1200,
              background: '#16252b',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: 16,
              padding: 24,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              boxShadow: '0 24px 64px rgba(0,0,0,0.55)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#f5f8f7' }}>
                Club Details — {viewClub.name}
              </h2>
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setViewClub(null)}>Close</button>
            </div>
            {viewClub.logoFileId && (
              <ClubCoverImage
                fileId={viewClub.logoFileId}
                accessToken={accessToken}
                alt={viewClub.name}
                style={{ width: '100%', maxHeight: 280, objectFit: 'cover', borderRadius: 12, border: '1px solid var(--border)' }}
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
        </div>
      )}
    </div>
  );
}
