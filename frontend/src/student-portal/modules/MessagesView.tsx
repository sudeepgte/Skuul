import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../../school-admin/api';
import './messages.css';

interface Participant {
  userId: string;
  fullName: string;
  role: 'STUDENT' | 'TEACHER';
  isMe: boolean;
}

interface ConvItem {
  id: string;
  type: string;
  title: string | null;
  displayTitle: string;
  schoolName: string;
  memberCount: number;
  participants: Participant[];
  unreadCount: number;
  lastMessage: { id: string; senderId: string; content: string; createdAt: string } | null;
}

interface SharedContentPayload {
  available: boolean;
  entityType: 'POST' | 'REEL' | 'STORY';
  entityId: string;
  note?: string;
  reason?: string;
  authorId?: string;
  authorName?: string;
  authorUsername?: string | null;
  authorAvatarFileId?: string | null;
  authorSchool?: string | null;
  captionPreview?: string;
  thumbnailFileId?: string | null;
  isVideo?: boolean;
  isAudio?: boolean;
  mediaCount?: number;
  postType?: string;
  storyType?: string;
  backgroundStyle?: string | null;
  textColor?: string | null;
  createdAt?: string;
}

interface MessageItem {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'STUDENT' | 'TEACHER';
  isMine: boolean;
  content: string;
  attachmentFileId: string | null;
  sharedContent?: SharedContentPayload | null;
  createdAt: string;
}

interface RecipientItem {
  userId: string;
  fullName: string;
  role: 'STUDENT' | 'TEACHER';
  subtitle: string;
  schoolName: string;
}

type ConvFilter = 'ALL' | 'UNREAD' | 'GROUPS' | 'TEACHERS' | 'PEERS';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase() || 'CH';
}

function fmtShortTime(iso: string): string {
  try {
    const d = new Date(iso);
    const sameDay = d.toDateString() === new Date().toDateString();
    return sameDay
      ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

function MessageAttachment({ fileId, accessToken }: { fileId: string; accessToken: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [isImage, setIsImage] = useState(false);

  useEffect(() => {
    let active = true;
    let obj: string | null = null;
    fetch(`/api/v1/files/${fileId}/view`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        obj = URL.createObjectURL(blob);
        setIsImage(blob.type.startsWith('image/'));
        setUrl(obj);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (obj) URL.revokeObjectURL(obj);
    };
  }, [accessToken, fileId]);

  if (isImage && url) {
    return <img src={url} alt="Message attachment" className="msg-attach-img" />;
  }
  return (
    <button
      type="button"
      className="msg-meta-btn"
      style={{ marginTop: 6, color: '#DDF7F6', textDecoration: 'underline' }}
      onClick={() => void apiDownload(`/files/${fileId}/download`, accessToken, 'attachment')}
    >
      Download attachment
    </button>
  );
}

function SharedThumb({ fileId, accessToken, isVideo }: { fileId: string; accessToken: string; isVideo?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let obj: string | null = null;
    setUrl(null);
    setFailed(false);
    fetch(`/api/v1/files/${fileId}/view`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active) return;
        if (!blob) {
          setFailed(true);
          return;
        }
        obj = URL.createObjectURL(blob);
        setUrl(obj);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (obj) URL.revokeObjectURL(obj);
    };
  }, [accessToken, fileId]);

  if (failed || !url) return null;
  return isVideo ? (
    <video src={url} className="msg-shared-media" muted playsInline />
  ) : (
    <img src={url} alt="Shared content preview" className="msg-shared-media" />
  );
}

function SharedContentCard({
  shared,
  accessToken,
  onOpenFeed,
}: {
  shared: SharedContentPayload;
  accessToken: string;
  onOpenFeed?: () => void;
}) {
  if (!shared.available) {
    return (
      <div className="msg-shared-card unavailable">
        <div className="msg-shared-badge">{shared.entityType}</div>
        <div className="msg-shared-unavail">
          {shared.reason || 'This content is no longer available.'}
        </div>
      </div>
    );
  }
  const ctaLabel =
    shared.entityType === 'REEL'
      ? 'Watch Reel'
      : shared.entityType === 'STORY'
        ? 'View Story'
        : 'View Post';

  return (
    <div className="msg-shared-card">
      <div className="msg-shared-head">
        <div className="msg-shared-author">
          <div className="msg-shared-avatar">
            {(shared.authorName ?? 'S').slice(0, 1).toUpperCase()}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="msg-shared-name">{shared.authorName ?? 'Student'}</div>
            <div className="msg-shared-sub">
              {shared.authorSchool || (shared.authorUsername ? `@${shared.authorUsername}` : shared.entityType)}
            </div>
          </div>
        </div>
        <span className="msg-shared-badge">{shared.entityType}</span>
      </div>
      {shared.thumbnailFileId ? (
        <div className="msg-shared-media-wrap">
          <SharedThumb
            fileId={shared.thumbnailFileId}
            accessToken={accessToken}
            isVideo={shared.isVideo}
          />
          {shared.isVideo && <span className="msg-shared-play">▶</span>}
        </div>
      ) : shared.entityType === 'STORY' ? (
        <div
          className="msg-shared-text-preview"
          style={{
            background: shared.backgroundStyle || 'linear-gradient(135deg, #0D353C, #DA7B93)',
            color: shared.textColor || '#FFFFFF',
          }}
        >
          {shared.captionPreview || 'Story'}
        </div>
      ) : null}
      {shared.captionPreview && shared.entityType !== 'STORY' && (
        <div className="msg-shared-caption">{shared.captionPreview}</div>
      )}
      {onOpenFeed && (
        <button type="button" className="msg-shared-cta" onClick={onOpenFeed}>
          {ctaLabel} →
        </button>
      )}
    </div>
  );
}

export function MessagesView({
  accessToken,
  onNotify,
  onOpenFeed,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  onOpenFeed?: () => void;
}) {
  const [convs, setConvs] = useState<ConvItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ConvFilter>('ALL');
  const [showInfo, setShowInfo] = useState(true);
  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState<{ id: string; name: string } | null>(null);
  const [sending, setSending] = useState(false);

  // New conversation modal
  const [newOpen, setNewOpen] = useState(false);
  const [recSearch, setRecSearch] = useState('');
  const [recipients, setRecipients] = useState<RecipientItem[]>([]);
  const [groupTitle, setGroupTitle] = useState('');
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [isGroupMode, setIsGroupMode] = useState(false);

  const streamRef = useRef<HTMLDivElement | null>(null);

  const loadConvs = useCallback(async () => {
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await apiRequest<{ conversations: ConvItem[] }>(
        `/student-portal/messages/conversations${qs}`,
        accessToken,
      );
      setConvs(res.conversations);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load conversations', 'error');
    }
  }, [accessToken, onNotify, search]);

  const loadMessages = useCallback(
    async (id: string) => {
      try {
        const res = await apiRequest<{ messages: MessageItem[] }>(
          `/student-portal/messages/conversations/${id}`,
          accessToken,
        );
        setMessages(res.messages);
        setConvs((prev) => prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)));
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Failed to load messages', 'error');
      }
    },
    [accessToken, onNotify],
  );

  const loadRecipients = useCallback(async () => {
    try {
      const qs = recSearch.trim() ? `?search=${encodeURIComponent(recSearch.trim())}` : '';
      const res = await apiRequest<{ recipients: RecipientItem[] }>(
        `/student-portal/messages/recipients${qs}`,
        accessToken,
      );
      setRecipients(res.recipients);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load recipients', 'error');
    }
  }, [accessToken, onNotify, recSearch]);

  useEffect(() => {
    void loadConvs();
  }, [loadConvs]);

  useEffect(() => {
    if (newOpen) void loadRecipients();
  }, [newOpen, loadRecipients]);

  // Live refresh polling (every 5s) for active conversation & unread badges
  useEffect(() => {
    const id = window.setInterval(() => {
      void loadConvs();
      if (activeId) void loadMessages(activeId);
    }, 5000);
    return () => window.clearInterval(id);
  }, [activeId, loadConvs, loadMessages]);

  useEffect(() => {
    if (streamRef.current) {
      streamRef.current.scrollTop = streamRef.current.scrollHeight;
    }
  }, [messages.length, activeId]);

  const filteredConvs = useMemo(() => {
    return convs.filter((c) => {
      if (filter === 'UNREAD') return c.unreadCount > 0;
      if (filter === 'GROUPS') return c.type !== 'DIRECT';
      if (filter === 'TEACHERS') return c.participants.some((p) => !p.isMe && p.role === 'TEACHER');
      if (filter === 'PEERS') return c.type === 'DIRECT' && c.participants.every((p) => p.isMe || p.role === 'STUDENT');
      return true;
    });
  }, [convs, filter]);

  const activeConv = convs.find((c) => c.id === activeId) ?? null;

  async function startDirectChat(userId: string) {
    try {
      const created = await apiRequest<{ id: string }>(
        '/student-portal/messages/conversations',
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({ type: 'DIRECT', memberUserIds: [userId] }),
        },
      );
      setNewOpen(false);
      await loadConvs();
      setActiveId(created.id);
      await loadMessages(created.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cannot start conversation', 'error');
    }
  }

  async function createGroupChat(e: FormEvent) {
    e.preventDefault();
    if (!groupTitle.trim() || selectedGroupIds.length === 0) return;
    try {
      const created = await apiRequest<{ id: string }>(
        '/student-portal/messages/conversations',
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            type: 'CLUB_GROUP',
            title: groupTitle.trim(),
            memberUserIds: selectedGroupIds,
          }),
        },
      );
      setNewOpen(false);
      setGroupTitle('');
      setSelectedGroupIds([]);
      setIsGroupMode(false);
      onNotify('Group conversation created!', 'success');
      await loadConvs();
      setActiveId(created.id);
      await loadMessages(created.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create group', 'error');
    }
  }

  async function uploadAttachment(file: File | undefined) {
    if (!file) return;
    try {
      const category = file.type.startsWith('image/')
        ? 'SOCIAL_IMAGE'
        : file.type.startsWith('video/')
          ? 'SOCIAL_VIDEO'
          : 'ASSIGNMENT_ATTACHMENT';
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', category);
      const saved = await apiRequest<{ id: string }>('/files/upload', accessToken, {
        method: 'POST',
        body: fd,
      });
      setAttachment({ id: saved.id, name: file.name });
      onNotify(`Attached ${file.name}`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Attachment upload failed', 'error');
    }
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!activeId || (!text.trim() && !attachment) || sending) return;
    try {
      setSending(true);
      await apiRequest(`/student-portal/messages/conversations/${activeId}`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          content: text.trim() || (attachment ? `Sent attachment: ${attachment.name}` : ''),
          attachmentFileId: attachment?.id ?? undefined,
        }),
      });
      setText('');
      setAttachment(null);
      await Promise.all([loadMessages(activeId), loadConvs()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send message', 'error');
    } finally {
      setSending(false);
    }
  }

  async function deleteMessage(id: string) {
    try {
      await apiRequest(`/student-portal/messages/${id}`, accessToken, { method: 'DELETE' });
      if (activeId) await Promise.all([loadMessages(activeId), loadConvs()]);
      onNotify('Message deleted', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  }

  async function blockUser(userId: string) {
    try {
      await apiRequest(`/student-portal/messages/block/${userId}`, accessToken, { method: 'POST' });
      onNotify('User blocked safely', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Block failed', 'error');
    }
  }

  return (
    <>
      <div className={`msg-shell ${activeId ? 'has-active' : ''} ${showInfo && activeConv ? '' : 'no-info'}`}>
        {/* LEFT PANEL — Conversations */}
        <aside className="msg-pane msg-left-pane" aria-label="Conversations">
          <div className="msg-left-head">
            <div className="msg-title-row">
              <h3 className="msg-title">Messages</h3>
              <button
                type="button"
                className="btn btn-primary sa-btn-sm"
                onClick={() => {
                  setIsGroupMode(false);
                  setNewOpen(true);
                }}
              >
                + New
              </button>
            </div>
            <input
              type="search"
              className="msg-search"
              placeholder="Search conversations…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="msg-filters">
              {(
                [
                  ['ALL', 'All'],
                  ['UNREAD', 'Unread'],
                  ['GROUPS', 'Groups'],
                  ['TEACHERS', 'Teachers'],
                  ['PEERS', 'Peers'],
                ] as [ConvFilter, string][]
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={`msg-fbtn ${filter === k ? 'active' : ''}`}
                  onClick={() => setFilter(k)}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="msg-conv-list">
            {filteredConvs.length === 0 ? (
              <div className="msg-empty">
                <strong>No conversations yet</strong>
                Click <strong>+ New</strong> to message an approved peer or teacher in your school.
              </div>
            ) : (
              filteredConvs.map((c) => {
                const isGroup = c.type !== 'DIRECT';
                const hasTeacher = c.participants.some((p) => !p.isMe && p.role === 'TEACHER');
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`msg-conv-item ${activeId === c.id ? 'active' : ''}`}
                    onClick={() => {
                      setActiveId(c.id);
                      void loadMessages(c.id);
                    }}
                  >
                    <div className={`msg-avatar ${isGroup ? 'group' : hasTeacher ? 'teacher' : ''}`}>
                      {initialsOf(c.displayTitle)}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}>
                        <strong style={{ fontSize: '0.84rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {c.displayTitle}
                        </strong>
                        {c.lastMessage && (
                          <span style={{ fontSize: '0.67rem', color: '#8FA9AD', flexShrink: 0 }}>
                            {fmtShortTime(c.lastMessage.createdAt)}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.73rem', color: '#9CB6BA', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 2 }}>
                        {c.lastMessage ? c.lastMessage.content : 'Start the conversation…'}
                      </div>
                    </div>
                    {c.unreadCount > 0 && <span className="msg-unread-badge">{c.unreadCount}</span>}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* MIDDLE PANEL — Active Conversation */}
        <section className="msg-pane msg-center-pane" aria-label="Active chat">
          {!activeConv ? (
            <div className="msg-empty">
              <strong>Select or start a safe conversation</strong>
              Messaging is strictly scoped to approved peers and teachers within your school.
              <div style={{ marginTop: 14 }}>
                <button
                  type="button"
                  className="btn btn-primary sa-btn-sm"
                  onClick={() => setNewOpen(true)}
                >
                  + New Conversation
                </button>
              </div>
            </div>
          ) : (
            <>
              <header className="msg-chat-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <button
                    type="button"
                    className="btn btn-secondary sa-btn-sm msg-back-mobile"
                    onClick={() => setActiveId(null)}
                  >
                    ←
                  </button>
                  <div className="msg-avatar" style={{ width: 34, height: 34, fontSize: '0.74rem' }}>
                    {initialsOf(activeConv.displayTitle)}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#fff' }}>
                      {activeConv.displayTitle}
                    </div>
                    <div style={{ fontSize: '0.71rem', color: '#A9C2C6' }}>
                      {activeConv.schoolName} · {activeConv.memberCount} member{activeConv.memberCount === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary sa-btn-sm"
                  onClick={() => setShowInfo((s) => !s)}
                >
                  {showInfo ? 'Hide Info' : 'Info'}
                </button>
              </header>

              <div className="msg-stream" ref={streamRef}>
                {messages.length === 0 ? (
                  <div className="msg-empty">No messages yet. Say hello!</div>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className={`msg-bubble-row ${m.isMine ? 'mine' : ''}`}>
                      {!m.isMine && activeConv.type !== 'DIRECT' && (
                        <span style={{ fontSize: '0.69rem', color: '#9CB6BA', marginBottom: 2 }}>
                          {m.senderName} ({m.senderRole})
                        </span>
                      )}
                      {m.sharedContent ? (
                        <div className="msg-shared-wrapper">
                          <SharedContentCard
                            shared={m.sharedContent}
                            accessToken={accessToken}
                            onOpenFeed={onOpenFeed}
                          />
                          {m.content && <div className="msg-bubble" style={{ marginTop: 6 }}>{m.content}</div>}
                        </div>
                      ) : (
                        <div className="msg-bubble">
                          {m.content}
                          {m.attachmentFileId && (
                            <MessageAttachment fileId={m.attachmentFileId} accessToken={accessToken} />
                          )}
                        </div>
                      )}
                      <div className="msg-meta">
                        <span>{fmtShortTime(m.createdAt)}</span>
                        <button
                          type="button"
                          className="msg-meta-btn"
                          onClick={() => {
                            void navigator.clipboard?.writeText(m.content);
                            onNotify('Message copied', 'success');
                          }}
                        >
                          Copy
                        </button>
                        {m.isMine && (
                          <button
                            type="button"
                            className="msg-meta-btn"
                            onClick={() => void deleteMessage(m.id)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form className="msg-composer" onSubmit={(e) => void send(e)}>
                {attachment && (
                  <span className="msg-attach-chip">
                    {attachment.name}
                    <button
                      type="button"
                      style={{ border: 'none', background: 'transparent', color: '#fff', cursor: 'pointer', padding: 0 }}
                      onClick={() => setAttachment(null)}
                    >
                      ×
                    </button>
                  </span>
                )}
                <div className="msg-composer-row">
                  <label className="btn btn-secondary sa-btn-sm" style={{ cursor: 'pointer' }} title="Attach image, video or PDF">
                    Attach
                    <input
                      type="file"
                      accept="image/*,video/mp4,video/webm,.pdf,.doc,.docx,.txt"
                      hidden
                      onChange={(e) => {
                        void uploadAttachment(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <input
                    className="msg-search"
                    style={{ flex: 1 }}
                    placeholder="Write a safe school message…"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary sa-btn-sm" disabled={sending}>
                    {sending ? '…' : 'Send'}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>

        {/* RIGHT PANEL — Info & Safety */}
        {showInfo && activeConv && (
          <aside className="msg-pane msg-info-pane" aria-label="Conversation info">
            <div className="msg-left-head">
              <strong style={{ fontSize: '0.9rem' }}>Conversation Info</strong>
            </div>
            <div className="msg-info-body">
              <div style={{ textAlign: 'center' }}>
                <div className="msg-avatar" style={{ width: 52, height: 52, margin: '0 auto 8px', fontSize: '1rem' }}>
                  {initialsOf(activeConv.displayTitle)}
                </div>
                <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>{activeConv.displayTitle}</div>
                <div style={{ fontSize: '0.73rem', color: '#A9C2C6' }}>
                  {activeConv.schoolName} · {activeConv.type.replace(/_/g, ' ')}
                </div>
              </div>

              <div className="msg-safety-box">
                <strong>School Safeguarding</strong>
                <br />
                Only approved peers and teachers within your school can participate in this chat.
              </div>

              <div>
                <div style={{ fontSize: '0.7rem', color: '#9BB6BA', fontWeight: 700, textTransform: 'uppercase', marginBottom: 6 }}>
                  Participants ({activeConv.participants.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {activeConv.participants.map((p) => (
                    <div key={p.userId} className="msg-rec-row" style={{ padding: '7px 10px' }}>
                      <div>
                        <div style={{ fontSize: '0.79rem', fontWeight: 700 }}>
                          {p.fullName} {p.isMe ? '(You)' : ''}
                        </div>
                        <div style={{ fontSize: '0.67rem', color: '#9BB6BA' }}>{p.role}</div>
                      </div>
                      {!p.isMe && (
                        <button
                          type="button"
                          className="msg-meta-btn"
                          style={{ color: '#F4A5B9' }}
                          onClick={() => void blockUser(p.userId)}
                        >
                          Block
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* NEW CONVERSATION MODAL */}
      {newOpen && (
        <div className="msg-modal-backdrop" role="dialog" aria-modal="true" aria-label="New conversation" onClick={() => setNewOpen(false)}>
          <div className="msg-modal" onClick={(e) => e.stopPropagation()}>
            <div className="msg-modal-head">
              <strong style={{ fontSize: '1rem' }}>Start a New Conversation</strong>
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setNewOpen(false)}>
                Close
              </button>
            </div>
            <div className="msg-modal-body">
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`msg-fbtn ${!isGroupMode ? 'active' : ''}`}
                  onClick={() => setIsGroupMode(false)}
                >
                  1-to-1 Chat
                </button>
                <button
                  type="button"
                  className={`msg-fbtn ${isGroupMode ? 'active' : ''}`}
                  onClick={() => setIsGroupMode(true)}
                >
                  Group Chat
                </button>
              </div>

              {isGroupMode && (
                <form onSubmit={(e) => void createGroupChat(e)} style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="msg-search"
                    required
                    placeholder="Group name (e.g. Robotics Team)"
                    value={groupTitle}
                    onChange={(e) => setGroupTitle(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="btn btn-primary sa-btn-sm"
                    disabled={selectedGroupIds.length === 0}
                  >
                    Create ({selectedGroupIds.length})
                  </button>
                </form>
              )}

              <input
                type="search"
                className="msg-search"
                placeholder="Search approved peers & teachers in your school…"
                value={recSearch}
                onChange={(e) => setRecSearch(e.target.value)}
              />

              {recipients.length === 0 ? (
                <div className="msg-empty">No eligible school recipients found.</div>
              ) : (
                recipients.map((r) => {
                  const selected = selectedGroupIds.includes(r.userId);
                  return (
                    <div key={r.userId} className="msg-rec-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div className={`msg-avatar ${r.role === 'TEACHER' ? 'teacher' : ''}`} style={{ width: 34, height: 34, fontSize: '0.72rem' }}>
                          {initialsOf(r.fullName)}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{r.fullName}</div>
                          <div style={{ fontSize: '0.71rem', color: '#9CB6BA' }}>
                            {r.role} · {r.subtitle}
                          </div>
                        </div>
                      </div>
                      {isGroupMode ? (
                        <button
                          type="button"
                          className={selected ? 'btn btn-primary sa-btn-sm' : 'btn btn-secondary sa-btn-sm'}
                          onClick={() =>
                            setSelectedGroupIds((prev) =>
                              prev.includes(r.userId)
                                ? prev.filter((x) => x !== r.userId)
                                : [...prev, r.userId],
                            )
                          }
                        >
                          {selected ? 'Added' : '+ Add'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary sa-btn-sm"
                          onClick={() => void startDirectChat(r.userId)}
                        >
                          Message
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
