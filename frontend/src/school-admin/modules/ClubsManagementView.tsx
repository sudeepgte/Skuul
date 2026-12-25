import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../components/ui';
import type { StudentRecord, TeacherRecord } from '../types';

interface ClubItem {
  id: string;
  name: string;
  category: string;
  description: string | null;
  maxMembers: number | null;
  meetingSchedule: string | null;
  meetingLocation: string | null;
  membershipType: 'OPEN' | 'APPROVAL_REQUIRED';
  status: 'ACTIVE' | 'INACTIVE' | 'CLOSED';
  coordinator: { id: string; user: { fullName: string | null; email: string } } | null;
  _count: { memberships: number; activities: number };
}

interface MembershipItem {
  id: string;
  status: string;
  club: { id: string; name: string; category: string };
  student: { id: string; user: { fullName: string | null; email: string } };
  createdAt: string;
}

export function ClubsManagementView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<'ALL' | 'PENDING_MEMBERS' | 'REPORTS'>('ALL');
  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [memberships, setMemberships] = useState<MembershipItem[]>([]);
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedClub, setSelectedClub] = useState<ClubItem | null>(null);
  const [activityTitle, setActivityTitle] = useState('');
  const [activityDate, setActivityDate] = useState('');
  const [memberStudentId, setMemberStudentId] = useState('');
  const [form, setForm] = useState({
    name: '',
    category: 'STEM',
    description: '',
    coordinatorId: '',
    maxMembers: '',
    meetingSchedule: '',
    meetingLocation: '',
    membershipType: 'APPROVAL_REQUIRED',
  });

  const load = useCallback(async () => {
    try {
      const [cRes, mRes, tRes, sRes] = await Promise.all([
        apiRequest<{ clubs: ClubItem[] }>('/school-admin/clubs', accessToken),
        apiRequest<{ memberships: MembershipItem[] }>('/school-admin/clubs/memberships', accessToken),
        apiRequest<{ teachers: TeacherRecord[] }>('/teachers?status=APPROVED&limit=100', accessToken),
        apiRequest<{ students: StudentRecord[] }>('/students?status=APPROVED&limit=100', accessToken),
      ]);
      setClubs(cRes.clubs);
      setMemberships(mRes.memberships);
      setTeachers(tRes.teachers);
      setStudents(sRes.students);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load clubs', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createClub(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/school-admin/clubs', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          coordinatorId: form.coordinatorId || undefined,
          maxMembers: form.maxMembers ? Number(form.maxMembers) : undefined,
        }),
      });
      setShowCreate(false);
      setForm({
        name: '',
        category: 'STEM',
        description: '',
        coordinatorId: '',
        maxMembers: '',
        meetingSchedule: '',
        meetingLocation: '',
        membershipType: 'APPROVAL_REQUIRED',
      });
      onNotify('Club created successfully', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create club', 'error');
    }
  }

  async function updateMembership(id: string, status: 'APPROVED' | 'REJECTED' | 'REMOVED') {
    try {
      await apiRequest(`/school-admin/clubs/memberships/${id}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify(`Membership ${status.toLowerCase()}`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  }

  async function addActivity(e: FormEvent) {
    e.preventDefault();
    if (!selectedClub) return;
    try {
      await apiRequest(`/school-admin/clubs/${selectedClub.id}/activities`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ title: activityTitle, activityDate }),
      });
      setActivityTitle('');
      setActivityDate('');
      onNotify('Club activity scheduled', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to schedule activity', 'error');
    }
  }

  async function addMember(e: FormEvent) {
    e.preventDefault();
    if (!selectedClub || !memberStudentId) return;
    try {
      await apiRequest(`/school-admin/clubs/${selectedClub.id}/memberships`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ studentId: memberStudentId }),
      });
      setMemberStudentId('');
      onNotify('Member added to club', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add member', 'error');
    }
  }

  return (
    <div className="sa-panel">
      <div className="sa-panel-head">
        <div className="sa-tabs" style={{ marginBottom: 0, borderBottom: 'none', paddingBottom: 0 }}>
          <button type="button" className={`sa-tab ${tab === 'ALL' ? 'active' : ''}`} onClick={() => setTab('ALL')}>
            Clubs ({clubs.length})
          </button>
          <button
            type="button"
            className={`sa-tab ${tab === 'PENDING_MEMBERS' ? 'active' : ''}`}
            onClick={() => setTab('PENDING_MEMBERS')}
          >
            Memberships ({memberships.length})
          </button>
          <button type="button" className={`sa-tab ${tab === 'REPORTS' ? 'active' : ''}`} onClick={() => setTab('REPORTS')}>
            Club Reports
          </button>
        </div>
        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setShowCreate(true)}>
          + Create Club
        </button>
      </div>

      {tab === 'ALL' &&
        (clubs.length === 0 ? (
          <EmptyState
            title="No clubs created"
            description="Create clubs, assign teacher coordinators, and manage student memberships."
          />
        ) : (
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Club</th>
                  <th>Coordinator</th>
                  <th>Members</th>
                  <th>Activities</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {clubs.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.name}</strong>
                      <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                        {c.category} · {c.meetingSchedule ?? 'Schedule TBA'}
                      </div>
                    </td>
                    <td>{c.coordinator?.user.fullName || c.coordinator?.user.email || 'Unassigned'}</td>
                    <td>
                      {c._count.memberships}
                      {c.maxMembers ? ` / ${c.maxMembers}` : ''}
                    </td>
                    <td>{c._count.activities}</td>
                    <td>
                      <StatusBadge status={c.status} />
                    </td>
                    <td>
                      <div className="sa-actions">
                        <button
                          type="button"
                          className="btn btn-secondary sa-btn-sm"
                          onClick={() => setSelectedClub(c)}
                        >
                          Manage
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary sa-btn-sm"
                          onClick={() =>
                            void apiRequest(`/school-admin/clubs/${c.id}`, accessToken, {
                              method: 'PATCH',
                              body: JSON.stringify({
                                status: c.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                              }),
                            }).then(() => load())
                          }
                        >
                          {c.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {tab === 'PENDING_MEMBERS' &&
        (memberships.length === 0 ? (
          <EmptyState title="No memberships" description="Membership requests and enrolled students appear here." />
        ) : (
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Club</th>
                  <th>Student</th>
                  <th>Status</th>
                  <th>Requested</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {memberships.map((m) => (
                  <tr key={m.id}>
                    <td>{m.club.name}</td>
                    <td>{m.student.user.fullName || m.student.user.email}</td>
                    <td>
                      <StatusBadge status={m.status} />
                    </td>
                    <td>{formatDate(m.createdAt)}</td>
                    <td>
                      <div className="sa-actions">
                        {m.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-primary sa-btn-sm"
                              onClick={() => void updateMembership(m.id, 'APPROVED')}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary sa-btn-sm"
                              onClick={() => void updateMembership(m.id, 'REJECTED')}
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {m.status === 'APPROVED' && (
                          <button
                            type="button"
                            className="btn btn-secondary sa-btn-sm"
                            onClick={() => void updateMembership(m.id, 'REMOVED')}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {tab === 'REPORTS' && (
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Club</th>
                <th>Category</th>
                <th>Members</th>
                <th>Capacity</th>
                <th>Activities</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {clubs.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>{c.category}</td>
                  <td>{c._count.memberships}</td>
                  <td>{c.maxMembers ?? 'Unlimited'}</td>
                  <td>{c._count.activities}</td>
                  <td>
                    <StatusBadge status={c.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showCreate && (
        <Modal title="Create Club" onClose={() => setShowCreate(false)}>
          <form onSubmit={(e) => void createClub(e)} className="sa-form-grid">
            <div className="sa-field">
              <label>Club Name</label>
              <input className="sa-input" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Category</label>
              <input className="sa-input" required value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Coordinator (Teacher)</label>
              <select className="sa-select" value={form.coordinatorId} onChange={(e) => setForm((f) => ({ ...f, coordinatorId: e.target.value }))}>
                <option value="">Unassigned</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.user.fullName || t.user.email}
                  </option>
                ))}
              </select>
            </div>
            <div className="sa-field">
              <label>Max Members</label>
              <input className="sa-input" type="number" min={1} value={form.maxMembers} onChange={(e) => setForm((f) => ({ ...f, maxMembers: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Meeting Schedule</label>
              <input className="sa-input" placeholder="e.g. Fridays 3 PM" value={form.meetingSchedule} onChange={(e) => setForm((f) => ({ ...f, meetingSchedule: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Membership Type</label>
              <select className="sa-select" value={form.membershipType} onChange={(e) => setForm((f) => ({ ...f, membershipType: e.target.value }))}>
                <option value="APPROVAL_REQUIRED">Approval Required</option>
                <option value="OPEN">Open</option>
              </select>
            </div>
            <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
              <label>Description</label>
              <textarea className="sa-textarea" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className="btn btn-primary sa-btn-sm">
                Create Club
              </button>
            </div>
          </form>
        </Modal>
      )}

      {selectedClub && (
        <Modal title={`Manage: ${selectedClub.name}`} onClose={() => setSelectedClub(null)}>
          <form onSubmit={(e) => void addMember(e)} className="sa-toolbar">
            <select className="sa-select" value={memberStudentId} onChange={(e) => setMemberStudentId(e.target.value)} required>
              <option value="">Select Approved Student</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.user.fullName || s.user.email}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-primary sa-btn-sm">
              Add Student
            </button>
          </form>
          <form onSubmit={(e) => void addActivity(e)} className="sa-form-grid">
            <input className="sa-input" required placeholder="Activity title" value={activityTitle} onChange={(e) => setActivityTitle(e.target.value)} />
            <input className="sa-input" type="datetime-local" required value={activityDate} onChange={(e) => setActivityDate(e.target.value)} />
            <button type="submit" className="btn btn-secondary sa-btn-sm">
              Schedule Activity
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
