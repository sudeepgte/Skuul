import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyPanel, ErrorPanel, LoadingPanel, Pager, Pill, SaModal, fmtDate } from '../components/SuperAdminUi';
import type { NotifyFn, PaginationMeta } from '../types';

export function TalentPassportMgmtView({ accessToken }: { accessToken: string }) {
  const [items, setItems] = useState<{ id: string; title: string; category: string; verificationLevel: string; status: string; achievementDate: string; school: { name: string }; student: { studentClass: string | null; user: { fullName: string | null; email: string } } }[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (page = 1) => {
    try {
      setLoading(true); setError(null);
      const q = new URLSearchParams({ page: String(page) });
      if (status) q.set('status', status);
      const res = await apiRequest<{ items: typeof items; pagination: PaginationMeta }>(`/super-admin/talent-passports?${q}`, accessToken);
      setItems(res.items); setMeta(res.pagination);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load Talent Passports'); }
    finally { setLoading(false); }
  }, [accessToken, status]);

  useEffect(() => { void load(1); }, [load]);
  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head"><div><h2 className="sap-panel-title">Talent Passport Management</h2><div className="sap-panel-sub">Audit verified and pending student achievements while preserving teacher/organiser verification authority</div></div></div>
      <div className="sap-toolbar">
        <select className="sap-select" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All Statuses</option><option value="PENDING">Pending</option><option value="VERIFIED">Verified</option><option value="REJECTED">Rejected</option>
        </select>
      </div>
      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No achievement records" description="Achievements submitted by students appear here for audit." /> : (
        <>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>Achievement</th><th>Student</th><th>School</th><th>Category</th><th>Level</th><th>Status</th><th>Date</th></tr></thead>
              <tbody>
                {items.map((a) => (
                  <tr key={a.id}>
                    <td style={{ fontWeight: 700 }}>{a.title}</td>
                    <td>{a.student.user.fullName ?? a.student.user.email}</td>
                    <td>{a.school.name}</td><td>{a.category}</td><td>{a.verificationLevel.replace(/_/g, ' ')}</td>
                    <td><Pill label={a.status} /></td><td>{fmtDate(a.achievementDate)}</td>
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

export function LeaderboardsMgmtView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [rankings, setRankings] = useState<{ rank: number; studentId: string; points: number; transactionCount: number; student: { user: { fullName: string | null; email: string }; school: { name: string } | null } | null }[]>([]);
  const [txs, setTxs] = useState<{ id: string; sourceType: string; points: number; reason: string; awardedAt: string; student: { user: { fullName: string | null; email: string } } }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ studentId: '', points: 10, reason: '' });

  const load = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const res = await apiRequest<{ rankings: typeof rankings; recentTransactions: typeof txs }>('/super-admin/leaderboards', accessToken);
      setRankings(res.rankings); setTxs(res.recentTransactions);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load leaderboards'); }
    finally { setLoading(false); }
  }, [accessToken]);

  useEffect(() => { void load(); }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/super-admin/leaderboards/adjust', accessToken, { method: 'POST', body: JSON.stringify({ studentId: form.studentId, points: Number(form.points), reason: form.reason }) });
      setOpen(false); setForm({ studentId: '', points: 10, reason: '' });
      onNotify('Audited point adjustment recorded', 'success');
      await load();
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Adjustment failed', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load()} />;

  return (
    <div className="sap-grid-2">
      <div className="sap-panel">
        <div className="sap-panel-head">
          <div><h2 className="sap-panel-title">Leaderboard Rankings</h2><div className="sap-panel-sub">Server-derived totals from auditable point transactions</div></div>
          <button type="button" className="sap-btn sap-btn-primary sap-btn-sm" onClick={() => setOpen(true)}>Adjust Points</button>
        </div>
        {loading ? <LoadingPanel /> : rankings.length === 0 ? <EmptyPanel title="No ranked students yet" description="Verified activities and audited adjustments populate rankings." /> : (
          <table className="sap-table"><thead><tr><th>#</th><th>Student</th><th>School</th><th>Points</th></tr></thead><tbody>{rankings.map((r) => <tr key={r.studentId}><td>#{r.rank}</td><td>{r.student?.user.fullName ?? r.student?.user.email ?? r.studentId.slice(0, 8)}</td><td>{r.student?.school?.name ?? '—'}</td><td style={{ fontWeight: 800 }}>{r.points}</td></tr>)}</tbody></table>
        )}
      </div>
      <div className="sap-panel">
        <h3 className="sap-panel-title" style={{ marginBottom: 12 }}>Recent Point Transactions</h3>
        {txs.length === 0 ? <EmptyPanel title="No transactions" description="Point awards and admin adjustments appear here." /> : (
          <table className="sap-table"><thead><tr><th>Student</th><th>Source</th><th>Pts</th><th>Reason</th></tr></thead><tbody>{txs.map((t) => <tr key={t.id}><td>{t.student.user.fullName ?? t.student.user.email}</td><td>{t.sourceType}</td><td style={{ fontWeight: 700 }}>{t.points > 0 ? `+${t.points}` : t.points}</td><td>{t.reason}</td></tr>)}</tbody></table>
        )}
      </div>
      {open && (
        <SaModal title="Audited Leaderboard Point Adjustment" onClose={() => setOpen(false)}>
          <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="sap-field"><label>Student Profile UUID *</label><input className="sap-input" required value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} /></div>
            <div className="sap-field"><label>Points (positive or negative) *</label><input type="number" className="sap-input" required value={form.points} onChange={(e) => setForm({ ...form, points: Number(e.target.value) })} /></div>
            <div className="sap-field"><label>Mandatory Audit Reason *</label><textarea className="sap-textarea" required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button type="submit" className="sap-btn sap-btn-primary">Record Adjustment</button></div>
          </form>
        </SaModal>
      )}
    </div>
  );
}

export function SpecialExperiencesMgmtView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [items, setItems] = useState<{ id: string; experienceType: string; title: string; category: string; status: string; submissionDeadline: string | null; _count: { participations: number } }[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ experienceType: 'CLASSMATE_MYSTERY', title: '', category: 'Logic', summary: '', status: 'DRAFT' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const res = await apiRequest<{ items: typeof items }>('/super-admin/special-experiences', accessToken);
      setItems(res.items);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load experiences'); }
    finally { setLoading(false); }
  }, [accessToken]);

  useEffect(() => { void load(); }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/super-admin/special-experiences', accessToken, { method: 'POST', body: JSON.stringify(form) });
      setOpen(false); setForm({ experienceType: 'CLASSMATE_MYSTERY', title: '', category: 'Logic', summary: '', status: 'DRAFT' });
      onNotify('Special experience created', 'success');
      await load();
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed to create experience', 'error'); }
  }

  async function setStatus(id: string, status: string) {
    try {
      await apiRequest(`/super-admin/special-experiences/${id}/status`, accessToken, { method: 'PATCH', body: JSON.stringify({ status }) });
      onNotify(`Experience status updated to ${status}`, 'success');
      await load();
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Update failed', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load()} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head">
        <div><h2 className="sap-panel-title">Special Experiences</h2><div className="sap-panel-sub">Manage Classmate Mystery, Future Me Simulator, Impossible Classroom &amp; What If? Global Arena</div></div>
        <button type="button" className="sap-btn sap-btn-primary" onClick={() => setOpen(true)}>+ Create Experience</button>
      </div>
      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No published experiences yet" description="Create scenarios across the 4 official interactive formats." /> : (
        <div className="sap-table-wrap">
          <table className="sap-table">
            <thead><tr><th>Title</th><th>Format</th><th>Category</th><th>Entries</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {items.map((x) => (
                <tr key={x.id}>
                  <td style={{ fontWeight: 700 }}>{x.title}</td><td>{x.experienceType.replace(/_/g, ' ')}</td><td>{x.category}</td>
                  <td>{x._count.participations}</td><td><Pill label={x.status} /></td>
                  <td>
                    <select className="sap-select" style={{ height: 30, fontSize: '0.72rem' }} value={x.status} onChange={(e) => void setStatus(x.id, e.target.value)}>
                      <option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="CLOSED">Closed</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && (
        <SaModal title="Create Special Experience" onClose={() => setOpen(false)}>
          <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="sap-grid-2">
              <div className="sap-field"><label>Format *</label><select className="sap-select" value={form.experienceType} onChange={(e) => setForm({ ...form, experienceType: e.target.value })}><option value="CLASSMATE_MYSTERY">Classmate Mystery Challenge</option><option value="FUTURE_ME_SIMULATOR">Future Me Simulator</option><option value="IMPOSSIBLE_CLASSROOM">The Impossible Classroom</option><option value="WHAT_IF_ARENA">What If? Global Arena</option></select></div>
              <div className="sap-field"><label>Category *</label><input className="sap-input" required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
            </div>
            <div className="sap-field"><label>Title *</label><input className="sap-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="sap-field"><label>Summary *</label><textarea className="sap-textarea" required value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button type="submit" className="sap-btn sap-btn-primary">Create</button></div>
          </form>
        </SaModal>
      )}
    </div>
  );
}

export function NotificationsMgmtView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [items, setItems] = useState<{ id: string; title: string; message: string; type: string; audienceRole: string | null; status: string; recipientCount: number; sentAt: string | null; createdAt: string }[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', message: '', type: 'SYSTEM_ANNOUNCEMENT', audienceRole: 'ALL', sendNow: true });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const res = await apiRequest<{ items: typeof items }>('/super-admin/notifications', accessToken);
      setItems(res.items);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load campaigns'); }
    finally { setLoading(false); }
  }, [accessToken]);

  useEffect(() => { void load(); }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/super-admin/notifications', accessToken, { method: 'POST', body: JSON.stringify(form) });
      setOpen(false); setForm({ title: '', message: '', type: 'SYSTEM_ANNOUNCEMENT', audienceRole: 'ALL', sendNow: true });
      onNotify(form.sendNow ? 'Notification campaign delivered' : 'Campaign saved', 'success');
      await load();
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Campaign failed', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load()} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head">
        <div><h2 className="sap-panel-title">Notification Management</h2><div className="sap-panel-sub">Platform-wide announcements and role-targeted broadcast campaigns</div></div>
        <button type="button" className="sap-btn sap-btn-primary" onClick={() => setOpen(true)}>+ New Broadcast</button>
      </div>
      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No campaigns sent yet" description="Broadcast important platform announcements to targeted roles." /> : (
        <div className="sap-table-wrap">
          <table className="sap-table">
            <thead><tr><th>Title</th><th>Audience</th><th>Recipients</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.id}><td style={{ fontWeight: 700 }}>{c.title}</td><td>{c.audienceRole ?? 'ALL'}</td><td>{c.recipientCount}</td><td><Pill label={c.status} /></td><td>{fmtDate(c.sentAt ?? c.createdAt)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && (
        <SaModal title="Create Notification Campaign" onClose={() => setOpen(false)}>
          <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="sap-field"><label>Title *</label><input className="sap-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="sap-field"><label>Target Audience</label><select className="sap-select" value={form.audienceRole} onChange={(e) => setForm({ ...form, audienceRole: e.target.value })}><option value="ALL">All Active Users</option><option value="USER">Students</option><option value="TEACHER">Teachers</option><option value="SCHOOL_ADMIN">School Admins</option></select></div>
            <div className="sap-field"><label>Message *</label><textarea className="sap-textarea" required value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem' }}><input type="checkbox" checked={form.sendNow} onChange={(e) => setForm({ ...form, sendNow: e.target.checked })} /> Send immediately via NotificationsService</label>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button type="submit" className="sap-btn sap-btn-primary">{form.sendNow ? 'Send Broadcast' : 'Save Draft'}</button></div>
          </form>
        </SaModal>
      )}
    </div>
  );
}
