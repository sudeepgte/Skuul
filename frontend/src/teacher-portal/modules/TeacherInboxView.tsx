import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import type { TeacherSection } from '../types';
import './teacher-inbox.css';

export type InboxFolderKey =
  | 'all'
  | 'unread'
  | 'registration'
  | 'announcements'
  | 'important'
  | 'archived';

interface InboxMessageRecord {
  id: string;
  senderName: string;
  senderEmail: string | null;
  category: string;
  subject: string;
  body: string;
  actionLabel: string | null;
  actionTarget: string | null;
  isRead: boolean;
  isImportant: boolean;
  isArchived: boolean;
  createdAt: string;
}

interface InboxListResponse {
  items: InboxMessageRecord[];
  counts: Record<InboxFolderKey, number>;
}

const FOLDERS: { key: InboxFolderKey; label: string }[] = [
  { key: 'all', label: 'All Messages' },
  { key: 'unread', label: 'Unread' },
  { key: 'registration', label: 'Registration Updates' },
  { key: 'announcements', label: 'School Announcements' },
  { key: 'important', label: 'Important' },
  { key: 'archived', label: 'Archived' },
];

function fmtTimestamp(value: string): string {
  try {
    return new Date(value).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return value;
  }
}

export function TeacherInboxView({
  accessToken,
  onNavigate,
  onNotify,
  onUnreadChange,
}: {
  accessToken: string;
  onNavigate: (section: TeacherSection) => void;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  onUnreadChange?: (count: number) => void;
}) {
  const [folder, setFolder] = useState<InboxFolderKey>('all');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<InboxMessageRecord[]>([]);
  const [counts, setCounts] = useState<Record<InboxFolderKey, number>>({
    all: 0,
    unread: 0,
    registration: 0,
    announcements: 0,
    important: 0,
    archived: 0,
  });
  const [selected, setSelected] = useState<InboxMessageRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const q = new URLSearchParams({ folder, limit: '50' });
      if (search.trim()) q.set('search', search.trim());
      const res = await apiRequest<InboxListResponse>(`/teacher-portal/inbox?${q}`, accessToken);
      setItems(res.items);
      setCounts(res.counts);
      onUnreadChange?.(res.counts.unread);
      setSelected((prev) => {
        if (!prev) return null;
        return res.items.find((m) => m.id === prev.id) ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inbox');
    } finally {
      setLoading(false);
    }
  }, [accessToken, folder, onUnreadChange, search]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openMessage(msg: InboxMessageRecord) {
    setSelected(msg);
    if (!msg.isRead) {
      try {
        const updated = await apiRequest<InboxMessageRecord>(
          `/teacher-portal/inbox/${msg.id}`,
          accessToken,
          { method: 'PATCH', body: JSON.stringify({ isRead: true }) },
        );
        setItems((prev) => prev.map((m) => (m.id === msg.id ? updated : m)));
        setSelected(updated);
        setCounts((prev) => {
          const next = { ...prev, unread: Math.max(0, prev.unread - 1) };
          onUnreadChange?.(next.unread);
          return next;
        });
      } catch {
        // leave readable even if read-update fails transiently
      }
    }
  }

  async function patchMessage(
    msg: InboxMessageRecord,
    patch: { isRead?: boolean; isImportant?: boolean; isArchived?: boolean },
    successText?: string,
  ) {
    try {
      await apiRequest(`/teacher-portal/inbox/${msg.id}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (successText) onNotify(successText, 'success');
      if (patch.isArchived !== undefined) setSelected(null);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  }

  async function deleteMessage(msg: InboxMessageRecord) {
    try {
      await apiRequest(`/teacher-portal/inbox/${msg.id}`, accessToken, { method: 'DELETE' });
      setSelected(null);
      onNotify('Message deleted', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  }

  async function markAllRead() {
    try {
      await apiRequest('/teacher-portal/inbox/mark-all-read', accessToken, { method: 'POST' });
      onNotify('All messages marked as read', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to mark all read', 'error');
    }
  }

  const activeFolderLabel = FOLDERS.find((f) => f.key === folder)?.label ?? 'Inbox';

  return (
    <div className={`ti-shell ${selected ? 'has-selection' : ''}`}>
      {/* Left: Folder Navigation */}
      <aside className="ti-pane ti-folders" aria-label="Inbox folders">
        <div className="ti-folders-head">Inbox Folders</div>
        {FOLDERS.map((f) => (
          <button
            key={f.key}
            type="button"
            className={`ti-folder-btn ${folder === f.key ? 'active' : ''}`}
            onClick={() => {
              setFolder(f.key);
              setSelected(null);
            }}
          >
            <span>{f.label}</span>
            <span className="ti-count">{counts[f.key]}</span>
          </button>
        ))}
      </aside>

      {/* Center: Message List */}
      <section className="ti-pane ti-list-pane" aria-label="Message list">
        <div className="ti-list-head">
          <div className="ti-list-title-row">
            <h2 className="ti-list-title">{activeFolderLabel}</h2>
            {counts.unread > 0 && folder !== 'archived' && (
              <button type="button" className="ti-action-btn" onClick={() => void markAllRead()}>
                Mark all read
              </button>
            )}
          </div>
          <input
            type="search"
            className="ti-search"
            placeholder="Search sender, subject, or message…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="ti-list-scroll">
          {loading ? (
            <div className="ti-empty">Loading messages…</div>
          ) : error ? (
            <div className="ti-empty">
              <strong>Could not load messages</strong>
              {error}
            </div>
          ) : items.length === 0 ? (
            <div className="ti-empty">
              <strong>No messages here</strong>
              Registration updates, class assignments, and school notices appear here.
            </div>
          ) : (
            items.map((msg) => (
              <button
                key={msg.id}
                type="button"
                className={`ti-msg-row ${msg.isRead ? '' : 'unread'} ${selected?.id === msg.id ? 'selected' : ''}`}
                onClick={() => void openMessage(msg)}
              >
                <div className="ti-msg-top">
                  <span className="ti-msg-sender">
                    {!msg.isRead && <span className="ti-unread-dot" aria-label="Unread" />}
                    {msg.senderName}
                  </span>
                  <span className="ti-msg-date">{fmtTimestamp(msg.createdAt)}</span>
                </div>
                <div className="ti-msg-subject">{msg.subject}</div>
                <div className="ti-msg-preview">{msg.body}</div>
                <div className="ti-msg-badges">
                  <span className={`ti-cat-badge ${msg.category === 'REGISTRATION' ? 'registration' : ''}`}>
                    {msg.category}
                  </span>
                  {msg.isImportant && <span className="ti-star" title="Important">★</span>}
                </div>
              </button>
            ))
          )}
        </div>
      </section>

      {/* Right: Message Detail Reading Pane */}
      <section className="ti-pane ti-detail-pane" aria-label="Message content">
        {!selected ? (
          <div className="ti-empty">
            <strong>Select a message to read</strong>
            Choose any item from the list to view full details and available actions.
          </div>
        ) : (
          <>
            <div className="ti-detail-head">
              <button
                type="button"
                className="ti-action-btn ti-back-mobile"
                onClick={() => setSelected(null)}
              >
                ← Back to list
              </button>
              <h3 className="ti-detail-subject">{selected.subject}</h3>
              <div className="ti-detail-meta">
                <span>
                  From <strong>{selected.senderName}</strong>
                  {selected.senderEmail ? ` (${selected.senderEmail})` : ''}
                </span>
                <span>{fmtTimestamp(selected.createdAt)}</span>
              </div>
              <div className="ti-detail-actions">
                <button
                  type="button"
                  className="ti-action-btn"
                  onClick={() => void patchMessage(selected, { isRead: !selected.isRead })}
                >
                  {selected.isRead ? 'Mark unread' : 'Mark read'}
                </button>
                <button
                  type="button"
                  className="ti-action-btn"
                  onClick={() =>
                    void patchMessage(
                      selected,
                      { isImportant: !selected.isImportant },
                      selected.isImportant ? 'Removed from Important' : 'Marked as Important',
                    )
                  }
                >
                  {selected.isImportant ? '★ Important' : '☆ Mark important'}
                </button>
                <button
                  type="button"
                  className="ti-action-btn"
                  onClick={() =>
                    void patchMessage(
                      selected,
                      { isArchived: !selected.isArchived },
                      selected.isArchived ? 'Restored to Inbox' : 'Message archived',
                    )
                  }
                >
                  {selected.isArchived ? 'Unarchive' : 'Archive'}
                </button>
                <button
                  type="button"
                  className="ti-action-btn danger"
                  onClick={() => void deleteMessage(selected)}
                >
                  Delete
                </button>
                {selected.actionTarget && selected.actionLabel && (
                  <button
                    type="button"
                    className="ti-action-btn primary"
                    onClick={() => onNavigate(selected.actionTarget as TeacherSection)}
                  >
                    {selected.actionLabel}
                  </button>
                )}
              </div>
            </div>
            <div className="ti-detail-body">{selected.body}</div>
          </>
        )}
      </section>
    </div>
  );
}
