import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import { StatusBadge } from '../../school-admin/components/ui';
import './explore.css';

interface ExploreStudent {
  id: string;
  userId: string;
  displayName: string;
  schoolName: string | null;
  studentClass: string | null;
  section: string | null;
  city: string | null;
  bio: string | null;
  interests: string[];
  verifiedSkills: string[];
  achievementCount: number;
  isFollowing: boolean;
  sharedInterests: string[];
}

interface ExploreSchool {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  board: string | null;
  schoolType: string | null;
  description: string | null;
  clubCount: number;
  eventCount: number;
}

interface ExploreClub {
  id: string;
  name: string;
  category: string;
  description: string | null;
  schoolName: string;
  coordinatorName: string | null;
  memberCount: number;
  activityCount: number;
  membershipType: string;
  myStatus: string;
}

interface ExploreProject {
  id: string;
  source: 'FEED' | 'PASSPORT';
  title: string;
  shortDescription?: string | null;
  category: string;
  description: string;
  authorId: string;
  authorName: string;
  schoolName: string | null;
  projectStage?: string | null;
  verificationStatus?: string | null;
  projectSource?: string | null;
  relatedActivityName?: string | null;
  startDate?: string | null;
  completedAt?: string | null;
  isTeamProject?: boolean;
  teamMembers?: string[];
  roleInProject?: string | null;
  problemStatement?: string | null;
  objective?: string | null;
  methodology?: string | null;
  outcome?: string | null;
  skillsUsed?: string[];
  toolsTechnologies?: string[];
  relatedSubjects?: string[];
  learningOutcomes?: string[];
  thumbnailFileId?: string | null;
  mediaFileIds: string[];
  projectMediaFileIds?: string[];
  demoFileIds?: string[];
  docFileIds?: string[];
  presentationFileIds?: string[];
  videoUrl?: string | null;
  externalUrl: string | null;
  githubUrl?: string | null;
  verifiedByRole?: string | null;
  verifiedAt?: string | null;
  reviewerRemarks?: string | null;
  verificationScope?: string | null;
  evidenceReviewed?: boolean;
  isFeatured?: boolean;
  projectStatus?: string | null;
  visibility?: string | null;
  updatedAt?: string | null;
  likesCount: number;
  commentsCount: number;
  isLiked: boolean;
  isSaved: boolean;
  createdAt: string;
}

interface ExploreTeacher {
  id: string;
  userId: string;
  displayName: string;
  schoolName: string | null;
  followStatus: 'NONE' | 'PENDING' | 'ACCEPTED' | string;
}

interface TeacherProfilePayload {
  id: string;
  userId: string;
  displayName: string;
  schoolName: string | null;
  city: string | null;
  board: string | null;
  designation: string | null;
  subjects: string[];
  bio: string | null;
}

interface ExplorePayload {
  myInterests: string[];
  students: ExploreStudent[];
  teachers?: ExploreTeacher[];
  schools: ExploreSchool[];
  clubs: ExploreClub[];
  projects: ExploreProject[];
  filters: {
    boards: string[];
    clubCategories: string[];
    projectCategories: string[];
    interests: string[];
  };
}

interface StudentSkillfolioPayload {
  student: {
    id: string;
    userId: string;
    displayName: string;
    schoolName: string | null;
    studentClass: string | null;
    section: string | null;
    city: string | null;
    bio: string | null;
    interests: string[];
  };
  skills: {
    id: string;
    name: string;
    category: string | null;
    proficiency: string | null;
    description: string | null;
    isVerified: boolean;
    verifiedByRole: string | null;
    verifiedAt: string | null;
  }[];
  projects: ExploreProject[];
  certificates: {
    id: string;
    title: string;
    category: string;
    issuingOrganization: string;
    issuerName: string | null;
    credentialId: string | null;
    issueDate: string;
    expiryDate: string | null;
    certificateLevel: string | null;
    certificateFileId: string | null;
    credentialUrl: string | null;
    description: string | null;
    visibility: string;
    status: string;
  }[];
  achievements: {
    id: string;
    title: string;
    category: string;
    description: string | null;
    status: string;
    achievedAt: string | null;
    evidenceFileIds: string[];
    externalUrl: string | null;
  }[];
  badges: {
    id: string;
    name: string;
    category: string | null;
    description: string | null;
    icon: string | null;
    awardedAt: string;
  }[];
}

type ExploreTab = 'FOR_YOU' | 'STUDENTS' | 'TEACHERS' | 'SCHOOLS' | 'CLUBS' | 'PROJECTS';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase() || 'SK';
}

function ProjectCover({ fileId, accessToken }: { fileId: string; accessToken: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [isVideo, setIsVideo] = useState(false);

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
        setIsVideo(blob.type.startsWith('video/'));
        setUrl(obj);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (obj) URL.revokeObjectURL(obj);
    };
  }, [accessToken, fileId]);

  if (!url) return null;
  if (isVideo) return <video src={url} controls className="ex-cover" preload="metadata" />;
  return <img src={url} alt="Project preview" className="ex-cover" loading="lazy" />;
}

function ProjectFilePreview({
  fileId,
  accessToken,
  label,
}: {
  fileId: string;
  accessToken: string;
  label: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [mime, setMime] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let obj: string | null = null;
    fetch(`/api/v1/files/${fileId}/view`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active) return;
        if (!blob) {
          setError(true);
          return;
        }
        obj = URL.createObjectURL(blob);
        setMime(blob.type || '');
        setUrl(obj);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
      if (obj) URL.revokeObjectURL(obj);
    };
  }, [accessToken, fileId]);

  if (error) {
    return (
      <div className="ex-file-card">
        <span>{label} (unavailable)</span>
      </div>
    );
  }
  if (!url) {
    return (
      <div className="ex-file-card">
        <span>Loading {label}…</span>
      </div>
    );
  }
  if (mime.startsWith('image/')) {
    return (
      <div className="ex-file-card">
        <img
          src={url}
          alt={label}
          style={{ width: '100%', maxHeight: 360, objectFit: 'contain', borderRadius: 10, background: 'rgba(0,0,0,0.2)' }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <span style={{ fontSize: 12, opacity: 0.8 }}>{label}</span>
          <a href={url} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>
            Open ↗
          </a>
        </div>
      </div>
    );
  }
  if (mime.startsWith('video/')) {
    return (
      <div className="ex-file-card">
        <video src={url} controls style={{ width: '100%', maxHeight: 360, borderRadius: 10 }} preload="metadata" />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <span style={{ fontSize: 12, opacity: 0.8 }}>{label}</span>
          <a href={url} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>
            Open ↗
          </a>
        </div>
      </div>
    );
  }
  if (mime === 'application/pdf') {
    return (
      <div className="ex-file-card">
        <iframe
          src={url}
          title={label}
          style={{ width: '100%', height: 380, border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10, background: '#fff' }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <span style={{ fontSize: 12, opacity: 0.8 }}>{label} (PDF)</span>
          <a href={url} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>
            Open PDF ↗
          </a>
        </div>
      </div>
    );
  }
  return (
    <div className="ex-file-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
      <span style={{ fontSize: 13 }}>{label}{mime ? ` (${mime})` : ''}</span>
      <a href={url} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>
        Open / Download ↗
      </a>
    </div>
  );
}

export function ExploreView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<ExploreTab>('FOR_YOU');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [boardFilter, setBoardFilter] = useState('');
  const [clubCatFilter, setClubCatFilter] = useState('');
  const [interestFilter, setInterestFilter] = useState('');
  const [projectCatFilter, setProjectCatFilter] = useState('');
  const [data, setData] = useState<ExplorePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [viewingProject, setViewingProject] = useState<ExploreProject | null>(null);
  const [viewingSkillfolio, setViewingSkillfolio] = useState<StudentSkillfolioPayload | null>(null);
  const [viewingTeacher, setViewingTeacher] = useState<TeacherProfilePayload | null>(null);
  const [skillfolioTab, setSkillfolioTab] = useState<'OVERVIEW' | 'SKILLS' | 'PROJECTS' | 'CERTIFICATES' | 'ACHIEVEMENTS' | 'BADGES'>('OVERVIEW');

  async function requestFollowTeacher(t: ExploreTeacher) {
    if (busyKey === `teacher-${t.userId}`) return;
    try {
      setBusyKey(`teacher-${t.userId}`);
      const res = await apiRequest<{ status: string }>(
        `/student-portal/explore/teachers/${t.userId}/follow`,
        accessToken,
        { method: 'POST' },
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              teachers: (prev.teachers ?? []).map((x) =>
                x.userId === t.userId ? { ...x, followStatus: res.status } : x,
              ),
            }
          : prev,
      );
      onNotify(
        res.status === 'ACCEPTED' ? 'Already following teacher' : 'Follow request sent to teacher!',
        'success',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Follow request failed', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function openTeacherProfile(t: ExploreTeacher) {
    if (busyKey === `tprof-${t.userId}`) return;
    try {
      setBusyKey(`tprof-${t.userId}`);
      const res = await apiRequest<TeacherProfilePayload>(
        `/student-portal/explore/teachers/${t.userId}/profile`,
        accessToken,
      );
      setViewingTeacher(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not open teacher profile', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function openStudentSkillfolio(studentId: string) {
    if (busyKey === `sf-${studentId}`) return;
    try {
      setBusyKey(`sf-${studentId}`);
      const res = await apiRequest<StudentSkillfolioPayload>(
        `/student-portal/explore/students/${studentId}/skillfolio`,
        accessToken,
      );
      setViewingSkillfolio(res);
      setSkillfolioTab('OVERVIEW');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load student Skillfolio', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  // Debounce search requests (300ms)
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const qs = debouncedSearch ? `?search=${encodeURIComponent(debouncedSearch)}` : '';
      const res = await apiRequest<ExplorePayload>(`/student-portal/explore${qs}`, accessToken);
      setData(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load explore', 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, debouncedSearch, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleFollow(userId: string) {
    if (busyKey === `follow-${userId}`) return;
    try {
      setBusyKey(`follow-${userId}`);
      const res = await apiRequest<{ following: boolean }>(
        `/student-portal/social/follow/${userId}`,
        accessToken,
        { method: 'POST' },
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              students: prev.students.map((s) =>
                s.userId === userId ? { ...s, isFollowing: res.following } : s,
              ),
            }
          : prev,
      );
      onNotify(res.following ? 'Following student!' : 'Unfollowed student', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Follow action failed', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function joinClub(club: ExploreClub) {
    if (busyKey === `club-${club.id}`) return;
    try {
      setBusyKey(`club-${club.id}`);
      await apiRequest(`/student-portal/communities/${club.id}/join`, accessToken, {
        method: 'POST',
      });
      onNotify(
        club.membershipType === 'OPEN'
          ? `Joined ${club.name}!`
          : `Join request sent for ${club.name} (Pending approval)`,
        'success',
      );
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not join club', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function leaveClub(club: ExploreClub) {
    if (busyKey === `club-${club.id}`) return;
    try {
      setBusyKey(`club-${club.id}`);
      await apiRequest(`/student-portal/communities/${club.id}/leave`, accessToken, {
        method: 'POST',
      });
      onNotify(`Left ${club.name}`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not leave club', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function toggleProjectLike(p: ExploreProject) {
    if (p.source !== 'FEED') return;
    try {
      const res = await apiRequest<{ liked: boolean }>(
        `/student-portal/feed/posts/${p.id}/like`,
        accessToken,
        { method: 'POST' },
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              projects: prev.projects.map((x) =>
                x.id === p.id
                  ? {
                      ...x,
                      isLiked: res.liked,
                      likesCount: Math.max(0, x.likesCount + (res.liked ? 1 : -1)),
                    }
                  : x,
              ),
            }
          : prev,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Like failed', 'error');
    }
  }

  async function toggleProjectSave(p: ExploreProject) {
    if (p.source !== 'FEED') return;
    try {
      const res = await apiRequest<{ saved: boolean }>(
        `/student-portal/feed/posts/${p.id}/save`,
        accessToken,
        { method: 'POST' },
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              projects: prev.projects.map((x) =>
                x.id === p.id ? { ...x, isSaved: res.saved } : x,
              ),
            }
          : prev,
      );
      onNotify(res.saved ? 'Project saved!' : 'Removed from saved', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', 'error');
    }
  }

  const filteredStudents = useMemo(() => {
    const list = data?.students ?? [];
    if (!interestFilter) return list;
    return list.filter((s) =>
      s.interests.some((i) => i.toLowerCase() === interestFilter.toLowerCase()),
    );
  }, [data?.students, interestFilter]);

  const filteredSchools = useMemo(() => {
    const list = data?.schools ?? [];
    if (!boardFilter) return list;
    return list.filter((s) => s.board === boardFilter);
  }, [data?.schools, boardFilter]);

  const filteredClubs = useMemo(() => {
    const list = data?.clubs ?? [];
    if (!clubCatFilter) return list;
    return list.filter((c) => c.category === clubCatFilter);
  }, [data?.clubs, clubCatFilter]);

  const filteredProjects = useMemo(() => {
    const list = data?.projects ?? [];
    if (!projectCatFilter) return list;
    return list.filter((p) => p.category === projectCatFilter);
  }, [data?.projects, projectCatFilter]);

  function renderStudentCard(s: ExploreStudent) {
    return (
      <article key={s.id} className="ex-card">
        <div className="ex-card-head">
          <div className="ex-avatar">{initialsOf(s.displayName)}</div>
          <div style={{ minWidth: 0 }}>
            <h4 className="ex-card-title">{s.displayName}</h4>
            <p className="ex-card-sub">
              {[s.schoolName, s.studentClass ? `Class ${s.studentClass}${s.section ? `-${s.section}` : ''}` : null, s.city]
                .filter(Boolean)
                .join(' · ') || 'Skiilskuul Student'}
            </p>
          </div>
        </div>
        {s.bio && <p className="ex-card-desc">{s.bio}</p>}
        {(s.sharedInterests.length > 0 || s.interests.length > 0 || s.verifiedSkills.length > 0) && (
          <div className="ex-chips">
            {s.sharedInterests.map((i) => (
              <span key={`sh-${i}`} className="ex-chip pink">★ {i}</span>
            ))}
            {s.interests
              .filter((i) => !s.sharedInterests.includes(i))
              .slice(0, 3)
              .map((i) => (
                <span key={i} className="ex-chip">{i}</span>
              ))}
            {s.verifiedSkills.slice(0, 2).map((sk) => (
              <span key={`sk-${sk}`} className="ex-chip">✓ {sk}</span>
            ))}
          </div>
        )}
        <div className="ex-meta-row">
          <span>{s.achievementCount} verified achievements</span>
        </div>
        <div className="ex-actions">
          <button
            type="button"
            className="btn btn-primary sa-btn-sm"
            disabled={busyKey === `sf-${s.id}`}
            onClick={() => void openStudentSkillfolio(s.id)}
          >
            {busyKey === `sf-${s.id}` ? 'Loading…' : 'View Skillfolio'}
          </button>
          <button
            type="button"
            className={s.isFollowing ? 'btn btn-secondary sa-btn-sm' : 'btn btn-secondary sa-btn-sm'}
            disabled={busyKey === `follow-${s.userId}`}
            onClick={() => void toggleFollow(s.userId)}
          >
            {s.isFollowing ? 'Following' : '+ Follow'}
          </button>
        </div>
      </article>
    );
  }

  function renderSchoolCard(sc: ExploreSchool) {
    return (
      <article key={sc.id} className="ex-card">
        <div className="ex-card-head">
          <div className="ex-avatar school">{initialsOf(sc.name)}</div>
          <div style={{ minWidth: 0 }}>
            <h4 className="ex-card-title">{sc.name}</h4>
            <p className="ex-card-sub">
              {[sc.city, sc.state, sc.board].filter(Boolean).join(' · ') || 'Approved Campus'}
            </p>
          </div>
        </div>
        {sc.description && <p className="ex-card-desc">{sc.description}</p>}
        <div className="ex-chips">
          {sc.board && <span className="ex-chip pink">{sc.board}</span>}
          {sc.schoolType && <span className="ex-chip">{sc.schoolType}</span>}
        </div>
        <div className="ex-meta-row">
          <span>{sc.clubCount} active clubs</span>
          <span>{sc.eventCount} public events</span>
        </div>
      </article>
    );
  }

  function renderClubCard(c: ExploreClub) {
    return (
      <article key={c.id} className="ex-card">
        <div className="ex-card-head">
          <div className="ex-avatar club">{initialsOf(c.name)}</div>
          <div style={{ minWidth: 0 }}>
            <h4 className="ex-card-title">{c.name}</h4>
            <p className="ex-card-sub">
              {c.schoolName}
              {c.coordinatorName ? ` · Coord: ${c.coordinatorName}` : ''}
            </p>
          </div>
        </div>
        {c.description && <p className="ex-card-desc">{c.description}</p>}
        <div className="ex-chips">
          <span className="ex-chip pink">{c.category}</span>
          <StatusBadge status={c.myStatus === 'NONE' ? c.membershipType : c.myStatus} />
        </div>
        <div className="ex-meta-row">
          <span>{c.memberCount} members</span>
          <span>{c.activityCount} activities</span>
        </div>
        <div className="ex-actions">
          {c.myStatus === 'APPROVED' ? (
            <button
              type="button"
              className="btn btn-secondary sa-btn-sm"
              disabled={busyKey === `club-${c.id}`}
              onClick={() => void leaveClub(c)}
            >
              Leave Club
            </button>
          ) : c.myStatus === 'PENDING' ? (
            <button type="button" className="btn btn-secondary sa-btn-sm" disabled>
              Request Pending
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary sa-btn-sm"
              disabled={busyKey === `club-${c.id}`}
              onClick={() => void joinClub(c)}
            >
              {c.membershipType === 'OPEN' ? 'Join Club' : 'Request to Join'}
            </button>
          )}
        </div>
      </article>
    );
  }

  function renderProjectCard(p: ExploreProject) {
    return (
      <article key={`${p.source}-${p.id}`} className="ex-card">
        {p.mediaFileIds[0] && <ProjectCover fileId={p.mediaFileIds[0]} accessToken={accessToken} />}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
            <h4 className="ex-card-title">{p.title}</h4>
            <span className="ex-chip pink">{p.category}</span>
          </div>
          <p className="ex-card-sub">
            {p.authorName}
            {p.schoolName ? ` · ${p.schoolName}` : ''}
          </p>
        </div>
        {p.description && <p className="ex-card-desc">{p.description}</p>}
        <div className="ex-actions">
          <button
            type="button"
            className="btn btn-primary sa-btn-sm"
            onClick={() => setViewingProject(p)}
          >
            View
          </button>
          {p.source === 'FEED' && (
            <>
              <button
                type="button"
                className={p.isLiked ? 'btn btn-primary sa-btn-sm' : 'btn btn-secondary sa-btn-sm'}
                onClick={() => void toggleProjectLike(p)}
              >
                {p.isLiked ? '♥ Liked' : '♡ Like'} ({p.likesCount})
              </button>
              <button
                type="button"
                className="btn btn-secondary sa-btn-sm"
                onClick={() => void toggleProjectSave(p)}
              >
                {p.isSaved ? 'Saved' : 'Save'}
              </button>
            </>
          )}
          {p.externalUrl && (
            <a
              href={p.externalUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary sa-btn-sm"
              style={{ textDecoration: 'none' }}
            >
              Open Link ↗
            </a>
          )}
        </div>
      </article>
    );
  }

  if (viewingTeacher) {
    return (
      <div className="ex-wrap" style={{ width: '100%' }}>
        <div
          style={{
            width: '100%',
            background: '#16282e',
            color: '#f1f5f9',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 16,
            padding: 28,
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
            boxSizing: 'border-box',
          }}
        >
          <div>
            <button
              type="button"
              className="btn btn-secondary sa-btn-sm"
              onClick={() => setViewingTeacher(null)}
            >
              ← Back to Explore
            </button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div className="ex-avatar">{initialsOf(viewingTeacher.displayName)}</div>
            <div>
              <h2 style={{ margin: 0, fontSize: 26 }}>{viewingTeacher.displayName}</h2>
              <p style={{ margin: '4px 0 0', fontSize: 14, opacity: 0.8 }}>
                {[viewingTeacher.schoolName, viewingTeacher.city, viewingTeacher.board].filter(Boolean).join(' · ') || 'Teacher'}
              </p>
            </div>
          </div>
          {viewingTeacher.designation && (
            <div className="ex-chips">
              <span className="ex-chip pink">{viewingTeacher.designation}</span>
            </div>
          )}
          {viewingTeacher.bio && (
            <div>
              <h4 style={{ margin: '0 0 6px', fontSize: 15, opacity: 0.9 }}>About</h4>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{viewingTeacher.bio}</p>
            </div>
          )}
          {viewingTeacher.subjects.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 15, opacity: 0.9 }}>Subjects</h4>
              <div className="ex-chips">
                {viewingTeacher.subjects.map((sub) => (
                  <span key={sub} className="ex-chip">{sub}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (viewingSkillfolio) {
    const sf = viewingSkillfolio;
    return (
      <div className="ex-wrap" style={{ width: '100%' }}>
        <div
          style={{
            width: '100%',
            background: '#16282e',
            color: '#f1f5f9',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 16,
            padding: 28,
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
            boxSizing: 'border-box',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary sa-btn-sm"
              onClick={() => setViewingSkillfolio(null)}
            >
              ← Back to Explore
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div className="ex-avatar">{initialsOf(sf.student.displayName)}</div>
            <div>
              <h2 style={{ margin: 0, fontSize: 26 }}>{sf.student.displayName}&apos;s Skillfolio</h2>
              <p style={{ margin: '4px 0 0', fontSize: 14, opacity: 0.8 }}>
                {[
                  sf.student.schoolName,
                  sf.student.studentClass ? `Class ${sf.student.studentClass}${sf.student.section ? `-${sf.student.section}` : ''}` : null,
                  sf.student.city,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Skiilskuul Student'}
              </p>
            </div>
          </div>

          <div className="ex-tabs" role="tablist" aria-label="Student Skillfolio sections">
            {(
              [
                ['OVERVIEW', 'Overview', null],
                ['SKILLS', 'Skills', sf.skills.length],
                ['PROJECTS', 'Projects', sf.projects.length],
                ['CERTIFICATES', 'Certificates', sf.certificates.length],
                ['ACHIEVEMENTS', 'Achievements', sf.achievements.length],
                ['BADGES', 'Badges', sf.badges.length],
              ] as [typeof skillfolioTab, string, number | null][]
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={skillfolioTab === key}
                className={`ex-tab ${skillfolioTab === key ? 'active' : ''}`}
                onClick={() => setSkillfolioTab(key)}
              >
                <span>{label}</span>
                {count !== null && <span className="ex-tab-count">{count}</span>}
              </button>
            ))}
          </div>

          {skillfolioTab === 'OVERVIEW' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {sf.student.bio && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{sf.student.bio}</p>}
              {sf.student.interests.length > 0 && (
                <div>
                  <h4 style={{ margin: '0 0 8px', fontSize: 14, opacity: 0.85 }}>Interests</h4>
                  <div className="ex-chips">
                    {sf.student.interests.map((i) => (
                      <span key={i} className="ex-chip pink">{i}</span>
                    ))}
                  </div>
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
                <div style={{ background: 'rgba(255,255,255,0.04)', padding: 14, borderRadius: 10 }}>
                  <strong style={{ display: 'block', fontSize: 22 }}>{sf.skills.length}</strong>
                  <span style={{ fontSize: 12, opacity: 0.75 }}>Skills</span>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.04)', padding: 14, borderRadius: 10 }}>
                  <strong style={{ display: 'block', fontSize: 22 }}>{sf.projects.length}</strong>
                  <span style={{ fontSize: 12, opacity: 0.75 }}>Projects</span>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.04)', padding: 14, borderRadius: 10 }}>
                  <strong style={{ display: 'block', fontSize: 22 }}>{sf.certificates.length}</strong>
                  <span style={{ fontSize: 12, opacity: 0.75 }}>Certificates</span>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.04)', padding: 14, borderRadius: 10 }}>
                  <strong style={{ display: 'block', fontSize: 22 }}>{sf.achievements.length}</strong>
                  <span style={{ fontSize: 12, opacity: 0.75 }}>Achievements</span>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.04)', padding: 14, borderRadius: 10 }}>
                  <strong style={{ display: 'block', fontSize: 22 }}>{sf.badges.length}</strong>
                  <span style={{ fontSize: 12, opacity: 0.75 }}>Badges</span>
                </div>
              </div>
            </div>
          )}

          {skillfolioTab === 'SKILLS' &&
            (sf.skills.length === 0 ? (
              <div className="ex-empty">No skills added yet.</div>
            ) : (
              <div className="ex-grid">
                {sf.skills.map((sk) => (
                  <article key={sk.id} className="ex-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <h4 className="ex-card-title">{sk.name}</h4>
                      {sk.isVerified && <span className="ex-chip pink">✓ Verified</span>}
                    </div>
                    <p className="ex-card-sub">
                      {[sk.category, sk.proficiency].filter(Boolean).join(' · ') || 'Skill'}
                    </p>
                    {sk.description && <p className="ex-card-desc">{sk.description}</p>}
                  </article>
                ))}
              </div>
            ))}

          {skillfolioTab === 'PROJECTS' &&
            (sf.projects.length === 0 ? (
              <div className="ex-empty">No visible projects shared yet.</div>
            ) : (
              <div className="ex-grid">{sf.projects.map(renderProjectCard)}</div>
            ))}

          {skillfolioTab === 'CERTIFICATES' &&
            (sf.certificates.length === 0 ? (
              <div className="ex-empty">No visible certificates shared yet.</div>
            ) : (
              <div className="ex-grid">
                {sf.certificates.map((cert) => (
                  <article key={cert.id} className="ex-card">
                    {cert.certificateFileId && (
                      <ProjectCover fileId={cert.certificateFileId} accessToken={accessToken} />
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <h4 className="ex-card-title">{cert.title}</h4>
                      <StatusBadge status={cert.status} />
                    </div>
                    <p className="ex-card-sub">
                      {cert.issuingOrganization} · {new Date(cert.issueDate).toLocaleDateString()}
                    </p>
                    {cert.description && <p className="ex-card-desc">{cert.description}</p>}
                    {cert.credentialUrl && (
                      <div className="ex-actions">
                        <a href={cert.credentialUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>
                          Verify Credential ↗
                        </a>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            ))}

          {skillfolioTab === 'ACHIEVEMENTS' &&
            (sf.achievements.length === 0 ? (
              <div className="ex-empty">No visible achievements shared yet.</div>
            ) : (
              <div className="ex-grid">
                {sf.achievements.map((ach) => (
                  <article key={ach.id} className="ex-card">
                    {ach.evidenceFileIds[0] && (
                      <ProjectCover fileId={ach.evidenceFileIds[0]} accessToken={accessToken} />
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <h4 className="ex-card-title">{ach.title}</h4>
                      <StatusBadge status={ach.status} />
                    </div>
                    <p className="ex-card-sub">
                      {[ach.category, ach.achievedAt ? new Date(ach.achievedAt).toLocaleDateString() : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {ach.description && <p className="ex-card-desc">{ach.description}</p>}
                    {ach.externalUrl && (
                      <div className="ex-actions">
                        <a href={ach.externalUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>
                          Open Link ↗
                        </a>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            ))}

          {skillfolioTab === 'BADGES' &&
            (sf.badges.length === 0 ? (
              <div className="ex-empty">No badges earned yet.</div>
            ) : (
              <div className="ex-grid">
                {sf.badges.map((b) => (
                  <article key={b.id} className="ex-card">
                    <h4 className="ex-card-title">{b.icon ? `${b.icon} ` : ''}{b.name}</h4>
                    <p className="ex-card-sub">
                      {[b.category, new Date(b.awardedAt).toLocaleDateString()].filter(Boolean).join(' · ')}
                    </p>
                    {b.description && <p className="ex-card-desc">{b.description}</p>}
                  </article>
                ))}
              </div>
            ))}
        </div>
      </div>
    );
  }

  if (viewingProject) {
    return (
      <div className="ex-wrap" style={{ width: '100%' }}>
        <div
          style={{
            width: '100%',
            background: '#16282e',
            color: '#f1f5f9',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 16,
            padding: 28,
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
            boxSizing: 'border-box',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary sa-btn-sm"
              onClick={() => setViewingProject(null)}
            >
              ← Back to Explore
            </button>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {viewingProject.isFeatured && <span className="ex-chip pink">Featured</span>}
              {viewingProject.verificationStatus && (
                <StatusBadge status={viewingProject.verificationStatus} />
              )}
              {viewingProject.visibility && (
                <span className="ex-chip">Visibility: {viewingProject.visibility}</span>
              )}
            </div>
          </div>

          <div>
            <h2 style={{ margin: 0, fontSize: 28, lineHeight: 1.25 }}>{viewingProject.title}</h2>
            <p style={{ margin: '6px 0 0', fontSize: 14, opacity: 0.8 }}>
              {viewingProject.authorName}
              {viewingProject.schoolName ? ` · ${viewingProject.schoolName}` : ''}
            </p>
          </div>

          <div className="ex-chips">
            <span className="ex-chip pink">{viewingProject.category}</span>
            {viewingProject.projectStage && (
              <span className="ex-chip">Stage: {viewingProject.projectStage.replace(/_/g, ' ')}</span>
            )}
            {viewingProject.projectSource && (
              <span className="ex-chip">Source: {viewingProject.projectSource.replace(/_/g, ' ')}</span>
            )}
            {viewingProject.projectStatus && (
              <span className="ex-chip">Status: {viewingProject.projectStatus.replace(/_/g, ' ')}</span>
            )}
            {viewingProject.relatedActivityName && (
              <span className="ex-chip">{viewingProject.relatedActivityName}</span>
            )}
            {viewingProject.isTeamProject && (
              <span className="ex-chip">Team Project</span>
            )}
            {viewingProject.evidenceReviewed && (
              <span className="ex-chip">Evidence Reviewed</span>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, fontSize: 13 }}>
            {viewingProject.startDate && (
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: 12, borderRadius: 10 }}>
                <strong style={{ display: 'block', fontSize: 11, opacity: 0.7, textTransform: 'uppercase', marginBottom: 4 }}>Start Date</strong>
                {new Date(viewingProject.startDate).toLocaleDateString()}
              </div>
            )}
            {viewingProject.completedAt && (
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: 12, borderRadius: 10 }}>
                <strong style={{ display: 'block', fontSize: 11, opacity: 0.7, textTransform: 'uppercase', marginBottom: 4 }}>Completed Date</strong>
                {new Date(viewingProject.completedAt).toLocaleDateString()}
              </div>
            )}
            {viewingProject.roleInProject && (
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: 12, borderRadius: 10 }}>
                <strong style={{ display: 'block', fontSize: 11, opacity: 0.7, textTransform: 'uppercase', marginBottom: 4 }}>Role in Project</strong>
                {viewingProject.roleInProject}
              </div>
            )}
            {viewingProject.teamMembers && viewingProject.teamMembers.length > 0 && (
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: 12, borderRadius: 10 }}>
                <strong style={{ display: 'block', fontSize: 11, opacity: 0.7, textTransform: 'uppercase', marginBottom: 4 }}>Team Members</strong>
                {viewingProject.teamMembers.join(', ')}
              </div>
            )}
            {viewingProject.createdAt && (
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: 12, borderRadius: 10 }}>
                <strong style={{ display: 'block', fontSize: 11, opacity: 0.7, textTransform: 'uppercase', marginBottom: 4 }}>Created</strong>
                {new Date(viewingProject.createdAt).toLocaleDateString()}
              </div>
            )}
            {viewingProject.updatedAt && (
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: 12, borderRadius: 10 }}>
                <strong style={{ display: 'block', fontSize: 11, opacity: 0.7, textTransform: 'uppercase', marginBottom: 4 }}>Last Updated</strong>
                {new Date(viewingProject.updatedAt).toLocaleDateString()}
              </div>
            )}
            {viewingProject.verifiedByRole && (
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: 12, borderRadius: 10 }}>
                <strong style={{ display: 'block', fontSize: 11, opacity: 0.7, textTransform: 'uppercase', marginBottom: 4 }}>Verified By</strong>
                {viewingProject.verifiedByRole.replace(/_/g, ' ')}
              </div>
            )}
            {viewingProject.verifiedAt && (
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: 12, borderRadius: 10 }}>
                <strong style={{ display: 'block', fontSize: 11, opacity: 0.7, textTransform: 'uppercase', marginBottom: 4 }}>Verified At</strong>
                {new Date(viewingProject.verifiedAt).toLocaleDateString()}
              </div>
            )}
            {viewingProject.verificationScope && (
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: 12, borderRadius: 10 }}>
                <strong style={{ display: 'block', fontSize: 11, opacity: 0.7, textTransform: 'uppercase', marginBottom: 4 }}>Verification Scope</strong>
                {viewingProject.verificationScope}
              </div>
            )}
          </div>

          {viewingProject.shortDescription && (
            <div>
              <h4 style={{ margin: '0 0 6px', fontSize: 15, opacity: 0.9 }}>Summary</h4>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {viewingProject.shortDescription}
              </p>
            </div>
          )}

          {viewingProject.description && (
            <div>
              <h4 style={{ margin: '0 0 6px', fontSize: 15, opacity: 0.9 }}>Description</h4>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {viewingProject.description}
              </p>
            </div>
          )}

          {viewingProject.problemStatement && (
            <div>
              <h4 style={{ margin: '0 0 6px', fontSize: 15, opacity: 0.9 }}>Problem Statement</h4>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {viewingProject.problemStatement}
              </p>
            </div>
          )}

          {viewingProject.objective && (
            <div>
              <h4 style={{ margin: '0 0 6px', fontSize: 15, opacity: 0.9 }}>Objective</h4>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {viewingProject.objective}
              </p>
            </div>
          )}

          {viewingProject.methodology && (
            <div>
              <h4 style={{ margin: '0 0 6px', fontSize: 15, opacity: 0.9 }}>Methodology</h4>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {viewingProject.methodology}
              </p>
            </div>
          )}

          {viewingProject.outcome && (
            <div>
              <h4 style={{ margin: '0 0 6px', fontSize: 15, opacity: 0.9 }}>Outcome</h4>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {viewingProject.outcome}
              </p>
            </div>
          )}

          {viewingProject.reviewerRemarks && (
            <div style={{ background: 'rgba(255,255,255,0.04)', padding: 14, borderRadius: 10 }}>
              <h4 style={{ margin: '0 0 6px', fontSize: 15, opacity: 0.9 }}>Reviewer Remarks</h4>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {viewingProject.reviewerRemarks}
              </p>
            </div>
          )}

          {viewingProject.skillsUsed && viewingProject.skillsUsed.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 15, opacity: 0.9 }}>Skills Used</h4>
              <div className="ex-chips">
                {viewingProject.skillsUsed.map((sk) => (
                  <span key={sk} className="ex-chip pink">{sk}</span>
                ))}
              </div>
            </div>
          )}

          {viewingProject.toolsTechnologies && viewingProject.toolsTechnologies.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 15, opacity: 0.9 }}>Tools &amp; Technologies</h4>
              <div className="ex-chips">
                {viewingProject.toolsTechnologies.map((t) => (
                  <span key={t} className="ex-chip">{t}</span>
                ))}
              </div>
            </div>
          )}

          {viewingProject.relatedSubjects && viewingProject.relatedSubjects.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 15, opacity: 0.9 }}>Related Subjects</h4>
              <div className="ex-chips">
                {viewingProject.relatedSubjects.map((subj) => (
                  <span key={subj} className="ex-chip">{subj}</span>
                ))}
              </div>
            </div>
          )}

          {viewingProject.learningOutcomes && viewingProject.learningOutcomes.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 15, opacity: 0.9 }}>Learning Outcomes</h4>
              <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.6 }}>
                {viewingProject.learningOutcomes.map((lo) => (
                  <li key={lo}>{lo}</li>
                ))}
              </ul>
            </div>
          )}

          {viewingProject.mediaFileIds.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 10px', fontSize: 15, opacity: 0.9 }}>Images &amp; Media ({viewingProject.mediaFileIds.length})</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
                {viewingProject.mediaFileIds.map((fid, idx) => (
                  <ProjectFilePreview key={fid} fileId={fid} accessToken={accessToken} label={`Media ${idx + 1}`} />
                ))}
              </div>
            </div>
          )}

          {viewingProject.demoFileIds && viewingProject.demoFileIds.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 10px', fontSize: 15, opacity: 0.9 }}>Demos &amp; Videos ({viewingProject.demoFileIds.length})</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
                {viewingProject.demoFileIds.map((fid, idx) => (
                  <ProjectFilePreview key={fid} fileId={fid} accessToken={accessToken} label={`Demo ${idx + 1}`} />
                ))}
              </div>
            </div>
          )}

          {viewingProject.docFileIds && viewingProject.docFileIds.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 10px', fontSize: 15, opacity: 0.9 }}>Documents &amp; PDFs ({viewingProject.docFileIds.length})</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {viewingProject.docFileIds.map((fid, idx) => (
                  <ProjectFilePreview key={fid} fileId={fid} accessToken={accessToken} label={`Document ${idx + 1}`} />
                ))}
              </div>
            </div>
          )}

          {viewingProject.presentationFileIds && viewingProject.presentationFileIds.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 10px', fontSize: 15, opacity: 0.9 }}>Presentations ({viewingProject.presentationFileIds.length})</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {viewingProject.presentationFileIds.map((fid, idx) => (
                  <ProjectFilePreview key={fid} fileId={fid} accessToken={accessToken} label={`Presentation ${idx + 1}`} />
                ))}
              </div>
            </div>
          )}

          {(viewingProject.externalUrl || viewingProject.videoUrl || viewingProject.githubUrl) && (
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 15, opacity: 0.9 }}>Links</h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {viewingProject.externalUrl && (
                  <a href={viewingProject.externalUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>
                    External Link ↗
                  </a>
                )}
                {viewingProject.videoUrl && (
                  <a href={viewingProject.videoUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>
                    Video Link ↗
                  </a>
                )}
                {viewingProject.githubUrl && (
                  <a href={viewingProject.githubUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>
                    GitHub Repository ↗
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="ex-wrap">
      <div className="ex-top-card">
        <div className="ex-tabs" role="tablist" aria-label="Explore categories">
          {(
            [
              ['FOR_YOU', 'For You', null],
              ['STUDENTS', 'Students', filteredStudents.length],
              ['TEACHERS', 'Teachers', data?.teachers?.length ?? 0],
              ['SCHOOLS', 'Schools', filteredSchools.length],
              ['CLUBS', 'Clubs', filteredClubs.length],
              ['PROJECTS', 'Projects', filteredProjects.length],
            ] as [ExploreTab, string, number | null][]
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`ex-tab ${tab === key ? 'active' : ''}`}
              onClick={() => setTab(key)}
            >
              <span>{label}</span>
              {count !== null && <span className="ex-tab-count">{count}</span>}
            </button>
          ))}
        </div>

        <div className="ex-controls">
          <input
            type="search"
            className="ex-search"
            placeholder="Discover students, schools, clubs, and amazing projects…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          {tab === 'STUDENTS' && data && data.filters.interests.length > 0 && (
            <select
              className="ex-select"
              value={interestFilter}
              onChange={(e) => setInterestFilter(e.target.value)}
            >
              <option value="">All Interests</option>
              {data.filters.interests.map((i) => (
                <option key={i} value={i}>{i}</option>
              ))}
            </select>
          )}
          {tab === 'SCHOOLS' && data && data.filters.boards.length > 0 && (
            <select
              className="ex-select"
              value={boardFilter}
              onChange={(e) => setBoardFilter(e.target.value)}
            >
              <option value="">All Boards</option>
              {data.filters.boards.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          )}
          {tab === 'CLUBS' && data && data.filters.clubCategories.length > 0 && (
            <select
              className="ex-select"
              value={clubCatFilter}
              onChange={(e) => setClubCatFilter(e.target.value)}
            >
              <option value="">All Categories</option>
              {data.filters.clubCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
          {tab === 'PROJECTS' && data && data.filters.projectCategories.length > 0 && (
            <select
              className="ex-select"
              value={projectCatFilter}
              onChange={(e) => setProjectCatFilter(e.target.value)}
            >
              <option value="">All Categories</option>
              {data.filters.projectCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {loading && !data ? (
        <div className="ex-empty">Loading discovery ecosystem…</div>
      ) : !data ? (
        <div className="ex-empty">
          <strong>Could not load Explore</strong>
          <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void load()}>
            Retry
          </button>
        </div>
      ) : (
        <>
          {tab === 'FOR_YOU' && (
            <>
              <div>
                <div className="ex-section-head">
                  <h3 className="ex-section-title">Featured Projects ({filteredProjects.length})</h3>
                  <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setTab('PROJECTS')}>
                    View All
                  </button>
                </div>
                {filteredProjects.length === 0 ? (
                  <div className="ex-empty">
                    <strong>No projects shared yet</strong>
                    Publish a Project Showcase post in Social Feed or Skillfolio.
                  </div>
                ) : (
                  <div className="ex-grid">{filteredProjects.slice(0, 3).map(renderProjectCard)}</div>
                )}
              </div>

              <div>
                <div className="ex-section-head">
                  <h3 className="ex-section-title">Discover Peers ({filteredStudents.length})</h3>
                  <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setTab('STUDENTS')}>
                    View All
                  </button>
                </div>
                {filteredStudents.length === 0 ? (
                  <div className="ex-empty">
                    <strong>No discoverable peers yet</strong>
                    Only approved students whose visibility allows discovery appear here. Personal contacts are never exposed.
                  </div>
                ) : (
                  <div className="ex-grid">{filteredStudents.slice(0, 3).map(renderStudentCard)}</div>
                )}
              </div>

              <div>
                <div className="ex-section-head">
                  <h3 className="ex-section-title">Active Clubs ({filteredClubs.length})</h3>
                  <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setTab('CLUBS')}>
                    View All
                  </button>
                </div>
                {filteredClubs.length === 0 ? (
                  <div className="ex-empty">No active clubs available yet.</div>
                ) : (
                  <div className="ex-grid">{filteredClubs.slice(0, 3).map(renderClubCard)}</div>
                )}
              </div>
            </>
          )}

          {tab === 'STUDENTS' &&
            (filteredStudents.length === 0 ? (
              <div className="ex-empty">
                <strong>No discoverable students matched</strong>
                Personal email addresses, phone numbers, and private profiles are never exposed.
              </div>
            ) : (
              <div className="ex-grid">{filteredStudents.map(renderStudentCard)}</div>
            ))}

          {tab === 'TEACHERS' &&
            ((data.teachers ?? []).length === 0 ? (
              <div className="ex-empty">
                <strong>No teachers found</strong>
                Only approved teachers appear here with their name and school.
              </div>
            ) : (
              <div className="ex-grid">
                {(data.teachers ?? []).map((t) => (
                  <article key={t.id} className="ex-card">
                    <div className="ex-card-head">
                      <div className="ex-avatar">{initialsOf(t.displayName)}</div>
                      <div style={{ minWidth: 0 }}>
                        <h4 className="ex-card-title">{t.displayName}</h4>
                        <p className="ex-card-sub">{t.schoolName || 'School'}</p>
                      </div>
                    </div>
                    <div className="ex-actions">
                      {t.followStatus === 'ACCEPTED' ? (
                        <button
                          type="button"
                          className="btn btn-primary sa-btn-sm"
                          disabled={busyKey === `tprof-${t.userId}`}
                          onClick={() => void openTeacherProfile(t)}
                        >
                          View Profile
                        </button>
                      ) : t.followStatus === 'PENDING' ? (
                        <button type="button" className="btn btn-secondary sa-btn-sm" disabled>
                          Request Sent
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary sa-btn-sm"
                          disabled={busyKey === `teacher-${t.userId}`}
                          onClick={() => void requestFollowTeacher(t)}
                        >
                          + Follow
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ))}

          {tab === 'SCHOOLS' &&
            (filteredSchools.length === 0 ? (
              <div className="ex-empty">
                <strong>No approved schools matched</strong>
                Only platform-approved schools appear in Explore.
              </div>
            ) : (
              <div className="ex-grid">{filteredSchools.map(renderSchoolCard)}</div>
            ))}

          {tab === 'CLUBS' &&
            (filteredClubs.length === 0 ? (
              <div className="ex-empty">
                <strong>No active clubs matched</strong>
                Clubs created and activated by your school will appear here.
              </div>
            ) : (
              <div className="ex-grid">{filteredClubs.map(renderClubCard)}</div>
            ))}

          {tab === 'PROJECTS' &&
            (filteredProjects.length === 0 ? (
              <div className="ex-empty">
                <strong>No projects matched</strong>
                Only active, visible student projects appear here.
              </div>
            ) : (
              <div className="ex-grid">{filteredProjects.map(renderProjectCard)}</div>
            ))}
        </>
      )}
    </div>
  );
}
