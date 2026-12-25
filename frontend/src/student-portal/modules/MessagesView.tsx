import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, formatDate } from '../../school-admin/components/ui';

interface ConvItem {
  id: string;
  type: string;
  title: string | null;
  memberCount: number;
  lastMessage: { content: string; createdAt: string } | null;
}

interface MessageItem {
  id: string;
  senderId: string;
  content: string;
  createdAt: string;
}

export function MessagesView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [convs, setConvs] = useState<ConvItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [text, setText] = useState('');

  const loadConvs = useCallback(async () => {
    try {
      const res = await apiRequest<{ conversations: ConvItem[] }>('/student-portal/messages/conversations', accessToken);
      setConvs(res.conversations);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load conversations', 'error');
    }
  }, [accessToken, onNotify]);

  const loadMessages = useCallback(
    async (id: string) => {
      try {
        const res = await apiRequest<{ messages: MessageItem[] }>(`/student-portal/messages/conversations/${id}`, accessToken);
        setMessages(res.messages);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Failed to load messages', 'error');
      }
    },
    [accessToken, onNotify],
  );

  useEffect(() => {
    void loadConvs();
  }, [loadConvs]);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!activeId || !text.trim()) return;
    try {
      await apiRequest(`/student-portal/messages/conversations/${activeId}`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ content: text }),
      });
      setText('');
      await loadMessages(activeId);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send message', 'error');
    }
  }

  return (
    <div className="sa-panel">
      <div className="sa-panel-head">
        <div>
          <h3 className="sa-panel-title">Safe Messages</h3>
          <p className="sa-page-sub">Messaging is strictly scoped to approved peers and teachers within your school.</p>
        </div>
      </div>

      {convs.length === 0 ? (
        <EmptyState title="No conversations yet" description="School-scoped peer, club, and competition team chats appear here." />
      ) : (
        <div className="st-msg-layout">
          <div>
            {convs.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`st-conv-btn ${activeId === c.id ? 'active' : ''}`}
                onClick={() => {
                  setActiveId(c.id);
                  void loadMessages(c.id);
                }}
              >
                <strong>{c.title || c.type}</strong>
                <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                  {c.lastMessage ? c.lastMessage.content.slice(0, 40) : 'No messages yet'}
                </div>
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ flex: 1, minHeight: 240, maxHeight: 360, overflowY: 'auto', padding: 10, border: '1px solid var(--border)', borderRadius: 10 }}>
              {messages.map((m) => (
                <div key={m.id} className="st-post-card" style={{ padding: 8 }}>
                  <div style={{ fontSize: '0.86rem' }}>{m.content}</div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>{formatDate(m.createdAt)}</div>
                </div>
              ))}
            </div>
            {activeId && (
              <form onSubmit={(e) => void send(e)} style={{ display: 'flex', gap: 8 }}>
                <input className="sa-input" style={{ flex: 1 }} placeholder="Write a safe message..." value={text} onChange={(e) => setText(e.target.value)} />
                <button type="submit" className="btn btn-primary sa-btn-sm">Send</button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
