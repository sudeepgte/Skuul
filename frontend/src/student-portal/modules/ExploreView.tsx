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
  category: string;
  description: string;
  authorId: string;
  authorName: string;
  schoolName: string | null;
  externalUrl: string | null;
  mediaFileIds: string[];
  likesCount: number;
  commentsCount: number;
  isLiked: boolean;
  isSaved: boolean;
  createdAt: string;
}

interface ExplorePayload {
  myInterests: string[];
  students: ExploreStudent[];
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

type ExploreTab = 'FOR_YOU' | 'STUDENTS' | 'SCHOOLS' | 'CLUBS' | 'PROJECTS';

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
            className={s.isFollowing ? 'btn btn-secondary sa-btn-sm' : 'btn btn-primary sa-btn-sm'}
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

  return (
    <div className="ex-wrap">
      <div className="ex-top-card">
        <div className="ex-tabs" role="tablist" aria-label="Explore categories">
          {(
            [
              ['FOR_YOU', 'For You', null],
              ['STUDENTS', 'Students', filteredStudents.length],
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
                    Publish a Project Showcase post in Social Feed or Talent Passport.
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
