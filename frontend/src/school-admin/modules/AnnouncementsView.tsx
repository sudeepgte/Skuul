import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../components/ui';
import './announcements.css';

interface AnnouncementItem {
  id: string;
  title: string;
  description: string;
  category: string;
  targetAudience: string;
  targetClass: string | null;
  targetSection: string | null;
  priority: string;
  status: string;
  publishedAt: string | null;
  createdAt: string;
  _count: { reads: number };
}

export function AnnouncementsView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'General',
    targetAudience: 'ALL',
    targetClass: '',
    targetSection: '',
    priority: 'NORMAL',
    status: 'DRAFT',
  });

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ announcements: AnnouncementItem[] }>(
        '/school-admin/announcements',
        accessToken,
      );
      setItems(res.announcements);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load announcements', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/school-admin/announcements', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          targetClass: form.targetClass || undefined,
          targetSection: form.targetSection || undefined,
        }),
      });
      setShowCreate(false);
      setForm({
        title: '',
        description: '',
        category: 'General',
        targetAudience: 'ALL',
        targetClass: '',
        targetSection: '',
        priority: 'NORMAL',
        status: 'DRAFT',
      });
      onNotify('Announcement saved', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save announcement', 'error');
    }
  }

  return (
    <div className="sa-panel">
      <div className="sa-panel-head sa-ann-head">
        <h3 className="sa-panel-title">School Announcements ({items.length})</h3>
        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setShowCreate(true)}>
          + New Announcement
        </button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No announcements yet"
          description="Published announcements are delivered only to targeted recipients within your school."
        />
      ) : (
        <>
          <div className="sa-table-wrap sa-ann-desktop-table">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Audience</th>
                <th>Priority</th>
                <th>Reads</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{a.title}</strong>
                    <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                      {a.category} · {formatDate(a.publishedAt ?? a.createdAt)}
                    </div>
                  </td>
                  <td>
                    {a.targetAudience}
                    {a.targetClass ? ` (${a.targetClass}${a.targetSection ? `-${a.targetSection}` : ''})` : ''}
                  </td>
                  <td>
                    <StatusBadge status={a.priority} />
                  </td>
                  <td>{a._count.reads}</td>
                  <td>
                    <StatusBadge status={a.status} />
                  </td>
                  <td>
                    <div className="sa-actions">
                      {a.status === 'DRAFT' && (
                        <button
                          type="button"
                          className="btn btn-primary sa-btn-sm"
                          onClick={() =>
                            void apiRequest<{ recipientsCount: number }>(
                              `/school-admin/announcements/${a.id}/publish`,
                              accessToken,
                              { method: 'POST' },
                            ).then((r) => {
                              onNotify(`Published to ${r.recipientsCount} recipient(s)`, 'success');
                              return load();
                            })
                          }
                        >
                          Publish
                        </button>
                      )}
                      {a.status !== 'ARCHIVED' && (
                        <button
                          type="button"
                          className="btn btn-secondary sa-btn-sm"
                          onClick={() =>
                            void apiRequest(`/school-admin/announcements/${a.id}/archive`, accessToken, {
                              method: 'POST',
                            }).then(() => load())
                          }
                        >
                          Archive
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary sa-btn-sm"
                        onClick={() =>
                          void apiRequest(`/school-admin/announcements/${a.id}`, accessToken, {
                            method: 'DELETE',
                          }).then(() => load())
                        }
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>

          <div className="sa-ann-mobile-list">
            {items.map((a) => (
              <article key={`m-${a.id}`} className="sa-ann-card">
                <div className="sa-ann-card-top">
                  <div>
                    <strong style={{ fontSize: '0.98rem', color: '#F5F7F6' }}>{a.title}</strong>
                    <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginTop: 2 }}>
                      {a.category} · {formatDate(a.publishedAt ?? a.createdAt)}
                    </div>
                  </div>
                  <StatusBadge status={a.status} />
                </div>
                <div className="sa-ann-card-meta">
                  <span>
                    Audience: <strong>{a.targetAudience}{a.targetClass ? ` (${a.targetClass}${a.targetSection ? `-${a.targetSection}` : ''})` : ''}</strong>
                  </span>
                  <span>Reads: <strong>{a._count.reads}</strong></span>
                </div>
                <div className="sa-ann-card-badges">
                  <StatusBadge status={a.priority} />
                </div>
                <div className="sa-ann-card-actions">
                  {a.status === 'DRAFT' && (
                    <button
                      type="button"
                      className="btn btn-primary sa-btn-sm"
                      onClick={() =>
                        void apiRequest<{ recipientsCount: number }>(
                          `/school-admin/announcements/${a.id}/publish`,
                          accessToken,
                          { method: 'POST' },
                        ).then((r) => {
                          onNotify(`Published to ${r.recipientsCount} recipient(s)`, 'success');
                          return load();
                        })
                      }
                    >
                      Publish
                    </button>
                  )}
                  {a.status !== 'ARCHIVED' && (
                    <button
                      type="button"
                      className="btn btn-secondary sa-btn-sm"
                      onClick={() =>
                        void apiRequest(`/school-admin/announcements/${a.id}/archive`, accessToken, {
                          method: 'POST',
                        }).then(() => load())
                      }
                    >
                      Archive
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary sa-btn-sm"
                    onClick={() =>
                      void apiRequest(`/school-admin/announcements/${a.id}`, accessToken, {
                        method: 'DELETE',
                      }).then(() => load())
                    }
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {showCreate && (
        <Modal title="Create Announcement" onClose={() => setShowCreate(false)}>
          <form onSubmit={(e) => void create(e)} className="sa-form-grid">
            <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
              <label>Title</label>
              <input className="sa-input" required value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Category</label>
              <input className="sa-input" required value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Target Audience</label>
              <select className="sa-select" value={form.targetAudience} onChange={(e) => setForm((f) => ({ ...f, targetAudience: e.target.value }))}>
                <option value="ALL">All School Users</option>
                <option value="TEACHERS">Teachers</option>
                <option value="STUDENTS">Students</option>
                <option value="CLASS">Specific Class</option>
                <option value="SECTION">Specific Section</option>
              </select>
            </div>
            {(form.targetAudience === 'CLASS' || form.targetAudience === 'SECTION') && (
              <div className="sa-field">
                <label>Target Class</label>
                <input className="sa-input" value={form.targetClass} onChange={(e) => setForm((f) => ({ ...f, targetClass: e.target.value }))} />
              </div>
            )}
            {form.targetAudience === 'SECTION' && (
              <div className="sa-field">
                <label>Target Section</label>
                <input className="sa-input" value={form.targetSection} onChange={(e) => setForm((f) => ({ ...f, targetSection: e.target.value }))} />
              </div>
            )}
            <div className="sa-field">
              <label>Priority</label>
              <select className="sa-select" value={form.priority} onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}>
                <option value="LOW">Low</option>
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Status</label>
              <select className="sa-select" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
                <option value="DRAFT">Save as Draft</option>
                <option value="PUBLISHED">Publish Immediately</option>
              </select>
            </div>
            <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
              <label>Description</label>
              <textarea className="sa-textarea" required value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className="btn btn-primary sa-btn-sm">
                Save Announcement
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
