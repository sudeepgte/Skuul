import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyPanel, ErrorPanel, LoadingPanel, Pager, Pill, SaModal, fmtDate } from '../components/SuperAdminUi';
import type { NotifyFn, PaginationMeta } from '../types';

export function ReportsModerationView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [items, setItems] = useState<{
    id: string; entityType: string; entityId: string; category: string; priority: string; reason: string; status: string; actionTaken: string | null; resolutionNote: string | null; createdAt: string;
    notes: { id: string; note: string; isInternal: boolean; createdAt: string }[];
  }[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [selected, setSelected] = useState<(typeof items)[number] | null>(null);
  const [noteText, setNoteText] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (page = 1) => {
    try {
      setLoading(true); setError(null);
      const res = await apiRequest<{ items: typeof items; pagination: PaginationMeta }>(`/super-admin/reports?page=${page}`, accessToken);
      setItems(res.items); setMeta(res.pagination);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load reports'); }
    finally { setLoading(false); }
  }, [accessToken]);

  useEffect(() => { void load(1); }, [load]);

  async function updateStatus(id: string, status: string) {
    try {
      await apiRequest(`/super-admin/reports/${id}`, accessToken, { method: 'PATCH', body: JSON.stringify({ status, resolutionNote: resolutionNote || undefined }) });
      onNotify(`Report marked ${status}`, 'success');
      setSelected(null); setResolutionNote('');
      await load(meta.page);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Update failed', 'error'); }
  }

  async function addNote(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    try {
      await apiRequest(`/super-admin/reports/${selected.id}/notes`, accessToken, { method: 'POST', body: JSON.stringify({ note: noteText, isInternal: true }) });
      setNoteText('');
      onNotify('Internal note added', 'success');
      await load(meta.page);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Note failed', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head"><div><h2 className="sap-panel-title">Reports &amp; Moderation</h2><div className="sap-panel-sub">Investigate reported content and record auditable moderation decisions</div></div></div>
      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No open reports" description="User-submitted content or behavior reports appear here." /> : (
        <>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>Entity</th><th>Category</th><th>Priority</th><th>Reason</th><th>Status</th><th>Reported</th><th>Action</th></tr></thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id}>
                    <td>{r.entityType}</td><td>{r.category}</td><td><Pill label={r.priority} /></td>
                    <td style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.reason}</td>
                    <td><Pill label={r.status} /></td><td>{fmtDate(r.createdAt)}</td>
                    <td><button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => setSelected(r)}>Review</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager meta={meta} onPage={(p) => void load(p)} />
        </>
      )}
      {selected && (
        <SaModal title={`Moderation Case (${selected.entityType})`} onClose={() => setSelected(null)}>
          <p style={{ fontSize: '0.88rem', marginTop: 0 }}>{selected.reason}</p>
          <div className="sap-field"><label>Resolution Note</label><textarea className="sap-textarea" value={resolutionNote} onChange={(e) => setResolutionNote(e.target.value)} /></div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => void updateStatus(selected.id, 'REVIEWED')}>Mark Reviewed</button>
            <button type="button" className="sap-btn sap-btn-teal sap-btn-sm" onClick={() => void updateStatus(selected.id, 'RESOLVED')}>Resolve</button>
            <button type="button" className="sap-btn sap-btn-danger sap-btn-sm" onClick={() => void updateStatus(selected.id, 'DISMISSED')}>Dismiss</button>
          </div>
          <hr style={{ borderColor: 'rgba(255,255,255,0.1)', margin: '16px 0' }} />
          <form onSubmit={(e) => void addNote(e)} style={{ display: 'flex', gap: 8 }}>
            <input className="sap-input" style={{ flex: 1 }} placeholder="Add internal moderator note…" required value={noteText} onChange={(e) => setNoteText(e.target.value)} />
            <button type="submit" className="sap-btn sap-btn-primary sap-btn-sm">Add Note</button>
          </form>
        </SaModal>
      )}
    </div>
  );
}

export function SafetySecurityView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [data, setData] = useState<{
    events: { id: string; email: string | null; eventType: string; severity: string; description: string; isResolved: boolean; createdAt: string }[];
    activeSessions: { id: string; ipAddress: string | null; createdAt: string; user: { email: string; role: string } }[];
    auditLogs: { id: string; actorEmail: string; actorRole: string; moduleKey: string; action: string; summary: string; createdAt: string }[];
  } | null>(null);
  const [tab, setTab] = useState<'events' | 'sessions' | 'audit'>('events');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest<NonNullable<typeof data>>('/super-admin/safety', accessToken);
      setData(res);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load security centre'); }
  }, [accessToken]);

  useEffect(() => { void load(); }, [load]);

  async function resolveEvent(id: string) {
    try {
      await apiRequest(`/super-admin/safety/events/${id}/resolve`, accessToken, { method: 'PATCH' });
      onNotify('Security event resolved', 'success'); await load();
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed', 'error'); }
  }

  async function revokeSession(id: string) {
    try {
      await apiRequest(`/super-admin/safety/sessions/${id}/revoke`, accessToken, { method: 'PATCH' });
      onNotify('Session revoked', 'success'); await load();
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load()} />;
  if (!data) return <LoadingPanel text="Loading safety & security centre…" />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head"><div><h2 className="sap-panel-title">Safety &amp; Security Centre</h2><div className="sap-panel-sub">Immutable audit trail, security denials, and active refresh session revocation</div></div></div>
      <div className="sap-tabs">
        <button type="button" className={`sap-tab ${tab === 'events' ? 'active' : ''}`} onClick={() => setTab('events')}>Security Events ({data.events.length})</button>
        <button type="button" className={`sap-tab ${tab === 'sessions' ? 'active' : ''}`} onClick={() => setTab('sessions')}>Active Sessions ({data.activeSessions.length})</button>
        <button type="button" className={`sap-tab ${tab === 'audit' ? 'active' : ''}`} onClick={() => setTab('audit')}>Audit Logs ({data.auditLogs.length})</button>
      </div>
      {tab === 'events' && (
        data.events.length === 0 ? <EmptyPanel title="No security events" description="Permission denials and security alerts appear here automatically." /> : (
          <div className="sap-table-wrap"><table className="sap-table"><thead><tr><th>Type</th><th>Severity</th><th>Actor</th><th>Description</th><th>Status</th><th>Action</th></tr></thead><tbody>{data.events.map((e) => <tr key={e.id}><td>{e.eventType}</td><td><Pill label={e.severity} /></td><td>{e.email ?? '—'}</td><td>{e.description}</td><td><Pill label={e.isResolved ? 'RESOLVED' : 'OPEN'} /></td><td>{!e.isResolved && <button type="button" className="sap-btn sap-btn-teal sap-btn-sm" onClick={() => void resolveEvent(e.id)}>Resolve</button>}</td></tr>)}</tbody></table></div>
        )
      )}
      {tab === 'sessions' && (
        <div className="sap-table-wrap"><table className="sap-table"><thead><tr><th>User</th><th>Role</th><th>IP</th><th>Started</th><th>Action</th></tr></thead><tbody>{data.activeSessions.map((s) => <tr key={s.id}><td>{s.user.email}</td><td><Pill label={s.user.role} /></td><td>{s.ipAddress ?? '—'}</td><td>{fmtDate(s.createdAt)}</td><td><button type="button" className="sap-btn sap-btn-danger sap-btn-sm" onClick={() => void revokeSession(s.id)}>Revoke</button></td></tr>)}</tbody></table></div>
      )}
      {tab === 'audit' && (
        <div className="sap-table-wrap"><table className="sap-table"><thead><tr><th>Actor</th><th>Role</th><th>Module</th><th>Summary</th><th>Date</th></tr></thead><tbody>{data.auditLogs.map((a) => <tr key={a.id}><td>{a.actorEmail}</td><td><Pill label={a.actorRole} /></td><td>{a.moduleKey}</td><td>{a.summary}</td><td>{fmtDate(a.createdAt)}</td></tr>)}</tbody></table></div>
      )}
    </div>
  );
}

export function SupportMgmtView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [items, setItems] = useState<{ id: string; ticketNumber: string; subject: string; category: string; priority: string; status: string; createdAt: string; messages: { id: string; message: string; isInternal: boolean; createdAt: string }[] }[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ subject: '', category: 'GENERAL', description: '', priority: 'MEDIUM' });
  const [active, setActive] = useState<(typeof items)[number] | null>(null);
  const [reply, setReply] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (page = 1) => {
    try {
      setLoading(true); setError(null);
      const res = await apiRequest<{ items: typeof items; pagination: PaginationMeta }>(`/super-admin/support?page=${page}`, accessToken);
      setItems(res.items); setMeta(res.pagination);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load tickets'); }
    finally { setLoading(false); }
  }, [accessToken]);

  useEffect(() => { void load(1); }, [load]);

  async function createTicket(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/super-admin/support', accessToken, { method: 'POST', body: JSON.stringify(form) });
      setOpen(false); setForm({ subject: '', category: 'GENERAL', description: '', priority: 'MEDIUM' });
      onNotify('Support ticket created', 'success'); await load(1);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed', 'error'); }
  }

  async function updateStatus(id: string, status: string) {
    try {
      await apiRequest(`/super-admin/support/${id}`, accessToken, { method: 'PATCH', body: JSON.stringify({ status }) });
      onNotify(`Ticket marked ${status}`, 'success'); await load(meta.page);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed', 'error'); }
  }

  async function sendReply(e: FormEvent) {
    e.preventDefault();
    if (!active) return;
    try {
      await apiRequest(`/super-admin/support/${active.id}/messages`, accessToken, { method: 'POST', body: JSON.stringify({ message: reply, isInternal }) });
      setReply(''); onNotify('Message recorded', 'success'); setActive(null); await load(meta.page);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head">
        <div><h2 className="sap-panel-title">Support Management</h2><div className="sap-panel-sub">Track tickets with separated internal notes and user-visible replies</div></div>
        <button type="button" className="sap-btn sap-btn-primary" onClick={() => setOpen(true)}>+ New Ticket</button>
      </div>
      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No support tickets yet" description="Create or review school and user support cases here." /> : (
        <>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>Ticket #</th><th>Subject</th><th>Category</th><th>Priority</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead>
              <tbody>
                {items.map((t) => (
                  <tr key={t.id}>
                    <td><code>{t.ticketNumber}</code></td><td style={{ fontWeight: 700 }}>{t.subject}</td><td>{t.category}</td>
                    <td><Pill label={t.priority} /></td><td><Pill label={t.status} /></td><td>{fmtDate(t.createdAt)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => setActive(t)}>Reply</button>
                        <select className="sap-select" style={{ height: 30, fontSize: '0.72rem' }} value={t.status} onChange={(e) => void updateStatus(t.id, e.target.value)}>
                          <option value="OPEN">Open</option><option value="IN_PROGRESS">In Progress</option><option value="RESOLVED">Resolved</option><option value="CLOSED">Closed</option>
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
      {open && (
        <SaModal title="Create Support Ticket" onClose={() => setOpen(false)}>
          <form onSubmit={(e) => void createTicket(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="sap-field"><label>Subject *</label><input className="sap-input" required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></div>
            <div className="sap-grid-2">
              <div className="sap-field"><label>Category</label><select className="sap-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option value="GENERAL">General</option><option value="SCHOOL">School Onboarding</option><option value="BILLING">Billing</option><option value="TECHNICAL">Technical</option></select></div>
              <div className="sap-field"><label>Priority</label><select className="sap-select" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></select></div>
            </div>
            <div className="sap-field"><label>Description *</label><textarea className="sap-textarea" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button type="submit" className="sap-btn sap-btn-primary">Create Ticket</button></div>
          </form>
        </SaModal>
      )}
      {active && (
        <SaModal title={`${active.ticketNumber} — ${active.subject}`} onClose={() => setActive(null)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
            {active.messages.map((m) => (
              <div key={m.id} style={{ padding: 10, borderRadius: 10, background: m.isInternal ? 'rgba(46,21,27,0.6)' : 'rgba(55,110,111,0.28)', fontSize: '0.82rem' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--sap-muted)', marginBottom: 2 }}>{m.isInternal ? 'Internal Note' : 'Reply'} · {fmtDate(m.createdAt)}</div>
                {m.message}
              </div>
            ))}
          </div>
          <form onSubmit={(e) => void sendReply(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <textarea className="sap-textarea" required placeholder="Write reply or internal note…" value={reply} onChange={(e) => setReply(e.target.value)} />
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.82rem' }}><input type="checkbox" checked={isInternal} onChange={(e) => setIsInternal(e.target.checked)} /> Internal note (hidden from user)</label>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button type="submit" className="sap-btn sap-btn-primary">Send</button></div>
          </form>
        </SaModal>
      )}
    </div>
  );
}
