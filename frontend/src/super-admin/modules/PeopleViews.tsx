import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyPanel, ErrorPanel, LoadingPanel, Pager, Pill, SaModal, fmtDate } from '../components/SuperAdminUi';
import { StudentDetailsModal } from '../components/StudentDetailsModal';
import type { NotifyFn, PaginationMeta } from '../types';

export function UsersDirectoryView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [items, setItems] = useState<{
    id: string; email: string; fullName: string | null; role: string; status: string; createdAt: string;
    schools: { name: string }[]; teacherProfile: { school: { name: string } } | null; studentProfile: { school: { name: string } | null } | null;
    sessions: { createdAt: string }[];
  }[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', password: '', role: 'USER', status: 'ACTIVE' });

  const load = useCallback(async (page = 1) => {
    try {
      setLoading(true); setError(null);
      const q = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) q.set('search', search.trim());
      if (role) q.set('role', role);
      if (status) q.set('status', status);
      const res = await apiRequest<{ items: typeof items; pagination: PaginationMeta }>(`/super-admin/users?${q}`, accessToken);
      setItems(res.items); setMeta(res.pagination);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load users'); }
    finally { setLoading(false); }
  }, [accessToken, search, role, status]);

  useEffect(() => { void load(1); }, [load]);

  async function toggleStatus(id: string, nextStatus: string) {
    try {
      await apiRequest(`/super-admin/users/${id}`, accessToken, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) });
      onNotify(`User status updated to ${nextStatus}`, 'success');
      await load(meta.page);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed to update user', 'error'); }
  }

  async function submitCreate(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/super-admin/users', accessToken, { method: 'POST', body: JSON.stringify(form) });
      setCreateOpen(false);
      setForm({ fullName: '', email: '', password: '', role: 'USER', status: 'ACTIVE' });
      onNotify('User account created', 'success');
      await load(1);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed to create user', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head">
        <div><h2 className="sap-panel-title">User Management</h2><div className="sap-panel-sub">Platform-wide directory across all roles and lifecycle states</div></div>
        <button type="button" className="sap-btn sap-btn-primary" onClick={() => setCreateOpen(true)}>+ Create User</button>
      </div>
      <div className="sap-toolbar">
        <input className="sap-input" placeholder="Search name or email…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ minWidth: 220 }} />
        <select className="sap-select" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All Roles</option>
          <option value="USER">Student</option>
          <option value="TEACHER">Teacher</option>
          <option value="SCHOOL_ADMIN">School Admin</option>
          <option value="SUPER_ADMIN">Platform Admin</option>
        </select>
        <select className="sap-select" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PENDING">Pending</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="DISABLED">Disabled</option>
        </select>
      </div>
      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No users found" description="Try broadening your search filters." /> : (
        <>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>User</th><th>Role</th><th>School</th><th>Status</th><th>Last Session</th><th>Actions</th></tr></thead>
              <tbody>
                {items.map((u) => {
                  const schoolName = u.schools[0]?.name ?? u.teacherProfile?.school.name ?? u.studentProfile?.school?.name ?? 'Platform';
                  return (
                    <tr key={u.id}>
                      <td><div style={{ fontWeight: 700 }}>{u.fullName ?? '—'}</div><div style={{ fontSize: '0.72rem', color: 'var(--sap-muted)' }}>{u.email}</div></td>
                      <td><Pill label={u.role === 'USER' ? 'STUDENT' : u.role} /></td>
                      <td>{schoolName}</td>
                      <td><Pill label={u.status} /></td>
                      <td>{fmtDate(u.sessions[0]?.createdAt)}</td>
                      <td>
                        <select className="sap-select" style={{ height: 30, fontSize: '0.72rem' }} value={u.status} onChange={(e) => void toggleStatus(u.id, e.target.value)}>
                          <option value="ACTIVE">Active</option>
                          <option value="PENDING">Pending</option>
                          <option value="SUSPENDED">Suspend</option>
                          <option value="DISABLED">Disable</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager meta={meta} onPage={(p) => void load(p)} />
        </>
      )}
      {createOpen && (
        <SaModal title="Create Platform User" onClose={() => setCreateOpen(false)}>
          <form onSubmit={(e) => void submitCreate(e)} className="sap-grid-2">
            <div className="sap-field"><label>Full Name *</label><input className="sap-input" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
            <div className="sap-field"><label>Email *</label><input type="email" className="sap-input" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="sap-field"><label>Role</label><select className="sap-select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="USER">Student</option><option value="TEACHER">Teacher</option><option value="SCHOOL_ADMIN">School Admin</option></select></div>
            <div className="sap-field"><label>Initial Password *</label><input type="password" minLength={8} className="sap-input" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="submit" className="sap-btn sap-btn-primary">Create User</button>
            </div>
          </form>
        </SaModal>
      )}
    </div>
  );
}

export function StudentsDirectoryView({ accessToken }: { accessToken: string }) {
  const [items, setItems] = useState<{
    id: string; admissionNumber: string | null; studentClass: string | null; section: string | null; status: string; createdAt: string;
    user: { fullName: string | null; email: string; status: string }; school: { name: string } | null;
    _count: { achievements: number; learningSubmissions: number; clubMemberships: number };
  }[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<(typeof items)[number] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (page = 1) => {
    try {
      setLoading(true); setError(null);
      const q = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) q.set('search', search.trim());
      const res = await apiRequest<{ items: typeof items; pagination: PaginationMeta }>(`/super-admin/students?${q}`, accessToken);
      setItems(res.items); setMeta(res.pagination);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load students'); }
    finally { setLoading(false); }
  }, [accessToken, search]);

  useEffect(() => { void load(1); }, [load]);
  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head"><div><h2 className="sap-panel-title">Student Management</h2><div className="sap-panel-sub">Cross-school student directory with activity counts</div></div></div>
      <div className="sap-toolbar"><input className="sap-input" placeholder="Search student name, email, admission #…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ minWidth: 260 }} /></div>
      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No students found" description="Students registered across schools appear here." /> : (
        <>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>Student</th><th>Admission #</th><th>School</th><th>Class</th><th>Activity</th><th>Status</th><th>Joined</th><th>Actions</th></tr></thead>
              <tbody>
                {items.map((s) => (
                  <tr key={s.id}>
                    <td><div style={{ fontWeight: 700 }}>{s.user.fullName ?? '—'}</div><div style={{ fontSize: '0.72rem', color: 'var(--sap-muted)' }}>{s.user.email}</div></td>
                    <td>{s.admissionNumber ?? '—'}</td>
                    <td>{s.school?.name ?? '—'}</td>
                    <td>{s.studentClass ?? '-'}{s.section ? `-${s.section}` : ''}</td>
                    <td>{s._count.learningSubmissions} subs · {s._count.achievements} ach · {s._count.clubMemberships} clubs</td>
                    <td><Pill label={s.status} /></td>
                    <td>{fmtDate(s.createdAt)}</td>
                    <td><button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => setSelectedStudent(s)}>View Details</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager meta={meta} onPage={(p) => void load(p)} />
        </>
      )}
      {selectedStudent && (
        <StudentDetailsModal
          studentId={selectedStudent.id}
          accessToken={accessToken}
          initialStudent={{
            fullName: selectedStudent.user.fullName,
            email: selectedStudent.user.email,
            admissionNumber: selectedStudent.admissionNumber,
            studentClass: selectedStudent.studentClass,
            section: selectedStudent.section,
            schoolName: selectedStudent.school?.name ?? null,
            status: selectedStudent.status,
          }}
          onClose={() => setSelectedStudent(null)}
        />
      )}
    </div>
  );
}

export function TeachersDirectoryView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [items, setItems] = useState<{
    id: string; employeeId: string | null; subject: string | null; status: string;
    user: { fullName: string | null; email: string }; school: { name: string };
    assignments: { id: string; className: string; section: string | null; subject: string }[];
    _count: { learningActivities: number; coordinatedClubs: number };
  }[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (page = 1) => {
    try {
      setLoading(true); setError(null);
      const q = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) q.set('search', search.trim());
      const res = await apiRequest<{ items: typeof items; pagination: PaginationMeta }>(`/super-admin/teachers?${q}`, accessToken);
      setItems(res.items); setMeta(res.pagination);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load teachers'); }
    finally { setLoading(false); }
  }, [accessToken, search]);

  useEffect(() => { void load(1); }, [load]);

  async function review(id: string, next: 'APPROVED' | 'REJECTED') {
    try {
      await apiRequest(`/super-admin/teachers/${id}/review`, accessToken, { method: 'PATCH', body: JSON.stringify({ status: next }) });
      onNotify(`Teacher marked ${next}`, 'success');
      await load(meta.page);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Review failed', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head"><div><h2 className="sap-panel-title">Teacher Management</h2><div className="sap-panel-sub">Verify teachers and inspect school-assigned classes without overriding school scoping</div></div></div>
      <div className="sap-toolbar"><input className="sap-input" placeholder="Search teacher, subject, employee ID…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ minWidth: 260 }} /></div>
      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No teachers found" description="Teachers registered across schools appear here." /> : (
        <>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>Teacher</th><th>Emp ID</th><th>School</th><th>Assigned Classes</th><th>Activity</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {items.map((t) => (
                  <tr key={t.id}>
                    <td><div style={{ fontWeight: 700 }}>{t.user.fullName ?? '—'}</div><div style={{ fontSize: '0.72rem', color: 'var(--sap-muted)' }}>{t.user.email}</div></td>
                    <td>{t.employeeId ?? '—'}</td>
                    <td>{t.school.name}</td>
                    <td>{t.assignments.length > 0 ? t.assignments.map((a) => `${a.className}${a.section ? `-${a.section}` : ''} (${a.subject})`).join(', ') : 'None'}</td>
                    <td>{t._count.learningActivities} items · {t._count.coordinatedClubs} clubs</td>
                    <td><Pill label={t.status} /></td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {t.status !== 'APPROVED' && <button type="button" className="sap-btn sap-btn-teal sap-btn-sm" onClick={() => void review(t.id, 'APPROVED')}>Approve</button>}
                        {t.status === 'PENDING' && <button type="button" className="sap-btn sap-btn-danger sap-btn-sm" onClick={() => void review(t.id, 'REJECTED')}>Reject</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager meta={meta} onPage={(p) => void load(p)} />
        </>
      )}
    </div>
  );
}

export function ParentsDirectoryView({ accessToken }: { accessToken: string }) {
  const [items, setItems] = useState<{
    id: string; parentName: string; parentContact: string | null; consentType: string; status: string; submittedAt: string | null;
    school: { name: string }; student: { studentClass: string | null; section: string | null; user: { fullName: string | null; email: string } };
  }[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (page = 1) => {
    try {
      setLoading(true); setError(null);
      const q = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) q.set('search', search.trim());
      const res = await apiRequest<{ items: typeof items; pagination: PaginationMeta }>(`/super-admin/parents?${q}`, accessToken);
      setItems(res.items); setMeta(res.pagination);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load parent records'); }
    finally { setLoading(false); }
  }, [accessToken, search]);

  useEffect(() => { void load(1); }, [load]);
  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head">
        <div>
          <h2 className="sap-panel-title">Parent Management</h2>
          <div className="sap-panel-sub">Backed by auditable ParentConsent records linked to students (standalone parent login accounts are not yet enabled in registration)</div>
        </div>
      </div>
      <div className="sap-toolbar"><input className="sap-input" placeholder="Search guardian or student…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ minWidth: 260 }} /></div>
      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No parent consent records" description="Guardian consent records created during student onboarding appear here." /> : (
        <>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>Guardian</th><th>Contact</th><th>Linked Student</th><th>School</th><th>Consent Type</th><th>Status</th><th>Submitted</th></tr></thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 700 }}>{p.parentName}</td>
                    <td>{p.parentContact ?? '—'}</td>
                    <td>{p.student.user.fullName ?? p.student.user.email} ({p.student.studentClass ?? '-'})</td>
                    <td>{p.school.name}</td>
                    <td>{p.consentType.replace(/_/g, ' ')}</td>
                    <td><Pill label={p.status} /></td>
                    <td>{fmtDate(p.submittedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager meta={meta} onPage={(p) => void load(p)} />
        </>
      )}
    </div>
  );
}

export function SchoolAdminsView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [items, setItems] = useState<{ id: string; email: string; fullName: string | null; status: string; createdAt: string; schools: { id: string; name: string; code: string; status: string }[] }[]>([]);
  const [schools, setSchools] = useState<{ id: string; name: string; code: string }[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', password: '', schoolId: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (page = 1) => {
    try {
      setLoading(true); setError(null);
      const [res, sRes] = await Promise.all([
        apiRequest<{ items: typeof items; pagination: PaginationMeta }>(`/super-admin/school-admins?page=${page}`, accessToken),
        apiRequest<{ items: { id: string; name: string; code: string }[] }>('/super-admin/schools?limit=100', accessToken),
      ]);
      setItems(res.items); setMeta(res.pagination); setSchools(sRes.items);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load school admins'); }
    finally { setLoading(false); }
  }, [accessToken]);

  useEffect(() => { void load(1); }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/super-admin/school-admins', accessToken, { method: 'POST', body: JSON.stringify(form) });
      setOpen(false);
      setForm({ fullName: '', email: '', password: '', schoolId: '' });
      onNotify('School Admin created & assigned', 'success');
      await load(1);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed to create School Admin', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head">
        <div><h2 className="sap-panel-title">School Admin Management</h2><div className="sap-panel-sub">School administrators remain strictly isolated to their assigned campus</div></div>
        <button type="button" className="sap-btn sap-btn-primary" onClick={() => setOpen(true)}>+ Assign School Admin</button>
      </div>
      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No school admins found" description="Create and assign a School Admin to manage a campus." /> : (
        <>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>Administrator</th><th>Assigned School</th><th>Status</th><th>Created</th></tr></thead>
              <tbody>
                {items.map((a) => (
                  <tr key={a.id}>
                    <td><div style={{ fontWeight: 700 }}>{a.fullName ?? '—'}</div><div style={{ fontSize: '0.72rem', color: 'var(--sap-muted)' }}>{a.email}</div></td>
                    <td>{a.schools.map((s) => `${s.name} (${s.code})`).join(', ') || 'Unassigned'}</td>
                    <td><Pill label={a.status} /></td>
                    <td>{fmtDate(a.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager meta={meta} onPage={(p) => void load(p)} />
        </>
      )}
      {open && (
        <SaModal title="Create & Assign School Admin" onClose={() => setOpen(false)}>
          <form onSubmit={(e) => void submit(e)} className="sap-grid-2">
            <div className="sap-field"><label>Full Name *</label><input className="sap-input" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
            <div className="sap-field"><label>Email *</label><input type="email" className="sap-input" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="sap-field"><label>Assign School *</label><select className="sap-select" required value={form.schoolId} onChange={(e) => setForm({ ...form, schoolId: e.target.value })}><option value="">Select school…</option>{schools.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}</select></div>
            <div className="sap-field"><label>Password *</label><input type="password" minLength={8} className="sap-input" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}><button type="submit" className="sap-btn sap-btn-primary">Create &amp; Assign</button></div>
          </form>
        </SaModal>
      )}
    </div>
  );
}
