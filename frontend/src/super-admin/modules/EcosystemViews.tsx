import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyPanel, ErrorPanel, LoadingPanel, Pager, Pill, SaModal, fmtDate } from '../components/SuperAdminUi';
import { MediaTableThumb, SocialPostReviewModal, type PostMediaRef } from './SocialPostReviewModal';
import type { NotifyFn, PaginationMeta } from '../types';

export function ContentMgmtView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [items, setItems] = useState<{ id: string; title: string; contentType: string; category: string; visibility: string; status: string; createdAt: string }[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', contentType: 'ARTICLE', category: 'General', summary: '', body: '', visibility: 'PUBLIC', status: 'DRAFT' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (page = 1) => {
    try {
      setLoading(true); setError(null);
      const res = await apiRequest<{ items: typeof items; pagination: PaginationMeta }>(`/super-admin/content?page=${page}`, accessToken);
      setItems(res.items); setMeta(res.pagination);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load content'); }
    finally { setLoading(false); }
  }, [accessToken]);

  useEffect(() => { void load(1); }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/super-admin/content', accessToken, { method: 'POST', body: JSON.stringify(form) });
      setOpen(false);
      setForm({ title: '', contentType: 'ARTICLE', category: 'General', summary: '', body: '', visibility: 'PUBLIC', status: 'DRAFT' });
      onNotify('Content item saved', 'success');
      await load(1);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed to save content', 'error'); }
  }

  async function setStatus(id: string, status: string) {
    try {
      await apiRequest(`/super-admin/content/${id}/status`, accessToken, { method: 'PATCH', body: JSON.stringify({ status }) });
      onNotify(`Content marked ${status}`, 'success');
      await load(meta.page);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Update failed', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head">
        <div><h2 className="sap-panel-title">Content Management</h2><div className="sap-panel-sub">Platform-wide editorial resources separate from school-scoped teacher content</div></div>
        <button type="button" className="sap-btn sap-btn-primary" onClick={() => setOpen(true)}>+ Create Content</button>
      </div>
      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No platform content yet" description="Create guides, articles, or resources for the ecosystem." /> : (
        <>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>Title</th><th>Type</th><th>Category</th><th>Visibility</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 700 }}>{c.title}</td>
                    <td>{c.contentType}</td><td>{c.category}</td><td>{c.visibility}</td><td><Pill label={c.status} /></td><td>{fmtDate(c.createdAt)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {c.status !== 'PUBLISHED' && <button type="button" className="sap-btn sap-btn-teal sap-btn-sm" onClick={() => void setStatus(c.id, 'PUBLISHED')}>Publish</button>}
                        {c.status === 'PUBLISHED' && <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => void setStatus(c.id, 'UNPUBLISHED')}>Unpublish</button>}
                        <button type="button" className="sap-btn sap-btn-danger sap-btn-sm" onClick={() => void setStatus(c.id, 'ARCHIVED')}>Archive</button>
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
        <SaModal title="Create Platform Content" onClose={() => setOpen(false)}>
          <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="sap-grid-2">
              <div className="sap-field"><label>Title *</label><input className="sap-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
              <div className="sap-field"><label>Category *</label><input className="sap-input" required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
              <div className="sap-field"><label>Type</label><select className="sap-select" value={form.contentType} onChange={(e) => setForm({ ...form, contentType: e.target.value })}><option value="ARTICLE">Article</option><option value="VIDEO">Video</option><option value="STUDY_GUIDE">Study Guide</option><option value="ANNOUNCEMENT">Announcement</option></select></div>
              <div className="sap-field"><label>Initial Status</label><select className="sap-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="DRAFT">Draft</option><option value="PUBLISHED">Publish Now</option></select></div>
            </div>
            <div className="sap-field"><label>Summary</label><input className="sap-input" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></div>
            <div className="sap-field"><label>Body *</label><textarea className="sap-textarea" required value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button type="submit" className="sap-btn sap-btn-primary">Save Content</button></div>
          </form>
        </SaModal>
      )}
    </div>
  );
}

export function SocialFeedModView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [items, setItems] = useState<{
    id: string;
    content: string;
    postType: string;
    visibility: string;
    moderationStatus: string;
    createdAt: string;
    reportCount?: number;
    media?: PostMediaRef[];
    author: { fullName: string | null; email: string; role?: string; schoolName?: string | null } | null;
    _count: { comments: number; reactions: number };
  }[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [status, setStatus] = useState('');
  const [reviewPostId, setReviewPostId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (page = 1) => {
    try {
      setLoading(true); setError(null);
      const q = new URLSearchParams({ page: String(page) });
      if (status) q.set('status', status);
      const res = await apiRequest<{ items: typeof items; pagination: PaginationMeta }>(`/super-admin/social-feed?${q}`, accessToken);
      setItems(res.items); setMeta(res.pagination);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load feed'); }
    finally { setLoading(false); }
  }, [accessToken, status]);

  useEffect(() => { void load(1); }, [load]);

  async function moderate(id: string, next: string) {
    try {
      await apiRequest(`/super-admin/social-feed/${id}/moderate`, accessToken, { method: 'PATCH', body: JSON.stringify({ status: next }) });
      onNotify(`Post marked ${next}`, 'success');
      await load(meta.page);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Moderation failed', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head"><div><h2 className="sap-panel-title">Social Feed Management</h2><div className="sap-panel-sub">Moderation controls for public/school feed posts (private DMs remain strictly inaccessible)</div></div></div>
      <div className="sap-toolbar">
        <select className="sap-select" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="HIDDEN">Hidden</option>
          <option value="REMOVED">Removed</option>
        </select>
      </div>
      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No posts matched" description="Social posts published on the platform appear here." /> : (
        <>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>Author</th><th>Media</th><th>Excerpt</th><th>Engagement</th><th>Status</th><th>Posted</th><th>Moderation</th></tr></thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{p.author?.fullName ?? p.author?.email ?? 'Unknown'}</div>
                      {p.author?.schoolName && <div style={{ fontSize: '0.7rem', color: 'var(--sap-muted)' }}>{p.author.schoolName}</div>}
                    </td>
                    <td>
                      <MediaTableThumb
                        media={p.media ?? []}
                        accessToken={accessToken}
                        onClick={() => setReviewPostId(p.id)}
                      />
                    </td>
                    <td style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        style={{ border: 'none', background: 'transparent', color: 'inherit', textAlign: 'left', padding: 0, cursor: 'pointer', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}
                        onClick={() => setReviewPostId(p.id)}
                        title="Open full post review"
                      >
                        {p.content}
                      </button>
                    </td>
                    <td>
                      {p._count.reactions} likes · {p._count.comments} comments
                      {p.reportCount && p.reportCount > 0 ? (
                        <div style={{ fontSize: '0.7rem', color: '#F4A5B9', fontWeight: 700 }}>
                          {p.reportCount} report{p.reportCount === 1 ? '' : 's'}
                        </div>
                      ) : null}
                    </td>
                    <td><Pill label={p.moderationStatus} /></td>
                    <td>{fmtDate(p.createdAt)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => setReviewPostId(p.id)}>
                          View Details
                        </button>
                        <select className="sap-select" style={{ height: 30, fontSize: '0.72rem' }} value={p.moderationStatus} onChange={(e) => void moderate(p.id, e.target.value)}>
                          <option value="ACTIVE">{p.moderationStatus === 'ACTIVE' ? 'Active' : 'Restore Active'}</option>
                          <option value="UNDER_REVIEW">Under Review</option>
                          <option value="HIDDEN">Hide</option>
                          <option value="REMOVED">Remove</option>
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
      {reviewPostId && (
        <SocialPostReviewModal
          postId={reviewPostId}
          accessToken={accessToken}
          onClose={() => setReviewPostId(null)}
          onModerated={() => load(meta.page)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

export function ClubsCommunitiesView({ accessToken, onNotify, mode }: { accessToken: string; onNotify: NotifyFn; mode: 'clubs' | 'communities' }) {
  const [items, setItems] = useState<{ id: string; name: string; category: string; status: string; createdAt: string; school: { name: string }; coordinator: { user: { fullName: string | null; email: string } } | null; _count: { memberships: number; activities: number } }[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (page = 1) => {
    try {
      setLoading(true); setError(null);
      const res = await apiRequest<{ items: typeof items; pagination: PaginationMeta }>(`/super-admin/${mode}?page=${page}`, accessToken);
      setItems(res.items); setMeta(res.pagination);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load records'); }
    finally { setLoading(false); }
  }, [accessToken, mode]);

  useEffect(() => { void load(1); }, [load]);

  async function changeStatus(id: string, status: string) {
    try {
      await apiRequest(`/super-admin/clubs/${id}/status`, accessToken, { method: 'PATCH', body: JSON.stringify({ status }) });
      onNotify(`Club status updated to ${status}`, 'success');
      await load(meta.page);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Update failed', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head">
        <div>
          <h2 className="sap-panel-title">{mode === 'clubs' ? 'Club Management' : 'Community Management'}</h2>
          <div className="sap-panel-sub">Shared SchoolClub directory with membership and activity monitoring</div>
        </div>
      </div>
      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title={`No ${mode} found`} description="Campus clubs and communities created by School Admins appear here." /> : (
        <>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>Name</th><th>Category</th><th>School</th><th>Coordinator</th><th>Members / Activities</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 700 }}>{c.name}</td><td>{c.category}</td><td>{c.school.name}</td>
                    <td>{c.coordinator?.user.fullName ?? c.coordinator?.user.email ?? 'Unassigned'}</td>
                    <td>{c._count.memberships} / {c._count.activities}</td>
                    <td><Pill label={c.status} /></td>
                    <td>
                      <select className="sap-select" style={{ height: 30, fontSize: '0.72rem' }} value={c.status} onChange={(e) => void changeStatus(c.id, e.target.value)}>
                        <option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="CLOSED">Closed</option>
                      </select>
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

export function LearningHubOverviewView({ accessToken }: { accessToken: string }) {
  const [items, setItems] = useState<{ id: string; title: string; activityType: string; subject: string; targetClass: string; status: string; school: { name: string }; teacher: { user: { fullName: string | null; email: string } }; _count: { submissions: number; quizAttempts: number } }[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (page = 1) => {
    try {
      setLoading(true); setError(null);
      const q = new URLSearchParams({ page: String(page) });
      if (typeFilter) q.set('activityType', typeFilter);
      const res = await apiRequest<{ items: typeof items; pagination: PaginationMeta }>(`/super-admin/learning-hub?${q}`, accessToken);
      setItems(res.items); setMeta(res.pagination);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load learning hub'); }
    finally { setLoading(false); }
  }, [accessToken, typeFilter]);

  useEffect(() => { void load(1); }, [load]);
  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head"><div><h2 className="sap-panel-title">Learning Hub Management</h2><div className="sap-panel-sub">Read-only cross-school governance preserving teacher grading integrity</div></div></div>
      <div className="sap-toolbar">
        <select className="sap-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="">All Activity Types</option>
          <option value="MATERIAL">Material</option><option value="ASSIGNMENT">Assignment</option><option value="QUIZ">Quiz</option><option value="PROJECT">Project</option>
        </select>
      </div>
      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No learning activities" description="Published school materials, assignments, and quizzes appear here." /> : (
        <>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>Title</th><th>Type</th><th>Subject</th><th>Class</th><th>School</th><th>Teacher</th><th>Responses</th><th>Status</th></tr></thead>
              <tbody>
                {items.map((l) => (
                  <tr key={l.id}>
                    <td style={{ fontWeight: 700 }}>{l.title}</td><td>{l.activityType}</td><td>{l.subject}</td><td>{l.targetClass}</td>
                    <td>{l.school.name}</td><td>{l.teacher.user.fullName ?? l.teacher.user.email}</td>
                    <td>{l._count.submissions + l._count.quizAttempts}</td><td><Pill label={l.status} /></td>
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

export function CompetitionsMgmtView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [items, setItems] = useState<{ id: string; name: string; organiserName: string; category: string; competitionDate: string; registrationDeadline: string; status: string; isResultPublished: boolean; _count: { participations: number; results: number } }[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', organiserName: 'Skiilskuul Platform', category: 'STEM', description: '', registrationDeadline: '2027-02-01', competitionDate: '2027-02-20', status: 'PUBLISHED' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (page = 1) => {
    try {
      setLoading(true); setError(null);
      const res = await apiRequest<{ items: typeof items; pagination: PaginationMeta }>(`/super-admin/competitions?page=${page}`, accessToken);
      setItems(res.items); setMeta(res.pagination);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load competitions'); }
    finally { setLoading(false); }
  }, [accessToken]);

  useEffect(() => { void load(1); }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/super-admin/competitions', accessToken, { method: 'POST', body: JSON.stringify(form) });
      setOpen(false);
      onNotify('Competition created', 'success');
      await load(1);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed to create competition', 'error'); }
  }

  async function updateStatus(id: string, status: string) {
    try {
      await apiRequest(`/super-admin/competitions/${id}`, accessToken, { method: 'PATCH', body: JSON.stringify({ status }) });
      onNotify(`Competition updated to ${status}`, 'success');
      await load(meta.page);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Update failed', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head">
        <div><h2 className="sap-panel-title">Competition Management</h2><div className="sap-panel-sub">Create and oversee platform and inter-school competitions</div></div>
        <button type="button" className="sap-btn sap-btn-primary" onClick={() => setOpen(true)}>+ Create Competition</button>
      </div>
      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No competitions yet" description="Publish competitions for students and schools to join." /> : (
        <>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>Name</th><th>Organiser</th><th>Category</th><th>Deadline</th><th>Entries</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 700 }}>{c.name}</td><td>{c.organiserName}</td><td>{c.category}</td>
                    <td>{fmtDate(c.registrationDeadline)}</td><td>{c._count.participations}</td><td><Pill label={c.status} /></td>
                    <td>
                      <select className="sap-select" style={{ height: 30, fontSize: '0.72rem' }} value={c.status} onChange={(e) => void updateStatus(c.id, e.target.value)}>
                        <option value="PUBLISHED">Published</option><option value="CLOSED">Closed</option><option value="COMPLETED">Completed</option>
                      </select>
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
        <SaModal title="Create Platform Competition" onClose={() => setOpen(false)}>
          <form onSubmit={(e) => void submit(e)} className="sap-grid-2">
            <div className="sap-field"><label>Competition Name *</label><input className="sap-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="sap-field"><label>Organiser *</label><input className="sap-input" required value={form.organiserName} onChange={(e) => setForm({ ...form, organiserName: e.target.value })} /></div>
            <div className="sap-field"><label>Category *</label><input className="sap-input" required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
            <div className="sap-field"><label>Status</label><select className="sap-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="PUBLISHED">Published</option><option value="CLOSED">Closed</option></select></div>
            <div className="sap-field"><label>Registration Deadline *</label><input type="date" className="sap-input" required value={form.registrationDeadline} onChange={(e) => setForm({ ...form, registrationDeadline: e.target.value })} /></div>
            <div className="sap-field"><label>Competition Date *</label><input type="date" className="sap-input" required value={form.competitionDate} onChange={(e) => setForm({ ...form, competitionDate: e.target.value })} /></div>
            <div className="sap-field" style={{ gridColumn: '1 / -1' }}><label>Description</label><textarea className="sap-textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}><button type="submit" className="sap-btn sap-btn-primary">Create Competition</button></div>
          </form>
        </SaModal>
      )}
    </div>
  );
}

export function EventsMgmtView({ accessToken, onNotify }: { accessToken: string; onNotify: NotifyFn }) {
  const [items, setItems] = useState<{ id: string; name: string; category: string; visibility: string; startDate: string; status: string; school: { name: string }; _count: { registrations: number } }[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requireApproval, setRequireApproval] = useState(false);
  const [categories, setCategories] = useState<{ id: string; name: string; isDefault: boolean; isActive: boolean }[]>([]);
  const [newCategory, setNewCategory] = useState('');
  const [rejectTarget, setRejectTarget] = useState<{ id: string; name: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const load = useCallback(async (page = 1) => {
    try {
      setLoading(true); setError(null);
      const [res, polRes, catRes] = await Promise.all([
        apiRequest<{ items: typeof items; pagination: PaginationMeta }>(`/super-admin/events?page=${page}`, accessToken),
        apiRequest<{ requireApproval: boolean }>('/super-admin/events/policy', accessToken).catch(() => ({ requireApproval: false })),
        apiRequest<{ categories: typeof categories }>('/super-admin/events/categories', accessToken).catch(() => ({ categories: [] })),
      ]);
      setItems(res.items); setMeta(res.pagination);
      setRequireApproval(polRes.requireApproval);
      setCategories(catRes.categories);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load events'); }
    finally { setLoading(false); }
  }, [accessToken]);

  useEffect(() => { void load(1); }, [load]);

  async function setStatus(id: string, status: string, reason?: string) {
    try {
      await apiRequest(`/super-admin/events/${id}/status`, accessToken, { method: 'PATCH', body: JSON.stringify({ status, reason }) });
      onNotify(`Event status updated to ${status}`, 'success');
      setRejectTarget(null);
      setRejectReason('');
      await load(meta.page);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Update failed', 'error'); }
  }

  async function togglePolicy(next: boolean) {
    try {
      await apiRequest('/super-admin/events/policy', accessToken, { method: 'PATCH', body: JSON.stringify({ requireApproval: next }) });
      setRequireApproval(next);
      onNotify(`Event approval policy ${next ? 'enabled' : 'disabled'}`, 'success');
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Policy update failed', 'error'); }
  }

  async function addGlobalCategory() {
    if (!newCategory.trim()) return;
    try {
      await apiRequest('/super-admin/events/categories', accessToken, { method: 'POST', body: JSON.stringify({ name: newCategory.trim() }) });
      setNewCategory('');
      onNotify('Global category created', 'success');
      await load(meta.page);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Failed to create category', 'error'); }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void load(1)} />;

  return (
    <div className="sap-panel">
      <div className="sap-panel-head" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div><h2 className="sap-panel-title">Event Management</h2><div className="sap-panel-sub">School and inter-school events, approval policy, and global categories</div></div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', cursor: 'pointer' }}>
          <input type="checkbox" checked={requireApproval} onChange={(e) => void togglePolicy(e.target.checked)} />
          <span>Require Super Admin approval before publishing</span>
        </label>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        <input className="sap-input" style={{ maxWidth: 240 }} placeholder="Add global event category..." value={newCategory} onChange={(e) => setNewCategory(e.target.value)} />
        <button type="button" className="sap-btn sap-btn-secondary" onClick={() => void addGlobalCategory()}>Add Global Category</button>
        <span style={{ fontSize: '0.78rem', opacity: 0.7 }}>{categories.filter((c) => c.isActive).length} active global categories</span>
      </div>

      {loading ? <LoadingPanel /> : items.length === 0 ? <EmptyPanel title="No events found" description="Events published by schools appear here." /> : (
        <>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>Event</th><th>School</th><th>Category</th><th>Visibility</th><th>Date</th><th>Registrations</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {items.map((ev) => (
                  <tr key={ev.id}>
                    <td style={{ fontWeight: 700 }}>{ev.name}</td><td>{ev.school.name}</td><td>{ev.category}</td>
                    <td>{ev.visibility.replace(/_/g, ' ')}</td><td>{fmtDate(ev.startDate)}</td><td>{ev._count.registrations}</td>
                    <td><Pill label={ev.status} /></td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      {ev.status === 'PENDING_APPROVAL' && (
                        <>
                          <button type="button" className="sap-btn sap-btn-primary" style={{ padding: '4px 10px', fontSize: '0.72rem' }} onClick={() => void setStatus(ev.id, 'PUBLISHED')}>Approve</button>
                          <button type="button" className="sap-btn sap-btn-secondary" style={{ padding: '4px 10px', fontSize: '0.72rem' }} onClick={() => setRejectTarget({ id: ev.id, name: ev.name })}>Reject</button>
                        </>
                      )}
                      <select className="sap-select" style={{ height: 30, fontSize: '0.72rem' }} value={ev.status} onChange={(e) => void setStatus(ev.id, e.target.value)}>
                        <option value="DRAFT">Draft</option><option value="PENDING_APPROVAL">Pending Approval</option><option value="PUBLISHED">Published</option><option value="REJECTED">Rejected</option><option value="ONGOING">Ongoing</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager meta={meta} onPage={(p) => void load(p)} />
        </>
      )}

      {rejectTarget && (
        <div style={{ marginTop: 14, padding: 14, borderRadius: 10, border: '1px solid rgba(248,113,113,0.4)', background: 'rgba(248,113,113,0.08)' }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>Reject Event: {rejectTarget.name}</div>
          <input className="sap-input" placeholder="Reason / remarks for School Admin..." value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} style={{ width: '100%', marginBottom: 8 }} />
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="sap-btn sap-btn-primary" onClick={() => void setStatus(rejectTarget.id, 'REJECTED', rejectReason)}>Confirm Reject</button>
            <button type="button" className="sap-btn sap-btn-secondary" onClick={() => { setRejectTarget(null); setRejectReason(''); }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
