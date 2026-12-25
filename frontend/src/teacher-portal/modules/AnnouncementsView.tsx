import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';
import type { TeacherClassSummary } from '../types';

interface AnnouncementItem {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  targetAudience: string;
  targetClass: string | null;
  targetSection: string | null;
  status: string;
  publishedAt: string | null;
  createdAt: string;
  _count?: { reads: number };
}

export function AnnouncementsView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [classes, setClasses] = useState<TeacherClassSummary[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Assignment Reminder',
    priority: 'NORMAL',
    targetAudience: 'SECTION',
    targetClass: '',
    targetSection: '',
    status: 'PUBLISHED',
  });

  const load = useCallback(async () => {
    try {
      const [annRes, clsRes] = await Promise.all([
        apiRequest<{ announcements: AnnouncementItem[] }>('/teacher-portal/announcements', accessToken),
        apiRequest<{ classes: TeacherClassSummary[] }>('/teacher-portal/classes', accessToken),
      ]);
      setItems(annRes.announcements);
      setClasses(clsRes.classes);
      if (clsRes.classes.length > 0 && !form.targetClass) {
        const first = clsRes.classes[0];
        setForm((p) => ({
          ...p,
          targetClass: first.className,
          targetSection: first.section ?? '',
          targetAudience: first.section ? 'SECTION' : 'CLASS',
        }));
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load announcements', 'error');
    }
  }, [accessToken, form.targetClass, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/teacher-portal/announcements', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          targetSection: form.targetAudience === 'SECTION' ? form.targetSection || undefined : undefined,
        }),
      });
      setOpen(false);
      setForm((p) => ({ ...p, title: '', description: '' }));
      onNotify('Announcement saved', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save announcement', 'error');
    }
  }

  async function act(id: string, action: 'publish' | 'archive') {
    try {
      await apiRequest(`/teacher-portal/announcements/${id}/${action}`, accessToken, { method: 'POST' });
      onNotify(`Announcement ${action}ed`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : `Failed to ${action}`, 'error');
    }
  }

  return (
    <div className="sa-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h3 className="sa-panel-title">Classroom Announcements ({items.length})</h3>
        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setOpen(true)}>
          New Announcement
        </button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No classroom announcements yet"
          description="Publish reminders, test updates, and project instructions directly to your assigned classes."
        />
      ) : (
        <table className="sa-table">
          <thead>
            <tr><th>Title</th><th>Category</th><th>Target</th><th>Priority</th><th>Status</th><th>Reads</th><th>Date</th><th>Action</th></tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id}>
                <td><strong>{a.title}</strong></td>
                <td>{a.category}</td>
                <td>{a.targetClass}{a.targetSection ? `-${a.targetSection}` : ''}</td>
                <td>{a.priority}</td>
                <td><StatusBadge status={a.status} /></td>
                <td>{a._count?.reads ?? 0}</td>
                <td>{formatDate(a.publishedAt ?? a.createdAt)}</td>
                <td style={{ display: 'flex', gap: 6 }}>
                  {a.status === 'DRAFT' && (
                    <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void act(a.id, 'publish')}>Publish</button>
                  )}
                  {a.status !== 'ARCHIVED' && (
                    <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void act(a.id, 'archive')}>Archive</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {open && (
        <Modal title="Create Classroom Announcement" onClose={() => setOpen(false)}>
          <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sa-field"><label>Title</label><input className="sa-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="sa-field"><label>Description</label><textarea className="sa-textarea" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="sa-field">
                <label>Category</label>
                <input className="sa-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
              </div>
              <div className="sa-field">
                <label>Priority</label>
                <select className="sa-input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  <option value="LOW">LOW</option>
                  <option value="NORMAL">NORMAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="URGENT">URGENT</option>
                </select>
              </div>
            </div>
            <div className="sa-field">
              <label>Assigned Class & Section</label>
              <select
                className="sa-input"
                required
                value={`${form.targetClass}|${form.targetSection}`}
                onChange={(e) => {
                  const [cls, sec] = e.target.value.split('|');
                  setForm({ ...form, targetClass: cls, targetSection: sec, targetAudience: sec ? 'SECTION' : 'CLASS' });
                }}
              >
                <option value="|">Select assigned class...</option>
                {classes.map((c) => (
                  <option key={c.id} value={`${c.className}|${c.section ?? ''}`}>
                    {c.className}{c.section ? `-${c.section}` : ''} ({c.subject})
                  </option>
                ))}
              </select>
            </div>
            <div className="sa-field">
              <label>Status</label>
              <select className="sa-input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="PUBLISHED">Publish Now</option>
                <option value="DRAFT">Save Draft</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Save Announcement</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
