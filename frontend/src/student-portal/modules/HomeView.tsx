import { useCallback, useEffect, useState } from 'react';
import heroBannerImg from '../../assets/student/hero-banner.jpg';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, formatDate } from '../../school-admin/components/ui';
import { NavIcon } from '../student-icons';

export type StudentSection =
  | 'home'
  | 'profile'
  | 'feed'
  | 'explore'
  | 'messages'
  | 'communities'
  | 'competitions'
  | 'passport'
  | 'learning'
  | 'events'
  | 'leaderboard'
  | 'experiences'
  | 'settings';

interface HomeData {
  welcome: {
    name: string;
    schoolName: string;
    schoolCode: string;
    studentClass: string | null;
    section: string | null;
    academicYear: string | null;
    totalPoints: number;
  };
  myLearning: {
    id: string;
    title: string;
    activityType: string;
    subject: string;
    deadline: string;
    teacherName: string;
    submissionStatus: string;
  }[];
  upcomingEvents: {
    id: string;
    name: string;
    category: string;
    startDate: string;
    venue: string | null;
    isRegistered: boolean;
  }[];
  clubActivities: {
    id: string;
    title: string;
    activityDate: string;
    club: { name: string };
  }[];
  competitions: {
    id: string;
    name: string;
    category: string;
    organiserName: string;
    registrationDeadline: string;
  }[];
  recentAchievements: {
    id: string;
    title: string;
    category: string;
    status: string;
    achievementDate: string;
  }[];
  announcements: {
    id: string;
    title: string;
    description: string;
    category: string;
    priority: string;
    publishedAt: string | null;
  }[];
  recommendedClubs: { id: string; name: string; category: string; memberCount: number }[];
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function statusPillClass(status: string): string {
  const s = status.toUpperCase();
  if (s === 'PENDING' || s === 'URGENT' || s === 'HIGH') return 'sp-pill-pink';
  if (s === 'SUBMITTED' || s === 'LATE' || s === 'OPEN' || s === 'ACTIVE' || s === 'PUBLISHED') return 'sp-pill-teal';
  if (s === 'VERIFIED' || s === 'GRADED' || s === 'CONFIRMED' || s === 'NEW') return 'sp-pill-mint';
  return 'sp-pill-blue';
}

export function HomeView({
  accessToken,
  onNavigate,
  onOpenExperience,
}: {
  accessToken: string;
  onNavigate: (s: StudentSection) => void;
  onOpenExperience?: (experienceType: string) => void;
}) {
  const [data, setData] = useState<HomeData | null>(null);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [myClubsCount, setMyClubsCount] = useState<number>(0);
  const [skillfolioBadgesCount, setSkillfolioBadgesCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [homeRes, lbRes, clubsRes, sfRes] = await Promise.all([
        apiRequest<HomeData>('/student-portal/home', accessToken),
        apiRequest<{ myRank: number | null }>('/student-portal/leaderboard?scope=SCHOOL', accessToken).catch(
          () => ({ myRank: null }),
        ),
        apiRequest<{ communities: { membershipStatus: string | null }[] }>(
          '/student-portal/communities',
          accessToken,
        ).catch(() => ({ communities: [] })),
        apiRequest<{ stats?: { badgesEarned?: number } }>('/skillfolio/student/overview', accessToken).catch(
          () => ({ stats: undefined }),
        ),
      ]);
      setData(homeRes);
      setMyRank(lbRes.myRank);
      setMyClubsCount(
        clubsRes.communities.filter((c) => c.membershipStatus === 'APPROVED').length,
      );
      setSkillfolioBadgesCount(
        typeof sfRes.stats?.badgesEarned === 'number' ? sfRes.stats.badgesEarned : null,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load home');
    }
  }, [accessToken]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <div className="sa-panel">
        <div className="alert alert-error">{error}</div>
        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void load()}>
          Retry
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="sa-panel">
        <p style={{ margin: 0, color: 'var(--muted)' }}>Loading your digital campus…</p>
      </div>
    );
  }

  const firstName = data.welcome.name.split(/\s+/)[0] || data.welcome.name;
  const verifiedCount = data.recentAchievements.filter((a) => a.status === 'VERIFIED').length;

  return (
    <>
      {/* ROW 1: HERO BANNER + DEEP BURGUNDY ACHIEVEMENT PANEL */}
      <div className="sp-hero-row">
        <section className="sp-hero-banner">
          <img src={heroBannerImg} alt="" className="sp-hero-bg-img" aria-hidden="true" />
          <div className="sp-hero-bg-scrim" aria-hidden="true" />
          <div className="sp-hero-content">
            <div className="sp-hero-eyebrow">{getGreeting()},</div>
            <h2 className="sp-hero-greeting">
              Hi, <span>{firstName}!</span>{' '}
              <span role="img" aria-label="" style={{ color: 'initial', fontSize: '0.88em' }}>👋</span>
            </h2>
            <p className="sp-hero-sub">
              Your next opportunity to learn, create and grow is waiting.
            </p>
            <div className="sp-hero-meta-row">
              <span className="sp-hero-meta-chip">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" />
                </svg>
                {data.welcome.schoolName}
              </span>
              <span className="sp-hero-meta-chip">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M22 10L12 5 2 10l10 5 10-5Z" />
                  <path d="M6 12v5c3 2 9 2 12 0v-5" />
                </svg>
                Class {data.welcome.studentClass ?? '-'}
                {data.welcome.section ? `-${data.welcome.section}` : ''}
              </span>
              {data.welcome.academicYear && (
                <span className="sp-hero-meta-chip">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="18" rx="3" />
                    <path d="M16 2v4M8 2v4M3 10h18" />
                  </svg>
                  AY {data.welcome.academicYear}
                </span>
              )}
            </div>
            <div className="sp-hero-actions">
              <button type="button" className="sp-hero-btn-pink" onClick={() => onNavigate('learning')}>
                <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M4.5 3L12.5 8L4.5 13V3Z" />
                </svg>
                <span>Continue Learning</span>
              </button>
              <button type="button" className="sp-hero-btn-outline" onClick={() => onNavigate('passport')}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M12 3l2.6 5.4 6 .9-4.3 4.2 1 5.9L12 16.6 6.7 19.4l1-5.9-4.3-4.2 6-.9L12 3Z" />
                </svg>
                <span>My Skillfolio</span>
              </button>
              <button type="button" className="sp-hero-btn-outline" onClick={() => onNavigate('competitions')}>
                <NavIcon name="competitions" size={14} />
                <span>Explore Competitions</span>
              </button>
            </div>
          </div>
        </section>

        <button type="button" className="sp-points-card" onClick={() => onNavigate('leaderboard')}>
          <span className="sp-points-chevron" aria-hidden="true">›</span>
          <div className="sp-points-row">
            <span className="sp-points-ico"><NavIcon name="competitions" size={18} /></span>
            <div>
              <div className="sp-points-label">Your Points</div>
              <div className="sp-points-val">{data.welcome.totalPoints.toLocaleString()}</div>
            </div>
          </div>
          <div className="sp-points-row">
            <span className="sp-points-ico">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="9" r="5" />
                <path d="M9 14l-1.5 7 4.5-2.5L16.5 21 15 14" />
              </svg>
            </span>
            <div>
              <div className="sp-points-label">Rank</div>
              <div className="sp-points-val-sm">
                {myRank ? (
                  <>
                    #{myRank}
                    <span>in School</span>
                  </>
                ) : (
                  <span>Unranked yet</span>
                )}
              </div>
            </div>
          </div>
          <div className="sp-points-row">
            <span className="sp-points-ico">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M12 2l2.4 4.8 5.4.8-3.9 3.8.9 5.4L12 14.3 7.2 16.8l.9-5.4-3.9-3.8 5.4-.8L12 2Z" />
              </svg>
            </span>
            <div>
              <div className="sp-points-label">Badges</div>
              <div className="sp-points-val-sm">
                {skillfolioBadgesCount ?? verifiedCount}
                <span>Earned</span>
              </div>
            </div>
          </div>
        </button>
      </div>

      {/* ROW 2: FIVE HORIZONTAL METRIC CARDS (Exact Reference Rhythm) */}
      <section className="sp-metric-grid" aria-label="Personal growth overview">
        <button type="button" className="sp-metric-card pink-soft" onClick={() => onNavigate('learning')}>
          <span className="sp-metric-ico"><NavIcon name="learning" size={23} /></span>
          <span className="sp-metric-body">
            <div className="sp-metric-label">My Learning</div>
            <div className="sp-metric-val">{data.myLearning.length}</div>
            <div className="sp-metric-hint">Active Tasks</div>
          </span>
          <span className="sp-metric-chevron" aria-hidden="true">›</span>
        </button>

        <button type="button" className="sp-metric-card teal" onClick={() => onNavigate('competitions')}>
          <span className="sp-metric-ico"><NavIcon name="competitions" size={23} /></span>
          <span className="sp-metric-body">
            <div className="sp-metric-label">Competitions</div>
            <div className="sp-metric-val">{data.competitions.length}</div>
            <div className="sp-metric-hint">Open for Registration</div>
          </span>
          <span className="sp-metric-chevron" aria-hidden="true">›</span>
        </button>

        <button type="button" className="sp-metric-card pink" onClick={() => onNavigate('events')}>
          <span className="sp-metric-ico"><NavIcon name="events" size={23} /></span>
          <span className="sp-metric-body">
            <div className="sp-metric-label">Upcoming Events</div>
            <div className="sp-metric-val">{data.upcomingEvents.length}</div>
            <div className="sp-metric-hint">This Month</div>
          </span>
          <span className="sp-metric-chevron" aria-hidden="true">›</span>
        </button>

        <button type="button" className="sp-metric-card dark-teal" onClick={() => onNavigate('communities')}>
          <span className="sp-metric-ico"><NavIcon name="communities" size={23} /></span>
          <span className="sp-metric-body">
            <div className="sp-metric-label">My Clubs</div>
            <div className="sp-metric-val">{myClubsCount}</div>
            <div className="sp-metric-hint">Active Clubs</div>
          </span>
          <span className="sp-metric-chevron" aria-hidden="true">›</span>
        </button>

        <button type="button" className="sp-metric-card mint" onClick={() => onNavigate('passport')}>
          <span className="sp-metric-ico"><NavIcon name="experiences" size={23} /></span>
          <span className="sp-metric-body">
            <div className="sp-metric-label">Achievements</div>
            <div className="sp-metric-val">{data.recentAchievements.length}</div>
            <div className="sp-metric-hint">{verifiedCount} Verified</div>
          </span>
          <span className="sp-metric-chevron" aria-hidden="true">›</span>
        </button>
      </section>

      {/* ROW 3: MY LEARNING & SCHOOL UPDATES (Exact Row-Card Design) */}
      <div className="sp-middle-grid">
        <section className="sp-section-panel">
          <div className="sp-section-head">
            <div className="sp-section-title-wrap">
              <NavIcon name="learning" size={18} />
              <h3 className="sp-section-title">My Learning</h3>
            </div>
            <button type="button" className="sp-view-all-btn" onClick={() => onNavigate('learning')}>
              <span>View All</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
          {data.myLearning.length === 0 ? (
            <EmptyState
              title="No learning activities yet"
              description="Teacher-published assignments, quizzes, and materials for your class appear here."
            />
          ) : (
            <div className="sp-item-list">
              {data.myLearning.slice(0, 4).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className="sp-list-row"
                  onClick={() => onNavigate('learning')}
                >
                  <div className="sp-list-row-left">
                    <span className="sp-row-ico">
                      <NavIcon name={a.activityType === 'QUIZ' ? 'experiences' : 'learning'} size={16} />
                    </span>
                    <div className="sp-row-text">
                      <div className="sp-row-title">{a.title}</div>
                      <div className="sp-row-sub">
                        {a.subject} · {a.activityType} · Due {formatDate(a.deadline)}
                      </div>
                    </div>
                  </div>
                  <span className={`sp-pill ${statusPillClass(a.submissionStatus)}`}>
                    {a.activityType === 'MATERIAL'
                      ? 'New'
                      : a.submissionStatus.charAt(0) + a.submissionStatus.slice(1).toLowerCase()}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="sp-section-panel">
          <div className="sp-section-head">
            <div className="sp-section-title-wrap">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 11v2a2 2 0 0 0 2 2h2l5 4V5L7 9H5a2 2 0 0 0-2 2Z" />
                <path d="M16 9a4 4 0 0 1 0 6" />
              </svg>
              <h3 className="sp-section-title">School Updates</h3>
            </div>
            <button type="button" className="sp-view-all-btn" onClick={() => onNavigate('events')}>
              <span>View All</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
          {data.announcements.length === 0 && data.clubActivities.length === 0 ? (
            <EmptyState
              title="No updates yet"
              description="Announcements from your School Admin and teachers appear here."
            />
          ) : (
            <div className="sp-item-list">
              {data.announcements.slice(0, 3).map((a) => (
                <div key={a.id} className="sp-list-row" style={{ cursor: 'default' }}>
                  <div className="sp-list-row-left">
                    <span className="sp-row-ico"><NavIcon name="messages" size={16} /></span>
                    <div className="sp-row-text">
                      <div className="sp-row-title">{a.title}</div>
                      <div className="sp-row-sub-wrap">{a.description}</div>
                      <div className="sp-row-time">
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <circle cx="12" cy="12" r="9" />
                          <path d="M12 7v5l3 2" strokeLinecap="round" />
                        </svg>
                        <span>{formatDate(a.publishedAt)}</span>
                      </div>
                    </div>
                  </div>
                  <span className={`sp-pill ${a.category.toLowerCase().includes('event') ? 'sp-pill-pink' : 'sp-pill-teal'}`}>
                    {a.category}
                  </span>
                </div>
              ))}
              {data.clubActivities.slice(0, Math.max(0, 3 - data.announcements.length)).map((c) => (
                <button key={c.id} type="button" className="sp-list-row" onClick={() => onNavigate('communities')}>
                  <div className="sp-list-row-left">
                    <span className="sp-row-ico"><NavIcon name="communities" size={16} /></span>
                    <div className="sp-row-text">
                      <div className="sp-row-title">{c.title}</div>
                      <div className="sp-row-sub-wrap">{c.club.name}</div>
                      <div className="sp-row-time">
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <circle cx="12" cy="12" r="9" />
                          <path d="M12 7v5l3 2" strokeLinecap="round" />
                        </svg>
                        <span>{formatDate(c.activityDate)}</span>
                      </div>
                    </div>
                  </div>
                  <span className="sp-pill sp-pill-teal">Club</span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* ROW 4: QUICK LAUNCH — SPECIAL EXPERIENCES (Exact 4 Horizontal Color Cards) */}
      <section className="sp-section-panel">
        <div className="sp-section-head">
          <div className="sp-section-title-wrap">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M13 2L3 14h7l-1 8 10-12h-7l1-8Z" />
            </svg>
            <h3 className="sp-section-title">Quick Launch – Special Experiences</h3>
          </div>
          <button type="button" className="sp-view-all-btn" onClick={() => onNavigate('experiences')}>
            <span>Explore All</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
        <div className="sp-quick-exp-grid">
          <button type="button" className="sp-quick-exp-btn mystery" onClick={() => onOpenExperience ? onOpenExperience('CLASSMATE_MYSTERY') : onNavigate('experiences')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M16.5 16.5L21 21" strokeLinecap="round" />
            </svg>
            <span>Classmate Mystery</span>
          </button>
          <button type="button" className="sp-quick-exp-btn future" onClick={() => onOpenExperience ? onOpenExperience('FUTURE_ME_SIMULATOR') : onNavigate('experiences')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M12 2c3.5 2.5 5 6.5 5 11l-5 4-5-4c0-4.5 1.5-8.5 5-11Z" strokeLinejoin="round" />
              <circle cx="12" cy="10" r="1.5" fill="currentColor" />
            </svg>
            <span>Future Me Simulator</span>
          </button>
          <button type="button" className="sp-quick-exp-btn impossible" onClick={() => onOpenExperience ? onOpenExperience('IMPOSSIBLE_CLASSROOM') : onNavigate('experiences')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3 11.2V16h6v-1.8A6 6 0 0 0 12 3Z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>Impossible Classroom</span>
          </button>
          <button type="button" className="sp-quick-exp-btn whatif" onClick={() => onOpenExperience ? onOpenExperience('WHAT_IF_ARENA') : onNavigate('experiences')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
            </svg>
            <span>What If? Global Arena</span>
          </button>
        </div>
      </section>

      {/* Secondary Campus Details (Preserved Below Fold Without Disrupting Reference Frame) */}
      {(data.recommendedClubs.length > 0 || data.recentAchievements.length > 0 || data.competitions.length > 0 || data.upcomingEvents.length > 0) && (
        <div className="sp-middle-grid">
          <section className="sp-section-panel">
            <div className="sp-section-head">
              <h3 className="sp-section-title">Recent Achievements</h3>
              <button type="button" className="sp-view-all-btn" onClick={() => onNavigate('passport')}>
                <span>My Skillfolio</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
            {data.recentAchievements.length === 0 ? (
              <EmptyState title="No achievements yet" description="Submit milestones in your Skillfolio." />
            ) : (
              <div className="sp-item-list">
                {data.recentAchievements.slice(0, 3).map((a) => (
                  <button key={a.id} type="button" className="sp-list-row" onClick={() => onNavigate('passport')}>
                    <div className="sp-list-row-left">
                      <span className="sp-row-ico"><NavIcon name="experiences" size={16} /></span>
                      <div className="sp-row-text">
                        <div className="sp-row-title">{a.title}</div>
                        <div className="sp-row-sub">{a.category} · {formatDate(a.achievementDate)}</div>
                      </div>
                    </div>
                    <span className={`sp-pill ${statusPillClass(a.status)}`}>{a.status}</span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="sp-section-panel">
            <div className="sp-section-head">
              <h3 className="sp-section-title">Open Competitions &amp; Clubs</h3>
              <button type="button" className="sp-view-all-btn" onClick={() => onNavigate('competitions')}>
                <span>Discover</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
            <div className="sp-item-list">
              {data.competitions.slice(0, 2).map((c) => (
                <button key={c.id} type="button" className="sp-list-row" onClick={() => onNavigate('competitions')}>
                  <div className="sp-list-row-left">
                    <span className="sp-row-ico"><NavIcon name="competitions" size={16} /></span>
                    <div className="sp-row-text">
                      <div className="sp-row-title">{c.name}</div>
                      <div className="sp-row-sub">{c.organiserName} · Due {formatDate(c.registrationDeadline)}</div>
                    </div>
                  </div>
                  <span className="sp-pill sp-pill-teal">Open</span>
                </button>
              ))}
              {data.recommendedClubs.slice(0, 2).map((c) => (
                <button key={c.id} type="button" className="sp-list-row" onClick={() => onNavigate('communities')}>
                  <div className="sp-list-row-left">
                    <span className="sp-row-ico"><NavIcon name="communities" size={16} /></span>
                    <div className="sp-row-text">
                      <div className="sp-row-title">{c.name}</div>
                      <div className="sp-row-sub">{c.category} · {c.memberCount} member{c.memberCount === 1 ? '' : 's'}</div>
                    </div>
                  </div>
                  <span className="sp-pill sp-pill-pink">Club</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
