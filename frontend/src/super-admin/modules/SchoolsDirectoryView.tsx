import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyPanel, ErrorPanel, LoadingPanel, Pager, Pill, SaModal, fmtDate } from '../components/SuperAdminUi';
import type { NotifyFn, PaginationMeta } from '../types';

interface SchoolRow {
  id: string;
  name: string;
  code: string;
  contactEmail: string | null;
  contactNumber: string | null;
  city: string | null;
  state: string | null;
  schoolType: string | null;
  status: string;
  createdAt: string;
  admin: { id: string; email: string; fullName: string | null; status: string };
  _count: { students: number; teachers: number; clubs: number; events: number };
  subscriptions: { status: string; plan: { name: string } }[];
}

interface SchoolDetail {
  id: string;
  name: string;
  code: string;
  status: string;
  city: string | null;
  state: string | null;
  board: string | null;
  schoolType: string | null;
  contactEmail: string | null;
  contactNumber: string | null;
  principalName: string | null;
  website: string | null;
  description: string | null;
  admin: { id: string; email: string; fullName: string | null; status: string };
  teachers: { id: string; status: string; employeeId: string | null; user: { fullName: string | null; email: string } }[];
  students: { id: string; status: string; studentClass: string | null; section: string | null; user: { fullName: string | null; email: string } }[];
  parentConsents: { id: string; parentName: string; status: string; consentType: string }[];
  clubs: { id: string; name: string; category: string; status: string; _count: { memberships: number } }[];
  events: { id: string; name: string; category: string; status: string; startDate: string }[];
  competitionEntries: { id: string; status: string; competition: { name: string; status: string } }[];
  learningActivities: { id: string; title: string; activityType: string; subject: string; status: string }[];
  subscriptions: { id: string; status: string; startedAt: string; plan: { name: string; code: string } }[];
  auditLogs: { id: string; actorEmail: string; action: string; summary: string; createdAt: string }[];
}

const DETAIL_TABS = [
  'Overview', 'School Information', 'Administrators', 'Teachers', 'Students',
  'Parents', 'Clubs', 'Events', 'Competitions', 'Learning Activities',
  'Subscription', 'Activity History',
] as const;

export function SchoolsDirectoryView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [items, setItems] = useState<SchoolRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', schoolType: 'Private', board: 'CBSE', city: '', state: '', principalName: '', adminFullName: '', adminEmail: '', adminPassword: '' });

  const [detail, setDetail] = useState<SchoolDetail | null>(null);
  const [detailTab, setDetailTab] = useState<(typeof DETAIL_TABS)[number]>('Overview');

  const [statusTarget, setStatusTarget] = useState<{ id: string; name: string; next: string } | null>(null);
  const [statusReason, setStatusReason] = useState('');

  const load = useCallback(async (page = 1) => {
    try {
      setLoading(true);
      setError(null);
      const q = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) q.set('search', search.trim());
      if (statusFilter) q.set('status', statusFilter);
      const res = await apiRequest<{ items: SchoolRow[]; pagination: PaginationMeta }>(`/super-admin/schools?${q}`, accessToken);
      setItems(res.items);
      setMeta(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load schools');
    } finally {
      setLoading(false);
    }
  }, [accessToken, search, statusFilter]);

  useEffect(() => {
    void load(1);
  }, [load]);

  async function openDetail(id: string) {
    try {
      const res = await apiRequest<SchoolDetail>(`/super-admin/schools/${id}`, accessToken);
      setDetail(res);
      setDetailTab('Overview');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load school details', 'error');
    }
  }

  async function submitCreate(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/super-admin/schools', accessToken, { method: 'POST', body: JSON.stringify(form) });
      setCreateOpen(false);
      setForm({ name: '', schoolType: 'Private', board: 'CBSE', city: '', state: '', principalName: '', adminFullName: '', adminEmail: '', adminPassword: '' });
      onNotify('School created successfully', 'success');
      await load(1);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create school', 'error');
    }
  }

  async function confirmStatus() {
    if (!statusTarget) return;
    try {
      await apiRequest(`/super-admin/schools/${statusTarget.id}/status`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: statusTarget.next, reason: statusReason || undefined }),
      });
      onNotify(`${statusTarget.name} updated to ${statusTarget.next}`, 'success');
      setStatusTarget(null);
      setStatusReason('');
      await load(meta.page);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head">
        <div>
          <h2 className="sap-panel-title">School Management</h2>
          <div className="sap-panel-sub">Platform-wide onboarding, verification, lifecycle controls, and multi-tab inspection</div>
        </div>
        <button type="button" className="sap-btn sap-btn-primary" onClick={() => setCreateOpen(true)}>+ Add School</button>
      </div>

      <div className="sap-toolbar">
        <input className="sap-input" placeholder="Search school name, code, city…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ minWidth: 240 }} />
        <select className="sap-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="PENDING_APPROVAL">Pending Approval</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="INACTIVE">Inactive</option>
        </select>
        <button type="button" className="sap-btn sap-btn-secondary" onClick={() => void load(1)}>Refresh</button>
      </div>

      {loading ? <LoadingPanel text="Loading schools…" /> : items.length === 0 ? (
        <EmptyPanel title="No schools matched" description="Adjust your search filter or onboard a new school." />
      ) : (
        <>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead>
                <tr>
                  <th>School</th>
                  <th>Code</th>
                  <th>Location</th>
                  <th>Students / Teachers</th>
                  <th>Subscription</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{s.name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--sap-muted)' }}>{s.admin.email}</div>
                    </td>
                    <td><code>{s.code}</code></td>
                    <td>{[s.city, s.state].filter(Boolean).join(', ') || '—'}</td>
                    <td>{s._count.students} / {s._count.teachers}</td>
                    <td>{s.subscriptions[0]?.plan.name ?? 'None'}</td>
                    <td><Pill label={s.status} /></td>
                    <td>{fmtDate(s.createdAt)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => void openDetail(s.id)}>View</button>
                        <select
                          className="sap-select"
                          style={{ height: 30, fontSize: '0.72rem' }}
                          value={s.status}
                          onChange={(e) => setStatusTarget({ id: s.id, name: s.name, next: e.target.value })}
                          aria-label={`Change status for ${s.name}`}
                        >
                          <option value="PENDING_APPROVAL">Pending</option>
                          <option value="APPROVED">Approve</option>
                          <option value="REJECTED">Reject</option>
                          <option value="SUSPENDED">Suspend</option>
                          <option value="INACTIVE">Inactive</option>
                        </select>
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

      {createOpen && (
        <SaModal title="Onboard New School" onClose={() => setCreateOpen(false)}>
          <form onSubmit={(e) => void submitCreate(e)} className="sap-grid-2">
            <div className="sap-field"><label>School Name *</label><input className="sap-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="sap-field"><label>School Type</label><input className="sap-input" value={form.schoolType} onChange={(e) => setForm({ ...form, schoolType: e.target.value })} /></div>
            <div className="sap-field"><label>Board</label><input className="sap-input" value={form.board} onChange={(e) => setForm({ ...form, board: e.target.value })} /></div>
            <div className="sap-field"><label>Principal Name</label><input className="sap-input" value={form.principalName} onChange={(e) => setForm({ ...form, principalName: e.target.value })} /></div>
            <div className="sap-field"><label>City</label><input className="sap-input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
            <div className="sap-field"><label>State</label><input className="sap-input" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} /></div>
            <div className="sap-field"><label>School Admin Name *</label><input className="sap-input" required value={form.adminFullName} onChange={(e) => setForm({ ...form, adminFullName: e.target.value })} /></div>
            <div className="sap-field"><label>School Admin Email *</label><input type="email" className="sap-input" required value={form.adminEmail} onChange={(e) => setForm({ ...form, adminEmail: e.target.value })} /></div>
            <div className="sap-field" style={{ gridColumn: '1 / -1' }}><label>Initial Admin Password (min 8 chars) *</label><input type="password" minLength={8} className="sap-input" required value={form.adminPassword} onChange={(e) => setForm({ ...form, adminPassword: e.target.value })} /></div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="sap-btn sap-btn-secondary" onClick={() => setCreateOpen(false)}>Cancel</button>
              <button type="submit" className="sap-btn sap-btn-primary">Create School</button>
            </div>
          </form>
        </SaModal>
      )}

      {statusTarget && (
        <SaModal title={`Confirm School Status Change`} onClose={() => setStatusTarget(null)}>
          <p style={{ fontSize: '0.88rem', marginTop: 0 }}>
            Change <strong>{statusTarget.name}</strong> to <Pill label={statusTarget.next} />? All changes are audited and never delete school data.
          </p>
          <div className="sap-field">
            <label>Reason / Platform Remarks (optional)</label>
            <textarea className="sap-textarea" value={statusReason} onChange={(e) => setStatusReason(e.target.value)} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
            <button type="button" className="sap-btn sap-btn-secondary" onClick={() => setStatusTarget(null)}>Cancel</button>
            <button type="button" className="sap-btn sap-btn-primary" onClick={() => void confirmStatus()}>Confirm Change</button>
          </div>
        </SaModal>
      )}

      {detail && (
        <SaModal title={`${detail.name} (${detail.code})`} wide onClose={() => setDetail(null)}>
          <div className="sap-tabs">
            {DETAIL_TABS.map((t) => (
              <button key={t} type="button" className={`sap-tab ${detailTab === t ? 'active' : ''}`} onClick={() => setDetailTab(t)}>{t}</button>
            ))}
          </div>
          {detailTab === 'Overview' && (
            <div className="sap-grid-3">
              <div className="sap-metric-card pink"><div className="sap-metric-label">Status</div><div><Pill label={detail.status} /></div></div>
              <div className="sap-metric-card teal"><div className="sap-metric-label">Teachers</div><div className="sap-metric-value">{detail.teachers.length}</div></div>
              <div className="sap-metric-card"><div className="sap-metric-label">Students</div><div className="sap-metric-value">{detail.students.length}</div></div>
              <div className="sap-metric-card"><div className="sap-metric-label">Clubs</div><div className="sap-metric-value">{detail.clubs.length}</div></div>
              <div className="sap-metric-card"><div className="sap-metric-label">Events</div><div className="sap-metric-value">{detail.events.length}</div></div>
              <div className="sap-metric-card"><div className="sap-metric-label">Learning Activities</div><div className="sap-metric-value">{detail.learningActivities.length}</div></div>
            </div>
          )}
          {detailTab === 'School Information' && (
            <div className="sap-grid-2" style={{ fontSize: '0.86rem' }}>
              <div><strong>Type:</strong> {detail.schoolType ?? '—'}</div>
              <div><strong>Board:</strong> {detail.board ?? '—'}</div>
              <div><strong>Principal:</strong> {detail.principalName ?? '—'}</div>
              <div><strong>Contact Email:</strong> {detail.contactEmail ?? '—'}</div>
              <div><strong>Contact Number:</strong> {detail.contactNumber ?? '—'}</div>
              <div><strong>Location:</strong> {[detail.city, detail.state].filter(Boolean).join(', ') || '—'}</div>
            </div>
          )}
          {detailTab === 'Administrators' && (
            <div><strong>{detail.admin.fullName ?? detail.admin.email}</strong> · {detail.admin.email} · <Pill label={detail.admin.status} /></div>
          )}
          {detailTab === 'Teachers' && (
            <table className="sap-table"><thead><tr><th>Name</th><th>Email</th><th>Emp ID</th><th>Status</th></tr></thead><tbody>{detail.teachers.map((t) => <tr key={t.id}><td>{t.user.fullName ?? '—'}</td><td>{t.user.email}</td><td>{t.employeeId ?? '—'}</td><td><Pill label={t.status} /></td></tr>)}</tbody></table>
          )}
          {detailTab === 'Students' && (
            <table className="sap-table"><thead><tr><th>Name</th><th>Email</th><th>Class</th><th>Status</th></tr></thead><tbody>{detail.students.map((s) => <tr key={s.id}><td>{s.user.fullName ?? '—'}</td><td>{s.user.email}</td><td>{s.studentClass ?? '-'}{s.section ? `-${s.section}` : ''}</td><td><Pill label={s.status} /></td></tr>)}</tbody></table>
          )}
          {detailTab === 'Parents' && (
            <table className="sap-table"><thead><tr><th>Guardian</th><th>Consent Type</th><th>Status</th></tr></thead><tbody>{detail.parentConsents.map((p) => <tr key={p.id}><td>{p.parentName}</td><td>{p.consentType}</td><td><Pill label={p.status} /></td></tr>)}</tbody></table>
          )}
          {detailTab === 'Clubs' && (
            <table className="sap-table"><thead><tr><th>Club</th><th>Category</th><th>Members</th><th>Status</th></tr></thead><tbody>{detail.clubs.map((c) => <tr key={c.id}><td>{c.name}</td><td>{c.category}</td><td>{c._count.memberships}</td><td><Pill label={c.status} /></td></tr>)}</tbody></table>
          )}
          {detailTab === 'Events' && (
            <table className="sap-table"><thead><tr><th>Event</th><th>Category</th><th>Date</th><th>Status</th></tr></thead><tbody>{detail.events.map((e) => <tr key={e.id}><td>{e.name}</td><td>{e.category}</td><td>{fmtDate(e.startDate)}</td><td><Pill label={e.status} /></td></tr>)}</tbody></table>
          )}
          {detailTab === 'Competitions' && (
            <table className="sap-table"><thead><tr><th>Competition</th><th>Participation</th></tr></thead><tbody>{detail.competitionEntries.map((c) => <tr key={c.id}><td>{c.competition.name}</td><td><Pill label={c.status} /></td></tr>)}</tbody></table>
          )}
          {detailTab === 'Learning Activities' && (
            <table className="sap-table"><thead><tr><th>Title</th><th>Type</th><th>Subject</th><th>Status</th></tr></thead><tbody>{detail.learningActivities.map((l) => <tr key={l.id}><td>{l.title}</td><td>{l.activityType}</td><td>{l.subject}</td><td><Pill label={l.status} /></td></tr>)}</tbody></table>
          )}
          {detailTab === 'Subscription' && (
            detail.subscriptions.length === 0 ? <EmptyPanel title="No active plan" description="Assign a subscription plan under Subscriptions." /> : (
              <table className="sap-table"><thead><tr><th>Plan</th><th>Status</th><th>Started</th></tr></thead><tbody>{detail.subscriptions.map((sub) => <tr key={sub.id}><td>{sub.plan.name}</td><td><Pill label={sub.status} /></td><td>{fmtDate(sub.startedAt)}</td></tr>)}</tbody></table>
            )
          )}
          {detailTab === 'Activity History' && (
            <table className="sap-table"><thead><tr><th>Actor</th><th>Action</th><th>Summary</th><th>Date</th></tr></thead><tbody>{detail.auditLogs.map((a) => <tr key={a.id}><td>{a.actorEmail}</td><td>{a.action}</td><td>{a.summary}</td><td>{fmtDate(a.createdAt)}</td></tr>)}</tbody></table>
          )}
        </SaModal>
      )}
    </div>
  );
}
