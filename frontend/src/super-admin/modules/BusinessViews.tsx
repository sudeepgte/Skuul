import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../../school-admin/api';
import { EmptyPanel, ErrorPanel, LoadingPanel, MetricCard, Pager, Pill, SaModal, SimpleBarChart, fmtDate } from '../components/SuperAdminUi';
import { ActiveSessionsPanel } from '../../components/ActiveSessionsPanel';
import type { NotifyFn, PaginationMeta } from '../types';

export function SubscriptionsView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [data, setData] = useState<{
    plans: { id: string; code: string; name: string; priceAmount: string; currency: string; billingCycle: string; isActive: boolean; _count: { subscriptions: number } }[];
    subscriptions: { id: string; status: string; startedAt: string; expiresAt: string | null; school: { name: string; code: string }; plan: { name: string; code: string } }[];
  } | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [planForm, setPlanForm] = useState({ code: '', name: '', priceAmount: 0, currency: 'INR', billingCycle: 'YEARLY' });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setData(await apiRequest<NonNullable<typeof data>>('/super-admin/subscriptions', accessToken));
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load subscriptions'); }
  }, [accessToken]);

  useEffect(() => { void load(); }, [load]);

  async function submitPlan(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/super-admin/subscriptions/plans', accessToken, { method: 'POST', body: JSON.stringify({ ...planForm, priceAmount: Number(planForm.priceAmount) }) });
      setPlanOpen(false); setPlanForm({ code: '', name: '', priceAmount: 0, currency: 'INR', billingCycle: 'YEARLY' });
      onNotify('Subscription plan created', 'success'); await load();
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed', 'error'); }
  }

  async function setSubStatus(id: string, status: string) {
    try {
      await apiRequest(`/super-admin/subscriptions/${id}/status`, accessToken, { method: 'PATCH', body: JSON.stringify({ status }) });
      onNotify(`Subscription marked ${status}`, 'success'); await load();
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load()} />;
  if (!data) return <LoadingPanel />;

  return (
    <div className="sap-grid-2">
      <div className="sap-panel">
        <div className="sap-panel-head">
          <div><h2 className="sap-panel-title">Subscription Plans</h2><div className="sap-panel-sub">Real plan definitions — zero fabricated pricing</div></div>
          <button type="button" className="sap-btn sap-btn-primary sap-btn-sm" onClick={() => setPlanOpen(true)}>+ Create Plan</button>
        </div>
        {data.plans.length === 0 ? <EmptyPanel title="No plans configured" description="Create a subscription plan to assign to schools." /> : (
          <table className="sap-table"><thead><tr><th>Plan</th><th>Price</th><th>Cycle</th><th>Schools</th></tr></thead><tbody>{data.plans.map((p) => <tr key={p.id}><td><div style={{ fontWeight: 700 }}>{p.name}</div><div style={{ fontSize: '0.7rem', color: 'var(--sap-muted)' }}>{p.code}</div></td><td>{p.currency} {Number(p.priceAmount).toLocaleString()}</td><td>{p.billingCycle}</td><td>{p._count.subscriptions}</td></tr>)}</tbody></table>
        )}
      </div>
      <div className="sap-panel">
        <h3 className="sap-panel-title" style={{ marginBottom: 12 }}>Active &amp; Historical Subscriptions</h3>
        {data.subscriptions.length === 0 ? <EmptyPanel title="No school subscriptions" description="Subscriptions assigned to schools appear here." /> : (
          <table className="sap-table"><thead><tr><th>School</th><th>Plan</th><th>Status</th><th>Action</th></tr></thead><tbody>{data.subscriptions.map((s) => <tr key={s.id}><td>{s.school.name}</td><td>{s.plan.name}</td><td><Pill label={s.status} /></td><td><select className="sap-select" style={{ height: 28, fontSize: '0.7rem' }} value={s.status} onChange={(e) => void setSubStatus(s.id, e.target.value)}><option value="PENDING">Pending</option><option value="ACTIVE">Active</option><option value="EXPIRED">Expired</option><option value="CANCELLED">Cancelled</option></select></td></tr>)}</tbody></table>
        )}
      </div>
      {planOpen && (
        <SaModal title="Create Subscription Plan" onClose={() => setPlanOpen(false)}>
          <form onSubmit={(e) => void submitPlan(e)} className="sap-grid-2">
            <div className="sap-field"><label>Plan Code *</label><input className="sap-input" required value={planForm.code} onChange={(e) => setPlanForm({ ...planForm, code: e.target.value })} /></div>
            <div className="sap-field"><label>Plan Name *</label><input className="sap-input" required value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} /></div>
            <div className="sap-field"><label>Price *</label><input type="number" min={0} className="sap-input" required value={planForm.priceAmount} onChange={(e) => setPlanForm({ ...planForm, priceAmount: Number(e.target.value) })} /></div>
            <div className="sap-field"><label>Cycle</label><select className="sap-select" value={planForm.billingCycle} onChange={(e) => setPlanForm({ ...planForm, billingCycle: e.target.value })}><option value="MONTHLY">Monthly</option><option value="YEARLY">Yearly</option></select></div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}><button type="submit" className="sap-btn sap-btn-primary">Create Plan</button></div>
          </form>
        </SaModal>
      )}
    </div>
  );
}

export function PaymentsView({ accessToken }: { accessToken: string }) {
  const [data, setData] = useState<{
    items: { id: string; transactionRef: string; amount: string; currency: string; paymentMethod: string | null; status: string; verifiedByGateway: boolean; createdAt: string; school: { name: string } | null }[];
    pagination: PaginationMeta;
    summary: { verifiedRevenue: number; byStatus: { status: string; count: number; amount: number }[] };
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (page = 1) => {
    try {
      setError(null);
      setData(await apiRequest<NonNullable<typeof data>>(`/super-admin/payments?page=${page}`, accessToken));
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load payments'); }
  }, [accessToken]);

  useEffect(() => { void load(1); }, [load]);
  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;
  if (!data) return <LoadingPanel />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head">
        <div><h2 className="sap-panel-title">Payment Management</h2><div className="sap-panel-sub">Gateway-verified transactions only — frontend status changes cannot fabricate successful revenue</div></div>
        <MetricCard label="Verified Revenue" value={`₹${data.summary.verifiedRevenue.toLocaleString()}`} tone="burgundy" />
      </div>
      {data.items.length === 0 ? <EmptyPanel title="No payment transactions yet" description="Confirmed gateway transactions appear here automatically." /> : (
        <>
          <div className="sap-table-wrap"><table className="sap-table"><thead><tr><th>Ref</th><th>School</th><th>Amount</th><th>Method</th><th>Verified</th><th>Status</th><th>Date</th></tr></thead><tbody>{data.items.map((p) => <tr key={p.id}><td><code>{p.transactionRef}</code></td><td>{p.school?.name ?? '—'}</td><td>{p.currency} {Number(p.amount).toLocaleString()}</td><td>{p.paymentMethod ?? '—'}</td><td><Pill label={p.verifiedByGateway ? 'VERIFIED' : 'PENDING'} /></td><td><Pill label={p.status} /></td><td>{fmtDate(p.createdAt)}</td></tr>)}</tbody></table></div>
          <Pager meta={data.pagination} onPage={(p) => void load(p)} />
        </>
      )}
    </div>
  );
}

export function AnalyticsReportsView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [data, setData] = useState<{
    roleBreakdown: { label: string; value: number }[];
    schoolBreakdown: { label: string; value: number }[];
    activityBreakdown: { label: string; value: number }[];
    achievementBreakdown: { label: string; value: number }[];
    competitions: number; events: number; verifiedRevenue: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setError(null); setData(await apiRequest<NonNullable<typeof data>>('/super-admin/analytics', accessToken)); }
    catch (err) { setError(err instanceof Error ? err.message : 'Failed to load analytics'); }
  }, [accessToken]);

  useEffect(() => { void load(); }, [load]);

  async function download(type: string, format: 'csv' | 'pdf') {
    try {
      await apiDownload(`/super-admin/analytics/export?type=${type}&format=${format}`, accessToken, `skiilskuul-${type}.${format}`);
      onNotify(`Exported ${type} report (${format.toUpperCase()})`, 'success');
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Export failed', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load()} />;
  if (!data) return <LoadingPanel />;

  return (
    <>
      <div className="sap-panel" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div><h2 className="sap-panel-title">Analytics &amp; Reports</h2><div className="sap-panel-sub">Server-aggregated platform insights with auditable CSV and PDF exports</div></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => void download('overview', 'csv')}>Export Overview CSV</button>
          <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => void download('overview', 'pdf')}>Export Overview PDF</button>
          <button type="button" className="sap-btn sap-btn-teal sap-btn-sm" onClick={() => void download('schools', 'csv')}>Export Schools CSV</button>
          <button type="button" className="sap-btn sap-btn-primary sap-btn-sm" onClick={() => void download('schools', 'pdf')}>Export Schools PDF</button>
        </div>
      </div>
      <div className="sap-grid-2">
        <div className="sap-panel"><h3 className="sap-panel-title" style={{ marginBottom: 12 }}>Users by Role</h3><SimpleBarChart data={data.roleBreakdown} color="#DA7B93" /></div>
        <div className="sap-panel"><h3 className="sap-panel-title" style={{ marginBottom: 12 }}>Schools by Status</h3><SimpleBarChart data={data.schoolBreakdown} color="#376E6F" /></div>
        <div className="sap-panel"><h3 className="sap-panel-title" style={{ marginBottom: 12 }}>Learning Activities</h3><SimpleBarChart data={data.activityBreakdown} color="#8ED4CC" /></div>
        <div className="sap-panel"><h3 className="sap-panel-title" style={{ marginBottom: 12 }}>Achievements</h3><SimpleBarChart data={data.achievementBreakdown} color="#E28FA4" /></div>
      </div>
    </>
  );
}

export function RolesPermissionsView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [data, setData] = useState<{
    modules: string[];
    actions: string[];
    roles: { id: string; code: string; name: string; description: string | null; isSystem: boolean; assignedCount: number; permissionIds: string[] }[];
    permissions: { id: string; moduleKey: string; action: string }[];
    admins: { id: string; email: string; fullName: string | null; status: string; isRoot: boolean; assignment: { roleId: string; roleCode: string; roleName: string; isActive: boolean } | null }[];
  } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [adminForm, setAdminForm] = useState({ fullName: '', email: '', password: '', roleId: '' });
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest<NonNullable<typeof data>>('/super-admin/roles', accessToken);
      setData(res);
      setSelectedRoleId((curr) => curr ?? res.roles[1]?.id ?? res.roles[0]?.id ?? null);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load RBAC matrix'); }
  }, [accessToken]);

  useEffect(() => { void load(); }, [load]);

  async function createAdmin(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/super-admin/admins', accessToken, { method: 'POST', body: JSON.stringify(adminForm) });
      setCreateOpen(false); setAdminForm({ fullName: '', email: '', password: '', roleId: '' });
      onNotify('Delegated platform administrator created', 'success'); await load();
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed', 'error'); }
  }

  async function toggleAdminActive(userId: string, isActive: boolean) {
    try {
      await apiRequest(`/super-admin/admins/${userId}`, accessToken, { method: 'PATCH', body: JSON.stringify({ isActive }) });
      onNotify(`Administrator ${isActive ? 'activated' : 'revoked'}`, 'success'); await load();
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Action denied', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load()} />;
  if (!data) return <LoadingPanel />;

  const activeRole = data.roles.find((r) => r.id === selectedRoleId);
  const permSet = new Set(activeRole?.permissionIds ?? []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sap-panel">
        <div className="sap-panel-head">
          <div><h2 className="sap-panel-title">Roles &amp; Permissions (RBAC)</h2><div className="sap-panel-sub">Server-enforced least-privilege access across all 26 modules</div></div>
          <button type="button" className="sap-btn sap-btn-primary" onClick={() => setCreateOpen(true)}>+ Create Delegated Admin</button>
        </div>
        <div className="sap-table-wrap">
          <table className="sap-table">
            <thead><tr><th>Administrator</th><th>Role</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {data.admins.map((a) => (
                <tr key={a.id}>
                  <td><div style={{ fontWeight: 700 }}>{a.fullName ?? '—'}</div><div style={{ fontSize: '0.72rem', color: 'var(--sap-muted)' }}>{a.email}</div></td>
                  <td><Pill label={a.isRoot ? 'ROOT_SUPER_ADMIN' : a.assignment?.roleCode ?? 'UNASSIGNED'} /></td>
                  <td><Pill label={a.isRoot || a.assignment?.isActive ? 'ACTIVE' : 'SUSPENDED'} /></td>
                  <td>{!a.isRoot && a.assignment && (
                    <button type="button" className={`sap-btn sap-btn-sm ${a.assignment.isActive ? 'sap-btn-danger' : 'sap-btn-teal'}`} onClick={() => void toggleAdminActive(a.id, !a.assignment!.isActive)}>
                      {a.assignment.isActive ? 'Revoke Access' : 'Restore'}
                    </button>
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="sap-panel">
        <div className="sap-panel-head">
          <h3 className="sap-panel-title">Role Permission Matrix</h3>
          <select className="sap-select" value={selectedRoleId ?? ''} onChange={(e) => setSelectedRoleId(e.target.value)}>
            {data.roles.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.assignedCount} assigned)</option>)}
          </select>
        </div>
        {activeRole && (
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>Module</th>{data.actions.map((act) => <th key={act} style={{ textAlign: 'center', fontSize: '0.62rem' }}>{act.replace(/_/g, ' ')}</th>)}</tr></thead>
              <tbody>
                {data.modules.map((mod) => (
                  <tr key={mod}>
                    <td style={{ fontWeight: 600 }}>{mod.replace(/_/g, ' ')}</td>
                    {data.actions.map((act) => {
                      const p = data.permissions.find((x) => x.moduleKey === mod && x.action === act);
                      const checked = p ? permSet.has(p.id) : false;
                      return (
                        <td key={act} style={{ textAlign: 'center' }}>
                          {checked ? <span style={{ color: '#8ED4CC', fontWeight: 800 }}>✓</span> : <span style={{ color: 'rgba(255,255,255,0.18)' }}>·</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {createOpen && (
        <SaModal title="Create Delegated Platform Administrator" onClose={() => setCreateOpen(false)}>
          <form onSubmit={(e) => void createAdmin(e)} className="sap-grid-2">
            <div className="sap-field"><label>Full Name *</label><input className="sap-input" required value={adminForm.fullName} onChange={(e) => setAdminForm({ ...adminForm, fullName: e.target.value })} /></div>
            <div className="sap-field"><label>Email *</label><input type="email" className="sap-input" required value={adminForm.email} onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })} /></div>
            <div className="sap-field"><label>Role *</label><select className="sap-select" required value={adminForm.roleId} onChange={(e) => setAdminForm({ ...adminForm, roleId: e.target.value })}><option value="">Select role…</option>{data.roles.filter((r) => r.code !== 'SUPER_ADMIN').map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
            <div className="sap-field"><label>Initial Password *</label><input type="password" minLength={8} className="sap-input" required value={adminForm.password} onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })} /></div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}><button type="submit" className="sap-btn sap-btn-primary">Create Admin</button></div>
          </form>
        </SaModal>
      )}
    </div>
  );
}

export function PlatformSettingsView({
  accessToken,
  onNotify,
  onSignOut,
}: {
  accessToken: string;
  onNotify: NotifyFn;
  onSignOut?: () => void;
}) {
  const [items, setItems] = useState<{ id: string; category: string; key: string; value: unknown; description: string | null; isSensitive: boolean }[]>([]);
  const [form, setForm] = useState({ category: 'GENERAL', key: '', value: '', description: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const res = await apiRequest<{ items: typeof items }>('/super-admin/settings', accessToken);
      setItems(res.items);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load settings'); }
    finally { setLoading(false); }
  }, [accessToken]);

  useEffect(() => { void load(); }, [load]);

  async function save(e: FormEvent) {
    e.preventDefault();
    try {
      let parsed: unknown = form.value;
      try { parsed = JSON.parse(form.value); } catch { /* keep raw string */ }
      await apiRequest('/super-admin/settings', accessToken, { method: 'POST', body: JSON.stringify({ category: form.category, key: form.key, value: parsed, description: form.description || undefined }) });
      setForm({ category: 'GENERAL', key: '', value: '', description: '' });
      onNotify('Setting saved & audited', 'success'); await load();
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load()} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="sap-grid-2">
        <div className="sap-panel">
          <h2 className="sap-panel-title" style={{ marginBottom: 12 }}>Platform Settings</h2>
          {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No custom settings yet" description="Save configuration values across categories — secrets are never exposed." /> : (
            <table className="sap-table"><thead><tr><th>Category</th><th>Key</th><th>Value</th></tr></thead><tbody>{items.map((s) => <tr key={s.id}><td><Pill label={s.category} /></td><td><code>{s.key}</code></td><td>{typeof s.value === 'string' ? s.value : JSON.stringify(s.value)}</td></tr>)}</tbody></table>
          )}
        </div>
        <div className="sap-panel">
          <h3 className="sap-panel-title" style={{ marginBottom: 12 }}>Add / Update Setting</h3>
          <form onSubmit={(e) => void save(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sap-field"><label>Category</label><select className="sap-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option value="GENERAL">General</option><option value="SCHOOL">School</option><option value="USER">User</option><option value="LEARNING">Learning</option><option value="COMPETITIONS">Competitions</option><option value="SECURITY">Security</option><option value="SUBSCRIPTION">Subscription</option><option value="SYSTEM">System</option></select></div>
            <div className="sap-field"><label>Key *</label><input className="sap-input" required placeholder="e.g. maintenance_mode" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} /></div>
            <div className="sap-field"><label>Value (string or JSON) *</label><input className="sap-input" required value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></div>
            <div className="sap-field"><label>Description</label><input className="sap-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <button type="submit" className="sap-btn sap-btn-primary">Save Setting</button>
          </form>
        </div>
      </div>

      <ActiveSessionsPanel
        accessToken={accessToken}
        onNotify={onNotify}
        onSignedOutEverywhere={onSignOut}
      />
    </div>
  );
}
