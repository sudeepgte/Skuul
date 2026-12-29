import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Aperture,
  Bell,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clapperboard,
  Copy,
  Eye,
  Film,
  Heart,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Plus,
  PlusSquare,
  Search,
  Send,
  Sparkles,
  Tag,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { SocialFeedSubpage } from '../../pages/StudentDashboard';
import { refreshAccessToken } from '../../auth/authClient';
import { apiRequest } from '../../school-admin/api';
import { Modal, formatDate } from '../../school-admin/components/ui';
import './social-feed.css';

interface MediaMeta {
  id: string;
  mimeType: string;
  originalName: string;
  viewUrl: string;
  isVideo: boolean;
  isAudio: boolean;
  isImage: boolean;
}

interface SocialCategory {
  id: string;
  name: string;
  slug: string;
}

interface FeedComment {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string | null;
  parentId: string | null;
  content: string;
  isPinned: boolean;
  isMine: boolean;
  likesCount: number;
  isLiked: boolean;
  editedAt: string | null;
  createdAt: string;
}

type RelationStatus =
  | 'SELF'
  | 'MUTUAL'
  | 'FOLLOWING'
  | 'FOLLOW_BACK'
  | 'INCOMING_REQUEST'
  | 'REQUESTED'
  | 'NONE';

interface ConnectionUser {
  id: string;
  userId?: string;
  requestId?: string;
  fullName: string;
  username: string | null;
  avatarFileId?: string | null;
  schoolName?: string | null;
  studentClass?: string | null;
  isPrivate?: boolean;
  hasActiveStory?: boolean;
  relationStatus?: RelationStatus;
  isFollowing?: boolean;
  followsMe?: boolean;
  incomingRequestId?: string | null;
  outgoingRequestId?: string | null;
  canMessage?: boolean;
  createdAt?: string;
}

interface OtherStudentProfile {
  id: string;
  fullName: string;
  username: string | null;
  bio: string | null;
  avatarFileId?: string | null;
  schoolName: string;
  studentClass: string | null;
  isPrivate: boolean;
  isSelf: boolean;
  canViewContent: boolean;
  canMessage: boolean;
  hasActiveStory: boolean;
  relationStatus: RelationStatus;
  isFollowing: boolean;
  followsMe: boolean;
  incomingRequestId: string | null;
  outgoingRequestId: string | null;
  postsCount: number;
  reelsCount: number;
  followersCount: number;
  followingCount: number;
  posts: { id: string; postType: string; content: string; mediaFileIds: string[]; mediaFiles?: MediaMeta[]; likesCount: number; commentsCount: number; createdAt: string }[];
  reels: { id: string; videoFileId: string; coverFileId: string | null; caption: string | null; likesCount: number; commentsCount: number; createdAt: string }[];
  stories: FeedStory[];
  taggedPosts: { id: string; postType: string; content: string; mediaFileIds: string[]; mediaFiles?: MediaMeta[]; likesCount: number; commentsCount: number; createdAt: string }[];
}

interface ShareTarget {
  entityType: 'POST' | 'REEL' | 'STORY';
  entityId: string;
  authorName: string;
  captionPreview: string;
  thumbnailFileId?: string | null;
  isVideo?: boolean;
  backgroundStyle?: string | null;
  textColor?: string | null;
  shareUrl: string;
}

interface FeedPost {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string | null;
  authorAvatarFileId?: string | null;
  authorRole: string;
  authorSchool: string | null;
  authorIsPrivate?: boolean;
  authorHasActiveStory?: boolean;
  authorRelationStatus?: RelationStatus;
  authorIncomingRequestId?: string | null;
  authorOutgoingRequestId?: string | null;
  isMine: boolean;
  isFollowing: boolean;
  content: string;
  postType: string;
  mediaFileIds: string[];
  mediaFiles?: MediaMeta[];
  categoryId: string | null;
  categoryName: string | null;
  hashtags: string[];
  altText: string | null;
  visibility: string;
  allowComments: boolean;
  allowSharing: boolean;
  hideLikeCount: boolean;
  isArchived: boolean;
  isDraft: boolean;
  moderationStatus: string;
  rejectionReason: string | null;
  likesCount: number;
  commentsCount: number;
  isLiked: boolean;
  isSaved: boolean;
  createdAt: string;
  comments: FeedComment[];
}

interface ReelComment {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string | null;
  parentId: string | null;
  content: string;
  isMine: boolean;
  createdAt: string;
}

interface FeedReel {
  id: string;
  authorId: string;
  authorName?: string;
  authorUsername?: string | null;
  authorAvatarFileId?: string | null;
  isMine?: boolean;
  isFollowing?: boolean;
  authorIsPrivate?: boolean;
  authorHasActiveStory?: boolean;
  authorRelationStatus?: RelationStatus;
  authorIncomingRequestId?: string | null;
  authorOutgoingRequestId?: string | null;
  allowSharing?: boolean;
  likesCount?: number;
  commentsCount?: number;
  isLiked?: boolean;
  isSaved?: boolean;
  videoFileId: string;
  coverFileId: string | null;
  videoViewUrl?: string | null;
  coverViewUrl?: string | null;
  caption: string | null;
  audioTitle: string | null;
  hashtags: string[];
  durationSeconds: number;
  createdAt: string;
  comments?: ReelComment[];
}

interface StoryComment {
  id: string;
  authorId: string;
  authorName: string;
  parentId: string | null;
  content: string;
  isPrivate: boolean;
  isMine: boolean;
  createdAt: string;
}

interface FeedStory {
  id: string;
  authorId: string;
  authorName?: string;
  authorUsername?: string | null;
  authorAvatarFileId?: string | null;
  isMine?: boolean;
  storyType: string;
  mediaFileId: string | null;
  mediaViewUrl?: string | null;
  mediaMimeType?: string | null;
  textContent: string | null;
  textColor: string | null;
  backgroundStyle: string | null;
  expiresAt: string;
  createdAt: string;
  viewsCount?: number;
  views: { id?: string; viewerId?: string }[];
  reactions: { userId: string; emoji: string }[];
  comments?: StoryComment[];
}

function getFileCategoryForUpload(file: File): 'SOCIAL_IMAGE' | 'SOCIAL_VIDEO' | 'SOCIAL_MEDIA' {
  if (file.type.startsWith('video/')) return 'SOCIAL_VIDEO';
  if (file.type.startsWith('image/')) return 'SOCIAL_IMAGE';
  return 'SOCIAL_MEDIA';
}

async function uploadSocialFile(file: File, accessToken: string): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  form.append('category', getFileCategoryForUpload(file));
  const uploaded = await apiRequest<{ id: string }>('/files/upload', accessToken, {
    method: 'POST',
    body: form,
  });
  if (!uploaded?.id) {
    throw new Error(`Upload failed for "${file.name}". No file ID returned.`);
  }
  return uploaded.id;
}

const isUuid = (val: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

type FeedTab = 'FOR_YOU' | 'FOLLOWING' | 'SCHOOL' | 'LATEST';

function relativeTime(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(iso);
}

function AuthMedia({
  fileId,
  accessToken,
  isVideo,
  isAudio = false,
  alt,
  fit = 'cover',
  maxHeight = 460,
  onClick,
}: {
  fileId: string;
  accessToken: string;
  isVideo: boolean;
  isAudio?: boolean;
  alt: string;
  fit?: 'cover' | 'contain';
  maxHeight?: number | string;
  onClick?: () => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setSrc(null);
    setFailed(false);

    if (!fileId || !isUuid(fileId)) {
      setFailed(true);
      return;
    }

    const load = async () => {
      try {
        let res = await fetch(`/api/v1/files/${fileId}/view`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          credentials: 'include',
        });
        if (res.status === 401) {
          const refresh = await refreshAccessToken();
          if (refresh.ok) {
            res = await fetch(`/api/v1/files/${fileId}/view`, {
              headers: { Authorization: `Bearer ${refresh.accessToken}` },
              credentials: 'include',
            });
          }
        }
        if (!res.ok) {
          if (active) setFailed(true);
          return;
        }
        const blob = await res.blob();
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      } catch {
        if (active) setFailed(true);
      }
    };

    void load();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId, accessToken]);

  if (failed) {
    return (
      <div className="sf-empty" style={{ padding: 20, width: '100%' }}>
        <ImageIcon size={22} style={{ opacity: 0.6, marginBottom: 4 }} />
        <div style={{ fontSize: '0.8rem' }}>Media unavailable</div>
      </div>
    );
  }
  if (!src) {
    return <div className="sf-empty" style={{ padding: 24, width: '100%' }}>Loading media...</div>;
  }
  if (isAudio) {
    return <audio src={src} controls style={{ width: '100%' }} />;
  }
  return isVideo ? (
    <video
      src={src}
      controls
      playsInline
      style={{ width: '100%', maxHeight, borderRadius: 10, background: '#000' }}
    />
  ) : (
    <img
      src={src}
      alt={alt}
      onClick={onClick}
      style={{
        width: '100%',
        maxHeight,
        objectFit: fit,
        borderRadius: 10,
        cursor: onClick ? 'zoom-in' : 'default',
        display: 'block',
      }}
    />
  );
}

export function SocialFeedView({
  accessToken,
  onNotify,
  activeSubpage = 'feed',
  onNavigateSubpage,
  onOpenMessages,
  onNavigateSkillfolio,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  activeSubpage?: SocialFeedSubpage;
  onNavigateSubpage?: (sub: SocialFeedSubpage) => void;
  onOpenMessages?: () => void;
  onNavigateSkillfolio?: () => void;
}) {
  const [tab, setTab] = useState<FeedTab>('FOR_YOU');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [myProfile, setMyProfile] = useState<{
    id: string;
    fullName: string;
    username: string | null;
    bio: string | null;
    schoolName: string;
    isPrivate?: boolean;
    postsCount: number;
    reelsCount: number;
    activeStoriesCount?: number;
    taggedCount?: number;
    followersCount: number;
    followingCount: number;
    pendingRequestsCount?: number;
  } | null>(null);
  const [profileError, setProfileError] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editIsPrivate, setEditIsPrivate] = useState(false);
  const [centreTab, setCentreTab] = useState<'FEED' | 'MY_POSTS' | 'REELS' | 'STORIES' | 'SAVED' | 'TAGGED'>('FEED');
  const [categories, setCategories] = useState<SocialCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(false);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [reels, setReels] = useState<FeedReel[]>([]);
  const [stories, setStories] = useState<FeedStory[]>([]);
  const [loading, setLoading] = useState(true);
  const [openMenuPostId, setOpenMenuPostId] = useState<string | null>(null);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [replyingTo, setReplyingTo] = useState<Record<string, { id: string; name: string } | null>>({});
  const [mediaIndex, setMediaIndex] = useState<Record<string, number>>({});
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [suggestedStudents, setSuggestedStudents] = useState<ConnectionUser[]>([]);
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [studentSearchResults, setStudentSearchResults] = useState<ConnectionUser[]>([]);
  const [followModalOpen, setFollowModalOpen] = useState<null | 'followers' | 'following'>(null);
  const [followModalSearch, setFollowModalSearch] = useState('');
  const [studentProfileModalId, setStudentProfileModalId] = useState<string | null>(null);
  const [studentProfileData, setStudentProfileData] = useState<OtherStudentProfile | null>(null);
  const [studentProfileLoading, setStudentProfileLoading] = useState(false);
  const [studentProfileTab, setStudentProfileTab] = useState<'POSTS' | 'REELS' | 'STORIES' | 'TAGGED'>('POSTS');
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null);
  const [shareSearch, setShareSearch] = useState('');
  const [shareRecipients, setShareRecipients] = useState<{
    recentConversations: ConnectionUser[];
    following: ConnectionUser[];
    followers: ConnectionUser[];
    otherStudents: ConnectionUser[];
  }>({ recentConversations: [], following: [], followers: [], otherStudents: [] });
  const [shareSelectedIds, setShareSelectedIds] = useState<string[]>([]);
  const [shareNote, setShareNote] = useState('');
  const [shareSending, setShareSending] = useState(false);
  const [activeStory, setActiveStory] = useState<FeedStory | null>(null);
  const [activeReelIdx, setActiveReelIdx] = useState(0);
  const [reelMuted, setReelMuted] = useState(true);
  const [reelFilter, setReelFilter] = useState<'ALL' | 'MINE'>('ALL');
  const [reelCommentsOpen, setReelCommentsOpen] = useState(
    () => typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [reelCommentInput, setReelCommentInput] = useState('');
  const [reelReplyingTo, setReelReplyingTo] = useState<{ id: string; name: string } | null>(null);
  const [editingReelComment, setEditingReelComment] = useState<{ id: string; content: string } | null>(null);
  const [storyCommentsOpen, setStoryCommentsOpen] = useState(false);
  const [storyReplyInput, setStoryReplyInput] = useState('');
  const [storyCommentInput, setStoryCommentInput] = useState('');
  const [savedFilter, setSavedFilter] = useState<'ALL' | 'POSTS' | 'REELS'>('ALL');

  // Create Post state
  const [postType, setPostType] = useState<'TEXT' | 'PHOTO' | 'VIDEO' | 'ARTWORK' | 'AUDIO'>('PHOTO');
  const [caption, setCaption] = useState('');
  const [postCatId, setPostCatId] = useState('');
  const [hashtagsText, setHashtagsText] = useState('');
  const [audience, setAudience] = useState<'SCHOOL' | 'PUBLIC'>('SCHOOL');
  const [allowComments, setAllowComments] = useState(true);
  const [allowSharing, setAllowSharing] = useState(true);
  const [hideLikeCount, setHideLikeCount] = useState(false);

  // Create Reel state
  const [reelVideoFile, setReelVideoFile] = useState<{ name: string; url: string; file: File } | null>(null);
  const [storyMediaFile, setStoryMediaFile] = useState<{ name: string; url: string; type: string; file: File } | null>(null);
  const [reelCaption, setReelCaption] = useState('');
  const [reelAudio, setReelAudio] = useState('Original Audio');
  const [publishing, setPublishing] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [lightboxMedia, setLightboxMedia] = useState<{ fileId: string; isVideo: boolean; alt: string } | null>(null);

  // Create Story state
  const [storyType, setStoryType] = useState<'TEXT' | 'PHOTO' | 'VIDEO'>('TEXT');
  const [storyText, setStoryText] = useState('');
  const [storyBg, setStoryBg] = useState('linear-gradient(135deg, #0D353C, #DA7B93)');

  // Add to Skillfolio integration (from main)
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

  // My Content & Connections & Saved
  const [myTab, setMyTab] = useState('ALL');
  const [mcSearch, setMcSearch] = useState('');
  const [mcSort, setMcSort] = useState<'NEWEST' | 'OLDEST' | 'LIKED' | 'COMMENTED'>('NEWEST');
  const [mcView, setMcView] = useState<'GRID' | 'LIST'>('GRID');
  const [mcSelectedIds, setMcSelectedIds] = useState<string[]>([]);
  const [mcNewMenuOpen, setMcNewMenuOpen] = useState(false);
  const [connections, setConnections] = useState<{
    followers: ConnectionUser[];
    following: ConnectionUser[];
    incomingRequests: ConnectionUser[];
    outgoingRequests: ConnectionUser[];
    requests: ConnectionUser[];
    blocked: ConnectionUser[];
    muted: ConnectionUser[];
  }>({ followers: [], following: [], incomingRequests: [], outgoingRequests: [], requests: [], blocked: [], muted: [] });
  const [savedData, setSavedData] = useState<{
    saves: { id: string; post: FeedPost }[];
    savedReels: { id: string; reel: FeedReel }[];
    collections: { id: string; name: string }[];
  }>({
    saves: [],
    savedReels: [],
    collections: [],
  });
  const [newCollectionName, setNewCollectionName] = useState('');
  const [activityFilter, setActivityFilter] = useState('ALL');
  const [openNotifMenuId, setOpenNotifMenuId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<
    { id: string; title: string; message: string; type: string; isRead: boolean; createdAt: string }[]
  >([]);
  const [connTab, setConnTab] = useState<'followers' | 'following' | 'requests' | 'suggested' | 'blocked' | 'muted'>('followers');
  const [previewPostOpen, setPreviewPostOpen] = useState(false);
  const [createPostOpen, setCreatePostOpen] = useState(false);
  const [createReelOpen, setCreateReelOpen] = useState(false);
  const [createStoryOpen, setCreateStoryOpen] = useState(false);
  const [previewStoryOpen, setPreviewStoryOpen] = useState(false);
  const [storyTextColor, setStoryTextColor] = useState('#FFFFFF');
  const [storyTextAlign, setStoryTextAlign] = useState<'left' | 'center' | 'right'>('center');
  const [storyAllowReplies, setStoryAllowReplies] = useState(true);
  const [storyAllowReactions, setStoryAllowReactions] = useState(true);
  const [previewReelOpen, setPreviewReelOpen] = useState(false);
  const [reelDuration, setReelDuration] = useState(15);
  const [reelHashtags, setReelHashtags] = useState('');
  const [reelAllowComments, setReelAllowComments] = useState(true);
  const [reelAllowSharing, setReelAllowSharing] = useState(true);
  const [reelShowInFeed, setReelShowInFeed] = useState(true);
  const [activeCreateMediaIdx, setActiveCreateMediaIdx] = useState(0);
  const [mediaFiles, setMediaFiles] = useState<{ name: string; url: string; type: string; file?: File }[]>([]);
  const [tagStudentsText, setTagStudentsText] = useState('');
  const [taggedStudents, setTaggedStudents] = useState<{ id: string; fullName: string; username: string | null }[]>([]);
  const [tagSuggestions, setTagSuggestions] = useState<{ id: string; fullName: string; username: string | null }[]>([]);

  const go = (sub: SocialFeedSubpage) => onNavigateSubpage?.(sub);

  const loadMyProfile = useCallback(async () => {
    setProfileError(false);
    try {
      const res = await apiRequest<NonNullable<typeof myProfile> | { data?: NonNullable<typeof myProfile> }>(
        '/social/profile',
        accessToken,
      );
      const p = (res && 'data' in res && res.data ? res.data : res) as NonNullable<typeof myProfile>;
      if (p && p.fullName) {
        setMyProfile(p);
        setEditName(p.fullName);
        setEditUsername(p.username ?? '');
        setEditBio(p.bio ?? '');
        setEditIsPrivate(Boolean(p.isPrivate));
      } else {
        setProfileError(true);
      }
    } catch {
      setProfileError(true);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadMyProfile();
  }, [loadMyProfile]);

  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoriesError(false);
    try {
      const catsRes = await apiRequest<SocialCategory[] | { data?: SocialCategory[] }>('/social/categories', accessToken);
      const list = Array.isArray(catsRes)
        ? catsRes
        : Array.isArray(catsRes?.data)
          ? catsRes.data
          : [];
      setCategories(list);
    } catch {
      setCategoriesError(true);
    } finally {
      setCategoriesLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const loadFeedData = useCallback(async () => {
    setLoading(true);
    try {
      const isMyPosts = activeSubpage === 'my-content' || centreTab === 'MY_POSTS';
      const isTagged = centreTab === 'TAGGED' && activeSubpage !== 'my-content';
      const [postsRes, storiesRes, reelsRes] = await Promise.all([
        apiRequest<{ items: FeedPost[] }>(
          `/social/posts?tab=${tab}${categoryId ? `&categoryId=${categoryId}` : ''}${
            search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ''
          }${isTagged ? '&myTab=TAGGED' : isMyPosts ? `&myTab=${myTab}` : ''}`,
          accessToken,
        ),
        apiRequest<FeedStory[]>('/social/stories', accessToken),
        apiRequest<FeedReel[]>('/social/reels', accessToken),
      ]);
      const rawPosts = (postsRes as { data?: { items?: FeedPost[] }; items?: FeedPost[] });
      const postItems = Array.isArray(rawPosts?.items)
        ? rawPosts.items
        : Array.isArray(rawPosts?.data?.items)
          ? rawPosts.data.items
          : [];
      const rawStories = storiesRes as FeedStory[] | { data?: FeedStory[] };
      const storyItems = Array.isArray(rawStories)
        ? rawStories
        : Array.isArray(rawStories?.data)
          ? rawStories.data
          : [];
      const rawReels = reelsRes as FeedReel[] | { data?: FeedReel[] };
      const reelItems = Array.isArray(rawReels)
        ? rawReels
        : Array.isArray(rawReels?.data)
          ? rawReels.data
          : [];
      setPosts(postItems);
      setStories(storyItems);
      setReels(reelItems);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load social feed', 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, tab, categoryId, search, activeSubpage, centreTab, myTab, onNotify]);

  useEffect(() => {
    void loadFeedData();
  }, [loadFeedData]);

  const loadSavedData = useCallback(async () => {
    try {
      const res = await apiRequest<typeof savedData | { data?: typeof savedData }>('/social/saved', accessToken);
      const unwrapped = (res && 'data' in res && res.data ? res.data : res) as typeof savedData;
      setSavedData({
        saves: Array.isArray(unwrapped?.saves) ? unwrapped.saves : [],
        savedReels: Array.isArray(unwrapped?.savedReels) ? unwrapped.savedReels : [],
        collections: Array.isArray(unwrapped?.collections) ? unwrapped.collections : [],
      });
    } catch {
      // ignore transient error
    }
  }, [accessToken]);

  const loadConnections = useCallback(async () => {
    try {
      const res = await apiRequest<typeof connections | { data?: typeof connections }>('/social/connections', accessToken);
      const u = (res && 'data' in res && res.data ? res.data : res) as typeof connections;
      setConnections({
        followers: Array.isArray(u?.followers) ? u.followers : [],
        following: Array.isArray(u?.following) ? u.following : [],
        incomingRequests: Array.isArray(u?.incomingRequests) ? u.incomingRequests : Array.isArray(u?.requests) ? u.requests : [],
        outgoingRequests: Array.isArray(u?.outgoingRequests) ? u.outgoingRequests : [],
        requests: Array.isArray(u?.incomingRequests) ? u.incomingRequests : Array.isArray(u?.requests) ? u.requests : [],
        blocked: Array.isArray(u?.blocked) ? u.blocked : [],
        muted: Array.isArray(u?.muted) ? u.muted : [],
      });
    } catch {
      // ignore transient error
    }
  }, [accessToken]);

  useEffect(() => {
    if (activeSubpage === 'connections' || activeSubpage === 'activity' || followModalOpen) {
      void loadConnections();
    }
    if (activeSubpage === 'saved' || centreTab === 'SAVED') {
      void loadSavedData();
    }
    if (activeSubpage === 'activity') {
      apiRequest<{ items: typeof notifications }>('/notifications?limit=30', accessToken)
        .then((res) => setNotifications(res.items ?? []))
        .catch(() => {});
    }
  }, [activeSubpage, centreTab, followModalOpen, accessToken, loadSavedData, loadConnections]);

  async function toggleLike(postId: string) {
    try {
      await apiRequest(`/social/posts/${postId}/like`, accessToken, { method: 'POST' });
      await loadFeedData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to like post', 'error');
    }
  }

  async function toggleSave(postId: string) {
    try {
      await apiRequest(`/social/saved/${postId}`, accessToken, { method: 'POST' });
      await Promise.all([loadFeedData(), loadSavedData()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save post', 'error');
    }
  }

  const loadSuggestedStudents = useCallback(async () => {
    try {
      const res = await apiRequest<typeof suggestedStudents | { data?: typeof suggestedStudents }>(
        '/social/suggested-students',
        accessToken,
      );
      const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      setSuggestedStudents(list);
    } catch {
      // ignore transient error
    }
  }, [accessToken]);

  useEffect(() => {
    void loadSuggestedStudents();
  }, [loadSuggestedStudents]);

  useEffect(() => {
    const q = studentSearchQuery.trim();
    if (!q) {
      setStudentSearchResults([]);
      return;
    }
    const handle = window.setTimeout(() => {
      apiRequest<ConnectionUser[] | { data?: ConnectionUser[] }>(
        `/social/students/search?q=${encodeURIComponent(q)}`,
        accessToken,
      )
        .then((res) => {
          const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
          setStudentSearchResults(list);
        })
        .catch(() => setStudentSearchResults([]));
    }, 250);
    return () => window.clearTimeout(handle);
  }, [studentSearchQuery, accessToken]);

  const loadOtherStudentProfile = useCallback(async (userId: string) => {
    setStudentProfileLoading(true);
    try {
      const res = await apiRequest<OtherStudentProfile | { data?: OtherStudentProfile }>(
        `/social/profile/${userId}`,
        accessToken,
      );
      const unwrapped = (res && 'data' in res && res.data ? res.data : res) as OtherStudentProfile;
      setStudentProfileData(unwrapped);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load student profile', 'error');
      setStudentProfileModalId(null);
    } finally {
      setStudentProfileLoading(false);
    }
  }, [accessToken, onNotify]);

  function openStudentProfile(userId: string) {
    if (!userId || userId === myProfile?.id) {
      go('feed');
      setCentreTab('MY_POSTS');
      return;
    }
    setStudentProfileTab('POSTS');
    setStudentProfileData(null);
    setStudentProfileModalId(userId);
    void loadOtherStudentProfile(userId);
  }

  async function refreshSocialState(affectedUserId?: string) {
    await Promise.all([
      loadFeedData(),
      loadSuggestedStudents(),
      loadMyProfile(),
      loadConnections(),
    ]);
    if (studentProfileModalId && (!affectedUserId || affectedUserId === studentProfileModalId)) {
      await loadOtherStudentProfile(studentProfileModalId);
    }
    if (studentSearchQuery.trim()) {
      const res = await apiRequest<ConnectionUser[] | { data?: ConnectionUser[] }>(
        `/social/students/search?q=${encodeURIComponent(studentSearchQuery.trim())}`,
        accessToken,
      ).catch(() => null);
      if (res) {
        setStudentSearchResults(Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : []);
      }
    }
  }

  async function toggleFollow(userId: string) {
    try {
      const res = await apiRequest<{
        following?: boolean;
        requested?: boolean;
        relationStatus?: RelationStatus;
        data?: { following?: boolean; requested?: boolean; relationStatus?: RelationStatus };
      }>(`/social/follow/${userId}`, accessToken, { method: 'POST' });
      const payload = res?.data ?? res;
      if (payload?.requested) {
        onNotify('Follow request sent!', 'success');
      } else if (payload?.relationStatus === 'MUTUAL') {
        onNotify('You are now following each other!', 'success');
      }
      await refreshSocialState(userId);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update follow', 'error');
    }
  }

  async function respondFollowRequest(requestId: string, action: 'ACCEPT' | 'REJECT') {
    try {
      await apiRequest(`/social/follow-requests/${requestId}/respond`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      onNotify(action === 'ACCEPT' ? 'Follow request accepted!' : 'Follow request deleted.', 'success');
      await refreshSocialState();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update follow request', 'error');
    }
  }

  async function cancelFollowRequest(requestId: string) {
    try {
      await apiRequest(`/social/follow-requests/${requestId}`, accessToken, { method: 'DELETE' });
      onNotify('Follow request cancelled.', 'success');
      await refreshSocialState();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to cancel request', 'error');
    }
  }

  async function removeFollower(followerId: string) {
    if (!window.confirm('Remove this follower from your list?')) return;
    try {
      await apiRequest(`/social/followers/${followerId}`, accessToken, { method: 'DELETE' });
      onNotify('Follower removed.', 'success');
      await refreshSocialState(followerId);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to remove follower', 'error');
    }
  }

  async function startMessageWithStudent(userId: string) {
    try {
      await apiRequest('/student-portal/messages/conversations', accessToken, {
        method: 'POST',
        body: JSON.stringify({ type: 'DIRECT', memberUserIds: [userId] }),
      });
      setStudentProfileModalId(null);
      if (onOpenMessages) {
        onOpenMessages();
      } else {
        onNotify('Direct conversation ready in Messages!', 'success');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to start message with this student', 'error');
    }
  }

  const loadShareRecipients = useCallback(async (q: string) => {
    try {
      const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
      const res = await apiRequest<typeof shareRecipients | { data?: typeof shareRecipients }>(
        `/social/share/recipients${qs}`,
        accessToken,
      );
      const u = (res && 'data' in res && res.data ? res.data : res) as typeof shareRecipients;
      setShareRecipients({
        recentConversations: Array.isArray(u?.recentConversations) ? u.recentConversations : [],
        following: Array.isArray(u?.following) ? u.following : [],
        followers: Array.isArray(u?.followers) ? u.followers : [],
        otherStudents: Array.isArray(u?.otherStudents) ? u.otherStudents : [],
      });
    } catch {
      // ignore transient error
    }
  }, [accessToken]);

  useEffect(() => {
    if (!shareTarget) return;
    const handle = window.setTimeout(() => {
      void loadShareRecipients(shareSearch);
    }, 200);
    return () => window.clearTimeout(handle);
  }, [shareTarget, shareSearch, loadShareRecipients]);

  function openShareModal(target: ShareTarget) {
    setShareTarget(target);
    setShareSearch('');
    setShareSelectedIds([]);
    setShareNote('');
  }

  async function submitShare() {
    if (!shareTarget || shareSelectedIds.length === 0 || shareSending) return;
    setShareSending(true);
    try {
      const res = await apiRequest<{
        sentCount?: number;
        failed?: { recipientId: string; reason: string }[];
        data?: { sentCount?: number; failed?: { recipientId: string; reason: string }[] };
      }>('/social/share', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          entityType: shareTarget.entityType,
          entityId: shareTarget.entityId,
          recipientIds: shareSelectedIds,
          message: shareNote.trim() || undefined,
        }),
      });
      const payload = res?.data ?? res;
      const sent = payload?.sentCount ?? shareSelectedIds.length;
      const failedCount = payload?.failed?.length ?? 0;
      onNotify(
        failedCount > 0
          ? `Sent to ${sent} student(s). ${failedCount} could not receive this content.`
          : `Sent to ${sent} student${sent === 1 ? '' : 's'} in Messages!`,
        'success',
      );
      setShareTarget(null);
      setShareSelectedIds([]);
      setShareNote('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to share content', 'error');
    } finally {
      setShareSending(false);
    }
  }

  function renderRelationButton(
    targetUserId: string,
    status: RelationStatus | undefined,
    opts?: {
      isFollowing?: boolean;
      incomingRequestId?: string | null;
      outgoingRequestId?: string | null;
      compact?: boolean;
    },
  ) {
    const effectiveStatus: RelationStatus =
      status ?? (opts?.isFollowing ? 'FOLLOWING' : 'NONE');
    if (effectiveStatus === 'SELF' || targetUserId === myProfile?.id) return null;

    if (effectiveStatus === 'INCOMING_REQUEST' && opts?.incomingRequestId) {
      return (
        <div className="sf-rel-pair">
          <button
            type="button"
            className="sf-follow-btn"
            onClick={(e) => {
              e.stopPropagation();
              void respondFollowRequest(opts.incomingRequestId!, 'ACCEPT');
            }}
          >
            Confirm
          </button>
          <button
            type="button"
            className="sf-follow-btn outline"
            onClick={(e) => {
              e.stopPropagation();
              void respondFollowRequest(opts.incomingRequestId!, 'REJECT');
            }}
          >
            Delete
          </button>
        </div>
      );
    }

    if (effectiveStatus === 'FOLLOWING' || effectiveStatus === 'MUTUAL') {
      return (
        <button
          type="button"
          className="sf-follow-btn following"
          onClick={(e) => {
            e.stopPropagation();
            void toggleFollow(targetUserId);
          }}
        >
          {!opts?.compact && <Check size={13} />} Following
        </button>
      );
    }

    if (effectiveStatus === 'REQUESTED') {
      return (
        <button
          type="button"
          className="sf-follow-btn requested"
          title="Click to cancel follow request"
          onClick={(e) => {
            e.stopPropagation();
            if (opts?.outgoingRequestId) void cancelFollowRequest(opts.outgoingRequestId);
            else void toggleFollow(targetUserId);
          }}
        >
          Requested
        </button>
      );
    }

    if (effectiveStatus === 'FOLLOW_BACK') {
      return (
        <button
          type="button"
          className="sf-follow-btn follow-back"
          onClick={(e) => {
            e.stopPropagation();
            void toggleFollow(targetUserId);
          }}
        >
          {!opts?.compact && <UserPlus size={13} />} Follow Back
        </button>
      );
    }

    return (
      <button
        type="button"
        className="sf-follow-btn"
        onClick={(e) => {
          e.stopPropagation();
          void toggleFollow(targetUserId);
        }}
      >
        Follow
      </button>
    );
  }

  async function toggleCommentLike(commentId: string) {
    try {
      await apiRequest(`/social/comments/${commentId}/like`, accessToken, { method: 'POST' });
      await loadFeedData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to like comment', 'error');
    }
  }

  async function deleteComment(commentId: string) {
    if (!window.confirm('Delete this comment?')) return;
    try {
      await apiRequest(`/social/comments/${commentId}`, accessToken, { method: 'DELETE' });
      onNotify('Comment deleted.', 'success');
      await loadFeedData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete comment', 'error');
    }
  }

  async function openStoryViewer(story: FeedStory) {
    setActiveStory(story);
    try {
      await apiRequest(`/social/stories/${story.id}/view`, accessToken, { method: 'POST' });
    } catch {
      // ignore
    }
  }

  async function reactToStory(storyId: string, emoji: string) {
    try {
      await apiRequest(`/social/stories/${storyId}/react`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      });
      await loadFeedData();
      setActiveStory((cur) => {
        if (!cur || cur.id !== storyId) return cur;
        const myId = myProfile?.id;
        const others = cur.reactions.filter((r) => r.userId !== myId);
        const already = cur.reactions.find((r) => r.userId === myId && r.emoji === emoji);
        return {
          ...cur,
          reactions: already || !myId ? others : [...others, { userId: myId, emoji }],
        };
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to react to story', 'error');
    }
  }

  async function deleteStory(storyId: string) {
    if (!window.confirm('Delete this story?')) return;
    try {
      await apiRequest(`/social/stories/${storyId}`, accessToken, { method: 'DELETE' });
      setActiveStory(null);
      onNotify('Story deleted.', 'success');
      await loadFeedData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete story', 'error');
    }
  }

  async function toggleReelLike(reelId: string) {
    try {
      await apiRequest(`/social/reels/${reelId}/like`, accessToken, { method: 'POST' });
      await loadFeedData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to like reel', 'error');
    }
  }

  async function toggleReelSave(reelId: string) {
    try {
      await apiRequest(`/social/reels/${reelId}/save`, accessToken, { method: 'POST' });
      await Promise.all([loadFeedData(), loadSavedData()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save reel', 'error');
    }
  }

  async function submitReelComment(reelId: string, e: FormEvent) {
    e.preventDefault();
    const content = reelCommentInput.trim();
    if (!content) return;
    try {
      await apiRequest(`/social/reels/${reelId}/comments`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ content, parentId: reelReplyingTo?.id ?? undefined }),
      });
      setReelCommentInput('');
      setReelReplyingTo(null);
      await loadFeedData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to post comment', 'error');
    }
  }

  async function saveReelCommentEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingReelComment || !editingReelComment.content.trim()) return;
    try {
      await apiRequest(`/social/reels/comments/${editingReelComment.id}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ content: editingReelComment.content.trim() }),
      });
      setEditingReelComment(null);
      onNotify('Comment updated.', 'success');
      await loadFeedData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to edit comment', 'error');
    }
  }

  async function deleteReelComment(commentId: string) {
    if (!window.confirm('Delete this reel comment?')) return;
    try {
      await apiRequest(`/social/reels/comments/${commentId}`, accessToken, { method: 'DELETE' });
      await loadFeedData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete comment', 'error');
    }
  }

  async function deleteReel(reelId: string) {
    if (!window.confirm('Delete this reel?')) return;
    try {
      await apiRequest(`/social/reels/${reelId}`, accessToken, { method: 'DELETE' });
      setActiveReelIdx(0);
      onNotify('Reel deleted.', 'success');
      await Promise.all([loadFeedData(), loadMyProfile()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete reel', 'error');
    }
  }

  async function submitStoryReply(storyId: string, isPrivate: boolean, e: FormEvent) {
    e.preventDefault();
    const content = (isPrivate ? storyReplyInput : storyCommentInput).trim();
    if (!content) return;
    try {
      await apiRequest(`/social/stories/${storyId}/comments`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ content, isPrivate }),
      });
      if (isPrivate) setStoryReplyInput('');
      else setStoryCommentInput('');
      onNotify(isPrivate ? 'Reply sent privately to creator.' : 'Comment added to story.', 'success');
      const res = await apiRequest<FeedStory[] | { data?: FeedStory[] }>('/social/stories', accessToken);
      const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      setStories(list);
      const updated = list.find((s) => s.id === storyId);
      if (updated) setActiveStory(updated);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send reply', 'error');
    }
  }

  // ---- Shared Immersive 9:16 Story Viewer ----
  function renderStoryViewerModal() {
    if (!activeStory) return null;
    const authorStories = stories.filter((s) => s.authorId === activeStory.authorId);
    const sIdx = Math.max(0, authorStories.findIndex((s) => s.id === activeStory.id));
    const hasPrev = sIdx > 0;
    const hasNext = sIdx < authorStories.length - 1;
    const myLike = activeStory.reactions.some((r) => r.userId === myProfile?.id && r.emoji === '❤️');
    const commentsList = activeStory.comments ?? [];

    return (
      <div className="sf-sv-backdrop" onClick={() => { setActiveStory(null); setStoryCommentsOpen(false); }}>
        <button
          type="button"
          className="sf-sv-outer-arrow"
          disabled={!hasPrev}
          aria-label="Previous story"
          onClick={(e) => { e.stopPropagation(); if (hasPrev) void openStoryViewer(authorStories[sIdx - 1]); }}
        >
          <ChevronLeft size={20} />
        </button>

        <div
          className="sf-sv-canvas"
          style={{ background: activeStory.backgroundStyle || '#0D353C', color: activeStory.textColor || '#FFF' }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header Overlay */}
          <div className="sf-sv-header">
            <div className="sf-story-progress-row">
              {authorStories.map((st, i) => (
                <div key={st.id} className={`sf-story-progress-seg ${i < sIdx ? 'done' : i === sIdx ? 'active' : ''}`} />
              ))}
            </div>
            <div className="sf-sv-header-row">
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, cursor: 'pointer' }}
                  onClick={() => {
                    setActiveStory(null);
                    setStoryCommentsOpen(false);
                    openStudentProfile(activeStory.authorId);
                  }}
                >
                  <div className="sf-avatar-sm" style={{ width: 34, height: 34, fontSize: '0.8rem' }}>
                    {(activeStory.authorName ?? 'S').slice(0, 1).toUpperCase()}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {activeStory.authorName ?? 'Student'}
                    </div>
                    <div style={{ fontSize: '0.72rem', opacity: 0.85, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      {relativeTime(activeStory.createdAt)}
                      {activeStory.isMine && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <Eye size={11} /> {activeStory.viewsCount ?? 0}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                {activeStory.isMine && (
                  <button type="button" className="sf-icon-btn" style={{ color: '#FFF' }} onClick={() => deleteStory(activeStory.id)} aria-label="Delete story">
                    <Trash2 size={17} />
                  </button>
                )}
                <button type="button" className="sf-icon-btn" style={{ color: '#FFF', fontSize: '1.3rem' }} onClick={() => { setActiveStory(null); setStoryCommentsOpen(false); }} aria-label="Close story">
                  ×
                </button>
              </div>
            </div>
          </div>

          {/* Main Vertical Media Layer */}
          <div className="sf-sv-media-layer">
            {activeStory.mediaFileId ? (
              <AuthMedia
                fileId={activeStory.mediaFileId}
                accessToken={accessToken}
                isVideo={activeStory.storyType === 'VIDEO' || Boolean(activeStory.mediaMimeType?.startsWith('video/'))}
                alt={activeStory.textContent || 'Story'}
                fit="contain"
                maxHeight="100%"
              />
            ) : null}
            {activeStory.textContent && (
              <p style={{ margin: activeStory.mediaFileId ? '10px 0 0' : 0, fontSize: activeStory.mediaFileId ? '0.96rem' : '1.35rem', fontWeight: 700, textShadow: '0 2px 10px rgba(0,0,0,0.45)', wordBreak: 'break-word' }}>
                {activeStory.textContent}
              </p>
            )}
          </div>

          {/* Footer Reactions & Reply */}
          <div className="sf-sv-footer">
            <div className="sf-story-reactions">
              {['❤️', '🔥', '👏', '😍', '🙌', '🎉'].map((emoji) => {
                const mine = activeStory.reactions.some((r) => r.userId === myProfile?.id && r.emoji === emoji);
                return (
                  <button key={emoji} type="button" className={mine ? 'active' : ''} onClick={() => reactToStory(activeStory.id, emoji)}>
                    {emoji}
                  </button>
                );
              })}
            </div>
            <form className="sf-story-bottom-bar" onSubmit={(e) => submitStoryReply(activeStory.id, true, e)}>
              <input
                type="text"
                value={storyReplyInput}
                onChange={(e) => setStoryReplyInput(e.target.value)}
                placeholder="Reply privately to story..."
              />
              <button type="button" className="sf-icon-btn" style={{ color: '#FFF' }} onClick={() => reactToStory(activeStory.id, '❤️')} aria-label="Like story">
                <Heart size={20} fill={myLike ? '#DA7B93' : 'none'} color={myLike ? '#DA7B93' : '#FFF'} />
              </button>
              <button type="button" className="sf-icon-btn" style={{ color: storyCommentsOpen ? '#DA7B93' : '#FFF' }} onClick={() => setStoryCommentsOpen((o) => !o)} aria-label="Story comments">
                <MessageCircle size={20} />
              </button>
              <button
                type="button"
                className="sf-icon-btn"
                style={{ color: '#FFF' }}
                onClick={() =>
                  openShareModal({
                    entityType: 'STORY',
                    entityId: activeStory.id,
                    authorName: activeStory.authorName ?? 'Student',
                    captionPreview: activeStory.textContent || 'Active story',
                    thumbnailFileId: activeStory.mediaFileId,
                    isVideo: activeStory.storyType === 'VIDEO',
                    backgroundStyle: activeStory.backgroundStyle,
                    textColor: activeStory.textColor,
                    shareUrl: `${window.location.origin}/student/feed/stories#story-${activeStory.id}`,
                  })
                }
                aria-label="Share story"
              >
                <Send size={18} />
              </button>
              <button type="submit" className="sf-story-send-btn" aria-label="Send story reply">
                <Send size={15} />
              </button>
            </form>
          </div>
        </div>

        <button
          type="button"
          className="sf-sv-outer-arrow"
          disabled={!hasNext}
          aria-label="Next story"
          onClick={(e) => { e.stopPropagation(); if (hasNext) void openStoryViewer(authorStories[sIdx + 1]); }}
        >
          <ChevronRight size={20} />
        </button>

        {/* Right-Side Comments & Insights Panel */}
        {storyCommentsOpen && (
          <div className="sf-sv-side-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sf-subpage-header" style={{ marginBottom: 4, borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: 8 }}>
              <strong style={{ fontSize: '0.94rem' }}>Comments ({commentsList.length})</strong>
              <button type="button" className="sf-icon-btn" onClick={() => setStoryCommentsOpen(false)}>×</button>
            </div>
            <div className="sf-reel-comments-scroll">
              {commentsList.length === 0 ? (
                <div className="sf-empty" style={{ padding: 18 }}>No comments or replies yet.</div>
              ) : (
                commentsList.map((sc) => (
                  <div key={sc.id} className="sf-comment-row">
                    <div style={{ display: 'flex', gap: 8, minWidth: 0 }}>
                      <div className="sf-avatar-sm" style={{ width: 28, height: 28, fontSize: '0.72rem' }}>
                        {sc.authorName.slice(0, 1).toUpperCase()}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div>
                          <strong>{sc.authorName}</strong>{' '}
                          {sc.isPrivate && <span style={{ color: '#F6A6BA', fontSize: '0.68rem' }}>(private) </span>}
                          <span className="sf-muted" style={{ fontSize: '0.68rem' }}>{relativeTime(sc.createdAt)}</span>
                        </div>
                        <div style={{ wordBreak: 'break-word', marginTop: 2 }}>{sc.content}</div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
            <form className="sf-comment-input-row" onSubmit={(e) => submitStoryReply(activeStory.id, false, e)}>
              <input
                type="text"
                value={storyCommentInput}
                onChange={(e) => setStoryCommentInput(e.target.value)}
                placeholder="Add a comment..."
              />
              <button type="submit" aria-label="Post story comment"><Send size={14} /></button>
            </form>
            {activeStory.isMine && (
              <div className="sf-sv-insights">
                <div className="sf-sv-insight-tile"><strong>{activeStory.viewsCount ?? 0}</strong><span>Viewers</span></div>
                <div className="sf-sv-insight-tile"><strong>{activeStory.reactions.length}</strong><span>Reactions</span></div>
                <div className="sf-sv-insight-tile"><strong>{commentsList.length}</strong><span>Replies</span></div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  function renderFollowersFollowingModal() {
    if (!followModalOpen) return null;
    const rawList = followModalOpen === 'followers' ? connections.followers : connections.following;
    const q = followModalSearch.trim().toLowerCase();
    const list = rawList.filter((u) => {
      if (!q) return true;
      return `${u.fullName} ${u.username ?? ''} ${u.schoolName ?? ''}`.toLowerCase().includes(q);
    });
    return (
      <div className="sf-modal-backdrop" onClick={() => setFollowModalOpen(null)}>
        <div className="sf-social-modal" onClick={(e) => e.stopPropagation()}>
          <div className="sf-social-modal-head">
            <div className="sf-social-modal-tabs">
              <button
                type="button"
                className={followModalOpen === 'followers' ? 'active' : ''}
                onClick={() => setFollowModalOpen('followers')}
              >
                Followers ({myProfile?.followersCount ?? connections.followers.length})
              </button>
              <button
                type="button"
                className={followModalOpen === 'following' ? 'active' : ''}
                onClick={() => setFollowModalOpen('following')}
              >
                Following ({myProfile?.followingCount ?? connections.following.length})
              </button>
            </div>
            <button type="button" className="sf-icon-btn" onClick={() => setFollowModalOpen(null)} aria-label="Close">×</button>
          </div>
          <div className="sf-social-modal-search">
            <Search size={15} />
            <input
              type="search"
              value={followModalSearch}
              onChange={(e) => setFollowModalSearch(e.target.value)}
              placeholder={`Search ${followModalOpen}...`}
            />
          </div>
          <div className="sf-social-modal-body">
            {list.length === 0 ? (
              <div className="sf-empty" style={{ padding: 28 }}>
                {q ? 'No matching students found.' : `No ${followModalOpen} yet.`}
              </div>
            ) : (
              list.map((u) => {
                const uid = u.userId ?? u.id;
                return (
                  <div key={u.id} className="sf-conn-row">
                    <div
                      className="sf-conn-person"
                      onClick={() => {
                        setFollowModalOpen(null);
                        openStudentProfile(uid);
                      }}
                    >
                      <div className={`sf-avatar-sm ${u.hasActiveStory ? 'has-story' : ''}`}>
                        {(u.fullName || 'S').slice(0, 1).toUpperCase()}
                      </div>
                      <div className="sf-conn-meta">
                        <strong>{u.fullName}</strong>
                        <span>
                          {u.username ? `@${u.username}` : (u.schoolName ?? 'Student')}
                          {u.studentClass ? ` · Class ${u.studentClass}` : ''}
                        </span>
                      </div>
                    </div>
                    <div className="sf-conn-actions">
                      {renderRelationButton(uid, u.relationStatus, {
                        isFollowing: u.isFollowing,
                        incomingRequestId: u.incomingRequestId,
                        outgoingRequestId: u.outgoingRequestId,
                        compact: true,
                      })}
                      {followModalOpen === 'followers' && (
                        <button
                          type="button"
                          className="sf-follow-btn outline"
                          onClick={() => void removeFollower(uid)}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }

  function renderOtherStudentProfileModal() {
    if (!studentProfileModalId) return null;
    const prof = studentProfileData;
    return (
      <div className="sf-modal-backdrop" onClick={() => setStudentProfileModalId(null)}>
        <div className="sf-social-modal sf-profile-modal" onClick={(e) => e.stopPropagation()}>
          <div className="sf-social-modal-head">
            <strong style={{ fontSize: '0.96rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {prof?.isPrivate && <Lock size={14} style={{ color: '#DA7B93' }} />}
              {prof?.username ? `@${prof.username}` : prof?.fullName ?? 'Student Profile'}
            </strong>
            <button type="button" className="sf-icon-btn" onClick={() => setStudentProfileModalId(null)} aria-label="Close">×</button>
          </div>
          <div className="sf-social-modal-body" style={{ padding: 18 }}>
            {studentProfileLoading || !prof ? (
              <div className="sf-empty" style={{ padding: 36 }}>Loading profile...</div>
            ) : (
              <>
                <div className="sf-op-header">
                  <div
                    className={`sf-avatar-lg ${prof.hasActiveStory ? 'has-story' : ''}`}
                    style={{ width: 76, height: 76, fontSize: '1.7rem', margin: 0, cursor: prof.stories.length > 0 ? 'pointer' : 'default' }}
                    onClick={() => {
                      if (prof.stories.length > 0) {
                        setStudentProfileModalId(null);
                        void openStoryViewer(prof.stories[0]);
                      }
                    }}
                  >
                    {prof.fullName.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="sf-op-info">
                    <div className="sf-op-name">{prof.fullName}</div>
                    <div className="sf-op-sub">
                      {prof.schoolName}
                      {prof.studentClass ? ` · Class ${prof.studentClass}` : ''}
                    </div>
                    {prof.bio && <p className="sf-op-bio">{prof.bio}</p>}
                    <div className="sf-stats-row" style={{ marginTop: 10 }}>
                      <div><strong>{prof.postsCount}</strong><span>Posts</span></div>
                      <div><strong>{prof.followersCount}</strong><span>Followers</span></div>
                      <div><strong>{prof.followingCount}</strong><span>Following</span></div>
                    </div>
                  </div>
                </div>

                <div className="sf-op-actions">
                  {renderRelationButton(prof.id, prof.relationStatus, {
                    isFollowing: prof.isFollowing,
                    incomingRequestId: prof.incomingRequestId,
                    outgoingRequestId: prof.outgoingRequestId,
                  })}
                  {prof.canMessage && (
                    <button
                      type="button"
                      className="sp-btn sp-btn-secondary"
                      style={{ padding: '7px 14px', fontSize: '0.82rem' }}
                      onClick={() => void startMessageWithStudent(prof.id)}
                    >
                      <MessageCircle size={14} /> Message
                    </button>
                  )}
                </div>

                {!prof.canViewContent ? (
                  <div className="sf-private-gate">
                    <Lock size={28} />
                    <strong>This Account is Private</strong>
                    <span>Follow this student to see their posts, reels and active stories.</span>
                  </div>
                ) : (
                  <>
                    <div className="sf-ig-tabs" style={{ marginTop: 12, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                      {([
                        { id: 'POSTS', label: `Posts (${prof.posts.length})`, icon: LayoutGrid },
                        { id: 'REELS', label: `Reels (${prof.reels.length})`, icon: Film },
                        { id: 'STORIES', label: `Stories (${prof.stories.length})`, icon: Aperture },
                        { id: 'TAGGED', label: `Tagged (${prof.taggedPosts.length})`, icon: Tag },
                      ] as const).map((t) => {
                        const Icon = t.icon;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            className={`sf-ig-tab ${studentProfileTab === t.id ? 'active' : ''}`}
                            onClick={() => setStudentProfileTab(t.id)}
                          >
                            <Icon size={14} /> <span>{t.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="sf-op-grid">
                      {studentProfileTab === 'POSTS' && (
                        prof.posts.length === 0 ? (
                          <div className="sf-empty" style={{ gridColumn: '1 / -1' }}>No posts yet.</div>
                        ) : (
                          prof.posts.map((p) => (
                            <div key={p.id} className="sf-op-tile">
                              {p.mediaFileIds[0] ? (
                                <AuthMedia
                                  fileId={p.mediaFileIds[0]}
                                  accessToken={accessToken}
                                  isVideo={p.mediaFiles?.[0]?.isVideo ?? p.postType === 'VIDEO'}
                                  alt={p.content || 'Post'}
                                  fit="cover"
                                  maxHeight={160}
                                />
                              ) : (
                                <div className="sf-op-text-tile">{p.content.slice(0, 90)}</div>
                              )}
                              <div className="sf-op-tile-meta">♥ {p.likesCount} · 💬 {p.commentsCount}</div>
                            </div>
                          ))
                        )
                      )}
                      {studentProfileTab === 'REELS' && (
                        prof.reels.length === 0 ? (
                          <div className="sf-empty" style={{ gridColumn: '1 / -1' }}>No reels yet.</div>
                        ) : (
                          prof.reels.map((r) => (
                            <div key={r.id} className="sf-op-tile">
                              <AuthMedia
                                fileId={r.coverFileId || r.videoFileId}
                                accessToken={accessToken}
                                isVideo={!r.coverFileId}
                                alt={r.caption || 'Reel'}
                                fit="cover"
                                maxHeight={180}
                              />
                              <div className="sf-op-tile-meta">▶ {r.likesCount} · 💬 {r.commentsCount}</div>
                            </div>
                          ))
                        )
                      )}
                      {studentProfileTab === 'STORIES' && (
                        prof.stories.length === 0 ? (
                          <div className="sf-empty" style={{ gridColumn: '1 / -1' }}>No active stories.</div>
                        ) : (
                          prof.stories.map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              className="sf-op-tile"
                              style={{ background: st.backgroundStyle || '#0D353C', color: st.textColor || '#FFF', border: 'none', padding: 0, cursor: 'pointer' }}
                              onClick={() => {
                                setStudentProfileModalId(null);
                                void openStoryViewer(st);
                              }}
                            >
                              {st.mediaFileId ? (
                                <AuthMedia
                                  fileId={st.mediaFileId}
                                  accessToken={accessToken}
                                  isVideo={st.storyType === 'VIDEO'}
                                  alt={st.textContent || 'Story'}
                                  fit="cover"
                                  maxHeight={160}
                                />
                              ) : (
                                <div className="sf-op-text-tile">{st.textContent || 'Story'}</div>
                              )}
                            </button>
                          ))
                        )
                      )}
                      {studentProfileTab === 'TAGGED' && (
                        prof.taggedPosts.length === 0 ? (
                          <div className="sf-empty" style={{ gridColumn: '1 / -1' }}>No tagged posts yet.</div>
                        ) : (
                          prof.taggedPosts.map((p) => (
                            <div key={p.id} className="sf-op-tile">
                              {p.mediaFileIds[0] ? (
                                <AuthMedia
                                  fileId={p.mediaFileIds[0]}
                                  accessToken={accessToken}
                                  isVideo={p.mediaFiles?.[0]?.isVideo ?? p.postType === 'VIDEO'}
                                  alt={p.content || 'Tagged post'}
                                  fit="cover"
                                  maxHeight={160}
                                />
                              ) : (
                                <div className="sf-op-text-tile">{p.content.slice(0, 90)}</div>
                              )}
                            </div>
                          ))
                        )
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  function renderShareModal() {
    if (!shareTarget) return null;
    const toggleRecipient = (id: string, disabled: boolean) => {
      if (disabled) return;
      setShareSelectedIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 20 ? [...prev, id] : prev,
      );
    };
    const sections: { title: string; list: ConnectionUser[] }[] = [
      { title: 'Recent Conversations', list: shareRecipients.recentConversations },
      { title: 'Following', list: shareRecipients.following },
      { title: 'Followers', list: shareRecipients.followers },
      { title: 'Eligible Students', list: shareRecipients.otherStudents },
    ].filter((s) => s.list.length > 0);

    return (
      <div className="sf-modal-backdrop sf-share-backdrop" onClick={() => setShareTarget(null)}>
        <div className="sf-social-modal sf-share-modal" onClick={(e) => e.stopPropagation()}>
          <div className="sf-social-modal-head">
            <strong style={{ fontSize: '0.96rem', display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <Send size={16} style={{ color: '#DA7B93' }} /> Share with Students
            </strong>
            <button type="button" className="sf-icon-btn" onClick={() => setShareTarget(null)} aria-label="Close">×</button>
          </div>

          <div className="sf-share-preview">
            {shareTarget.thumbnailFileId ? (
              <div className="sf-share-thumb">
                <AuthMedia
                  fileId={shareTarget.thumbnailFileId}
                  accessToken={accessToken}
                  isVideo={Boolean(shareTarget.isVideo)}
                  alt="Share preview"
                  fit="cover"
                  maxHeight={56}
                />
              </div>
            ) : shareTarget.entityType === 'STORY' ? (
              <div
                className="sf-share-thumb"
                style={{ background: shareTarget.backgroundStyle || 'linear-gradient(135deg, #0D353C, #DA7B93)', color: shareTarget.textColor || '#FFF' }}
              >
                <Aperture size={18} />
              </div>
            ) : (
              <div className="sf-share-thumb"><Sparkles size={18} /></div>
            )}
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <strong style={{ fontSize: '0.84rem' }}>{shareTarget.authorName}</strong>
                <span className="sf-share-type-pill">{shareTarget.entityType}</span>
              </div>
              <div className="sf-share-caption">{shareTarget.captionPreview || 'View shared content'}</div>
            </div>
            <button
              type="button"
              className="sf-icon-btn"
              title="Copy link"
              onClick={() => {
                void navigator.clipboard?.writeText(shareTarget.shareUrl);
                onNotify('Link copied!', 'success');
              }}
            >
              <Copy size={16} />
            </button>
          </div>

          <div className="sf-social-modal-search">
            <Search size={15} />
            <input
              type="search"
              value={shareSearch}
              onChange={(e) => setShareSearch(e.target.value)}
              placeholder="Search students by name, username, or school..."
            />
          </div>

          <div className="sf-social-modal-body">
            {sections.length === 0 ? (
              <div className="sf-empty" style={{ padding: 24 }}>No eligible students found.</div>
            ) : (
              sections.map((sec) => (
                <div key={sec.title} className="sf-share-section">
                  <div className="sf-share-sec-title">{sec.title}</div>
                  {sec.list.map((u) => {
                    const selected = shareSelectedIds.includes(u.id);
                    const disabled = u.canMessage === false;
                    return (
                      <div
                        key={u.id}
                        className={`sf-conn-row selectable ${selected ? 'selected' : ''} ${disabled ? 'disabled' : ''}`}
                        onClick={() => toggleRecipient(u.id, disabled)}
                        title={disabled ? 'Messaging is scoped to peers in your school' : undefined}
                      >
                        <div className="sf-conn-person">
                          <div className="sf-avatar-sm" style={{ width: 34, height: 34, fontSize: '0.78rem' }}>
                            {(u.fullName || 'S').slice(0, 1).toUpperCase()}
                          </div>
                          <div className="sf-conn-meta">
                            <strong>{u.fullName}</strong>
                            <span>
                              {u.username ? `@${u.username}` : (u.schoolName ?? 'Student')}
                              {disabled ? ' · Other school' : ''}
                            </span>
                          </div>
                        </div>
                        <span className={`sf-share-check ${selected ? 'checked' : ''}`}>
                          {selected && <Check size={13} />}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          <div className="sf-share-footer">
            <input
              type="text"
              value={shareNote}
              onChange={(e) => setShareNote(e.target.value)}
              maxLength={300}
              placeholder="Write an optional message..."
            />
            <button
              type="button"
              className="sp-btn sp-btn-primary sf-share-send-btn"
              disabled={shareSelectedIds.length === 0 || shareSending}
              onClick={() => void submitShare()}
            >
              <Send size={15} />
              {shareSending ? 'Sending...' : shareSelectedIds.length > 0 ? `Send (${shareSelectedIds.length})` : 'Send'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  function renderSocialOverlays() {
    return (
      <>
        {renderStoryViewerModal()}
        {renderFollowersFollowingModal()}
        {renderOtherStudentProfileModal()}
        {renderShareModal()}
      </>
    );
  }

  function moveMediaItem(idx: number, dir: -1 | 1) {
    setMediaFiles((prev) => {
      const next = idx + dir;
      if (next < 0 || next >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  }

  async function submitComment(postId: string, e: FormEvent) {
    e.preventDefault();
    const text = (commentInputs[postId] ?? '').trim();
    if (!text) return;
    try {
      await apiRequest(`/social/posts/${postId}/comments`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          content: text,
          parentId: replyingTo[postId]?.id ?? undefined,
        }),
      });
      setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
      setReplyingTo((prev) => ({ ...prev, [postId]: null }));
      await loadFeedData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to post comment', 'error');
    }
  }

  const closeCreatePostModal = useCallback(() => {
    const hasUnsaved = caption.trim().length > 0 || mediaFiles.length > 0 || hashtagsText.trim().length > 0;
    if (hasUnsaved && !window.confirm('Discard unsaved post changes?')) return;
    setCreatePostOpen(false);
    setPreviewPostOpen(false);
  }, [caption, mediaFiles.length, hashtagsText]);

  const closeCreateReelModal = useCallback(() => {
    const hasUnsaved = reelCaption.trim().length > 0 || Boolean(reelVideoFile);
    if (hasUnsaved && !window.confirm('Discard unsaved reel changes?')) return;
    setCreateReelOpen(false);
    setPreviewReelOpen(false);
  }, [reelCaption, reelVideoFile]);

  const closeCreateStoryModal = useCallback(() => {
    const hasUnsaved = storyText.trim().length > 0 || Boolean(storyMediaFile);
    if (hasUnsaved && !window.confirm('Discard unsaved story changes?')) return;
    setCreateStoryOpen(false);
    setPreviewStoryOpen(false);
  }, [storyText, storyMediaFile]);

  useEffect(() => {
    if (!createPostOpen && !createReelOpen && !createStoryOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (createPostOpen) closeCreatePostModal();
        else if (createReelOpen) closeCreateReelModal();
        else if (createStoryOpen) closeCreateStoryModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [createPostOpen, createReelOpen, createStoryOpen, closeCreatePostModal, closeCreateReelModal, closeCreateStoryModal]);

  useEffect(() => {
    const q = tagStudentsText.replace(/^@/, '').trim();
    if (!q) {
      setTagSuggestions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      apiRequest<typeof tagSuggestions | { data?: typeof tagSuggestions }>(
        `/social/students/search?q=${encodeURIComponent(q)}`,
        accessToken,
      )
        .then((res) => {
          const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
          setTagSuggestions(list.filter((s) => !taggedStudents.some((t) => t.id === s.id)));
        })
        .catch(() => setTagSuggestions([]));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [tagStudentsText, accessToken, taggedStudents]);

  async function handleCreatePost(isDraft: boolean) {
    if (publishing) return;
    if (!isDraft && !postCatId) {
      onNotify('Please select a category before publishing.', 'error');
      return;
    }
    const requiresMedia = ['PHOTO', 'VIDEO', 'ARTWORK', 'AUDIO'].includes(postType);
    if (!isDraft && requiresMedia && mediaFiles.length === 0) {
      onNotify(`Please select at least one file for your ${postType.toLowerCase()} post.`, 'error');
      return;
    }
    setPublishing(true);
    setUploadStatus('');
    try {
      const uploadedIds: string[] = [];
      for (let i = 0; i < mediaFiles.length; i += 1) {
        const m = mediaFiles[i];
        if (!m.file) continue;
        setUploadStatus(`Uploading media ${i + 1} of ${mediaFiles.length}...`);
        const fileId = await uploadSocialFile(m.file, accessToken);
        uploadedIds.push(fileId);
      }

      if (!isDraft && requiresMedia && uploadedIds.length === 0) {
        throw new Error('Media upload failed. Post was not published.');
      }

      setUploadStatus('Publishing post...');
      const hashtags = hashtagsText
        .split(/[\s,]+/)
        .map((h) => h.replace(/^#/, '').trim())
        .filter(Boolean);
      await apiRequest('/social/posts', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          postType,
          content: caption,
          mediaFileIds: uploadedIds,
          taggedUserIds: taggedStudents.map((t) => t.id),
          categoryId: postCatId || undefined,
          hashtags,
          visibility: audience,
          allowComments,
          allowSharing,
          hideLikeCount,
          isDraft,
        }),
      });
      onNotify(isDraft ? 'Saved as draft.' : 'Post published with media!', 'success');
      setCaption('');
      setHashtagsText('');
      setMediaFiles([]);
      setTaggedStudents([]);
      setTagStudentsText('');
      setActiveCreateMediaIdx(0);
      setPreviewPostOpen(false);
      setCreatePostOpen(false);
      setCentreTab('FEED');
      go('feed');
      await Promise.all([loadFeedData(), loadMyProfile()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create post', 'error');
    } finally {
      setPublishing(false);
      setUploadStatus('');
    }
  }

  async function handleCreateReel(e: FormEvent) {
    e.preventDefault();
    if (publishing) return;
    if (!reelVideoFile) {
      onNotify('Please select a video file to publish your reel.', 'error');
      return;
    }
    setPublishing(true);
    setUploadStatus('Uploading reel video...');
    try {
      const videoFileId = await uploadSocialFile(reelVideoFile.file, accessToken);
      setUploadStatus('Publishing reel...');
      await apiRequest('/social/reels', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          videoFileId,
          caption: reelCaption,
          audioTitle: reelAudio,
          durationSeconds: Math.max(1, Math.round(reelDuration)),
          categoryId: postCatId || undefined,
          allowComments: reelAllowComments,
          allowSharing: reelAllowSharing,
          showInMainFeed: reelShowInFeed,
        }),
      });
      onNotify('Reel published!', 'success');
      setReelCaption('');
      setReelHashtags('');
      setReelVideoFile(null);
      setPreviewReelOpen(false);
      setCreateReelOpen(false);
      setCentreTab('REELS');
      go('reels');
      await Promise.all([loadFeedData(), loadMyProfile()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to publish reel', 'error');
    } finally {
      setPublishing(false);
      setUploadStatus('');
    }
  }

  async function handleCreateStory(e: FormEvent) {
    e.preventDefault();
    if (publishing) return;
    if ((storyType === 'PHOTO' || storyType === 'VIDEO') && !storyMediaFile) {
      onNotify(`Please select a ${storyType.toLowerCase()} file for your story.`, 'error');
      return;
    }
    if (storyType === 'TEXT' && !storyText.trim()) {
      onNotify('Please enter text for your story.', 'error');
      return;
    }
    setPublishing(true);
    setUploadStatus(storyMediaFile ? 'Uploading story media...' : 'Publishing story...');
    try {
      let mediaFileId: string | undefined;
      if (storyType !== 'TEXT' && storyMediaFile) {
        mediaFileId = await uploadSocialFile(storyMediaFile.file, accessToken);
      }
      await apiRequest('/social/stories', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          storyType,
          mediaFileId,
          textContent: storyText.trim() || undefined,
          textColor: storyTextColor,
          backgroundStyle: storyBg,
        }),
      });
      onNotify('Story published (expires in 24h)!', 'success');
      setStoryText('');
      setStoryMediaFile(null);
      setPreviewStoryOpen(false);
      setCreateStoryOpen(false);
      setCentreTab('STORIES');
      go('feed');
      await loadFeedData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to publish story', 'error');
    } finally {
      setPublishing(false);
      setUploadStatus('');
    }
  }

  async function handlePostAction(post: FeedPost, action: 'archive' | 'delete' | 'report' | 'mute' | 'block') {
    setOpenMenuPostId(null);
    try {
      if (action === 'archive') {
        await apiRequest(`/social/posts/${post.id}`, accessToken, {
          method: 'PATCH',
          body: JSON.stringify({ isArchived: !post.isArchived }),
        });
        onNotify(post.isArchived ? 'Post restored.' : 'Post archived.', 'success');
      } else if (action === 'delete') {
        if (!window.confirm('Move this post to Recently Deleted?')) return;
        await apiRequest(`/social/posts/${post.id}`, accessToken, { method: 'DELETE' });
        onNotify('Post moved to Recently Deleted.', 'success');
      } else if (action === 'report') {
        await apiRequest('/social/report', accessToken, {
          method: 'POST',
          body: JSON.stringify({ entityType: 'POST', entityId: post.id, category: 'INAPPROPRIATE', reason: 'Reported by student' }),
        });
        onNotify('Post reported to moderators.', 'success');
      } else if (action === 'mute') {
        await apiRequest(`/social/mute/${post.authorId}`, accessToken, { method: 'POST' });
        onNotify('Creator muted.', 'success');
      } else if (action === 'block') {
        await apiRequest(`/social/block/${post.authorId}`, accessToken, { method: 'POST' });
        onNotify('Account blocked.', 'success');
      }
      await loadFeedData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  }

  // ---- Subpage: Unified Creator Studio ----
  if (activeSubpage === 'create') {
    const myPostsList = posts.filter((p) => p.isMine && !p.isDraft);
    const myDraftsList = posts.filter((p) => p.isMine && p.isDraft);
    const myReelsList = reels.filter((r) => r.isMine);
    const myStoriesList = stories.filter((s) => s.isMine);
    const recentItems = [
      ...myPostsList.slice(0, 3).map((p) => ({
        id: p.id,
        kind: p.postType,
        caption: p.content || 'Media Post',
        createdAt: p.createdAt,
        status: p.moderationStatus,
        mediaId: p.mediaFileIds[0] ?? null,
        isVideo: p.mediaFiles?.[0]?.isVideo ?? p.postType === 'VIDEO',
        onOpen: () => { setCentreTab('MY_POSTS'); go('feed'); },
      })),
      ...myReelsList.slice(0, 2).map((r) => ({
        id: r.id,
        kind: 'REEL',
        caption: r.caption || 'Educational Reel',
        createdAt: r.createdAt,
        status: 'ACTIVE',
        mediaId: r.videoFileId,
        isVideo: true,
        onOpen: () => { setReelFilter('MINE'); setCentreTab('REELS'); go('reels'); },
      })),
    ].slice(0, 4);

    return (
      <div className="sf-creator-wrap">
        <div className="sf-subpage-card" style={{ padding: 24 }}>
          <div className="sf-creator-hero">
            <div>
              <div className="sf-creator-eyebrow">YOUR CREATIVE SPACE</div>
              <h2 className="sf-creator-title">Create. Share. Inspire.</h2>
              <p className="sf-muted" style={{ margin: 0, fontSize: '0.9rem' }}>
                Turn your ideas into something worth sharing.
              </p>
            </div>
            <button type="button" className="sp-btn sp-btn-ghost" onClick={() => go('feed')}>
              <ChevronLeft size={16} /> Back to Feed
            </button>
          </div>
        </div>

        <div className="sf-creator-grid">
          <div
            role="button"
            tabIndex={0}
            className="sf-creator-card"
            onClick={() => { setPostType('PHOTO'); setCreatePostOpen(true); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { setPostType('PHOTO'); setCreatePostOpen(true); } }}
          >
            <div className="sf-creator-art post">
              <ImageIcon size={58} style={{ color: '#FFFFFF', opacity: 0.92 }} />
            </div>
            <h3>Create Post</h3>
            <p>Share photos, videos, artwork and your ideas.</p>
            <button
              type="button"
              className="sp-btn sp-btn-primary"
              style={{ width: '100%' }}
              onClick={(e) => { e.stopPropagation(); setPostType('PHOTO'); setCreatePostOpen(true); }}
            >
              Create Post <ChevronRight size={16} />
            </button>
          </div>

          <div
            role="button"
            tabIndex={0}
            className="sf-creator-card"
            onClick={() => setCreateReelOpen(true)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setCreateReelOpen(true); }}
          >
            <div className="sf-creator-art reel">
              <Clapperboard size={58} style={{ color: '#FFFFFF', opacity: 0.92 }} />
            </div>
            <h3>Create Reel</h3>
            <p>Bring your creativity to life with short videos.</p>
            <button
              type="button"
              className="sp-btn sp-btn-primary"
              style={{ width: '100%' }}
              onClick={(e) => { e.stopPropagation(); setCreateReelOpen(true); }}
            >
              Create Reel <ChevronRight size={16} />
            </button>
          </div>

          <div
            role="button"
            tabIndex={0}
            className="sf-creator-card"
            onClick={() => setCreateStoryOpen(true)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setCreateStoryOpen(true); }}
          >
            <div className="sf-creator-art story">
              <Sparkles size={58} style={{ color: '#FFFFFF', opacity: 0.95 }} />
            </div>
            <h3>Create Story</h3>
            <p>Share everyday moments that last for 24 hours.</p>
            <button
              type="button"
              className="sp-btn sp-btn-primary"
              style={{ width: '100%' }}
              onClick={(e) => { e.stopPropagation(); setCreateStoryOpen(true); }}
            >
              Create Story <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="sf-subpage-card" style={{ padding: 20 }}>
          <h3 style={{ margin: '0 0 14px', fontSize: '1.02rem', color: '#FFFFFF' }}>Your Creator Activity</h3>
          <div className="sf-creator-stats">
            <button type="button" className="sf-creator-stat" onClick={() => { setCentreTab('MY_POSTS'); go('feed'); }}>
              <strong>{myProfile?.postsCount ?? myPostsList.length}</strong>
              <span>Total Posts</span>
            </button>
            <button type="button" className="sf-creator-stat" onClick={() => { setReelFilter('MINE'); setCentreTab('REELS'); go('reels'); }}>
              <strong>{myProfile?.reelsCount ?? myReelsList.length}</strong>
              <span>Total Reels</span>
            </button>
            <button type="button" className="sf-creator-stat" onClick={() => { setCentreTab('STORIES'); go('stories'); }}>
              <strong>{myStoriesList.length}</strong>
              <span>Active Stories</span>
            </button>
            <button type="button" className="sf-creator-stat" onClick={() => { setMyTab('DRAFTS'); go('my-content'); }}>
              <strong>{myDraftsList.length}</strong>
              <span>Saved Drafts</span>
            </button>
          </div>
        </div>

        <div className="sf-subpage-card" style={{ padding: 20 }}>
          <h3 style={{ margin: '0 0 14px', fontSize: '1.02rem', color: '#FFFFFF' }}>Recent Creations</h3>
          {recentItems.length === 0 ? (
            <div className="sf-empty" style={{ padding: 18 }}>Your recent posts and reels will appear here.</div>
          ) : (
            <div className="sf-my-grid">
              {recentItems.map((item) => (
                <div key={item.id} className="sf-my-item">
                  <div className="sf-my-badge">{item.kind} · {item.status}</div>
                  {item.mediaId && (
                    <AuthMedia
                      fileId={item.mediaId}
                      accessToken={accessToken}
                      isVideo={item.isVideo}
                      alt={item.caption}
                      maxHeight={150}
                    />
                  )}
                  <p style={{ margin: 0, fontSize: '0.82rem' }}>{item.caption}</p>
                  <div className="sf-muted" style={{ margin: 0 }}>{relativeTime(item.createdAt)}</div>
                  <button type="button" className="sp-btn sp-btn-secondary" onClick={item.onOpen}>
                    View Content
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {createPostOpen && renderCreatePostStudio(true)}
        {createReelOpen && renderCreateReelStudio(true)}
        {createStoryOpen && renderCreateStoryStudio(true)}
        {renderSocialOverlays()}
      </div>
    );
  }

  // ---- Shared Create Post Studio (used by Modal Popup & /create-post) ----
  function renderCreatePostStudio(isModal: boolean) {
    const safeMediaIdx = Math.min(activeCreateMediaIdx, Math.max(0, mediaFiles.length - 1));
    const currentMedia = mediaFiles[safeMediaIdx];
    const selectedCategoryName = categories.find((c) => c.id === postCatId)?.name ?? null;
    const appendFiles = (fileList: FileList | null) => {
      const files = Array.from(fileList ?? []);
      if (files.length === 0) return;
      setMediaFiles((prev) => {
        const remaining = Math.max(0, 10 - prev.length);
        const added = files.slice(0, remaining).map((f) => ({
          name: f.name,
          url: URL.createObjectURL(f),
          type: f.type,
          file: f,
        }));
        return [...prev, ...added];
      });
    };

    const bodyContent = previewPostOpen ? (
      <div className="sf-feed-stack">
        <article className="sf-card sf-post-card" style={{ borderColor: 'rgba(218, 123, 147, 0.4)' }}>
          <header className="sf-post-header">
            <div className="sf-post-author">
              <div className="sf-avatar-sm">{(myProfile?.fullName ?? 'S').slice(0, 1).toUpperCase()}</div>
              <div>
                <div className="sf-author-name">{myProfile?.fullName ?? 'Student'}</div>
                <div className="sf-post-meta">
                  {myProfile?.schoolName ?? 'Verified School'} · Just now
                  {selectedCategoryName && ` · ${selectedCategoryName}`}
                </div>
              </div>
            </div>
          </header>
          {currentMedia && (
            <>
              <div className="sf-media-box">
                {currentMedia.type.startsWith('video/') ? (
                  <video src={currentMedia.url} controls style={{ maxWidth: '100%', maxHeight: 380 }} />
                ) : (
                  <img src={currentMedia.url} alt={currentMedia.name} style={{ maxWidth: '100%', maxHeight: 380, objectFit: 'contain' }} />
                )}
                {mediaFiles.length > 1 && (
                  <>
                    <span className="sf-carousel-badge">{safeMediaIdx + 1}/{mediaFiles.length}</span>
                    <button type="button" className="sf-carousel-btn left" onClick={() => setActiveCreateMediaIdx(Math.max(0, safeMediaIdx - 1))}>
                      <ChevronLeft size={16} />
                    </button>
                    <button type="button" className="sf-carousel-btn right" onClick={() => setActiveCreateMediaIdx(Math.min(mediaFiles.length - 1, safeMediaIdx + 1))}>
                      <ChevronRight size={16} />
                    </button>
                  </>
                )}
              </div>
              {mediaFiles.length > 1 && (
                <div className="sf-carousel-dots">
                  {mediaFiles.map((mf, i) => (
                    <button key={mf.name + i} type="button" className={`sf-carousel-dot ${i === safeMediaIdx ? 'active' : ''}`} onClick={() => setActiveCreateMediaIdx(i)} />
                  ))}
                </div>
              )}
            </>
          )}
          <div className="sf-post-actions">
            <div className="sf-actions-left">
              <span className="sf-action-btn"><Heart size={20} /></span>
              <span className="sf-action-btn"><MessageCircle size={20} /></span>
              <span className="sf-action-btn"><Send size={19} /></span>
            </div>
            <span className="sf-action-btn"><Bookmark size={20} /></span>
          </div>
          <div className="sf-caption"><strong>{myProfile?.fullName ?? 'Student'}</strong> {caption || '(No caption)'}</div>
          {hashtagsText && <div className="sf-muted">{hashtagsText}</div>}
        </article>
      </div>
    ) : (
      <div className="sf-studio-grid">
        {/* Left Panel – Media Upload Studio */}
        <div>
          {postType === 'TEXT' ? (
            <div className="sf-upload-zone" style={{ cursor: 'default', minHeight: 280 }}>
              <Sparkles size={32} style={{ color: '#DA7B93' }} />
              <strong>Text Post Mode</strong>
              <span className="sf-muted" style={{ margin: 0 }}>Write your thoughts, questions, or updates on the right.</span>
            </div>
          ) : currentMedia ? (
            <div>
              <div className="sf-preview-stage">
                {currentMedia.type.startsWith('video/') ? (
                  <video src={currentMedia.url} controls />
                ) : (
                  <img src={currentMedia.url} alt={currentMedia.name} />
                )}
                {mediaFiles.length > 1 && (
                  <>
                    <span className="sf-carousel-badge">{safeMediaIdx + 1}/{mediaFiles.length}</span>
                    <button type="button" className="sf-carousel-btn left" onClick={() => setActiveCreateMediaIdx(Math.max(0, safeMediaIdx - 1))}>
                      <ChevronLeft size={16} />
                    </button>
                    <button type="button" className="sf-carousel-btn right" onClick={() => setActiveCreateMediaIdx(Math.min(mediaFiles.length - 1, safeMediaIdx + 1))}>
                      <ChevronRight size={16} />
                    </button>
                  </>
                )}
              </div>
              <div className="sf-filmstrip">
                {mediaFiles.map((m, idx) => (
                  <button
                    key={m.name + idx}
                    type="button"
                    className={`sf-filmstrip-thumb ${idx === safeMediaIdx ? 'active' : ''}`}
                    onClick={() => setActiveCreateMediaIdx(idx)}
                  >
                    {m.type.startsWith('video/') ? <video src={m.url} /> : <img src={m.url} alt={m.name} />}
                  </button>
                ))}
                {mediaFiles.length < 10 && (
                  <label className="sf-filmstrip-thumb" title="Add more media">
                    <Plus size={20} />
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,audio/*"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        appendFiles(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>
              <div className="sf-media-reorder" style={{ marginTop: 8 }}>
                <span className="sf-muted" style={{ margin: 0 }}>{mediaFiles.length}/10 media</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="sp-btn sp-btn-ghost" disabled={safeMediaIdx === 0} onClick={() => { moveMediaItem(safeMediaIdx, -1); setActiveCreateMediaIdx(Math.max(0, safeMediaIdx - 1)); }}>←</button>
                  <button type="button" className="sp-btn sp-btn-ghost" disabled={safeMediaIdx >= mediaFiles.length - 1} onClick={() => { moveMediaItem(safeMediaIdx, 1); setActiveCreateMediaIdx(Math.min(mediaFiles.length - 1, safeMediaIdx + 1)); }}>→</button>
                  <button
                    type="button"
                    className="sp-btn sp-btn-ghost"
                    onClick={() => {
                      setMediaFiles((prev) => prev.filter((_, i) => i !== safeMediaIdx));
                      setActiveCreateMediaIdx((i) => Math.max(0, i - 1));
                    }}
                  >
                    <Trash2 size={13} /> Remove
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <label
              className="sf-upload-zone"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                appendFiles(e.dataTransfer.files);
              }}
            >
              <ImageIcon size={38} style={{ color: '#DA7B93' }} />
              <strong>Drag &amp; drop photos or videos here</strong>
              <span className="sf-muted" style={{ margin: 0 }}>Up to 10 images, videos, or audio files</span>
              <span className="sp-btn sp-btn-secondary">Select from Device</span>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,audio/*"
                onChange={(e) => {
                  appendFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          )}
        </div>

        {/* Right Panel – Post Details */}
        <div className="sf-form-grid">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="sf-avatar-sm">{(myProfile?.fullName ?? 'S').slice(0, 1).toUpperCase()}</div>
            <div>
              <div className="sf-author-name">{myProfile?.fullName ?? 'Student'}</div>
              <div className="sf-post-meta">{myProfile?.schoolName ?? 'Verified School'}</div>
            </div>
          </div>

          <label className="sf-field">
            <span>Caption {postType === 'TEXT' ? '*' : '(optional)'}</span>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Share what you're learning, building, or creating..."
            />
          </label>

          <div className="sf-row-2">
            <label className="sf-field">
              <span>Category *</span>
              {categoriesLoading ? (
                <select disabled><option>Loading...</option></select>
              ) : categoriesError ? (
                <button type="button" className="sp-btn sp-btn-ghost" onClick={loadCategories}>Retry</button>
              ) : categories.length === 0 ? (
                <select disabled><option>No categories</option></select>
              ) : (
                <select value={postCatId} onChange={(e) => setPostCatId(e.target.value)} required>
                  <option value="">Select category...</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}
            </label>
            <label className="sf-field">
              <span>Audience *</span>
              <select value={audience} onChange={(e) => setAudience(e.target.value as 'SCHOOL' | 'PUBLIC')}>
                <option value="SCHOOL">School Community Only</option>
                <option value="PUBLIC">Approved Skiilskuul Community</option>
              </select>
            </label>
          </div>

          <label className="sf-field">
            <span>Hashtags</span>
            <input
              type="text"
              value={hashtagsText}
              onChange={(e) => setHashtagsText(e.target.value)}
              placeholder="#robotics #science #coding"
            />
          </label>

          <div className="sf-field">
            <span>Tag Students</span>
            <input
              type="text"
              value={tagStudentsText}
              onChange={(e) => setTagStudentsText(e.target.value)}
              placeholder="Search student name or @username..."
            />
            {tagSuggestions.length > 0 && (
              <div className="sf-tag-suggestions">
                {tagSuggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setTaggedStudents((prev) => [...prev, s]);
                      setTagStudentsText('');
                      setTagSuggestions([]);
                    }}
                  >
                    <strong>{s.fullName}</strong> {s.username && <span className="sf-muted">@{s.username}</span>}
                  </button>
                ))}
              </div>
            )}
            {taggedStudents.length > 0 && (
              <div className="sf-tag-chip-row">
                {taggedStudents.map((t) => (
                  <span key={t.id} className="sf-tag-chip">
                    @{t.username || t.fullName}
                    <button type="button" onClick={() => setTaggedStudents((prev) => prev.filter((x) => x.id !== t.id))}>×</button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="sf-adv-box">
            <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#9BB6BC', marginBottom: 4 }}>ADVANCED SETTINGS</div>
            <label className="sf-adv-toggle-row">
              <span>Allow Comments</span>
              <input className="sf-switch" type="checkbox" checked={allowComments} onChange={(e) => setAllowComments(e.target.checked)} />
            </label>
            <label className="sf-adv-toggle-row">
              <span>Allow Sharing</span>
              <input className="sf-switch" type="checkbox" checked={allowSharing} onChange={(e) => setAllowSharing(e.target.checked)} />
            </label>
            <label className="sf-adv-toggle-row">
              <span>Hide Like Count</span>
              <input className="sf-switch" type="checkbox" checked={hideLikeCount} onChange={(e) => setHideLikeCount(e.target.checked)} />
            </label>
          </div>
        </div>
      </div>
    );

    const header = (
      <div className={isModal ? 'sf-create-modal-header' : 'sf-subpage-header'}>
        <h2 className="sf-create-modal-title">
          <PlusSquare size={19} style={{ color: '#DA7B93' }} /> Create New Post
        </h2>
        <div className="sf-type-pills" style={{ marginBottom: 0 }}>
          {(['TEXT', 'PHOTO', 'VIDEO', 'ARTWORK', 'AUDIO'] as const).map((t) => (
            <button key={t} type="button" className={`sf-pill ${postType === t ? 'active' : ''}`} onClick={() => setPostType(t)}>
              {t}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="sf-icon-btn"
          style={{ fontSize: '1.35rem' }}
          onClick={() => (isModal ? closeCreatePostModal() : go('feed'))}
          aria-label="Close"
        >
          ×
        </button>
      </div>
    );

    const footer = (
      <div className={isModal ? 'sf-create-modal-footer' : 'sf-form-actions'} style={isModal ? undefined : { marginTop: 14 }}>
        <button type="button" className="sp-btn sp-btn-ghost" disabled={publishing} onClick={() => (isModal ? closeCreatePostModal() : go('feed'))}>
          Cancel
        </button>
        <button type="button" className="sp-btn sp-btn-secondary" disabled={publishing} onClick={() => setPreviewPostOpen((p) => !p)}>
          <Eye size={15} /> {previewPostOpen ? 'Back to Edit' : 'Preview Post'}
        </button>
        <button type="button" className="sp-btn sp-btn-secondary" disabled={publishing} onClick={() => handleCreatePost(true)}>
          Save Draft
        </button>
        <button type="button" className="sp-btn sp-btn-primary" disabled={publishing} onClick={() => handleCreatePost(false)}>
          {publishing ? (uploadStatus || 'Publishing...') : 'Publish Post'}
        </button>
      </div>
    );

    if (isModal) {
      return (
        <div className="sf-modal-backdrop" onClick={closeCreatePostModal}>
          <div className="sf-create-modal" onClick={(e) => e.stopPropagation()}>
            {header}
            <div className="sf-create-modal-body">{bodyContent}</div>
            {footer}
          </div>
        </div>
      );
    }

    return (
      <div className="sf-subpage-card">
        {header}
        {bodyContent}
        {footer}
      </div>
    );
  }

  // ---- Subpage: Create Post ----
  if (activeSubpage === 'create-post') {
    return renderCreatePostStudio(false);
  }

  // ---- Shared Reusable Immersive Reels Viewer ----
  function renderImmersiveReels() {
    const visibleReels = reelFilter === 'MINE' ? reels.filter((r) => r.isMine) : reels;
    const safeIdx = Math.min(activeReelIdx, Math.max(0, visibleReels.length - 1));
    const reel = visibleReels[safeIdx];
    const allComments = reel?.comments ?? [];
    const topLevelComments = allComments.filter((c) => !c.parentId);

    return (
      <div className="sf-card" style={{ padding: 18 }}>
        <div className="sf-subpage-header" style={{ marginBottom: 14 }}>
          <div className="sf-tabs" style={{ marginBottom: 0 }}>
            <button
              type="button"
              className={`sf-tab ${reelFilter === 'ALL' ? 'active' : ''}`}
              onClick={() => { setReelFilter('ALL'); setActiveReelIdx(0); setReelReplyingTo(null); }}
            >
              All Reels ({reels.length})
            </button>
            <button
              type="button"
              className={`sf-tab ${reelFilter === 'MINE' ? 'active' : ''}`}
              onClick={() => { setReelFilter('MINE'); setActiveReelIdx(0); setReelReplyingTo(null); }}
            >
              My Reels ({reels.filter((r) => r.isMine).length})
            </button>
          </div>
          <button type="button" className="sp-btn sp-btn-primary" onClick={() => setCreateReelOpen(true)}>
            <Plus size={15} /> Create Reel
          </button>
        </div>

        {!reel ? (
          <div className="sf-empty">
            <Film size={32} style={{ opacity: 0.65, marginBottom: 8 }} />
            <p style={{ margin: 0 }}>No reels uploaded yet.</p>
          </div>
        ) : (
          <div
            className={`sf-reel-immersive ${reelCommentsOpen ? '' : 'comments-closed'}`}
            onWheel={(e) => {
              if (e.deltaY > 40 && safeIdx < visibleReels.length - 1) setActiveReelIdx(safeIdx + 1);
              if (e.deltaY < -40 && safeIdx > 0) setActiveReelIdx(safeIdx - 1);
            }}
          >
            {/* Left Thumbnail Rail */}
            <div className="sf-reel-thumb-rail" onWheel={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="sf-reel-tool-icon"
                style={{ width: 32, height: 32 }}
                disabled={safeIdx === 0}
                onClick={() => setActiveReelIdx(Math.max(0, safeIdx - 1))}
                aria-label="Previous reel"
              >
                <ChevronUp size={16} />
              </button>
              {visibleReels.map((vr, i) => (
                <button
                  key={vr.id}
                  type="button"
                  className={`sf-reel-thumb ${i === safeIdx ? 'active' : ''}`}
                  onClick={() => { setActiveReelIdx(i); setReelReplyingTo(null); }}
                  title={vr.caption || `Reel ${i + 1}`}
                >
                  <Film size={18} />
                </button>
              ))}
              <button
                type="button"
                className="sf-reel-tool-icon"
                style={{ width: 32, height: 32 }}
                disabled={safeIdx >= visibleReels.length - 1}
                onClick={() => setActiveReelIdx(Math.min(visibleReels.length - 1, safeIdx + 1))}
                aria-label="Next reel"
              >
                <ChevronDown size={16} />
              </button>
            </div>

            {/* Centre 9:16 Video Viewer with Creator Overlay */}
            <div className="sf-reel-frame">
              <div className="sf-reel-overlay-top">
                <span className="sf-reel-pill-badge"><Film size={12} /> Reels</span>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span className="sf-reel-pill-badge">{reel.durationSeconds}s</span>
                  <button
                    type="button"
                    className="sf-reel-pill-badge"
                    style={{ border: 'none', cursor: 'pointer' }}
                    onClick={() => setReelMuted((m) => !m)}
                    aria-label="Toggle mute"
                  >
                    {reelMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                  </button>
                </div>
              </div>

              <AuthMedia
                fileId={reel.videoFileId}
                accessToken={accessToken}
                isVideo
                alt={reel.caption || 'Reel video'}
                maxHeight={540}
              />

              <div className="sf-reel-overlay-bottom">
                <div className="sf-reel-overlay-author">
                  <div
                    className={`sf-avatar-sm ${reel.authorHasActiveStory ? 'has-story' : ''}`}
                    style={{ width: 30, height: 30, fontSize: '0.76rem', cursor: 'pointer' }}
                    onClick={() => openStudentProfile(reel.authorId)}
                  >
                    {(reel.authorName ?? 'S').slice(0, 1).toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={() => openStudentProfile(reel.authorId)}>
                    <div style={{ fontWeight: 700, fontSize: '0.84rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {reel.authorName ?? 'Student'}
                    </div>
                  </div>
                  {!reel.isMine &&
                    renderRelationButton(reel.authorId, reel.authorRelationStatus, {
                      isFollowing: reel.isFollowing,
                      incomingRequestId: reel.authorIncomingRequestId,
                      outgoingRequestId: reel.authorOutgoingRequestId,
                      compact: true,
                    })}
                </div>
                {reel.caption && <p className="sf-reel-overlay-caption">{reel.caption}</p>}
                {reel.audioTitle && (
                  <div className="sf-reel-overlay-audio">
                    <Sparkles size={12} /> {reel.audioTitle}
                  </div>
                )}
              </div>
            </div>

            {/* Vertical Social Interaction Toolbar */}
            <div className="sf-reel-toolbar">
              <div className="sf-reel-tool-stat">
                <button
                  type="button"
                  className={`sf-reel-tool-icon ${reel.isLiked ? 'liked' : ''}`}
                  onClick={() => toggleReelLike(reel.id)}
                  aria-label="Like reel"
                >
                  <Heart size={19} fill={reel.isLiked ? 'currentColor' : 'none'} />
                </button>
                <span>{reel.likesCount ?? 0}</span>
              </div>
              <div className="sf-reel-tool-stat">
                <button
                  type="button"
                  className={`sf-reel-tool-icon ${reelCommentsOpen ? 'saved' : ''}`}
                  onClick={() => setReelCommentsOpen((o) => !o)}
                  aria-label="Toggle comments"
                >
                  <MessageCircle size={19} />
                </button>
                <span>{reel.commentsCount ?? 0}</span>
              </div>
              {reel.allowSharing !== false && (
                <div className="sf-reel-tool-stat">
                  <button
                    type="button"
                    className="sf-reel-tool-icon"
                    onClick={() =>
                      openShareModal({
                        entityType: 'REEL',
                        entityId: reel.id,
                        authorName: reel.authorName ?? 'Student',
                        captionPreview: reel.caption || 'Watch this reel',
                        thumbnailFileId: reel.coverFileId || reel.videoFileId,
                        isVideo: !reel.coverFileId,
                        shareUrl: `${window.location.origin}/student/feed/reels#reel-${reel.id}`,
                      })
                    }
                    aria-label="Share reel"
                  >
                    <Send size={18} />
                  </button>
                  <span>Share</span>
                </div>
              )}
              <div className="sf-reel-tool-stat">
                <button
                  type="button"
                  className={`sf-reel-tool-icon ${reel.isSaved ? 'saved' : ''}`}
                  onClick={() => toggleReelSave(reel.id)}
                  aria-label="Save reel"
                >
                  <Bookmark size={19} fill={reel.isSaved ? 'currentColor' : 'none'} />
                </button>
                <span>Save</span>
              </div>
              {reel.isMine && (
                <button
                  type="button"
                  className="sf-reel-tool-icon"
                  onClick={() => deleteReel(reel.id)}
                  aria-label="Delete reel"
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>

            {/* Right-Side Comments Panel */}
            {reelCommentsOpen && (
              <div className="sf-reel-comments-panel" onWheel={(e) => e.stopPropagation()}>
                <div className="sf-subpage-header" style={{ marginBottom: 4, borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: 8 }}>
                  <strong style={{ fontSize: '0.92rem' }}>Comments ({reel.commentsCount ?? 0})</strong>
                  <button type="button" className="sf-icon-btn" onClick={() => setReelCommentsOpen(false)} aria-label="Close comments">×</button>
                </div>

                <div className="sf-reel-comments-scroll">
                  {topLevelComments.length === 0 ? (
                    <div className="sf-empty" style={{ padding: 20 }}>No comments yet. Start the conversation!</div>
                  ) : (
                    topLevelComments.map((c) => {
                      const replies = allComments.filter((r) => r.parentId === c.id);
                      return (
                        <div key={c.id} className="sf-comment-thread">
                          <div className="sf-comment-row">
                            <div style={{ display: 'flex', gap: 8, minWidth: 0, flex: 1 }}>
                              <div className="sf-avatar-sm" style={{ width: 28, height: 28, fontSize: '0.72rem' }}>
                                {c.authorName.slice(0, 1).toUpperCase()}
                              </div>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div>
                                  <strong>{c.authorName}</strong>{' '}
                                  <span className="sf-muted" style={{ fontSize: '0.68rem' }}>{relativeTime(c.createdAt)}</span>
                                </div>
                                {editingReelComment?.id === c.id ? (
                                  <form onSubmit={saveReelCommentEdit} className="sf-comment-input-row" style={{ marginTop: 4 }}>
                                    <input
                                      type="text"
                                      value={editingReelComment.content}
                                      onChange={(e) => setEditingReelComment({ id: c.id, content: e.target.value })}
                                    />
                                    <button type="submit" aria-label="Save edit"><Check size={13} /></button>
                                  </form>
                                ) : (
                                  <div style={{ wordBreak: 'break-word', marginTop: 2 }}>{c.content}</div>
                                )}
                                <div className="sf-comment-meta-actions" style={{ marginTop: 4 }}>
                                  <button
                                    type="button"
                                    className="sf-reply-btn"
                                    onClick={() => setReelReplyingTo({ id: c.id, name: c.authorName })}
                                  >
                                    Reply
                                  </button>
                                  {c.isMine && (
                                    <button
                                      type="button"
                                      className="sf-reply-btn"
                                      onClick={() => setEditingReelComment({ id: c.id, content: c.content })}
                                    >
                                      Edit
                                    </button>
                                  )}
                                  {(c.isMine || reel.isMine) && (
                                    <button
                                      type="button"
                                      className="sf-reply-btn"
                                      onClick={() => deleteReelComment(c.id)}
                                      aria-label="Delete comment"
                                    >
                                      <Trash2 size={11} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                          {replies.map((r) => (
                            <div key={r.id} className="sf-reply-row" style={{ marginLeft: 32 }}>
                              <span><strong>{r.authorName}</strong> {r.content}</span>
                              {(r.isMine || reel.isMine) && (
                                <button type="button" className="sf-reply-btn" onClick={() => deleteReelComment(r.id)}>
                                  <Trash2 size={11} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      );
                    })
                  )}
                </div>

                <div>
                  {reelReplyingTo && (
                    <div className="sf-replying-banner">
                      Replying to @{reelReplyingTo.name}
                      <button type="button" onClick={() => setReelReplyingTo(null)}>Cancel</button>
                    </div>
                  )}
                  <form className="sf-comment-input-row" onSubmit={(e) => submitReelComment(reel.id, e)}>
                    <input
                      type="text"
                      value={reelCommentInput}
                      onChange={(e) => setReelCommentInput(e.target.value)}
                      placeholder={reelReplyingTo ? `Reply to @${reelReplyingTo.name}...` : 'Add a comment...'}
                    />
                    <button type="submit" aria-label="Send comment"><Send size={14} /></button>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ---- Subpage: Reels ----
  if (activeSubpage === 'reels') {
    return (
      <>
        {renderImmersiveReels()}
        {createReelOpen && renderCreateReelStudio(true)}
        {renderSocialOverlays()}
      </>
    );
  }

  // ---- Shared Create Reel Studio (Popup Modal & /create-reel) ----
  function renderCreateReelStudio(isModal: boolean) {
    const bodyContent = previewReelOpen ? (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 8 }}>
        <div className="sf-reel-frame" style={{ width: 'min(290px, 85vw)', maxHeight: 490 }}>
          <div className="sf-reel-overlay-top">
            <span className="sf-reel-pill-badge"><Film size={12} /> Preview</span>
            <span className="sf-reel-pill-badge">{Math.round(reelDuration)}s</span>
          </div>
          {reelVideoFile ? (
            <video src={reelVideoFile.url} controls playsInline style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }} />
          ) : (
            <div className="sf-muted">No video selected</div>
          )}
          <div className="sf-reel-overlay-bottom">
            <div className="sf-reel-overlay-author">
              <div className="sf-avatar-sm" style={{ width: 28, height: 28, fontSize: '0.74rem' }}>
                {(myProfile?.fullName ?? 'S').slice(0, 1).toUpperCase()}
              </div>
              <strong>{myProfile?.fullName ?? 'Student'}</strong>
            </div>
            {reelCaption && <p className="sf-reel-overlay-caption">{reelCaption}</p>}
            {reelAudio && <div className="sf-reel-overlay-audio"><Sparkles size={11} /> {reelAudio}</div>}
          </div>
        </div>
      </div>
    ) : (
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 285px) minmax(0, 1fr)', gap: 20, alignItems: 'start' }}>
        {/* Left – 9:16 Vertical Video Upload & Preview */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
          {reelVideoFile ? (
            <>
              <div className="sf-reel-frame" style={{ width: '100%', maxWidth: 280, maxHeight: 440 }}>
                <div className="sf-reel-overlay-top">
                  <span className="sf-reel-pill-badge"><Film size={12} /> 9:16</span>
                  <span className="sf-reel-pill-badge">{Math.round(reelDuration)}s</span>
                </div>
                <video
                  src={reelVideoFile.url}
                  controls
                  playsInline
                  onLoadedMetadata={(e) => setReelDuration(e.currentTarget.duration || 15)}
                  style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }}
                />
              </div>
              <div style={{ display: 'flex', gap: 8, width: '100%', justifyContent: 'center' }}>
                <label className="sp-btn sp-btn-secondary" style={{ flex: 1 }}>
                  Replace
                  <input
                    type="file"
                    accept="video/mp4,video/webm"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setReelVideoFile({ name: f.name, url: URL.createObjectURL(f), file: f });
                    }}
                  />
                </label>
                <button type="button" className="sp-btn sp-btn-ghost" onClick={() => setReelVideoFile(null)}>
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            </>
          ) : (
            <label
              className="sf-upload-zone"
              style={{ width: '100%', aspectRatio: '9 / 16', maxHeight: 420, boxSizing: 'border-box' }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f && f.type.startsWith('video/')) {
                  setReelVideoFile({ name: f.name, url: URL.createObjectURL(f), file: f });
                }
              }}
            >
              <Clapperboard size={38} style={{ color: '#DA7B93' }} />
              <strong>Drag &amp; drop reel video</strong>
              <span className="sf-muted" style={{ margin: 0 }}>MP4 or WebM (9:16 vertical recommended)</span>
              <span className="sp-btn sp-btn-secondary">Select Video</span>
              <input
                type="file"
                accept="video/mp4,video/webm"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setReelVideoFile({ name: f.name, url: URL.createObjectURL(f), file: f });
                }}
              />
            </label>
          )}
        </div>

        {/* Right – Reel Details */}
        <div className="sf-form-grid">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="sf-avatar-sm">{(myProfile?.fullName ?? 'S').slice(0, 1).toUpperCase()}</div>
            <div>
              <div className="sf-author-name">{myProfile?.fullName ?? 'Student'}</div>
              <div className="sf-post-meta">{myProfile?.schoolName ?? 'Verified School'}</div>
            </div>
          </div>

          <label className="sf-field">
            <span>Caption</span>
            <textarea
              rows={3}
              maxLength={2200}
              value={reelCaption}
              onChange={(e) => setReelCaption(e.target.value)}
              placeholder="Describe your reel..."
            />
            <span className="sf-muted" style={{ margin: 0, textAlign: 'right' }}>{reelCaption.length} / 2,200</span>
          </label>

          <div className="sf-row-2">
            <label className="sf-field">
              <span>Category</span>
              <select value={postCatId} onChange={(e) => setPostCatId(e.target.value)}>
                <option value="">Select category...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="sf-field">
              <span>Approved Audio</span>
              <select value={reelAudio} onChange={(e) => setReelAudio(e.target.value)}>
                <option value="Original Audio">Original Audio</option>
                <option value="Calm Study Beats">Calm Study Beats</option>
                <option value="Upbeat Science">Upbeat Science</option>
                <option value="Instrumental Focus">Instrumental Focus</option>
              </select>
            </label>
          </div>

          <label className="sf-field">
            <span>Hashtags</span>
            <input
              type="text"
              value={reelHashtags}
              onChange={(e) => setReelHashtags(e.target.value)}
              placeholder="#robotics #innovation #schoolproject"
            />
          </label>

          <div className="sf-adv-box">
            <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#9BB6BC', marginBottom: 4 }}>AUDIENCE &amp; SETTINGS</div>
            <label className="sf-adv-toggle-row">
              <span>Allow Comments</span>
              <input className="sf-switch" type="checkbox" checked={reelAllowComments} onChange={(e) => setReelAllowComments(e.target.checked)} />
            </label>
            <label className="sf-adv-toggle-row">
              <span>Allow Sharing</span>
              <input className="sf-switch" type="checkbox" checked={reelAllowSharing} onChange={(e) => setReelAllowSharing(e.target.checked)} />
            </label>
            <label className="sf-adv-toggle-row">
              <span>Show in Main Feed</span>
              <input className="sf-switch" type="checkbox" checked={reelShowInFeed} onChange={(e) => setReelShowInFeed(e.target.checked)} />
            </label>
          </div>
        </div>
      </div>
    );

    const header = (
      <div className={isModal ? 'sf-create-modal-header' : 'sf-subpage-header'}>
        <div>
          <h2 className="sf-create-modal-title">
            <Clapperboard size={19} style={{ color: '#DA7B93' }} /> Create New Reel
          </h2>
          <div className="sf-muted" style={{ margin: '2px 0 0' }}>Create, share and inspire your school community</div>
        </div>
        <button
          type="button"
          className="sf-icon-btn"
          style={{ fontSize: '1.35rem' }}
          onClick={() => (isModal ? closeCreateReelModal() : go('reels'))}
          aria-label="Close"
        >
          ×
        </button>
      </div>
    );

    const footer = (
      <div className={isModal ? 'sf-create-modal-footer' : 'sf-form-actions'} style={isModal ? undefined : { marginTop: 14 }}>
        <button type="button" className="sp-btn sp-btn-ghost" disabled={publishing} onClick={() => (isModal ? closeCreateReelModal() : go('reels'))}>
          Cancel
        </button>
        <button type="button" className="sp-btn sp-btn-secondary" disabled={publishing || !reelVideoFile} onClick={() => setPreviewReelOpen((p) => !p)}>
          <Eye size={15} /> {previewReelOpen ? 'Back to Edit' : 'Preview Reel'}
        </button>
        <button type="submit" className="sp-btn sp-btn-primary" disabled={publishing || !reelVideoFile}>
          {publishing ? (uploadStatus || 'Publishing...') : 'Publish Reel'}
        </button>
      </div>
    );

    if (isModal) {
      return (
        <div className="sf-modal-backdrop" onClick={closeCreateReelModal}>
          <form className="sf-create-modal" style={{ width: 'min(880px, 95vw)' }} onClick={(e) => e.stopPropagation()} onSubmit={handleCreateReel}>
            {header}
            <div className="sf-create-modal-body">{bodyContent}</div>
            {footer}
          </form>
        </div>
      );
    }

    return (
      <form className="sf-subpage-card" onSubmit={handleCreateReel}>
        {header}
        {bodyContent}
        {footer}
      </form>
    );
  }

  // ---- Subpage: Create Reel ----
  if (activeSubpage === 'create-reel') {
    return renderCreateReelStudio(false);
  }

  // ---- Subpage: Stories ----
  if (activeSubpage === 'stories') {
    return (
      <div className="sf-subpage-card">
        <div className="sf-subpage-header">
          <h2><Aperture size={20} /> Active Stories (24h)</h2>
          <button type="button" className="sp-btn sp-btn-primary" onClick={() => setCreateStoryOpen(true)}>
            <Plus size={16} /> Create Story
          </button>
        </div>
        {stories.length === 0 ? (
          <div className="sf-empty">No active stories right now.</div>
        ) : (
          <div className="sf-stories-grid">
            {stories.map((s) => (
              <button
                key={s.id}
                type="button"
                className="sf-story-card"
                style={{ background: s.backgroundStyle || '#0D353C', color: s.textColor || '#FFF', overflow: 'hidden', position: 'relative' }}
                onClick={() => setActiveStory(s)}
              >
                <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>{s.authorName ?? 'Student'}</div>
                {s.mediaFileId ? (
                  <AuthMedia
                    fileId={s.mediaFileId}
                    accessToken={accessToken}
                    isVideo={s.storyType === 'VIDEO' || Boolean(s.mediaMimeType?.startsWith('video/'))}
                    alt={s.textContent || 'Story media'}
                    maxHeight={140}
                  />
                ) : (
                  <p style={{ margin: 'auto 0' }}>{s.textContent || 'Story'}</p>
                )}
                <span style={{ fontSize: '0.72rem', opacity: 0.85 }}>{relativeTime(s.createdAt)}</span>
              </button>
            ))}
          </div>
        )}
        {createStoryOpen && renderCreateStoryStudio(true)}
        {renderSocialOverlays()}
      </div>
    );
  }

  // ---- Shared Create Story Studio (Popup Modal & /create-story) ----
  function renderCreateStoryStudio(isModal: boolean) {
    const GRADIENTS = [
      'linear-gradient(135deg, #0D353C, #DA7B93)',
      'linear-gradient(135deg, #0A272D, #1B6B78)',
      'linear-gradient(135deg, #512B38, #DA7B93)',
      'linear-gradient(135deg, #1E3A5F, #0D7377)',
      'linear-gradient(135deg, #7C3A5E, #D97E95)',
      'linear-gradient(135deg, #134E4A, #2DD4BF)',
    ];
    const COLORS = ['#FFFFFF', '#F6A6BA', '#FFE082', '#80DEEA', '#E1BEE7'];
    const EMOJIS = ['🚀', '🔥', '🎉', '✨', '💡', '👏', '❤️', '🎓'];

    const liveCanvas = (
      <div
        className="sf-reel-frame"
        style={{
          width: '100%',
          maxWidth: 275,
          aspectRatio: '9 / 16',
          maxHeight: 450,
          background: storyBg,
          color: storyTextColor,
          padding: 14,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div style={{ width: '100%' }}>
          <div className="sf-story-progress-row" style={{ marginBottom: 10 }}>
            <div className="sf-story-progress-seg active" />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="sf-avatar-sm" style={{ width: 28, height: 28, fontSize: '0.72rem' }}>
              {(myProfile?.fullName ?? 'S').slice(0, 1).toUpperCase()}
            </div>
            <div style={{ textAlign: 'left', fontSize: '0.8rem', fontWeight: 700, color: '#FFF' }}>
              {myProfile?.fullName ?? 'Student'}
            </div>
          </div>
        </div>

        <div style={{ width: '100%', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 10, overflow: 'hidden', padding: '8px 0' }}>
          {storyType !== 'TEXT' && storyMediaFile && (
            storyMediaFile.type.startsWith('video/') ? (
              <video src={storyMediaFile.url} controls playsInline style={{ width: '100%', maxHeight: 260, borderRadius: 10, background: '#000' }} />
            ) : (
              <img src={storyMediaFile.url} alt={storyMediaFile.name} style={{ width: '100%', maxHeight: 260, objectFit: 'contain', borderRadius: 10 }} />
            )
          )}
          <div
            style={{
              width: '100%',
              textAlign: storyTextAlign,
              fontSize: storyType === 'TEXT' ? '1.15rem' : '0.9rem',
              fontWeight: 700,
              color: storyTextColor,
              wordBreak: 'break-word',
              textShadow: '0 2px 8px rgba(0,0,0,0.45)',
            }}
          >
            {storyText || (storyType === 'TEXT' ? 'Learn. Create. Innovate.' : '')}
          </div>
        </div>

        <div style={{ width: '100%', fontSize: '0.72rem', color: 'rgba(255,255,255,0.8)', textAlign: 'center' }}>
          Visible for 24 hours
        </div>
      </div>
    );

    const bodyContent = previewStoryOpen ? (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 8 }}>{liveCanvas}</div>
    ) : (
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(230px, 280px) minmax(0, 1fr)', gap: 20, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          {liveCanvas}
        </div>

        <div className="sf-form-grid">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="sf-avatar-sm">{(myProfile?.fullName ?? 'S').slice(0, 1).toUpperCase()}</div>
            <div>
              <div className="sf-author-name">{myProfile?.fullName ?? 'Student'}</div>
              <div className="sf-post-meta">{myProfile?.schoolName ?? 'Verified School'}</div>
            </div>
          </div>

          {storyType !== 'TEXT' && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <label className="sp-btn sp-btn-secondary" style={{ flex: 1 }}>
                <ImageIcon size={15} /> {storyMediaFile ? 'Replace File' : `Select ${storyType === 'PHOTO' ? 'Photo' : 'Video'}`}
                <input
                  type="file"
                  accept={storyType === 'PHOTO' ? 'image/jpeg,image/png,image/webp' : 'video/mp4,video/webm'}
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setStoryMediaFile({ name: f.name, url: URL.createObjectURL(f), type: f.type, file: f });
                  }}
                />
              </label>
              {storyMediaFile && (
                <button type="button" className="sp-btn sp-btn-ghost" onClick={() => setStoryMediaFile(null)}>
                  <Trash2 size={14} /> Remove
                </button>
              )}
            </div>
          )}

          <label className="sf-field">
            <span>Story Text {storyType === 'TEXT' ? '*' : '(optional overlay)'}</span>
            <textarea
              rows={2}
              maxLength={200}
              value={storyText}
              onChange={(e) => setStoryText(e.target.value)}
              placeholder="Learn. Create. Innovate."
              required={storyType === 'TEXT'}
            />
            <span className="sf-muted" style={{ margin: 0, textAlign: 'right' }}>{storyText.length} / 200</span>
          </label>

          <div className="sf-field">
            <span>Background</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {GRADIENTS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setStoryBg(g)}
                  aria-label="Select background gradient"
                  style={{
                    width: 42,
                    height: 30,
                    borderRadius: 8,
                    background: g,
                    border: storyBg === g ? '2.5px solid #DA7B93' : '1px solid rgba(255,255,255,0.2)',
                    cursor: 'pointer',
                  }}
                />
              ))}
            </div>
          </div>

          <div className="sf-row-2">
            <div className="sf-field">
              <span>Text Colour</span>
              <div style={{ display: 'flex', gap: 7 }}>
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setStoryTextColor(c)}
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: '50%',
                      background: c,
                      border: storyTextColor === c ? '2.5px solid #DA7B93' : '1px solid rgba(255,255,255,0.3)',
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
            </div>
            <div className="sf-field">
              <span>Align</span>
              <div style={{ display: 'flex', gap: 6 }}>
                {(['left', 'center', 'right'] as const).map((a) => (
                  <button
                    key={a}
                    type="button"
                    className={`sf-pill ${storyTextAlign === a ? 'active' : ''}`}
                    onClick={() => setStoryTextAlign(a)}
                  >
                    {a.charAt(0).toUpperCase() + a.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="sf-field">
            <span>Quick Emojis</span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  className="sf-pill"
                  onClick={() => setStoryText((prev) => `${prev}${prev ? ' ' : ''}${em}`.slice(0, 200))}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div className="sf-adv-box">
            <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#9BB6BC', marginBottom: 4 }}>AUDIENCE &amp; SETTINGS</div>
            <label className="sf-adv-toggle-row">
              <span>Allow Replies</span>
              <input className="sf-switch" type="checkbox" checked={storyAllowReplies} onChange={(e) => setStoryAllowReplies(e.target.checked)} />
            </label>
            <label className="sf-adv-toggle-row">
              <span>Allow Reactions</span>
              <input className="sf-switch" type="checkbox" checked={storyAllowReactions} onChange={(e) => setStoryAllowReactions(e.target.checked)} />
            </label>
          </div>
        </div>
      </div>
    );

    const header = (
      <div className={isModal ? 'sf-create-modal-header' : 'sf-subpage-header'}>
        <div>
          <h2 className="sf-create-modal-title">
            <Sparkles size={19} style={{ color: '#DA7B93' }} /> Create New Story
          </h2>
          <div className="sf-muted" style={{ margin: '2px 0 0' }}>Share a moment. Inspire your community.</div>
        </div>
        <div className="sf-type-pills" style={{ marginBottom: 0 }}>
          {(['TEXT', 'PHOTO', 'VIDEO'] as const).map((t) => (
            <button key={t} type="button" className={`sf-pill ${storyType === t ? 'active' : ''}`} onClick={() => setStoryType(t)}>
              {t} Story
            </button>
          ))}
        </div>
        <button
          type="button"
          className="sf-icon-btn"
          style={{ fontSize: '1.35rem' }}
          onClick={() => (isModal ? closeCreateStoryModal() : go('stories'))}
          aria-label="Close"
        >
          ×
        </button>
      </div>
    );

    const footer = (
      <div className={isModal ? 'sf-create-modal-footer' : 'sf-form-actions'} style={isModal ? undefined : { marginTop: 14 }}>
        <button type="button" className="sp-btn sp-btn-ghost" disabled={publishing} onClick={() => (isModal ? closeCreateStoryModal() : go('stories'))}>
          Cancel
        </button>
        <button type="button" className="sp-btn sp-btn-secondary" disabled={publishing} onClick={() => setPreviewStoryOpen((p) => !p)}>
          <Eye size={15} /> {previewStoryOpen ? 'Back to Edit' : 'Preview Story'}
        </button>
        <button type="submit" className="sp-btn sp-btn-primary" disabled={publishing}>
          {publishing ? (uploadStatus || 'Publishing...') : 'Publish Story'}
        </button>
      </div>
    );

    if (isModal) {
      return (
        <div className="sf-modal-backdrop" onClick={closeCreateStoryModal}>
          <form className="sf-create-modal" style={{ width: 'min(880px, 95vw)' }} onClick={(e) => e.stopPropagation()} onSubmit={handleCreateStory}>
            {header}
            <div className="sf-create-modal-body">{bodyContent}</div>
            {footer}
          </form>
        </div>
      );
    }

    return (
      <form className="sf-subpage-card" onSubmit={handleCreateStory}>
        {header}
        {bodyContent}
        {footer}
      </form>
    );
  }

  // ---- Subpage: Create Story ----
  if (activeSubpage === 'create-story') {
    return renderCreateStoryStudio(false);
  }

  // ---- Subpage: My Content Management Dashboard ----
  if (activeSubpage === 'my-content') {
    const q = mcSearch.trim().toLowerCase();
    const filteredPosts = posts
      .filter((p) =>
        !q
          ? true
          : p.content.toLowerCase().includes(q) ||
            (p.categoryName ?? '').toLowerCase().includes(q) ||
            p.hashtags.some((h) => h.toLowerCase().includes(q)),
      )
      .sort((a, b) => {
        if (mcSort === 'OLDEST') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        if (mcSort === 'LIKED') return b.likesCount - a.likesCount;
        if (mcSort === 'COMMENTED') return b.commentsCount - a.commentsCount;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

    const allChecked = filteredPosts.length > 0 && filteredPosts.every((p) => mcSelectedIds.includes(p.id));
    const statusClass = (status: string) => {
      if (status === 'PENDING_REVIEW') return 'pending';
      if (status === 'REJECTED') return 'rejected';
      if (status === 'DRAFT') return 'draft';
      if (status === 'ARCHIVED') return 'archived';
      if (status === 'DELETED') return 'deleted';
      return '';
    };

    const runBulkAction = async (action: 'archive' | 'delete') => {
      if (mcSelectedIds.length === 0) return;
      if (!window.confirm(`${action === 'delete' ? 'Delete' : 'Archive'} ${mcSelectedIds.length} selected item(s)?`)) return;
      try {
        for (const id of mcSelectedIds) {
          if (action === 'archive') {
            await apiRequest(`/social/posts/${id}`, accessToken, {
              method: 'PATCH',
              body: JSON.stringify({ isArchived: true }),
            });
          } else {
            await apiRequest(`/social/posts/${id}`, accessToken, { method: 'DELETE' });
          }
        }
        setMcSelectedIds([]);
        onNotify(`Bulk ${action} complete.`, 'success');
        await Promise.all([loadFeedData(), loadMyProfile()]);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : `Bulk ${action} failed`, 'error');
      }
    };

    return (
      <div className="sf-creator-wrap">
        {/* Header Banner */}
        <div className="sf-mc-banner">
          <div>
            <div className="sf-creator-eyebrow">MY CONTENT</div>
            <h2 className="sf-creator-title" style={{ fontSize: '1.55rem' }}>Manage Your Creations</h2>
            <p className="sf-muted" style={{ margin: 0, fontSize: '0.88rem' }}>
              View, edit, archive or delete your posts, reels and stories.
            </p>
          </div>
          <div className="sf-menu-wrap">
            <button
              type="button"
              className="sp-btn sp-btn-primary"
              onClick={() => setMcNewMenuOpen((o) => !o)}
            >
              <Plus size={16} /> New Content <ChevronDown size={15} />
            </button>
            {mcNewMenuOpen && (
              <div className="sf-dropdown-menu" style={{ top: 46, minWidth: 168 }}>
                <button type="button" onClick={() => { setMcNewMenuOpen(false); setPostType('PHOTO'); setCreatePostOpen(true); }}>Create Post</button>
                <button type="button" onClick={() => { setMcNewMenuOpen(false); setCreateReelOpen(true); }}>Create Reel</button>
                <button type="button" onClick={() => { setMcNewMenuOpen(false); setCreateStoryOpen(true); }}>Create Story</button>
              </div>
            )}
          </div>
        </div>

        {/* 4 Statistics Cards */}
        <div className="sf-creator-stats">
          <button type="button" className="sf-creator-stat" onClick={() => setMyTab('ALL')}>
            <strong>{myProfile?.postsCount ?? posts.length}</strong>
            <span>Total Posts</span>
          </button>
          <button type="button" className="sf-creator-stat" onClick={() => { setReelFilter('MINE'); setCentreTab('REELS'); go('reels'); }}>
            <strong>{myProfile?.reelsCount ?? reels.filter((r) => r.isMine).length}</strong>
            <span>Videos / Reels</span>
          </button>
          <button type="button" className="sf-creator-stat" onClick={() => go('stories')}>
            <strong>{stories.filter((s) => s.isMine).length}</strong>
            <span>Active Stories</span>
          </button>
          <button type="button" className="sf-creator-stat" onClick={() => setMyTab('DRAFTS')}>
            <strong>{posts.filter((p) => p.isDraft).length}</strong>
            <span>Saved Drafts</span>
          </button>
        </div>

        {/* Filters & Toolbar */}
        <div className="sf-subpage-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="sf-type-pills" style={{ marginBottom: 0 }}>
            {[
              { id: 'ALL', label: 'All' },
              { id: 'PHOTOS', label: 'Photos' },
              { id: 'VIDEOS', label: 'Videos' },
              { id: 'DRAFTS', label: 'Drafts' },
              { id: 'PENDING_REVIEW', label: 'Pending Review' },
              { id: 'REJECTED', label: 'Rejected' },
              { id: 'ARCHIVED', label: 'Archived' },
              { id: 'DELETED', label: 'Deleted' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                className={`sf-pill ${myTab === t.id ? 'active' : ''}`}
                onClick={() => { setMyTab(t.id); setMcSelectedIds([]); }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="sf-mc-toolbar">
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={allChecked}
                style={{ accentColor: '#DA7B93' }}
                onChange={(e) => setMcSelectedIds(e.target.checked ? filteredPosts.map((p) => p.id) : [])}
              />
              Select All ({filteredPosts.length})
            </label>
            <div className="sf-mc-toolbar-right">
              <div className="sf-search-box" style={{ maxWidth: 260 }}>
                <Search size={14} />
                <input
                  type="text"
                  value={mcSearch}
                  onChange={(e) => setMcSearch(e.target.value)}
                  placeholder="Search your content..."
                />
              </div>
              <select
                value={mcSort}
                onChange={(e) => setMcSort(e.target.value as typeof mcSort)}
                style={{ background: 'rgba(8,30,34,0.75)', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 10, color: '#E7F1F3', padding: '7px 10px', fontSize: '0.8rem' }}
              >
                <option value="NEWEST">Sort By: Newest</option>
                <option value="OLDEST">Oldest First</option>
                <option value="LIKED">Most Liked</option>
                <option value="COMMENTED">Most Commented</option>
              </select>
              <button type="button" className={`sp-btn ${mcView === 'GRID' ? 'sp-btn-primary' : 'sp-btn-ghost'}`} style={{ minHeight: 36, padding: '6px 10px' }} onClick={() => setMcView('GRID')} aria-label="Grid view">
                <LayoutGrid size={15} />
              </button>
              <button type="button" className={`sp-btn ${mcView === 'LIST' ? 'sp-btn-primary' : 'sp-btn-ghost'}`} style={{ minHeight: 36, padding: '6px 10px' }} onClick={() => setMcView('LIST')} aria-label="List view">
                <MoreHorizontal size={15} />
              </button>
            </div>
          </div>

          {mcSelectedIds.length > 0 && (
            <div className="sf-mc-bulk-bar">
              <strong>{mcSelectedIds.length} selected</strong>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="sp-btn sp-btn-secondary" style={{ minHeight: 32, padding: '4px 10px' }} onClick={() => runBulkAction('archive')}>Archive Selected</button>
                <button type="button" className="sp-btn sp-btn-ghost" style={{ minHeight: 32, padding: '4px 10px' }} onClick={() => runBulkAction('delete')}>Delete Selected</button>
                <button type="button" className="sp-btn sp-btn-ghost" style={{ minHeight: 32, padding: '4px 10px' }} onClick={() => setMcSelectedIds([])}>Clear</button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="sf-empty">Loading your content...</div>
          ) : filteredPosts.length === 0 ? (
            <div className="sf-empty">No content found in this filter.</div>
          ) : (
            <div className={mcView === 'GRID' ? 'sf-mc-grid' : 'sf-mc-list'}>
              {filteredPosts.map((p) => {
                const checked = mcSelectedIds.includes(p.id);
                return (
                  <div key={p.id} className={`sf-mc-card ${mcView === 'LIST' ? 'list' : ''}`}>
                    <div className="sf-mc-media">
                      {p.mediaFileIds.length > 0 ? (
                        <AuthMedia
                          fileId={p.mediaFileIds[0]}
                          accessToken={accessToken}
                          isVideo={p.mediaFiles?.[0]?.isVideo ?? p.postType === 'VIDEO'}
                          isAudio={p.mediaFiles?.[0]?.isAudio ?? p.postType === 'AUDIO'}
                          alt={p.content || 'Post media'}
                          maxHeight={165}
                          onClick={() => setLightboxMedia({ fileId: p.mediaFileIds[0], isVideo: p.mediaFiles?.[0]?.isVideo ?? p.postType === 'VIDEO', alt: p.content || 'Post media' })}
                        />
                      ) : (
                        <div className="sf-muted" style={{ padding: 12, textAlign: 'center', margin: 0 }}>{p.postType}</div>
                      )}
                      <span className="sf-carousel-badge" style={{ top: 8, left: 8, right: 'auto' }}>
                        {p.postType}{p.mediaFileIds.length > 1 ? ` · ${p.mediaFileIds.length}` : ''}
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        style={{ position: 'absolute', top: 8, right: 8, accentColor: '#DA7B93', cursor: 'pointer' }}
                        onChange={(e) =>
                          setMcSelectedIds((prev) =>
                            e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                          )
                        }
                      />
                    </div>
                    <div className="sf-mc-body">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <strong style={{ fontSize: '0.84rem', color: '#FFF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {p.content || '(No caption)'}
                        </strong>
                        <span className={`sf-mc-status ${statusClass(p.moderationStatus)}`}>{p.moderationStatus.replace('_', ' ')}</span>
                      </div>
                      <div className="sf-muted" style={{ margin: 0, display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                        <span>{relativeTime(p.createdAt)}</span>
                        <span>♥ {p.likesCount} · 💬 {p.commentsCount}</span>
                      </div>
                    </div>
                    {mcView === 'GRID' && (
                      <div className="sf-mc-footer">
                        <button type="button" className="sp-btn sp-btn-ghost" onClick={() => handlePostAction(p, 'archive')}>
                          {p.isArchived ? 'Restore' : 'Archive'}
                        </button>
                        <button type="button" className="sp-btn sp-btn-ghost" onClick={() => handlePostAction(p, 'delete')}>
                          <Trash2 size={13} /> Delete
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {createPostOpen && renderCreatePostStudio(true)}
        {createReelOpen && renderCreateReelStudio(true)}
        {createStoryOpen && renderCreateStoryStudio(true)}
        {lightboxMedia && (
          <div className="sf-story-modal" onClick={() => setLightboxMedia(null)}>
            <div style={{ position: 'relative', maxWidth: '92vw', maxHeight: '90vh' }} onClick={(e) => e.stopPropagation()}>
              <button type="button" className="sf-story-close" style={{ top: -36, right: 0 }} onClick={() => setLightboxMedia(null)}>×</button>
              <AuthMedia fileId={lightboxMedia.fileId} accessToken={accessToken} isVideo={lightboxMedia.isVideo} alt={lightboxMedia.alt} fit="contain" maxHeight="85vh" />
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---- Subpage: Saved Content ----
  if (activeSubpage === 'saved') {
    return (
      <div className="sf-subpage-card">
        <div className="sf-subpage-header">
          <h2><Bookmark size={20} /> Saved Content & Collections</h2>
        </div>
        <form
          className="sf-inline-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newCollectionName.trim()) return;
            await apiRequest('/social/collections', accessToken, {
              method: 'POST',
              body: JSON.stringify({ name: newCollectionName.trim() }),
            });
            setNewCollectionName('');
            await loadSavedData();
          }}
        >
          <input
            type="text"
            value={newCollectionName}
            onChange={(e) => setNewCollectionName(e.target.value)}
            placeholder="New private collection name..."
          />
          <button type="submit" className="sp-btn sp-btn-primary">Create Collection</button>
        </form>
        <div className="sf-my-grid">
          {(savedData?.saves ?? []).map((s) => (
            <div key={s.id} className="sf-my-item">
              <div className="sf-my-badge">{s.post?.postType ?? 'POST'}</div>
              {(s.post?.mediaFileIds?.length ?? 0) > 0 && (
                <AuthMedia
                  fileId={s.post.mediaFileIds[0]}
                  accessToken={accessToken}
                  isVideo={s.post.mediaFiles?.[0]?.isVideo ?? s.post.postType === 'VIDEO'}
                  isAudio={s.post.mediaFiles?.[0]?.isAudio ?? s.post.postType === 'AUDIO'}
                  alt={s.post.content || 'Saved post'}
                  maxHeight={180}
                />
              )}
              <p style={{ margin: 0 }}>{s.post?.content ?? ''}</p>
              <button type="button" className="sp-btn sp-btn-ghost" onClick={() => s.post?.id && toggleSave(s.post.id)}>
                Remove
              </button>
            </div>
          ))}
          {(savedData?.saves ?? []).length === 0 && <div className="sf-empty">Your saved content will appear here.</div>}
        </div>
      </div>
    );
  }

  // ---- Subpage: Connections ----
  if (activeSubpage === 'connections') {
    const listMap: Record<typeof connTab, ConnectionUser[]> = {
      followers: connections.followers,
      following: connections.following,
      requests: connections.incomingRequests,
      suggested: suggestedStudents,
      blocked: connections.blocked,
      muted: connections.muted,
    };
    const activeList = listMap[connTab] ?? [];
    return (
      <div className="sf-subpage-card">
        <div className="sf-subpage-header">
          <h2><Users size={20} /> My Connections</h2>
          <button type="button" className="sp-btn sp-btn-ghost" onClick={() => go('feed')}>Back to Feed</button>
        </div>
        <div className="sf-conn-stats" style={{ marginBottom: 14 }}>
          <div><strong>{connections.followers.length}</strong><span>Followers</span></div>
          <div><strong>{connections.following.length}</strong><span>Following</span></div>
          <div><strong>{connections.incomingRequests.length}</strong><span>Requests</span></div>
          <div><strong>{connections.blocked.length}</strong><span>Blocked</span></div>
          <div><strong>{connections.muted.length}</strong><span>Muted</span></div>
        </div>
        <div className="sf-type-pills">
          {([
            { id: 'followers', label: `Followers (${connections.followers.length})` },
            { id: 'following', label: `Following (${connections.following.length})` },
            { id: 'requests', label: `Follow Requests (${connections.incomingRequests.length})` },
            { id: 'suggested', label: 'Suggested Students' },
            { id: 'blocked', label: `Blocked (${connections.blocked.length})` },
            { id: 'muted', label: `Muted (${connections.muted.length})` },
          ] as const).map((t) => (
            <button key={t.id} type="button" className={`sf-pill ${connTab === t.id ? 'active' : ''}`} onClick={() => setConnTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        {activeList.length === 0 ? (
          <div className="sf-empty">
            <Users size={28} style={{ marginBottom: 8, opacity: 0.7 }} />
            <p>Discover students and start connecting.</p>
            <button type="button" className="sp-btn sp-btn-primary" onClick={() => go('feed')}>Explore Feed</button>
          </div>
        ) : (
          <div className="sf-conn-list">
            {activeList.map((u) => {
              const uid = u.userId ?? u.id;
              return (
                <div key={u.id} className="sf-conn-row">
                  <div className="sf-conn-person" onClick={() => openStudentProfile(uid)}>
                    <div className={`sf-avatar-sm ${u.hasActiveStory ? 'has-story' : ''}`}>
                      {(u.fullName || 'S').slice(0, 1).toUpperCase()}
                    </div>
                    <div className="sf-conn-meta">
                      <strong>{u.fullName}</strong>
                      <span>
                        {u.username ? `@${u.username}` : (u.schoolName ?? 'Student')}
                        {u.studentClass ? ` · Class ${u.studentClass}` : ''}
                      </span>
                    </div>
                  </div>
                  <div className="sf-conn-actions">
                    {connTab === 'requests' && u.requestId ? (
                      <>
                        <button type="button" className="sf-follow-btn" onClick={() => void respondFollowRequest(u.requestId!, 'ACCEPT')}>Confirm</button>
                        <button type="button" className="sf-follow-btn outline" onClick={() => void respondFollowRequest(u.requestId!, 'REJECT')}>Delete</button>
                      </>
                    ) : connTab === 'blocked' ? (
                      <button
                        type="button"
                        className="sf-follow-btn outline"
                        onClick={async () => {
                          await apiRequest(`/social/block/${uid}`, accessToken, { method: 'POST' });
                          await refreshSocialState(uid);
                        }}
                      >
                        Unblock
                      </button>
                    ) : connTab === 'muted' ? (
                      <button
                        type="button"
                        className="sf-follow-btn outline"
                        onClick={async () => {
                          await apiRequest(`/social/mute/${uid}`, accessToken, { method: 'POST' });
                          await refreshSocialState(uid);
                        }}
                      >
                        Unmute
                      </button>
                    ) : (
                      <>
                        {renderRelationButton(uid, u.relationStatus, {
                          isFollowing: u.isFollowing,
                          incomingRequestId: u.incomingRequestId,
                          outgoingRequestId: u.outgoingRequestId,
                        })}
                        {connTab === 'followers' && (
                          <button type="button" className="sf-follow-btn outline" onClick={() => void removeFollower(uid)}>
                            Remove
                          </button>
                        )}
                      </>
                    )}
                    <button type="button" className="sp-btn sp-btn-ghost" style={{ padding: '5px 10px', fontSize: '0.75rem' }} onClick={() => openStudentProfile(uid)}>
                      View Profile
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {renderSocialOverlays()}
      </div>
    );
  }

  // ---- Subpage: Activity & Notifications ----
  if (activeSubpage === 'activity') {
    const unreadCount = notifications.filter((n) => !n.isRead).length;
    const formatNotifTitle = (n: { title?: string; type: string }) => {
      if (n.title && !/^[A-Z0-9_]+$/.test(n.title)) return n.title;
      return n.type
        .toLowerCase()
        .split('_')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
    };
    const notifTone = (type: string) => {
      const t = type.toUpperCase();
      if (t.includes('APPROV')) return { cls: 'success', Icon: Check };
      if (t.includes('LIKE')) return { cls: '', Icon: Heart };
      if (t.includes('COMMENT') || t.includes('REPLY')) return { cls: 'comment', Icon: MessageCircle };
      if (t.includes('FOLLOW')) return { cls: 'follow', Icon: Users };
      if (t.includes('STORY')) return { cls: 'story', Icon: Aperture };
      return { cls: '', Icon: Bell };
    };
    const toggleNotifRead = async (id: string, isRead: boolean) => {
      setOpenNotifMenuId(null);
      try {
        await apiRequest(`/social/notifications/${id}/read`, accessToken, {
          method: 'PATCH',
          body: JSON.stringify({ isRead }),
        });
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead } : n)));
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Failed to update notification', 'error');
      }
    };
    const dismissNotif = async (id: string) => {
      setOpenNotifMenuId(null);
      try {
        await apiRequest(`/social/notifications/${id}`, accessToken, { method: 'DELETE' });
        setNotifications((prev) => prev.filter((n) => n.id !== id));
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Failed to dismiss notification', 'error');
      }
    };
    const filteredNotifs = notifications.filter((n) => {
      if (activityFilter === 'ALL') return true;
      if (activityFilter === 'UNREAD') return !n.isRead;
      return n.type?.toUpperCase().includes(activityFilter);
    });
    const bucketLabel = (iso: string) => {
      const hrs = (Date.now() - new Date(iso).getTime()) / 3600000;
      if (hrs < 24) return 'Today';
      if (hrs < 48) return 'Yesterday';
      if (hrs < 168) return 'This Week';
      return 'Earlier';
    };
    const groups = ['Today', 'Yesterday', 'This Week', 'Earlier']
      .map((label) => ({ label, items: filteredNotifs.filter((n) => bucketLabel(n.createdAt) === label) }))
      .filter((g) => g.items.length > 0);

    return (
      <div className="sf-creator-wrap">
        <div className="sf-notif-banner">
          <div>
            <div className="sf-creator-eyebrow">ACTIVITY &amp; NOTIFICATIONS</div>
            <h2 className="sf-creator-title" style={{ fontSize: '1.55rem' }}>Stay in the Loop</h2>
            <p className="sf-muted" style={{ margin: 0, fontSize: '0.88rem' }}>
              Your latest updates, interactions and important alerts in one place.
            </p>
          </div>
          <div className="sf-notif-bell-wrap">
            <Bell size={30} />
            {unreadCount > 0 && <span className="sf-notif-count-badge">{unreadCount}</span>}
          </div>
        </div>

        <div className="sf-subpage-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Follow Requests Panel */}
          {(connections.incomingRequests.length > 0 || connections.outgoingRequests.length > 0) && (
            <div className="sf-follow-req-panel">
              <div className="sf-follow-req-head">
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: '0.94rem' }}>
                  <UserPlus size={16} style={{ color: '#DA7B93' }} /> Follow Requests
                  {connections.incomingRequests.length > 0 && (
                    <span className="sf-req-badge">{connections.incomingRequests.length}</span>
                  )}
                </strong>
                <button type="button" className="sp-btn sp-btn-ghost" style={{ fontSize: '0.76rem', padding: '4px 10px' }} onClick={() => go('connections')}>
                  Manage All
                </button>
              </div>
              {connections.incomingRequests.length > 0 && (
                <div className="sf-conn-list">
                  {connections.incomingRequests.map((u) => {
                    const uid = u.userId ?? u.id;
                    return (
                      <div key={u.id} className="sf-conn-row">
                        <div className="sf-conn-person" onClick={() => openStudentProfile(uid)}>
                          <div className="sf-avatar-sm">{(u.fullName || 'S').slice(0, 1).toUpperCase()}</div>
                          <div className="sf-conn-meta">
                            <strong>{u.fullName}</strong>
                            <span>
                              {u.username ? `@${u.username}` : (u.schoolName ?? 'Student')}
                              {u.createdAt ? ` · ${relativeTime(u.createdAt)}` : ''}
                            </span>
                          </div>
                        </div>
                        <div className="sf-conn-actions">
                          {u.requestId && (
                            <>
                              <button type="button" className="sf-follow-btn" onClick={() => void respondFollowRequest(u.requestId!, 'ACCEPT')}>
                                Confirm
                              </button>
                              <button type="button" className="sf-follow-btn outline" onClick={() => void respondFollowRequest(u.requestId!, 'REJECT')}>
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {connections.outgoingRequests.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div className="sf-notif-group-title" style={{ marginTop: 0 }}>Sent Requests ({connections.outgoingRequests.length})</div>
                  <div className="sf-conn-list">
                    {connections.outgoingRequests.map((u) => {
                      const uid = u.userId ?? u.id;
                      return (
                        <div key={u.id} className="sf-conn-row">
                          <div className="sf-conn-person" onClick={() => openStudentProfile(uid)}>
                            <div className="sf-avatar-sm">{(u.fullName || 'S').slice(0, 1).toUpperCase()}</div>
                            <div className="sf-conn-meta">
                              <strong>{u.fullName}</strong>
                              <span>Pending approval</span>
                            </div>
                          </div>
                          {u.requestId && (
                            <button type="button" className="sf-follow-btn outline" onClick={() => void cancelFollowRequest(u.requestId!)}>
                              Cancel
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="sf-subpage-header" style={{ marginBottom: 0 }}>
            <div className="sf-type-pills" style={{ marginBottom: 0 }}>
              {[
                { id: 'ALL', label: 'All' },
                { id: 'UNREAD', label: `Unread (${unreadCount})` },
                { id: 'LIKE', label: 'Likes' },
                { id: 'COMMENT', label: 'Comments' },
                { id: 'REPLY', label: 'Replies' },
                { id: 'FOLLOW', label: 'Follows' },
                { id: 'MENTION', label: 'Mentions' },
                { id: 'STORY', label: 'Stories' },
                { id: 'MODERATION', label: 'Moderation' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`sf-pill ${activityFilter === f.id ? 'active' : ''}`}
                  onClick={() => setActivityFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="sp-btn sp-btn-secondary"
              disabled={unreadCount === 0}
              onClick={async () => {
                await apiRequest('/notifications/read-all', accessToken, { method: 'PATCH' }).catch(() => {});
                setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
                onNotify('All notifications marked as read.', 'success');
              }}
            >
              <Check size={15} /> Mark All as Read
            </button>
          </div>

          {filteredNotifs.length === 0 ? (
            <div className="sf-empty">
              <Bell size={32} style={{ marginBottom: 8, opacity: 0.65 }} />
              <strong style={{ display: 'block', color: '#FFFFFF', marginBottom: 4 }}>You&apos;re all caught up!</strong>
              <span>New likes, comments, followers and updates will appear here.</span>
            </div>
          ) : (
            <div>
              {groups.map((g) => (
                <div key={g.label}>
                  <div className="sf-notif-group-title">{g.label}</div>
                  <div className="sf-notif-list">
                    {g.items.map((n) => {
                      const { cls, Icon } = notifTone(n.type);
                      return (
                        <div
                          key={n.id}
                          className={`sf-notif-row ${n.isRead ? '' : 'unread'}`}
                          onClick={() => {
                            if (!n.isRead) void toggleNotifRead(n.id, true);
                            const t = n.type.toUpperCase();
                            if (t.includes('REEL')) go('reels');
                            else if (t.includes('STORY')) go('stories');
                            else if (t.includes('SHARED_')) onOpenMessages?.();
                            else go('feed');
                          }}
                        >
                          <div className={`sf-notif-icon ${cls}`}>
                            <Icon size={19} />
                          </div>
                          <div className="sf-notif-body">
                            <strong>{formatNotifTitle(n)}</strong>
                            <p>{n.message}</p>
                          </div>
                          <span className="sf-muted" style={{ margin: 0, whiteSpace: 'nowrap' }}>{relativeTime(n.createdAt)}</span>
                          {!n.isRead && <span className="sf-notif-dot" />}
                          <div className="sf-menu-wrap" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="sf-icon-btn"
                              aria-label="Notification options"
                              onClick={() => setOpenNotifMenuId((cur) => (cur === n.id ? null : n.id))}
                            >
                              <MoreHorizontal size={17} />
                            </button>
                            {openNotifMenuId === n.id && (
                              <div className="sf-dropdown-menu">
                                <button type="button" onClick={() => toggleNotifRead(n.id, !n.isRead)}>
                                  {n.isRead ? 'Mark as Unread' : 'Mark as Read'}
                                </button>
                                <button type="button" onClick={() => dismissNotif(n.id)}>
                                  Dismiss
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        {renderSocialOverlays()}
      </div>
    );
  }

  // ---- Default Subpage: Main 3-Column Instagram-Style Feed ----
  return (
    <div className="sf-layout">
      {/* Left Column */}
      <aside className="sf-left-col">
        <div className="sf-card sf-profile-summary">
          {(() => {
            const myActiveStory = stories.find((s) => s.isMine);
            return (
              <div
                className={`sf-avatar-lg ${myActiveStory ? 'has-story' : ''}`}
                title={myActiveStory ? 'View your active story' : undefined}
                onClick={() => {
                  if (myActiveStory) void openStoryViewer(myActiveStory);
                }}
              >
                {(myProfile?.fullName ?? 'S').slice(0, 1).toUpperCase()}
              </div>
            );
          })()}
          <h3>{myProfile?.fullName ?? (profileError ? 'Profile Unavailable' : 'Loading...')}</h3>
          {profileError && (
            <button type="button" className="sp-btn sp-btn-ghost" style={{ marginBottom: 8 }} onClick={loadMyProfile}>
              Retry Profile
            </button>
          )}
          {myProfile?.username && <div className="sf-username">@{myProfile.username}</div>}
          <p className="sf-muted">{myProfile?.schoolName ?? 'Verified School'}</p>
          {myProfile?.bio && <p style={{ fontSize: '0.8rem', margin: '0 0 10px', color: '#D7E6E9' }}>{myProfile.bio}</p>}
          <div className="sf-stats-row">
            <button type="button" className="sf-stat-btn" onClick={() => setCentreTab('MY_POSTS')}>
              <strong>{myProfile?.postsCount ?? posts.filter((p) => p.isMine).length}</strong>
              <span>Posts</span>
            </button>
            <button type="button" className="sf-stat-btn" onClick={() => { setFollowModalSearch(''); setFollowModalOpen('followers'); }}>
              <strong>{myProfile?.followersCount ?? 0}</strong>
              <span>Followers</span>
            </button>
            <button type="button" className="sf-stat-btn" onClick={() => { setFollowModalSearch(''); setFollowModalOpen('following'); }}>
              <strong>{myProfile?.followingCount ?? 0}</strong>
              <span>Following</span>
            </button>
          </div>
          <button
            type="button"
            className="sp-btn sp-btn-primary"
            style={{ width: '100%', marginTop: 12 }}
            onClick={() => setEditProfileOpen(true)}
          >
            Edit Profile
          </button>
          <div className="sf-quick-links">
            <button type="button" className={centreTab === 'MY_POSTS' ? 'active' : ''} onClick={() => setCentreTab('MY_POSTS')}>
              <span className="sf-quick-link-left"><LayoutGrid size={15} /> My Posts</span>
              <span className="sf-quick-count">{myProfile?.postsCount ?? 0}<ChevronRight size={13} /></span>
            </button>
            <button type="button" className={centreTab === 'REELS' ? 'active' : ''} onClick={() => setCentreTab('REELS')}>
              <span className="sf-quick-link-left"><Film size={15} /> My Reels</span>
              <span className="sf-quick-count">{myProfile?.reelsCount ?? reels.filter((r) => r.isMine).length}<ChevronRight size={13} /></span>
            </button>
            <button type="button" className={centreTab === 'STORIES' ? 'active' : ''} onClick={() => setCentreTab('STORIES')}>
              <span className="sf-quick-link-left"><Aperture size={15} /> My Stories</span>
              <span className="sf-quick-count">{stories.filter((s) => s.isMine).length}<ChevronRight size={13} /></span>
            </button>
            <button type="button" className={centreTab === 'SAVED' ? 'active' : ''} onClick={() => setCentreTab('SAVED')}>
              <span className="sf-quick-link-left"><Bookmark size={15} /> Saved Content</span>
              <span className="sf-quick-count">{savedData?.saves?.length ?? 0}<ChevronRight size={13} /></span>
            </button>
            <button type="button" className={centreTab === 'TAGGED' ? 'active' : ''} onClick={() => setCentreTab('TAGGED')}>
              <span className="sf-quick-link-left"><Tag size={15} /> Tagged Content</span>
              <span className="sf-quick-count">{myProfile?.taggedCount ?? 0}<ChevronRight size={13} /></span>
            </button>
          </div>
        </div>
      </aside>

      {/* Center Column */}
      <main className="sf-center-col">
        {/* Stories Carousel */}
        <div className="sf-card sf-stories-bar">
          <button type="button" className="sf-story-bubble add" onClick={() => setCreateStoryOpen(true)}>
            <span className="sf-story-ring"><Plus size={18} /></span>
            <span>Your Story</span>
          </button>
          {Array.from(
            stories.reduce((map, s) => {
              if (!map.has(s.authorId)) map.set(s.authorId, s);
              return map;
            }, new Map<string, FeedStory>()).values(),
          ).map((s) => (
            <button key={s.id} type="button" className="sf-story-bubble" onClick={() => openStoryViewer(s)}>
              <span className={`sf-story-ring ${s.views.length > 0 ? 'viewed' : 'unseen'}`}>
                {(s.authorName ?? 'S').slice(0, 1).toUpperCase()}
              </span>
              <span className="sf-story-name">
                {s.isMine ? 'You' : (s.authorName ?? 'Student')}
              </span>
            </button>
          ))}
        </div>

        {/* Create Content Shortcuts */}
        <div className="sf-card sf-shortcuts">
          <button type="button" className="primary-shortcut" onClick={() => { setPostType('PHOTO'); setCreatePostOpen(true); }}>
            <ImageIcon size={16} /> Create Post
          </button>
          <button type="button" onClick={() => setCreateReelOpen(true)}>
            <Clapperboard size={16} /> Create Reel
          </button>
          <button type="button" onClick={() => setCreateStoryOpen(true)}>
            <Sparkles size={16} /> Create Story
          </button>
        </div>

        {/* Integrated Content Tabs */}
        <div className="sf-card sf-ig-tabs-card">
          <div className="sf-ig-tabs">
            {([
              { id: 'FEED', label: 'Feed', icon: Sparkles },
              { id: 'MY_POSTS', label: 'My Posts', icon: LayoutGrid },
              { id: 'REELS', label: 'Reels', icon: Film },
              { id: 'STORIES', label: 'Stories', icon: Aperture },
              { id: 'SAVED', label: 'Saved', icon: Bookmark },
              { id: 'TAGGED', label: 'Tagged', icon: Tag },
            ] as const).map((ct) => {
              const Icon = ct.icon;
              return (
                <button
                  key={ct.id}
                  type="button"
                  className={`sf-ig-tab ${centreTab === ct.id ? 'active' : ''}`}
                  onClick={() => setCentreTab(ct.id)}
                >
                  <Icon size={15} />
                  <span>{ct.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Feed Tabs & Filters */}
        {centreTab === 'FEED' && (
          <div className="sf-card sf-filters-bar">
            <div className="sf-tabs">
              {([
                { id: 'FOR_YOU', label: 'For You' },
                { id: 'FOLLOWING', label: 'Following' },
                { id: 'SCHOOL', label: 'School Community' },
                { id: 'LATEST', label: 'Latest' },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`sf-tab ${tab === t.id ? 'active' : ''}`}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="sf-search-row">
              <div className="sf-search-box">
                <Search size={15} />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search posts or #hashtags..."
                />
              </div>
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {centreTab === 'MY_POSTS' && (
          <div className="sf-card sf-filters-bar">
            <div className="sf-tabs" style={{ marginBottom: 0 }}>
              {([
                { id: 'ALL', label: 'All My Posts' },
                { id: 'PHOTOS', label: 'Photos' },
                { id: 'VIDEOS', label: 'Videos' },
                { id: 'DRAFTS', label: 'Drafts' },
                { id: 'PENDING_REVIEW', label: 'Pending Review' },
                { id: 'REJECTED', label: 'Rejected' },
                { id: 'ARCHIVED', label: 'Archived' },
              ] as const).map((mt) => (
                <button
                  key={mt.id}
                  type="button"
                  className={`sf-tab ${myTab === mt.id ? 'active' : ''}`}
                  onClick={() => setMyTab(mt.id)}
                >
                  {mt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Posts / Tab Content */}
        {centreTab === 'REELS' ? renderImmersiveReels() : centreTab === 'STORIES' ? (
          stories.length === 0 ? (
            <div className="sf-card sf-empty">No active stories.</div>
          ) : (
            <div className="sf-stories-grid">
              {stories.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="sf-story-card"
                  style={{ background: s.backgroundStyle || '#0D353C', color: s.textColor || '#FFF', overflow: 'hidden' }}
                  onClick={() => openStoryViewer(s)}
                >
                  <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>{s.authorName ?? 'Student'}</div>
                  {s.mediaFileId ? (
                    <AuthMedia
                      fileId={s.mediaFileId}
                      accessToken={accessToken}
                      isVideo={s.storyType === 'VIDEO' || Boolean(s.mediaMimeType?.startsWith('video/'))}
                      alt={s.textContent || 'Story'}
                      maxHeight={130}
                    />
                  ) : (
                    <p style={{ margin: 'auto 0' }}>{s.textContent || 'Story'}</p>
                  )}
                  <span style={{ fontSize: '0.72rem', opacity: 0.85 }}>{relativeTime(s.createdAt)}</span>
                </button>
              ))}
            </div>
          )
        ) : centreTab === 'SAVED' ? (
          <div className="sf-card">
            <div className="sf-tabs" style={{ marginBottom: 12 }}>
              <button type="button" className={`sf-tab ${savedFilter === 'ALL' ? 'active' : ''}`} onClick={() => setSavedFilter('ALL')}>All Saved</button>
              <button type="button" className={`sf-tab ${savedFilter === 'POSTS' ? 'active' : ''}`} onClick={() => setSavedFilter('POSTS')}>Posts ({savedData?.saves?.length ?? 0})</button>
              <button type="button" className={`sf-tab ${savedFilter === 'REELS' ? 'active' : ''}`} onClick={() => setSavedFilter('REELS')}>Reels ({savedData?.savedReels?.length ?? 0})</button>
            </div>
            {(savedFilter === 'REELS' ? (savedData?.savedReels ?? []).length : savedFilter === 'POSTS' ? (savedData?.saves ?? []).length : (savedData?.saves?.length ?? 0) + (savedData?.savedReels?.length ?? 0)) === 0 ? (
              <div className="sf-empty">No saved content yet.</div>
            ) : (
              <div className="sf-my-grid">
                {(savedFilter === 'ALL' || savedFilter === 'POSTS') &&
                  (savedData?.saves ?? []).map((s) => (
                    <div key={s.id} className="sf-my-item">
                      <div className="sf-my-badge">{s.post?.postType ?? 'POST'}</div>
                      {(s.post?.mediaFileIds?.length ?? 0) > 0 && (
                        <AuthMedia
                          fileId={s.post.mediaFileIds[0]}
                          accessToken={accessToken}
                          isVideo={s.post.mediaFiles?.[0]?.isVideo ?? s.post.postType === 'VIDEO'}
                          isAudio={s.post.mediaFiles?.[0]?.isAudio ?? s.post.postType === 'AUDIO'}
                          alt={s.post.content || 'Saved post'}
                          maxHeight={180}
                        />
                      )}
                      <p style={{ margin: 0 }}>{s.post?.content ?? ''}</p>
                      <button type="button" className="sp-btn sp-btn-ghost" onClick={() => s.post?.id && toggleSave(s.post.id)}>
                        Remove
                      </button>
                    </div>
                  ))}
                {(savedFilter === 'ALL' || savedFilter === 'REELS') &&
                  (savedData?.savedReels ?? []).map((sr) => (
                    <div key={sr.id} className="sf-my-item">
                      <div className="sf-my-badge">REEL</div>
                      {sr.reel?.videoFileId && (
                        <AuthMedia
                          fileId={sr.reel.videoFileId}
                          accessToken={accessToken}
                          isVideo
                          alt={sr.reel.caption || 'Saved reel'}
                          maxHeight={200}
                        />
                      )}
                      <p style={{ margin: 0 }}>{sr.reel?.caption ?? ''}</p>
                      <button type="button" className="sp-btn sp-btn-ghost" onClick={() => sr.reel?.id && toggleReelSave(sr.reel.id)}>
                        Remove
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        ) : loading ? (
          <div className="sf-card sf-empty">Loading feed...</div>
        ) : (centreTab === 'MY_POSTS' ? posts.filter((p) => p.isMine) : posts).length === 0 ? (
          <div className="sf-card sf-empty">
            {centreTab === 'MY_POSTS'
              ? 'No posts created yet.'
              : centreTab === 'TAGGED'
                ? 'No tagged content yet.'
                : 'No posts yet. Create the first post!'}
          </div>
        ) : (
          <div className="sf-feed-stack">
          {(centreTab === 'MY_POSTS' ? posts.filter((p) => p.isMine) : posts).map((post) => {
            const idx = mediaIndex[post.id] ?? 0;
            return (
              <article key={post.id} className="sf-card sf-post-card">
                <header className="sf-post-header">
                  <div
                    className="sf-post-author"
                    style={{ cursor: 'pointer' }}
                    onClick={() => openStudentProfile(post.authorId)}
                  >
                    <div className={`sf-avatar-sm ${post.authorHasActiveStory ? 'has-story' : ''}`}>
                      {post.authorName.slice(0, 1).toUpperCase()}
                    </div>
                    <div>
                      <div className="sf-author-name">
                        {post.authorName}
                        {post.authorUsername && <span className="sf-username"> @{post.authorUsername}</span>}
                      </div>
                      <div className="sf-post-meta">
                        {post.authorSchool ?? 'Verified School'} · {relativeTime(post.createdAt)}
                        {post.categoryName && ` · ${post.categoryName}`}
                      </div>
                    </div>
                  </div>
                  <div className="sf-post-header-actions">
                    {!post.isMine &&
                      renderRelationButton(post.authorId, post.authorRelationStatus, {
                        isFollowing: post.isFollowing,
                        incomingRequestId: post.authorIncomingRequestId,
                        outgoingRequestId: post.authorOutgoingRequestId,
                      })}
                    <div className="sf-menu-wrap">
                      <button
                        type="button"
                        className="sf-icon-btn"
                        aria-label="Post options"
                        onClick={() => setOpenMenuPostId((cur) => (cur === post.id ? null : post.id))}
                      >
                        <MoreHorizontal size={18} />
                      </button>
                      {openMenuPostId === post.id && (
                        <div className="sf-dropdown-menu">
                          {post.isMine ? (
                            <>
                              <button type="button" onClick={() => { setOpenMenuPostId(null); void openAddToSkillfolio(post); }}>Add to Skillfolio</button>
                              <button type="button" onClick={() => handlePostAction(post, 'archive')}>Archive Post</button>
                              <button type="button" onClick={() => handlePostAction(post, 'delete')}>Delete Post</button>
                            </>
                          ) : (
                            <>
                              <button type="button" onClick={() => handlePostAction(post, 'report')}>Report Post</button>
                              <button type="button" onClick={() => handlePostAction(post, 'mute')}>Mute Creator</button>
                              <button type="button" onClick={() => handlePostAction(post, 'block')}>Block Account</button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </header>

                {post.mediaFileIds.length > 0 && (() => {
                  const activeFileId = post.mediaFileIds[idx] ?? post.mediaFileIds[0];
                  const activeMeta = post.mediaFiles?.find((m) => m.id === activeFileId);
                  const isVid = activeMeta ? activeMeta.isVideo : post.postType === 'VIDEO';
                  const isAud = activeMeta ? activeMeta.isAudio : post.postType === 'AUDIO';
                  return (
                    <>
                    <div className="sf-media-box" onDoubleClick={() => toggleLike(post.id)}>
                      <AuthMedia
                        fileId={activeFileId}
                        accessToken={accessToken}
                        isVideo={isVid}
                        isAudio={isAud}
                        alt={post.altText || post.content || 'Post media'}
                        fit="contain"
                        maxHeight={520}
                        onClick={
                          !isVid && !isAud
                            ? () => setLightboxMedia({ fileId: activeFileId, isVideo: false, alt: post.content || 'Post media' })
                            : undefined
                        }
                      />
                      {post.mediaFileIds.length > 1 && (
                        <>
                          <span
                            style={{
                              position: 'absolute',
                              top: 10,
                              right: 10,
                              background: 'rgba(0,0,0,0.65)',
                              color: '#FFF',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              padding: '3px 8px',
                              borderRadius: 999,
                            }}
                          >
                            {idx + 1}/{post.mediaFileIds.length}
                          </span>
                          <button
                            type="button"
                            className="sf-carousel-btn left"
                            onClick={() => setMediaIndex((m) => ({ ...m, [post.id]: Math.max(0, idx - 1) }))}
                          >
                            <ChevronLeft size={16} />
                          </button>
                          <button
                            type="button"
                            className="sf-carousel-btn right"
                            onClick={() =>
                              setMediaIndex((m) => ({
                                ...m,
                                [post.id]: Math.min(post.mediaFileIds.length - 1, idx + 1),
                              }))
                            }
                          >
                            <ChevronRight size={16} />
                          </button>
                        </>
                      )}
                    </div>
                    {post.mediaFileIds.length > 1 && (
                      <div className="sf-carousel-dots">
                        {post.mediaFileIds.map((fid, dotIdx) => (
                          <button
                            key={fid + dotIdx}
                            type="button"
                            className={`sf-carousel-dot ${dotIdx === idx ? 'active' : ''}`}
                            aria-label={`View image ${dotIdx + 1}`}
                            onClick={() => setMediaIndex((m) => ({ ...m, [post.id]: dotIdx }))}
                          />
                        ))}
                      </div>
                    )}
                    </>
                  );
                })()}

                <div className="sf-post-actions">
                  <div className="sf-actions-left">
                    <button
                      type="button"
                      className={`sf-action-btn ${post.isLiked ? 'liked' : ''}`}
                      onClick={() => toggleLike(post.id)}
                      aria-label="Like post"
                    >
                      <Heart size={21} fill={post.isLiked ? 'currentColor' : 'none'} />
                      {!post.hideLikeCount && <span>{post.likesCount}</span>}
                    </button>
                    <button
                      type="button"
                      className="sf-action-btn"
                      onClick={() => document.getElementById(`comment-${post.id}`)?.focus()}
                      aria-label="Comment on post"
                    >
                      <MessageCircle size={21} />
                      <span>{post.commentsCount}</span>
                    </button>
                    {post.allowSharing && (
                      <button
                        type="button"
                        className="sf-action-btn"
                        onClick={() =>
                          openShareModal({
                            entityType: 'POST',
                            entityId: post.id,
                            authorName: post.authorName,
                            captionPreview: post.content || 'View post',
                            thumbnailFileId: post.mediaFileIds[0] ?? null,
                            isVideo: post.mediaFiles?.[0]?.isVideo ?? post.postType === 'VIDEO',
                            shareUrl: `${window.location.origin}/student/feed#post-${post.id}`,
                          })
                        }
                        aria-label="Share post"
                      >
                        <Send size={20} />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    className={`sf-action-btn ${post.isSaved ? 'saved' : ''}`}
                    onClick={() => toggleSave(post.id)}
                    aria-label="Save post"
                  >
                    <Bookmark size={21} fill={post.isSaved ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <div className="sf-caption">
                  <strong>{post.authorName}</strong> {post.content}
                </div>

                {post.hashtags.length > 0 && (
                  <div className="sf-hashtags">
                    {post.hashtags.map((h) => (
                      <button key={h} type="button" onClick={() => setSearch(`#${h}`)}>#{h}</button>
                    ))}
                  </div>
                )}

                {/* Threaded Comments */}
                {post.comments.length > 0 && (() => {
                  const topLevel = post.comments.filter((c) => !c.parentId);
                  const isExpanded = Boolean(expandedComments[post.id]);
                  const visibleTop = isExpanded ? topLevel : topLevel.slice(-2);
                  return (
                    <div className="sf-comments-list">
                      {topLevel.length > 2 && !isExpanded && (
                        <button
                          type="button"
                          className="sf-view-all-comments"
                          onClick={() => setExpandedComments((prev) => ({ ...prev, [post.id]: true }))}
                        >
                          View all {post.comments.length} comments
                        </button>
                      )}
                      {visibleTop.map((c) => {
                        const replies = post.comments.filter((r) => r.parentId === c.id);
                        return (
                          <div key={c.id} className="sf-comment-thread">
                            <div className="sf-comment-row">
                              <span>
                                <strong>{c.authorName}</strong> {c.content}
                              </span>
                              <div className="sf-comment-meta-actions">
                                <button
                                  type="button"
                                  className={`sf-reply-btn ${c.isLiked ? 'liked' : ''}`}
                                  onClick={() => toggleCommentLike(c.id)}
                                  aria-label="Like comment"
                                >
                                  <Heart size={12} fill={c.isLiked ? 'currentColor' : 'none'} />
                                  {c.likesCount > 0 && c.likesCount}
                                </button>
                                <button
                                  type="button"
                                  className="sf-reply-btn"
                                  onClick={() => setReplyingTo((prev) => ({ ...prev, [post.id]: { id: c.id, name: c.authorName } }))}
                                >
                                  Reply
                                </button>
                                {(c.isMine || post.isMine) && (
                                  <button
                                    type="button"
                                    className="sf-reply-btn"
                                    onClick={() => deleteComment(c.id)}
                                    aria-label="Delete comment"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                )}
                              </div>
                            </div>
                            {replies.map((r) => (
                              <div key={r.id} className="sf-reply-row">
                                <span><strong>{r.authorName}</strong> {r.content}</span>
                                <div className="sf-comment-meta-actions">
                                  <button
                                    type="button"
                                    className={`sf-reply-btn ${r.isLiked ? 'liked' : ''}`}
                                    onClick={() => toggleCommentLike(r.id)}
                                    aria-label="Like reply"
                                  >
                                    <Heart size={11} fill={r.isLiked ? 'currentColor' : 'none'} />
                                    {r.likesCount > 0 && r.likesCount}
                                  </button>
                                  {(r.isMine || post.isMine) && (
                                    <button
                                      type="button"
                                      className="sf-reply-btn"
                                      onClick={() => deleteComment(r.id)}
                                      aria-label="Delete reply"
                                    >
                                      <Trash2 size={11} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {post.allowComments && (
                  <form className="sf-comment-form" onSubmit={(e) => submitComment(post.id, e)}>
                    {replyingTo[post.id] && (
                      <div className="sf-replying-banner">
                        Replying to @{replyingTo[post.id]?.name}
                        <button type="button" onClick={() => setReplyingTo((p) => ({ ...p, [post.id]: null }))}>Cancel</button>
                      </div>
                    )}
                    <div className="sf-comment-input-row">
                      <input
                        id={`comment-${post.id}`}
                        type="text"
                        value={commentInputs[post.id] ?? ''}
                        onChange={(e) => setCommentInputs((p) => ({ ...p, [post.id]: e.target.value }))}
                        placeholder="Write a comment..."
                      />
                      <button type="submit" aria-label="Send comment">
                        <Send size={15} />
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
          </div>
        )}
      </main>

      {/* Right Column */}
      <aside className="sf-right-col">
        <div className="sf-card">
          <h4><Sparkles size={15} style={{ color: '#DA7B93' }} /> Trending Hashtags</h4>
          <div className="sf-hashtags">
            {['#robotics', '#science', '#coding', '#ai', '#innovation'].map((tag) => (
              <button key={tag} type="button" onClick={() => { setCentreTab('FEED'); setSearch(tag); }}>{tag}</button>
            ))}
          </div>
        </div>
        <div className="sf-card">
          <h4><LayoutGrid size={15} style={{ color: '#DA7B93' }} /> Explore Categories</h4>
          <div className="sf-cat-chips-grid">
            {categories.slice(0, 6).map((c) => (
              <button key={c.id} type="button" onClick={() => { setCentreTab('FEED'); setCategoryId(c.id); }}>
                {c.name}
              </button>
            ))}
          </div>
        </div>
        <div className="sf-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <h4 style={{ margin: 0 }}><Users size={15} style={{ color: '#DA7B93' }} /> Discover Students</h4>
            <button type="button" className="sf-see-all-btn" onClick={() => go('connections')}>See All</button>
          </div>
          <div className="sf-search-box" style={{ marginBottom: 10 }}>
            <Search size={14} />
            <input
              type="search"
              value={studentSearchQuery}
              onChange={(e) => setStudentSearchQuery(e.target.value)}
              placeholder="Search name, @user, school..."
            />
          </div>
          {(() => {
            const displayList = studentSearchQuery.trim() ? studentSearchResults : suggestedStudents;
            if (displayList.length === 0) {
              return <div className="sf-muted" style={{ margin: 0 }}>{studentSearchQuery.trim() ? 'No matching students.' : 'No suggestions yet.'}</div>;
            }
            return (
              <div className="sf-suggested-list">
                {displayList.map((st) => (
                  <div key={st.id} className="sf-suggested-row">
                    <div className="sf-suggested-info" style={{ cursor: 'pointer' }} onClick={() => openStudentProfile(st.id)}>
                      <div className={`sf-avatar-sm ${st.hasActiveStory ? 'has-story' : ''}`} style={{ width: 32, height: 32, fontSize: '0.78rem' }}>
                        {st.fullName.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="sf-suggested-text">
                        <strong>{st.fullName}</strong>
                        <span>{st.username ? `@${st.username}` : (st.schoolName ?? st.studentClass ?? 'Student')}</span>
                      </div>
                    </div>
                    {renderRelationButton(st.id, st.relationStatus, {
                      isFollowing: st.isFollowing,
                      incomingRequestId: st.incomingRequestId,
                      outgoingRequestId: st.outgoingRequestId,
                      compact: true,
                    })}
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      </aside>

      {/* Create Post Popup Modal */}
      {createPostOpen && renderCreatePostStudio(true)}

      {/* Create Reel Popup Modal */}
      {createReelOpen && renderCreateReelStudio(true)}

      {/* Create Story Popup Modal */}
      {createStoryOpen && renderCreateStoryStudio(true)}

      {/* Social Overlays (Story Viewer, Followers/Following, Student Profile, Share To) */}
      {renderSocialOverlays()}

      {/* Full-Size Media Lightbox */}
      {lightboxMedia && (
        <div className="sf-story-modal" onClick={() => setLightboxMedia(null)}>
          <div
            style={{ position: 'relative', maxWidth: '92vw', maxHeight: '90vh' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="sf-story-close"
              style={{ top: -36, right: 0 }}
              onClick={() => setLightboxMedia(null)}
            >
              ×
            </button>
            <AuthMedia
              fileId={lightboxMedia.fileId}
              accessToken={accessToken}
              isVideo={lightboxMedia.isVideo}
              alt={lightboxMedia.alt}
              fit="contain"
              maxHeight="85vh"
            />
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {editProfileOpen && (
        <div className="sf-story-modal" onClick={() => setEditProfileOpen(false)}>
          <div className="sf-card" style={{ width: 'min(440px, 92vw)' }} onClick={(e) => e.stopPropagation()}>
            <div className="sf-subpage-header">
              <h2>Edit Social Profile</h2>
              <button type="button" className="sf-icon-btn" onClick={() => setEditProfileOpen(false)}>×</button>
            </div>
            <form
              className="sf-form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const updated = await apiRequest<NonNullable<typeof myProfile> | { data?: NonNullable<typeof myProfile> }>('/social/profile', accessToken, {
                    method: 'PATCH',
                    body: JSON.stringify({ fullName: editName, username: editUsername, bio: editBio, isPrivate: editIsPrivate }),
                  });
                  const unwrapped = (updated && 'data' in updated && updated.data ? updated.data : updated) as NonNullable<typeof myProfile>;
                  setMyProfile(unwrapped);
                  setEditProfileOpen(false);
                  onNotify('Social profile updated!', 'success');
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : 'Failed to update profile', 'error');
                }
              }}
            >
              <label className="sf-field">
                <span>Display Name</span>
                <input type="text" value={editName} onChange={(e) => setEditName(e.target.value)} required />
              </label>
              <label className="sf-field">
                <span>Username</span>
                <input type="text" value={editUsername} onChange={(e) => setEditUsername(e.target.value)} placeholder="chandhu" />
              </label>
              <label className="sf-field">
                <span>Bio ({editBio.length}/160)</span>
                <textarea rows={3} maxLength={160} value={editBio} onChange={(e) => setEditBio(e.target.value)} />
              </label>
              <label className="sf-private-toggle">
                <span>
                  <strong><Lock size={13} style={{ color: '#DA7B93' }} /> Private Social Profile</strong>
                  <small>Require your approval before students can follow you</small>
                </span>
                <input
                  type="checkbox"
                  checked={editIsPrivate}
                  onChange={(e) => setEditIsPrivate(e.target.checked)}
                />
              </label>
              <div className="sf-form-actions">
                <button type="button" className="sp-btn sp-btn-ghost" onClick={() => setEditProfileOpen(false)}>Cancel</button>
                <button type="submit" className="sp-btn sp-btn-primary">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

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
