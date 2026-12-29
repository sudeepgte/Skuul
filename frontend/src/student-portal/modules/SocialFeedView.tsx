import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { Modal, formatDate } from '../../school-admin/components/ui';
import './social-feed.css';

interface FeedComment {
  id: string;
  authorId: string;
  authorName: string;
  parentId: string | null;
  content: string;
  isMine: boolean;
  createdAt: string;
}

interface FeedPost {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: 'STUDENT' | 'TEACHER';
  authorSchool: string | null;
  isMine: boolean;
  isFollowing: boolean;
  content: string;
  hashtags: string[];
  postType: string;
  mediaFileIds: string[];
  visibility: string;
  likesCount: number;
  commentsCount: number;
  savesCount: number;
  isLiked: boolean;
  isSaved: boolean;
  createdAt: string;
  comments: FeedComment[];
}

interface FeedMeta {
  me: {
    fullName: string;
    schoolName: string;
    studentClass: string | null;
    section: string | null;
    followersCount: number;
    followingCount: number;
    myPostsCount: number;
    savedPostsCount: number;
    achievementsCount: number;
    clubsCount: number;
  };
  trendingTags: { tag: string; count: number }[];
  suggestedUsers: {
    userId: string;
    fullName: string;
    schoolName: string;
    classLabel: string | null;
    interests: string[];
    isFollowing: boolean;
  }[];
  upcomingEvents: { id: string; name: string; category: string; startDate: string }[];
}

type FeedScope = 'FOR_YOU' | 'SCHOOL' | 'FOLLOWING' | 'SAVED';

const POST_TYPES = [
  { key: 'TEXT', label: 'Update' },
  { key: 'PROJECT', label: 'Project Showcase' },
  { key: 'ACHIEVEMENT', label: 'Achievement' },
  { key: 'LEARNING', label: 'Learning Milestone' },
  { key: 'QUESTION', label: 'Question' },
];

const REPORT_REASONS = [
  'Bullying or harassment',
  'Inappropriate content',
  'Spam',
  'Impersonation',
  'Misleading information',
  'Privacy violation',
  'Other',
];

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase() || 'ST';
}

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIME = new Set(['video/mp4', 'video/webm']);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

function FeedMediaItem({ fileId, accessToken }: { fileId: string; accessToken: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [mime, setMime] = useState<string>('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    fetch(`/api/v1/files/${fileId}/view`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error('Media unavailable');
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setMime(blob.type);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [accessToken, fileId]);

  if (failed || !url) return null;
  if (mime.startsWith('video/')) {
    return <video src={url} controls className="sf-media-el" preload="metadata" />;
  }
  return <img src={url} alt="Post attachment" className="sf-media-el" loading="lazy" />;
}

function relativeTime(iso: string): string {
  try {
    const diff = Math.max(0, Date.now() - new Date(iso).getTime());
    const mins = Math.floor(diff / 60_000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d ago`;
    return formatDate(iso);
  } catch {
    return formatDate(iso);
  }
}

export function SocialFeedView({
  accessToken,
  onNotify,
  onNavigateSkillfolio,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  onNavigateSkillfolio?: () => void;
}) {
  const [scope, setScope] = useState<FeedScope>('FOR_YOU');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [meta, setMeta] = useState<FeedMeta | null>(null);
  const [loading, setLoading] = useState(true);

  // Composer state
  const [content, setContent] = useState('');
  const [postType, setPostType] = useState('TEXT');
  const [visibility, setVisibility] = useState<'SCHOOL' | 'PUBLIC'>('SCHOOL');
  const [mediaFileIds, setMediaFileIds] = useState<
    { id: string; name: string; previewUrl: string; isVideo: boolean }[]
  >([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Per-post interactive state
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentText, setCommentText] = useState<Record<string, string>>({});
  const [replyTo, setReplyTo] = useState<Record<string, { id: string; name: string } | null>>({});
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editPostContent, setEditPostContent] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editCommentContent, setEditCommentContent] = useState('');
  const [reportingPostId, setReportingPostId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [skillfolioPost, setSkillfolioPost] = useState<FeedPost | null>(null);
  const [sfProjects, setSfProjects] = useState<{ id: string; title: string; sourceSocialPostId: string | null }[]>([]);
  const [sfCategories, setSfCategories] = useState<string[]>(['Technology']);
  const [sfForm, setSfForm] = useState({ mode: 'CREATE_NEW' as 'CREATE_NEW' | 'LINK_EXISTING', title: '', category: 'Technology', existingProjectId: '' });
  const [sfSaving, setSfSaving] = useState(false);

  async function openAddToSkillfolio(post: FeedPost) {
    setSkillfolioPost(post);
    setSfForm({
      mode: 'CREATE_NEW',
      title: post.content.slice(0, 72).trim(),
      category: sfCategories[0] || 'Technology',
      existingProjectId: '',
    });
    try {
      const ov = await apiRequest<{
        projects: { id: string; title: string; sourceSocialPostId: string | null }[];
        taxonomy: { projectCategories: { name: string }[] };
      }>('/skillfolio/student/overview', accessToken);
      setSfProjects(ov.projects);
      const cats = ov.taxonomy.projectCategories.map((c) => c.name);
      if (cats.length > 0) setSfCategories(cats);
      setSfForm((prev) => ({
        ...prev,
        category: cats[0] || prev.category,
        existingProjectId: ov.projects[0]?.id ?? '',
      }));
    } catch {
      // ignore optional preload failure
    }
  }

  async function confirmAddToSkillfolio(e: FormEvent) {
    e.preventDefault();
    if (!skillfolioPost) return;
    setSfSaving(true);
    try {
      await apiRequest('/skillfolio/student/projects/import-social', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          postId: skillfolioPost.id,
          mode: sfForm.mode,
          title: sfForm.mode === 'CREATE_NEW' ? sfForm.title.trim() || undefined : undefined,
          category: sfForm.category,
          existingProjectId: sfForm.mode === 'LINK_EXISTING' ? sfForm.existingProjectId : undefined,
        }),
      });
      setSkillfolioPost(null);
      onNotify('Post saved to your Skillfolio workspace (Draft / Unverified until reviewed)', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to add post to Skillfolio', 'error');
    } finally {
      setSfSaving(false);
    }
  }

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const q = new URLSearchParams({ scope });
      if (search.trim()) q.set('search', search.trim());
      if (typeFilter !== 'ALL') q.set('postType', typeFilter);
      const res = await apiRequest<{ posts: FeedPost[] } & FeedMeta>(
        `/student-portal/feed?${q}`,
        accessToken,
      );
      setPosts(res.posts);
      if (res.me) {
        setMeta({
          me: res.me,
          trendingTags: res.trendingTags ?? [],
          suggestedUsers: res.suggestedUsers ?? [],
          upcomingEvents: res.upcomingEvents ?? [],
        });
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load feed', 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, onNotify, scope, search, typeFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function uploadMediaFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setUploadingMedia(true);
    try {
      for (const file of files) {
        const isImage = ALLOWED_IMAGE_MIME.has(file.type);
        const isVideo = ALLOWED_VIDEO_MIME.has(file.type);
        if (!isImage && !isVideo) {
          onNotify(
            `Unsupported file type for "${file.name}". Allowed: JPG, JPEG, PNG, WEBP, MP4, WEBM.`,
            'error',
          );
          continue;
        }
        const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
        if (file.size > maxBytes) {
          onNotify(
            `"${file.name}" exceeds the ${isVideo ? '25 MB video' : '10 MB image'} limit.`,
            'error',
          );
          continue;
        }
        const category =
          postType === 'PROJECT'
            ? isVideo
              ? 'PROJECT_VIDEO'
              : 'PROJECT_IMAGE'
            : isVideo
              ? 'SOCIAL_VIDEO'
              : 'SOCIAL_IMAGE';
        const fd = new FormData();
        fd.append('file', file);
        fd.append('category', category);
        const saved = await apiRequest<{ id: string }>('/files/upload', accessToken, {
          method: 'POST',
          body: fd,
        });
        const previewUrl = URL.createObjectURL(file);
        setMediaFileIds((prev) => [...prev, { id: saved.id, name: file.name, previewUrl, isVideo }]);
        onNotify(`Uploaded ${file.name}`, 'success');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploadingMedia(false);
    }
  }

  async function createPost(e: FormEvent) {
    e.preventDefault();
    if (publishing || !content.trim()) return;
    try {
      setPublishing(true);
      await apiRequest('/student-portal/feed/posts', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          content: content.trim(),
          postType,
          visibility,
          mediaFileIds: mediaFileIds.map((m) => m.id),
        }),
      });
      setContent('');
      setMediaFileIds([]);
      setPostType('TEXT');
      onNotify('Post published to your feed!', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to publish post', 'error');
    } finally {
      setPublishing(false);
    }
  }

  async function toggleLikeOptimistic(post: FeedPost) {
    const prevLiked = post.isLiked;
    setPosts((curr) =>
      curr.map((p) =>
        p.id === post.id
          ? {
              ...p,
              isLiked: !prevLiked,
              likesCount: Math.max(0, p.likesCount + (prevLiked ? -1 : 1)),
            }
          : p,
      ),
    );
    try {
      await apiRequest(`/student-portal/feed/posts/${post.id}/like`, accessToken, { method: 'POST' });
    } catch {
      // Roll back on failure
      setPosts((curr) =>
        curr.map((p) =>
          p.id === post.id
            ? { ...p, isLiked: prevLiked, likesCount: post.likesCount }
            : p,
        ),
      );
      onNotify('Could not update like', 'error');
    }
  }

  async function toggleSaveOptimistic(post: FeedPost) {
    const prevSaved = post.isSaved;
    setPosts((curr) => curr.map((p) => (p.id === post.id ? { ...p, isSaved: !prevSaved } : p)));
    try {
      await apiRequest(`/student-portal/feed/posts/${post.id}/save`, accessToken, { method: 'POST' });
      onNotify(!prevSaved ? 'Saved to your collection' : 'Removed from saved', 'success');
      if (scope === 'SAVED' && prevSaved) {
        setPosts((curr) => curr.filter((p) => p.id !== post.id));
      }
    } catch {
      setPosts((curr) => curr.map((p) => (p.id === post.id ? { ...p, isSaved: prevSaved } : p)));
      onNotify('Could not update saved state', 'error');
    }
  }

  async function toggleFollow(targetUserId: string) {
    try {
      const res = await apiRequest<{ following: boolean }>(
        `/student-portal/social/follow/${targetUserId}`,
        accessToken,
        { method: 'POST' },
      );
      onNotify(res.following ? 'Following user' : 'Unfollowed user', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Follow action failed', 'error');
    }
  }

  async function savePostEdit(postId: string) {
    if (!editPostContent.trim()) return;
    try {
      await apiRequest(`/student-portal/feed/posts/${postId}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ content: editPostContent.trim() }),
      });
      setEditingPostId(null);
      onNotify('Post updated', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not edit post', 'error');
    }
  }

  async function deletePost(postId: string) {
    try {
      await apiRequest(`/student-portal/feed/posts/${postId}`, accessToken, { method: 'DELETE' });
      onNotify('Post deleted', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete post', 'error');
    }
  }

  async function submitComment(e: FormEvent, postId: string) {
    e.preventDefault();
    const text = commentText[postId]?.trim();
    if (!text) return;
    try {
      await apiRequest(`/student-portal/feed/posts/${postId}/comments`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          content: text,
          parentId: replyTo[postId]?.id ?? undefined,
        }),
      });
      setCommentText((prev) => ({ ...prev, [postId]: '' }));
      setReplyTo((prev) => ({ ...prev, [postId]: null }));
      setOpenComments((prev) => ({ ...prev, [postId]: true }));
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Comment failed', 'error');
    }
  }

  async function saveCommentEdit(commentId: string) {
    if (!editCommentContent.trim()) return;
    try {
      await apiRequest(`/student-portal/feed/comments/${commentId}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ content: editCommentContent.trim() }),
      });
      setEditingCommentId(null);
      onNotify('Comment updated', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update comment', 'error');
    }
  }

  async function deleteComment(commentId: string) {
    try {
      await apiRequest(`/student-portal/feed/comments/${commentId}`, accessToken, {
        method: 'DELETE',
      });
      onNotify('Comment deleted', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete comment', 'error');
    }
  }

  async function submitReport(postId: string) {
    try {
      await apiRequest('/student-portal/reports', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          entityType: 'SocialPost',
          entityId: postId,
          reason: reportReason,
        }),
      });
      setReportingPostId(null);
      onNotify('Post reported for moderation review', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Report failed', 'error');
    }
  }

  function sharePost(postId: string) {
    const url = `${window.location.origin}/student?post=${postId}`;
    void navigator.clipboard?.writeText(url);
    onNotify('Post link copied to clipboard', 'success');
  }

  return (
    <div className="sf-layout">
      {/* LEFT COLUMN — Mini Profile & Navigation Shortcuts */}
      <aside className="sf-col sf-left-col sf-sticky" aria-label="Your social profile summary">
        <div className="sf-card sf-profile-hero">
          <div className="sf-avatar-lg">{initialsOf(meta?.me.fullName ?? 'Student')}</div>
          <h3 className="sf-profile-name">{meta?.me.fullName ?? 'Student'}</h3>
          <p className="sf-profile-sub">
            {meta?.me.schoolName ?? 'Skiilskuul'}
            {meta?.me.studentClass
              ? ` · Class ${meta.me.studentClass}${meta.me.section ? `-${meta.me.section}` : ''}`
              : ''}
          </p>
          <div className="sf-mini-stats">
            <div>
              <div className="sf-mini-stat-val">{meta?.me.followersCount ?? 0}</div>
              <div className="sf-mini-stat-lbl">Followers</div>
            </div>
            <div>
              <div className="sf-mini-stat-val">{meta?.me.followingCount ?? 0}</div>
              <div className="sf-mini-stat-lbl">Following</div>
            </div>
            <div>
              <div className="sf-mini-stat-val">{meta?.me.myPostsCount ?? 0}</div>
              <div className="sf-mini-stat-lbl">Posts</div>
            </div>
          </div>
        </div>

        <div className="sf-card">
          <h4 className="sf-card-title">Shortcuts</h4>
          <div className="sf-quick-links">
            <button type="button" className="sf-qlink" onClick={() => setScope('FOR_YOU')}>
              <span>For You Feed</span>
            </button>
            <button type="button" className="sf-qlink" onClick={() => setScope('SCHOOL')}>
              <span>School Community</span>
            </button>
            <button type="button" className="sf-qlink" onClick={() => setScope('SAVED')}>
              <span>Saved Posts</span>
              <span style={{ color: '#F4A5B9' }}>{meta?.me.savedPostsCount ?? 0}</span>
            </button>
            <button type="button" className="sf-qlink" onClick={() => setTypeFilter('PROJECT')}>
              <span>Project Showcases</span>
            </button>
            <button type="button" className="sf-qlink" onClick={() => setTypeFilter('ACHIEVEMENT')}>
              <span>Achievements</span>
              <span style={{ color: '#8ED4CC' }}>{meta?.me.achievementsCount ?? 0}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* CENTER COLUMN — Feed Tabs, Composer, Posts & Comments */}
      <section className="sf-col" aria-label="Social Feed">
        <div className="sf-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="sf-tabs" role="tablist" aria-label="Feed scopes">
            {(
              [
                ['FOR_YOU', 'For You'],
                ['SCHOOL', 'School'],
                ['FOLLOWING', 'Following'],
                ['SAVED', 'Saved'],
              ] as [FeedScope, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={scope === key}
                className={`sf-tab ${scope === key ? 'active' : ''}`}
                onClick={() => setScope(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="sf-search-row">
            <input
              type="search"
              className="sf-input"
              placeholder="Search posts or #hashtags…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button type="button" className="sf-act-btn" onClick={() => setSearch('')}>
                Clear
              </button>
            )}
          </div>

          <div className="sf-filter-chips">
            {[{ key: 'ALL', label: 'All' }, ...POST_TYPES].map((pt) => (
              <button
                key={pt.key}
                type="button"
                className={`sf-fchip ${typeFilter === pt.key ? 'active' : ''}`}
                onClick={() => setTypeFilter(pt.key)}
              >
                {pt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Rich Post Composer */}
        <form className="sf-card" onSubmit={(e) => void createPost(e)}>
          <div className="sf-composer-top">
            <div className="sf-avatar-sm">{initialsOf(meta?.me.fullName ?? 'Student')}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <textarea
                className="sf-textarea"
                required
                placeholder="Share a project, milestone, question, or use #hashtags like #Robotics #ScienceProjects…"
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
              {mediaFileIds.length > 0 && (
                <div className="sf-preview-grid">
                  {mediaFileIds.map((m) => (
                    <div key={m.id} className="sf-preview-item">
                      {m.isVideo ? (
                        <video src={m.previewUrl} controls className="sf-media-el" />
                      ) : (
                        <img src={m.previewUrl} alt={m.name} className="sf-media-el" />
                      )}
                      <button
                        type="button"
                        className="sf-preview-remove"
                        aria-label={`Remove ${m.name}`}
                        onClick={() => {
                          URL.revokeObjectURL(m.previewUrl);
                          setMediaFileIds((prev) => prev.filter((x) => x.id !== m.id));
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="sf-composer-bar">
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <select className="sf-select" value={postType} onChange={(e) => setPostType(e.target.value)}>
                    {POST_TYPES.map((pt) => (
                      <option key={pt.key} value={pt.key}>{pt.label}</option>
                    ))}
                  </select>
                  <select
                    className="sf-select"
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as 'SCHOOL' | 'PUBLIC')}
                  >
                    <option value="SCHOOL">School Community Only</option>
                    <option value="PUBLIC">Public</option>
                  </select>
                  <label className="sf-act-btn" style={{ cursor: uploadingMedia ? 'wait' : 'pointer' }}>
                    {uploadingMedia ? 'Uploading…' : '+ Media'}
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                      hidden
                      disabled={uploadingMedia}
                      onChange={(e) => {
                        void uploadMediaFiles(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                <button type="submit" className="btn btn-primary sa-btn-sm" disabled={publishing || uploadingMedia}>
                  {publishing ? 'Publishing…' : 'Publish Post'}
                </button>
              </div>
            </div>
          </div>
        </form>

        {/* Feed Stream */}
        {loading ? (
          <div className="sf-card" style={{ textAlign: 'center', color: '#9CB6BA' }}>
            Loading campus feed…
          </div>
        ) : posts.length === 0 ? (
          <div className="sf-empty">
            <strong>Your community is waiting for your first post.</strong>
            Share a project showcase, learning update, or question with your school.
          </div>
        ) : (
          posts.map((p) => {
            const showComments = openComments[p.id] ?? p.comments.length > 0;
            const activeReply = replyTo[p.id];
            return (
              <article key={p.id} className="sf-card">
                <header className="sf-post-head">
                  <div className="sf-post-author">
                    <div className={`sf-avatar-sm ${p.authorRole === 'TEACHER' ? 'teacher' : ''}`}>
                      {initialsOf(p.authorName)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="sf-author-name">
                        <span>{p.authorName}</span>
                        <span className="sf-role-badge">{p.authorRole}</span>
                        {p.postType !== 'TEXT' && (
                          <span className="sf-role-badge type">{p.postType}</span>
                        )}
                      </div>
                      <div className="sf-post-meta">
                        {p.authorSchool ? `${p.authorSchool} · ` : ''}
                        {relativeTime(p.createdAt)} · {p.visibility === 'SCHOOL' ? 'School Only' : 'Public'}
                      </div>
                    </div>
                  </div>
                  {!p.isMine && (
                    <button
                      type="button"
                      className={`sf-follow-btn ${p.isFollowing ? 'following' : ''}`}
                      onClick={() => void toggleFollow(p.authorId)}
                    >
                      {p.isFollowing ? 'Following' : '+ Follow'}
                    </button>
                  )}
                </header>

                {editingPostId === p.id ? (
                  <div style={{ margin: '12px 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <textarea
                      className="sf-textarea"
                      value={editPostContent}
                      onChange={(e) => setEditPostContent(e.target.value)}
                    />
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                      <button type="button" className="sf-act-btn" onClick={() => setEditingPostId(null)}>
                        Cancel
                      </button>
                      <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void savePostEdit(p.id)}>
                        Save Changes
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="sf-post-content">{p.content}</div>
                )}

                {p.mediaFileIds && p.mediaFileIds.length > 0 && (
                  <div className="sf-media-grid">
                    {p.mediaFileIds.map((fileId) => (
                      <FeedMediaItem key={fileId} fileId={fileId} accessToken={accessToken} />
                    ))}
                  </div>
                )}

                {p.hashtags.length > 0 && (
                  <div className="sf-tags">
                    {p.hashtags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        className="sf-tag"
                        onClick={() => setSearch(`#${tag}`)}
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}

                <div className="sf-actions">
                  <button
                    type="button"
                    className={`sf-act-btn ${p.isLiked ? 'active' : ''}`}
                    onClick={() => void toggleLikeOptimistic(p)}
                  >
                    {p.isLiked ? '♥ Liked' : '♡ Like'} ({p.likesCount})
                  </button>
                  <button
                    type="button"
                    className="sf-act-btn"
                    onClick={() => setOpenComments((prev) => ({ ...prev, [p.id]: !showComments }))}
                  >
                    Comment ({p.commentsCount})
                  </button>
                  <button type="button" className="sf-act-btn" onClick={() => sharePost(p.id)}>
                    Share
                  </button>
                  <button
                    type="button"
                    className={`sf-act-btn ${p.isSaved ? 'active' : ''}`}
                    onClick={() => void toggleSaveOptimistic(p)}
                  >
                    {p.isSaved ? 'Saved' : 'Save'}
                  </button>
                  {p.isMine ? (
                    <>
                      <button
                        type="button"
                        className="sf-act-btn"
                        onClick={() => void openAddToSkillfolio(p)}
                      >
                        Add to Skillfolio
                      </button>
                      {onNavigateSkillfolio && (
                        <button
                          type="button"
                          className="sf-act-btn"
                          onClick={onNavigateSkillfolio}
                        >
                          View Skillfolio
                        </button>
                      )}
                      <button
                        type="button"
                        className="sf-act-btn"
                        onClick={() => {
                          setEditingPostId(p.id);
                          setEditPostContent(p.content);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="sf-act-btn danger"
                        onClick={() => void deletePost(p.id)}
                      >
                        Delete
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="sf-act-btn danger"
                      onClick={() => setReportingPostId(reportingPostId === p.id ? null : p.id)}
                    >
                      Report
                    </button>
                  )}
                </div>

                {reportingPostId === p.id && (
                  <div className="sf-report-box">
                    <strong style={{ fontSize: '0.82rem' }}>Report this post for moderation</strong>
                    <select
                      className="sf-select"
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                    >
                      {REPORT_REASONS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                      <button type="button" className="sf-act-btn" onClick={() => setReportingPostId(null)}>
                        Cancel
                      </button>
                      <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void submitReport(p.id)}>
                        Submit Report
                      </button>
                    </div>
                  </div>
                )}

                {showComments && (
                  <div className="sf-comments">
                    {p.comments.map((c) => (
                      <div key={c.id} className={`sf-comment-item ${c.parentId ? 'reply' : ''}`}>
                        <div className="sf-comment-head">
                          <div>
                            <strong style={{ color: '#FFFFFF' }}>{c.authorName}</strong>{' '}
                            <span style={{ fontSize: '0.7rem', color: '#8FA9A8' }}>
                              · {relativeTime(c.createdAt)}
                            </span>
                          </div>
                          <div>
                            <button
                              type="button"
                              className="sf-comment-meta-btn"
                              onClick={() => setReplyTo((prev) => ({ ...prev, [p.id]: { id: c.id, name: c.authorName } }))}
                            >
                              Reply
                            </button>
                            {c.isMine && (
                              <>
                                <button
                                  type="button"
                                  className="sf-comment-meta-btn"
                                  onClick={() => {
                                    setEditingCommentId(c.id);
                                    setEditCommentContent(c.content);
                                  }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="sf-comment-meta-btn"
                                  onClick={() => void deleteComment(c.id)}
                                >
                                  Delete
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        {editingCommentId === c.id ? (
                          <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                            <input
                              className="sf-input"
                              value={editCommentContent}
                              onChange={(e) => setEditCommentContent(e.target.value)}
                            />
                            <button type="button" className="sf-act-btn" onClick={() => void saveCommentEdit(c.id)}>
                              Save
                            </button>
                            <button type="button" className="sf-act-btn" onClick={() => setEditingCommentId(null)}>
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div style={{ color: '#DCE9EC' }}>{c.content}</div>
                        )}
                      </div>
                    ))}

                    <form
                      onSubmit={(e) => void submitComment(e, p.id)}
                      style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 2 }}
                    >
                      {activeReply && (
                        <div style={{ fontSize: '0.72rem', color: '#F4A5B9' }}>
                          Replying to <strong>{activeReply.name}</strong>{' '}
                          <button
                            type="button"
                            className="sf-comment-meta-btn"
                            onClick={() => setReplyTo((prev) => ({ ...prev, [p.id]: null }))}
                          >
                            (Cancel)
                          </button>
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 8 }}>
                        <input
                          className="sf-input"
                          placeholder="Write a constructive comment…"
                          value={commentText[p.id] ?? ''}
                          onChange={(e) => setCommentText((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        />
                        <button type="submit" className="btn btn-secondary sa-btn-sm">
                          Post
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      {/* RIGHT COLUMN — People You May Know, Trending Tags, Upcoming Events */}
      <aside className="sf-col sf-sticky" aria-label="Discovery sidebar">
        <div className="sf-card">
          <h4 className="sf-card-title">People You May Know</h4>
          {!meta || meta.suggestedUsers.length === 0 ? (
            <div style={{ fontSize: '0.78rem', color: '#9CB6BA' }}>
              No new suggestions right now.
            </div>
          ) : (
            meta.suggestedUsers.map((u) => (
              <div key={u.userId} className="sf-user-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <div className="sf-avatar-sm" style={{ width: 32, height: 32, fontSize: '0.72rem' }}>
                    {initialsOf(u.fullName)}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {u.fullName}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: '#9CB6BA' }}>
                      {u.classLabel ? `Class ${u.classLabel}` : u.schoolName}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className={`sf-follow-btn ${u.isFollowing ? 'following' : ''}`}
                  onClick={() => void toggleFollow(u.userId)}
                >
                  {u.isFollowing ? 'Following' : 'Follow'}
                </button>
              </div>
            ))
          )}
        </div>

        <div className="sf-card">
          <h4 className="sf-card-title">Trending Topics</h4>
          {!meta || meta.trendingTags.length === 0 ? (
            <div style={{ fontSize: '0.78rem', color: '#9CB6BA' }}>
              Use <span style={{ color: '#F4A5B9' }}>#hashtags</span> in posts to start trending topics.
            </div>
          ) : (
            meta.trendingTags.map((t) => (
              <button
                key={t.tag}
                type="button"
                className="sf-trend-row"
                onClick={() => setSearch(`#${t.tag}`)}
              >
                <span style={{ color: '#F4A5B9' }}>#{t.tag}</span>
                <span style={{ fontSize: '0.72rem', color: '#9CB6BA' }}>
                  {t.count} {t.count === 1 ? 'post' : 'posts'}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="sf-card">
          <h4 className="sf-card-title">Upcoming Events</h4>
          {!meta || meta.upcomingEvents.length === 0 ? (
            <div style={{ fontSize: '0.78rem', color: '#9CB6BA' }}>
              No upcoming school events scheduled.
            </div>
          ) : (
            meta.upcomingEvents.map((ev) => (
              <div key={ev.id} className="sf-event-row">
                <div style={{ fontSize: '0.81rem', fontWeight: 700, color: '#FFFFFF' }}>{ev.name}</div>
                <div style={{ fontSize: '0.71rem', color: '#9CB6BA' }}>
                  {ev.category} · {formatDate(ev.startDate)}
                </div>
              </div>
            ))
          )}
        </div>
      </aside>

      {skillfolioPost && (
        <Modal title="Add Social Post to Skillfolio" onClose={() => setSkillfolioPost(null)}>
          <form onSubmit={(e) => void confirmAddToSkillfolio(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#B2C6C5' }}>
              Create a structured project draft or link this post to an existing project. Likes and engagement remain on Social Feed and do not verify projects.
            </p>
            <div className="sa-field">
              <label>Action</label>
              <select className="sa-select" value={sfForm.mode} onChange={(e) => setSfForm((f) => ({ ...f, mode: e.target.value as 'CREATE_NEW' | 'LINK_EXISTING' }))}>
                <option value="CREATE_NEW">Save as New Skillfolio Project Draft</option>
                <option value="LINK_EXISTING" disabled={sfProjects.length === 0}>Link to Existing Skillfolio Project</option>
              </select>
            </div>
            {sfForm.mode === 'CREATE_NEW' ? (
              <>
                <div className="sa-field">
                  <label>Project Title *</label>
                  <input className="sa-input" required value={sfForm.title} onChange={(e) => setSfForm((f) => ({ ...f, title: e.target.value }))} />
                </div>
                <div className="sa-field">
                  <label>Category</label>
                  <select className="sa-select" value={sfForm.category} onChange={(e) => setSfForm((f) => ({ ...f, category: e.target.value }))}>
                    {sfCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </>
            ) : (
              <div className="sa-field">
                <label>Existing Project *</label>
                <select className="sa-select" required value={sfForm.existingProjectId} onChange={(e) => setSfForm((f) => ({ ...f, existingProjectId: e.target.value }))}>
                  {sfProjects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              {onNavigateSkillfolio && (
                <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => { setSkillfolioPost(null); onNavigateSkillfolio(); }}>
                  Open Skillfolio
                </button>
              )}
              <button type="submit" className="btn btn-primary sa-btn-sm" disabled={sfSaving}>
                {sfSaving ? 'Saving...' : 'Add to Skillfolio'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
