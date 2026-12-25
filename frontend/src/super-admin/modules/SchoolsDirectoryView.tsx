import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyPanel, ErrorPanel, LoadingPanel, Pager, Pill, SaModal, fmtDate } from '../components/SuperAdminUi';
import type { NotifyFn, PaginationMeta } from '../types';
import type { SchoolDetailRecord } from './school-details/school-details.types';
import { SchoolDetailsWorkspace } from './school-details/SchoolDetailsWorkspace';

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

export function SchoolsDirectoryView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [items, setItems] = useState<SchoolRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', schoolType: 'Private', board: 'CBSE', city: '', state: '', principalName: '', adminFullName: '', adminEmail: '', adminPassword: '' });

  const [detail, setDetail] = useState<SchoolDetailRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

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

  const fetchDetail = useCallback(async (id: string) => {
    try {
      setDetailLoading(true);
      const res = await apiRequest<SchoolDetailRecord>(`/super-admin/schools/${id}`, accessToken);
      setDetail(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load school details', 'error');
    } finally {
      setDetailLoading(false);
    }
  }, [accessToken, onNotify]);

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

  // Spacious Full-Workspace School Details View (replaces small popup modal)
  if (detailLoading && !detail) {
    return <LoadingPanel text="Loading full school workspace…" />;
  }

  if (detail) {
    return (
      <SchoolDetailsWorkspace
        school={detail}
        accessToken={accessToken}
        onBack={() => {
          setDetail(null);
          void load(meta.page);
        }}
        onReload={async () => {
          await fetchDetail(detail.id);
        }}
        onNotify={onNotify}
      />
    );
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head">
        <div>
          <h2 className="sap-panel-title">School Management</h2>
          <div className="sap-panel-sub">Platform-wide onboarding, verification, lifecycle controls, and full-workspace school inspection</div>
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
                      <button
                        type="button"
                        onClick={() => void fetchDetail(s.id)}
                        style={{ background: 'none', border: 'none', padding: 0, color: '#FFFFFF', fontWeight: 700, cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', fontSize: '0.86rem' }}
                      >
                        {s.name}
                      </button>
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
                        <button type="button" className="sap-btn sap-btn-primary sap-btn-sm" onClick={() => void fetchDetail(s.id)}>Open Details</button>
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
        <SaModal title="Confirm School Status Change" onClose={() => setStatusTarget(null)}>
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
    </div>
  );
}
