import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';

interface ClubItem {
  id: string;
  name: string;
  category: string;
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

  async function reviewMembership(membershipId: string, status: 'APPROVED' | 'REJECTED') {
    if (!selected) return;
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
      <div className="sa-panel">
        <h3 className="sa-panel-title" style={{ marginBottom: 12 }}>Assigned Clubs ({clubs.length})</h3>
        {clubs.length === 0 ? (
          <EmptyState
            title="No clubs assigned"
            description="School Admin assigns teachers as club coordinators. Once assigned, manage members, activities, and attendance here."
          />
        ) : (
          <div style={{ overflowX: 'auto' }}>
          <table className="sa-table">
            <thead><tr><th>Club</th><th>Category</th><th>Schedule</th><th>Location</th><th>Members</th><th>Activities</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {clubs.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong></td>
                  <td>{c.category}</td>
                  <td>{c.meetingSchedule ?? '—'}</td>
                  <td>{c.meetingLocation ?? '—'}</td>
                  <td>{c.memberCount}</td>
                  <td>{c.activitiesCount}</td>
                  <td><StatusBadge status={c.status} /></td>
                  <td><button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void openClub(c.id)}>Manage</button></td>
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

          <h4 style={{ marginBottom: 6 }}>Activities ({selected.club.activities.length})</h4>
          {selected.club.activities.length === 0 ? (
            <div style={{ fontSize: '0.84rem', color: 'var(--muted)', marginBottom: 14 }}>No activities scheduled yet.</div>
          ) : (
            <table className="sa-table" style={{ marginBottom: 14 }}>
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
          )}

          <h4 style={{ marginBottom: 6 }}>Club Members ({selected.club.memberships.length})</h4>
          {selected.club.memberships.length === 0 ? (
            <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>No members yet.</div>
          ) : (
            <table className="sa-table">
              <thead><tr><th>Student</th><th>Class</th><th>Membership</th><th>Quick Attendance (Latest Activity)</th></tr></thead>
              <tbody>
                {selected.club.memberships.map((m) => {
                  const latestAct = selected.club.activities[0];
                  return (
                    <tr key={m.id}>
                      <td><strong>{m.student.user.fullName || 'Student'}</strong></td>
                      <td>{m.student.studentClass}{m.student.section ? `-${m.student.section}` : ''}</td>
                      <td><StatusBadge status={m.status} /></td>
                      <td>
                        {m.status === 'PENDING' ? (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void reviewMembership(m.id, 'APPROVED')}>Approve</button>
                            <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void reviewMembership(m.id, 'REJECTED')}>Reject</button>
                          </div>
                        ) : latestAct && m.status === 'APPROVED' ? (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void markPresent(latestAct.id, m.student.id, 'PRESENT')}>Present</button>
                            <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void markPresent(latestAct.id, m.student.id, 'ABSENT')}>Absent</button>
                          </div>
                        ) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
    </div>
  );
}
