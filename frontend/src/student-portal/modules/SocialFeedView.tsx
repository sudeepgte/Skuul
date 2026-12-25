import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, StatusBadge, formatDate } from '../../school-admin/components/ui';

interface PostItem {
  id: string;
  authorId: string;
  authorName: string;
  isMine: boolean;
  content: string;
  visibility: string;
  likesCount: number;
  commentsCount: number;
  isLiked: boolean;
  isSaved: boolean;
  createdAt: string;
  comments: { id: string; authorName: string; content: string; createdAt: string }[];
}

export function SocialFeedView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [scope, setScope] = useState<'FOR_YOU' | 'SCHOOL' | 'FOLLOWING' | 'SAVED'>('FOR_YOU');
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<'SCHOOL' | 'PUBLIC'>('SCHOOL');
  const [commentText, setCommentText] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ posts: PostItem[] }>(`/student-portal/feed?scope=${scope}`, accessToken);
      setPosts(res.posts);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load feed', 'error');
    }
  }, [accessToken, onNotify, scope]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createPost(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/student-portal/feed/posts', accessToken, {
        method: 'POST',
        body: JSON.stringify({ content, visibility }),
      });
      setContent('');
      onNotify('Post published', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to post', 'error');
    }
  }

  return (
    <div className="sa-panel">
      <div className="sa-tabs">
        {(['FOR_YOU', 'SCHOOL', 'FOLLOWING', 'SAVED'] as const).map((s) => (
          <button key={s} type="button" className={`sa-tab ${scope === s ? 'active' : ''}`} onClick={() => setScope(s)}>
            {s.replace('_', ' ')}
          </button>
        ))}
      </div>

      <form onSubmit={(e) => void createPost(e)} className="st-post-card">
        <textarea
          className="sa-textarea"
          required
          placeholder="Share a project showcase, idea, or creative experience..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
        <div className="sa-toolbar" style={{ marginTop: 8, marginBottom: 0 }}>
          <select className="sa-select" value={visibility} onChange={(e) => setVisibility(e.target.value as 'SCHOOL' | 'PUBLIC')}>
            <option value="SCHOOL">School Community Only</option>
            <option value="PUBLIC">Public</option>
          </select>
          <button type="submit" className="btn btn-primary sa-btn-sm">Share Post</button>
        </div>
      </form>

      {posts.length === 0 ? (
        <EmptyState title="No posts yet" description="Share your creativity and ideas with your school community." />
      ) : (
        posts.map((p) => (
          <div key={p.id} className="st-post-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <strong>{p.authorName}</strong>{' '}
                <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>· {formatDate(p.createdAt)}</span>
              </div>
              <StatusBadge status={p.visibility} />
            </div>
            <p style={{ margin: '8px 0' }}>{p.content}</p>
            <div className="sa-actions">
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiRequest(`/student-portal/feed/posts/${p.id}/like`, accessToken, { method: 'POST' }).then(() => load())}>
                {p.isLiked ? 'Unlike' : 'Like'} ({p.likesCount})
              </button>
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiRequest(`/student-portal/feed/posts/${p.id}/save`, accessToken, { method: 'POST' }).then(() => load())}>
                {p.isSaved ? 'Saved' : 'Save'}
              </button>
              {p.isMine ? (
                <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiRequest(`/student-portal/feed/posts/${p.id}`, accessToken, { method: 'DELETE' }).then(() => load())}>
                  Delete
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary sa-btn-sm"
                  onClick={() =>
                    void apiRequest('/student-portal/reports', accessToken, {
                      method: 'POST',
                      body: JSON.stringify({ entityType: 'SocialPost', entityId: p.id, reason: 'Inappropriate content reported by student' }),
                    }).then(() => onNotify('Post reported for moderation review', 'success'))
                  }
                >
                  Report
                </button>
              )}
            </div>
            <div style={{ marginTop: 10 }}>
              {p.comments.map((c) => (
                <div key={c.id} style={{ fontSize: '0.82rem', padding: '4px 0', color: 'var(--muted)' }}>
                  <strong style={{ color: 'var(--text)' }}>{c.authorName}:</strong> {c.content}
                </div>
              ))}
              <form
                style={{ display: 'flex', gap: 6, marginTop: 6 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = commentText[p.id]?.trim();
                  if (!text) return;
                  void apiRequest(`/student-portal/feed/posts/${p.id}/comments`, accessToken, {
                    method: 'POST',
                    body: JSON.stringify({ content: text }),
                  }).then(() => {
                    setCommentText((prev) => ({ ...prev, [p.id]: '' }));
                    return load();
                  });
                }}
              >
                <input
                  className="sa-input"
                  style={{ flex: 1 }}
                  placeholder="Write a comment..."
                  value={commentText[p.id] ?? ''}
                  onChange={(e) => setCommentText((prev) => ({ ...prev, [p.id]: e.target.value }))}
                />
                <button type="submit" className="btn btn-secondary sa-btn-sm">Reply</button>
              </form>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
