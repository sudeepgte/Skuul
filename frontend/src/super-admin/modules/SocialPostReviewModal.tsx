import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { Pill, fmtDate } from '../components/SuperAdminUi';
import type { NotifyFn } from '../types';
import './social-post-review.css';

export interface PostMediaRef {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  category: string;
  mediaType: 'IMAGE' | 'VIDEO' | 'MISSING';
  order: number;
  available: boolean;
}

interface SocialPostDetailRecord {
  id: string;
  content: string;
  hashtags: string[];
  postType: string;
  visibility: string;
  moderationStatus: string;
  createdAt: string;
  updatedAt: string;
  _count: { comments: number; reactions: number; saves: number };
  author: {
    id: string;
    fullName: string | null;
    email: string;
    role: string;
    schoolName: string | null;
  } | null;
  media: PostMediaRef[];
  reports: { id: string; category: string; reason: string; status: string; createdAt: string }[];
  moderationHistory: {
    id: string;
    actorEmail: string;
    action: string;
    summary: string;
    reason: string | null;
    createdAt: string;
  }[];
}

function useAuthMediaUrl(fileId: string | null, accessToken: string, enabled: boolean) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!fileId || !enabled) return;
    let active = true;
    let objUrl: string | null = null;
    fetch(`/api/v1/files/${fileId}/view`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error('Unavailable');
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        objUrl = URL.createObjectURL(blob);
        setUrl(objUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [accessToken, enabled, fileId]);

  return { url, failed };
}

export function MediaTableThumb({
  media,
  accessToken,
  onClick,
}: {
  media: PostMediaRef[];
  accessToken: string;
  onClick: () => void;
}) {
  const first = media[0];
  const { url, failed } = useAuthMediaUrl(
    first?.id ?? null,
    accessToken,
    Boolean(first && first.available),
  );

  if (!first) {
    return <span className="spr-text-only">Text only</span>;
  }

  return (
    <button
      type="button"
      className="spr-thumb-btn"
      onClick={onClick}
      title={`Inspect ${media.length} attachment(s)`}
    >
      {first.mediaType === 'MISSING' || failed ? (
        <span style={{ fontSize: '0.62rem', color: '#F4A5B9' }}>N/A</span>
      ) : first.mediaType === 'VIDEO' ? (
        <>
          {url && <video src={url} className="spr-thumb-img" muted preload="metadata" />}
          <span className="spr-play-icon" aria-hidden="true">▶</span>
        </>
      ) : url ? (
        <img src={url} alt={first.originalName} className="spr-thumb-img" loading="lazy" />
      ) : (
        <span style={{ fontSize: '0.6rem', color: '#9BB6BA' }}>…</span>
      )}
      {media.length > 1 && <span className="spr-media-count">+{media.length - 1}</span>}
    </button>
  );
}

function FullMediaViewer({
  media,
  accessToken,
}: {
  media: PostMediaRef[];
  accessToken: string;
}) {
  const [idx, setIdx] = useState(0);
  const current = media[idx];
  const { url, failed } = useAuthMediaUrl(
    current?.id ?? null,
    accessToken,
    Boolean(current && current.available),
  );

  if (!current) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="spr-viewer">
        {current.mediaType === 'MISSING' || failed ? (
          <div style={{ fontSize: '0.84rem', color: '#F4A5B9', padding: 24, textAlign: 'center' }}>
            Media file unavailable or deleted from storage.
          </div>
        ) : !url ? (
          <div style={{ fontSize: '0.84rem', color: '#9BB6BA', padding: 24 }}>Loading media…</div>
        ) : current.mediaType === 'VIDEO' ? (
          <video src={url} controls className="spr-viewer-media" preload="metadata" />
        ) : (
          <img src={url} alt={current.originalName} className="spr-viewer-media" />
        )}
        {media.length > 1 && (
          <>
            <button
              type="button"
              className="spr-nav-btn prev"
              aria-label="Previous media"
              onClick={() => setIdx((i) => (i - 1 + media.length) % media.length)}
            >
              ‹
            </button>
            <button
              type="button"
              className="spr-nav-btn next"
              aria-label="Next media"
              onClick={() => setIdx((i) => (i + 1) % media.length)}
            >
              ›
            </button>
          </>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', color: '#A9C2C6' }}>
        <span>
          {idx + 1} / {media.length} · {current.originalName} ({current.mimeType})
        </span>
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            style={{ color: '#F4A5B9', fontWeight: 700, textDecoration: 'none' }}
          >
            Open Original ↗
          </a>
        )}
      </div>
    </div>
  );
}

export function SocialPostReviewModal({
  postId,
  accessToken,
  onClose,
  onModerated,
  onNotify,
}: {
  postId: string;
  accessToken: string;
  onClose: () => void;
  onModerated: () => Promise<void>;
  onNotify: NotifyFn;
}) {
  const [data, setData] = useState<SocialPostDetailRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<'HIDDEN' | 'REMOVED' | null>(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiRequest<SocialPostDetailRecord>(
        `/super-admin/social-feed/${postId}`,
        accessToken,
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load post details');
    } finally {
      setLoading(false);
    }
  }, [accessToken, postId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function applyModeration(status: string, modReason?: string) {
    if (saving) return;
    try {
      setSaving(true);
      await apiRequest(`/super-admin/social-feed/${postId}/moderate`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status, reason: modReason || undefined }),
      });
      setPendingAction(null);
      setReason('');
      onNotify(`Post marked ${status.replace(/_/g, ' ')}`, 'success');
      await Promise.all([load(), onModerated()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Moderation failed', 'error');
    } finally {
      setSaving(false);
    }
  }

  function submitConfirm(e: FormEvent) {
    e.preventDefault();
    if (!pendingAction) return;
    void applyModeration(pendingAction, reason.trim());
  }

  return (
    <div className="spr-backdrop" role="dialog" aria-modal="true" aria-label="Review social post" onClick={onClose}>
      <div className="spr-dialog" onClick={(e) => e.stopPropagation()}>
        <header className="spr-head">
          <div>
            <div style={{ fontSize: '0.72rem', color: '#F4A5B9', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              Content Moderation Review
            </div>
            <h3 style={{ margin: '2px 0 0', fontSize: '1.15rem', fontWeight: 800 }}>
              {data?.author?.fullName ?? 'Social Post Details'}
            </h3>
            {data && (
              <div style={{ fontSize: '0.78rem', color: '#B4CACE', marginTop: 3 }}>
                {data.author?.role === 'TEACHER' ? 'Teacher' : 'Student'}
                {data.author?.schoolName ? ` · ${data.author.schoolName}` : ''} · {fmtDate(data.createdAt)} ·{' '}
                {data.visibility}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {data && <Pill label={data.moderationStatus} />}
            <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={onClose}>
              Close
            </button>
          </div>
        </header>

        <div className="spr-body">
          {loading ? (
            <div className="spr-panel" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 36 }}>
              Loading full post and media…
            </div>
          ) : error || !data ? (
            <div className="spr-panel" style={{ gridColumn: '1 / -1', color: '#FFD6E0' }}>
              {error ?? 'Could not retrieve post details.'}
            </div>
          ) : (
            <>
              {/* Left: Media Viewer + Complete Post Content */}
              <div className="spr-panel">
                {data.media.length > 0 && (
                  <FullMediaViewer media={data.media} accessToken={accessToken} />
                )}
                <div style={{ fontSize: '0.74rem', color: '#9BB6BA', fontWeight: 700, textTransform: 'uppercase' }}>
                  Post Content ({data.postType})
                </div>
                <div className="spr-content-text">{data.content}</div>
                {data.hashtags.length > 0 && (
                  <div className="spr-tags">
                    {data.hashtags.map((t) => (
                      <span key={t} className="spr-tag">{t}</span>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 14, fontSize: '0.8rem', color: '#B8CDD0', paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                  <span><strong>{data._count.reactions}</strong> Likes</span>
                  <span><strong>{data._count.comments}</strong> Comments</span>
                  <span><strong>{data._count.saves}</strong> Saves</span>
                  <span><strong>{data.reports.length}</strong> Reports</span>
                </div>
              </div>

              {/* Right: Moderation Actions + Reports + Audit History */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="spr-panel">
                  <strong style={{ fontSize: '0.88rem' }}>Moderation Decision</strong>
                  <div className="spr-mod-btns">
                    <button
                      type="button"
                      className="sap-btn sap-btn-teal sap-btn-sm"
                      disabled={saving || data.moderationStatus === 'ACTIVE'}
                      onClick={() => void applyModeration('ACTIVE')}
                    >
                      {data.moderationStatus === 'ACTIVE' ? 'Currently Active' : 'Restore Active'}
                    </button>
                    <button
                      type="button"
                      className="sap-btn sap-btn-secondary sap-btn-sm"
                      disabled={saving || data.moderationStatus === 'UNDER_REVIEW'}
                      onClick={() => void applyModeration('UNDER_REVIEW')}
                    >
                      Mark Under Review
                    </button>
                    <button
                      type="button"
                      className="sap-btn sap-btn-secondary sap-btn-sm"
                      disabled={saving}
                      onClick={() => { setPendingAction('HIDDEN'); setReason(''); }}
                    >
                      Hide Post
                    </button>
                    <button
                      type="button"
                      className="sap-btn sap-btn-danger sap-btn-sm"
                      disabled={saving}
                      onClick={() => { setPendingAction('REMOVED'); setReason(''); }}
                    >
                      Remove Post
                    </button>
                  </div>

                  {pendingAction && (
                    <form className="spr-reason-box" onSubmit={submitConfirm}>
                      <strong style={{ fontSize: '0.8rem', color: '#FFE0E8' }}>
                        Confirm {pendingAction === 'HIDDEN' ? 'Hide' : 'Remove'} Post
                      </strong>
                      <textarea
                        className="sap-textarea"
                        required
                        placeholder="Enter moderation reason (recorded in audit log)…"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                      />
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                        <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => setPendingAction(null)}>
                          Cancel
                        </button>
                        <button type="submit" className="sap-btn sap-btn-danger sap-btn-sm" disabled={saving}>
                          {saving ? 'Saving…' : 'Confirm'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                <div className="spr-panel">
                  <strong style={{ fontSize: '0.86rem' }}>Reports ({data.reports.length})</strong>
                  {data.reports.length === 0 ? (
                    <div style={{ fontSize: '0.78rem', color: '#9BB6BA' }}>No reports filed on this post.</div>
                  ) : (
                    data.reports.map((r) => (
                      <div key={r.id} className="spr-hist-item">
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                          <strong>{r.category}</strong>
                          <Pill label={r.status} />
                        </div>
                        <div style={{ color: '#CFE0E3', marginTop: 2 }}>{r.reason}</div>
                        <div style={{ fontSize: '0.68rem', color: '#93AFB4', marginTop: 2 }}>{fmtDate(r.createdAt)}</div>
                      </div>
                    ))
                  )}
                </div>

                <div className="spr-panel">
                  <strong style={{ fontSize: '0.86rem' }}>Moderation History ({data.moderationHistory.length})</strong>
                  {data.moderationHistory.length === 0 ? (
                    <div style={{ fontSize: '0.78rem', color: '#9BB6BA' }}>No prior moderation actions recorded.</div>
                  ) : (
                    data.moderationHistory.map((h) => (
                      <div key={h.id} className="spr-hist-item">
                        <div style={{ fontWeight: 700 }}>{h.action.replace(/_/g, ' ')}</div>
                        <div style={{ color: '#CFE0E3' }}>{h.summary}</div>
                        {h.reason && <div style={{ color: '#F4A5B9', marginTop: 2 }}>Reason: {h.reason}</div>}
                        <div style={{ fontSize: '0.68rem', color: '#93AFB4', marginTop: 2 }}>
                          {h.actorEmail} · {fmtDate(h.createdAt)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
