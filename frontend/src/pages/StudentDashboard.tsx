import { useCallback, useEffect, useState } from 'react';
import {
  Aperture,
  Bell,
  ChevronDown,
  Film,
  LayoutGrid,
  Newspaper,
  PlusSquare,
  Users,
} from 'lucide-react';
import { useRealtimeNotifications } from '../hooks/useRealtimeNotifications';
import sidebarOrbsImg from '../assets/student/sidebar-orbs.jpg';
import { MenuIcon, SearchIcon } from '../landing/icons';
import { LandingLogoMark } from '../landing/LandingIcons';
import { apiRequest } from '../school-admin/api';
import { Modal } from '../school-admin/components/ui';
import '../school-admin/school-admin.css';
import type { SchoolSummary } from '../school-admin/types';
import { CommunitiesView } from '../student-portal/modules/CommunitiesView';
import { ExploreView } from '../student-portal/modules/ExploreView';
import { HomeView, type StudentSection } from '../student-portal/modules/HomeView';
import { LeaderboardView } from '../student-portal/modules/LeaderboardView';
import { LearningHubView } from '../student-portal/modules/LearningHubView';
import { MessagesView } from '../student-portal/modules/MessagesView';
import { ProfilePassportView } from '../student-portal/modules/ProfilePassportView';
import { SocialFeedView } from '../student-portal/modules/SocialFeedView';
import { SpecialExperiencesView } from '../student-portal/modules/SpecialExperiencesView';
import { StudentCompetitionsView } from '../student-portal/modules/StudentCompetitionsView';
import { StudentEventsView } from '../student-portal/modules/StudentEventsView';
import { StudentSettingsView } from '../student-portal/modules/StudentSettingsView';
import { BellIcon, LogoutIcon, NavIcon } from '../student-portal/student-icons';
import '../student-portal/student-portal.css';
import '../student-portal/student-theme.css';

interface StudentDashboardProps {
  accessToken: string;
  studentEmail: string;
  school?: SchoolSummary | null;
  onSignOut: () => void;
}

export type SocialFeedSubpage =
  | 'feed'
  | 'explore'
  | 'create'
  | 'create-post'
  | 'reels'
  | 'create-reel'
  | 'stories'
  | 'create-story'
  | 'my-content'
  | 'saved'
  | 'connections'
  | 'activity';

const SOCIAL_FEED_SUBMENU: { key: SocialFeedSubpage; label: string; icon: typeof Newspaper }[] = [
  { key: 'feed', label: 'Feed', icon: Newspaper },
  { key: 'explore', label: 'Explore', icon: Users },
  { key: 'reels', label: 'Reels', icon: Film },
  { key: 'stories', label: 'Stories', icon: Aperture },
  { key: 'create', label: 'Create', icon: PlusSquare },
  { key: 'activity', label: 'Notifications', icon: Bell },
  { key: 'my-content', label: 'Social Profile', icon: LayoutGrid },
];

const STUDENT_NAV: { key: StudentSection; label: string; subtitle: string }[] = [
  { key: 'home', label: 'Home', subtitle: 'Your learning hub, activities and opportunities' },
  { key: 'profile', label: 'My Profile', subtitle: 'Your student identity, bio, interests and skills' },
  { key: 'feed', label: 'Social Feed', subtitle: 'Updates, milestones and peer connections' },
  { key: 'explore', label: 'Explore', subtitle: 'Discover peers, clubs, schools and projects' },
  { key: 'messages', label: 'Messages', subtitle: 'Safe school-scoped conversations' },
  { key: 'communities', label: 'Communities', subtitle: 'Clubs, memberships and upcoming sessions' },
  { key: 'competitions', label: 'Competition Arena', subtitle: 'Published competitions, teams and results' },
  { key: 'passport', label: 'Skillfolio', subtitle: 'Your Skills. Your Work. Your Story.' },
  { key: 'learning', label: 'Learning Hub', subtitle: 'Materials, assignments, quizzes and feedback' },
  { key: 'events', label: 'Events', subtitle: 'School and inter-school events' },
  { key: 'leaderboard', label: 'Leaderboard', subtitle: 'Auditable school and monthly rankings' },
  { key: 'experiences', label: 'Special Experiences', subtitle: 'Creative challenges and decision arenas' },
  { key: 'settings', label: 'Settings', subtitle: 'Privacy, notifications, password and sessions' },
];

function sectionFromPath(pathname: string): StudentSection {
  if (pathname === '/student/my-profile') return 'profile';
  if (pathname === '/student/feed' || pathname.startsWith('/student/feed/')) return 'feed';
  if (pathname === '/student/skillfolio') return 'passport';
  if (pathname.startsWith('/student/events/')) return 'events';
  const match = pathname.match(/^\/student\/([a-z-]+)$/);
  if (match) {
    const candidate = match[1] as StudentSection;
    if (STUDENT_NAV.some((item) => item.key === candidate)) {
      return candidate;
    }
  }
  return 'home';
}

function socialSubpageFromPath(pathname: string): SocialFeedSubpage {
  const match = pathname.match(/^\/student\/feed\/([a-z-]+)$/);
  if (match) {
    const candidate = match[1] as SocialFeedSubpage;
    if (SOCIAL_FEED_SUBMENU.some((item) => item.key === candidate)) {
      return candidate;
    }
  }
  return 'feed';
}

function pathFromSection(section: StudentSection, socialSubpage?: SocialFeedSubpage): string {
  if (section === 'home') return '/student';
  if (section === 'profile') return '/student/my-profile';
  if (section === 'feed' && socialSubpage && socialSubpage !== 'feed') {
    return `/student/feed/${socialSubpage}`;
  }
  if (section === 'passport') return '/student/skillfolio';
  return `/student/${section}`;
}

export function StudentDashboard({
  accessToken,
  studentEmail,
  school,
  onSignOut,
}: StudentDashboardProps) {
  const [section, setSection] = useState<StudentSection>(() => sectionFromPath(window.location.pathname));
  const [socialSubpage, setSocialSubpage] = useState<SocialFeedSubpage>(() =>
    socialSubpageFromPath(window.location.pathname),
  );
  const [socialFeedExpanded, setSocialFeedExpanded] = useState<boolean>(
    () => sectionFromPath(window.location.pathname) === 'feed',
  );
  const [selectedExpType, setSelectedExpType] = useState<string>('CLASSMATE_MYSTERY');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [studentMeta, setStudentMeta] = useState<{ name: string; classLabel: string }>({
    name: studentEmail.split('@')[0],
    classLabel: school?.name ?? 'Verified Student',
  });

  const initials = studentMeta.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || studentEmail.slice(0, 2).toUpperCase();

  const notify = useCallback((msg: string, tone: 'success' | 'error') => {
    setToast({ msg, tone });
    window.setTimeout(() => setToast((curr) => (curr?.msg === msg ? null : curr)), 3500);
  }, []);

  const {
    notifications,
    unreadCount,
    reload: loadNotifications,
    markRead: markNotificationReadApi,
    markAllRead: markAllReadApi,
  } = useRealtimeNotifications({
    accessToken,
    limit: 25,
    onIncoming: (item) => {
      notify(item.title, 'success');
    },
  });

  useEffect(() => {
    let active = true;
    apiRequest<{
      welcome: { name: string; schoolName: string; studentClass: string | null; section: string | null };
    }>('/student-portal/home', accessToken)
      .then((res) => {
        if (!active) return;
        const cls = res.welcome.studentClass
          ? `Class ${res.welcome.studentClass}${res.welcome.section ? `-${res.welcome.section}` : ''}`
          : '';
        setStudentMeta({
          name: res.welcome.name,
          classLabel: [cls, res.welcome.schoolName].filter(Boolean).join(' · '),
        });
      })
      .catch(() => {
        // fallback silently to initial props
      });
    return () => {
      active = false;
    };
  }, [accessToken]);

  const unreadMessageCount = notifications.filter(
    (n) => !n.isRead && (n.type.toUpperCase().includes('MESSAGE') || n.title.toLowerCase().includes('message')),
  ).length;

  const active = STUDENT_NAV.find((n) => n.key === section) ?? STUDENT_NAV[0];

  useEffect(() => {
    const onPopState = () => {
      const nextSection = sectionFromPath(window.location.pathname);
      setSection(nextSection);
      if (nextSection === 'feed') {
        setSocialSubpage(socialSubpageFromPath(window.location.pathname));
        setSocialFeedExpanded(true);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function selectSection(next: StudentSection) {
    setSection(next);
    if (next === 'feed') {
      setSocialFeedExpanded(true);
    }
    const targetPath = pathFromSection(next, next === 'feed' ? socialSubpage : undefined);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function selectSocialSubpage(nextSub: SocialFeedSubpage) {
    setSection('feed');
    setSocialSubpage(nextSub);
    setSocialFeedExpanded(true);
    const targetPath = pathFromSection('feed', nextSub);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="sp-app">
      <div
        className={`sp-backdrop ${mobileNavOpen ? 'open' : ''}`}
        onClick={() => setMobileNavOpen(false)}
        aria-hidden="true"
      />

      <aside className={`sp-sidebar ${mobileNavOpen ? 'open' : ''}`} aria-label="Student Dashboard Navigation">
        <div className="sp-sidebar-inner">
          <div className="sp-brand">
            <div className="sp-brand-main">
              <LandingLogoMark size={36} />
              <div>
                <div className="sp-brand-title">Skiilskuul</div>
                <span className="sp-brand-sub">Learn · Connect · Grow</span>
              </div>
            </div>
            <button
              type="button"
              className="sp-mobile-close-btn"
              aria-label="Close navigation menu"
              onClick={() => setMobileNavOpen(false)}
            >
              ×
            </button>
          </div>

          <nav className="sp-nav">
            {STUDENT_NAV.map((item) => {
              if (item.key === 'feed') {
                return (
                  <div key={item.key} className="sp-nav-group">
                    <button
                      type="button"
                      className={`sp-nav-item ${section === 'feed' ? 'active' : ''}`}
                      aria-expanded={socialFeedExpanded}
                      onClick={() => setSocialFeedExpanded((prev) => !prev)}
                    >
                      <span className="sp-nav-item-left">
                        <span className="sp-nav-icon">
                          <NavIcon name={item.key} size={17} />
                        </span>
                        <span>{item.label}</span>
                      </span>
                      <span className={`sp-nav-chevron ${socialFeedExpanded ? 'expanded' : ''}`}>
                        <ChevronDown size={15} />
                      </span>
                    </button>
                    <div className={`sp-nav-submenu-wrap ${socialFeedExpanded ? 'expanded' : ''}`}>
                      <div className="sp-nav-submenu">
                        {SOCIAL_FEED_SUBMENU.map((sub) => {
                          const SubIcon = sub.icon;
                          const isSubActive = section === 'feed' && socialSubpage === sub.key;
                          return (
                            <button
                              key={sub.key}
                              type="button"
                              className={`sp-nav-subitem ${isSubActive ? 'active' : ''}`}
                              onClick={() => selectSocialSubpage(sub.key)}
                            >
                              <SubIcon size={15} />
                              <span>{sub.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              }
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`sp-nav-item ${section === item.key ? 'active' : ''}`}
                  onClick={() => selectSection(item.key)}
                >
                  <span className="sp-nav-item-left">
                    <span className="sp-nav-icon">
                      <NavIcon name={item.key} size={17} />
                    </span>
                    <span>{item.label}</span>
                  </span>
                  {item.key === 'messages' && unreadMessageCount > 0 && (
                    <span className="sp-nav-badge">{unreadMessageCount}</span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="sp-sidebar-orbs" aria-hidden="true">
            <img src={sidebarOrbsImg} alt="" />
          </div>

          <div className="sp-sidebar-profile">
            <div className="sp-user-mini">
              <span className="sp-avatar" aria-hidden="true">{initials}</span>
              <div className="sp-user-meta">
                <div className="sp-user-name" title={studentMeta.name}>
                  {studentMeta.name}
                </div>
                <div className="sp-user-sub" title={studentMeta.classLabel}>
                  {studentMeta.classLabel}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="sp-logout-icon-btn"
              title="Sign Out"
              aria-label="Sign Out"
              onClick={onSignOut}
            >
              <LogoutIcon size={18} />
            </button>
          </div>
        </div>
      </aside>

      <div className="sp-content-col">
        <header className="sp-topbar">
          <div className="sp-topbar-left">
            <button
              type="button"
              className="sp-top-icon-btn sp-mobile-menu-btn"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
            >
              <MenuIcon />
            </button>
            <div>
              <h1 className="sp-topbar-title">{active.label}</h1>
              <div className="sp-topbar-sub">{active.subtitle}</div>
            </div>
          </div>

          <div className="sp-topbar-right">
            <button
              type="button"
              className="sp-search-bar"
              aria-label="Search Skiilskuul"
              onClick={() => selectSection('explore')}
            >
              <SearchIcon />
              <span>Search anything...</span>
            </button>
            <button
              type="button"
              className="sp-top-icon-btn"
              aria-label="Notifications"
              aria-haspopup="dialog"
              aria-expanded={notifOpen}
              title="Notifications"
              onClick={() => {
                setNotifOpen(true);
                void loadNotifications();
              }}
            >
              <BellIcon size={18} />
              {unreadCount > 0 && <span className="sp-bell-dot" title={`${unreadCount} unread`} />}
              {unreadCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: -4,
                    right: -4,
                    background: '#DA7B93',
                    color: '#2E151B',
                    borderRadius: 999,
                    fontSize: '0.65rem',
                    fontWeight: 800,
                    padding: '0 5px',
                    lineHeight: '16px',
                  }}
                >
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              className="sp-avatar sp-avatar-btn"
              title="My Profile"
              onClick={() => selectSection('profile')}
            >
              {initials}
            </button>
          </div>
        </header>

        <main className="sp-workspace">
          {section === 'home' && (
            <HomeView
              accessToken={accessToken}
              onNavigate={selectSection}
              onOpenExperience={(expType) => {
                setSelectedExpType(expType);
                selectSection('experiences');
              }}
            />
          )}
          {section === 'profile' && <ProfilePassportView accessToken={accessToken} mode="profile" onNotify={notify} />}
          {section === 'feed' && (
            <SocialFeedView
              accessToken={accessToken}
              onNotify={notify}
              activeSubpage={socialSubpage}
              onNavigateSubpage={selectSocialSubpage}
              onOpenMessages={() => selectSection('messages')}
              onNavigateSkillfolio={() => selectSection('passport')}
            />
          )}
          {section === 'explore' && <ExploreView accessToken={accessToken} onNotify={notify} />}
          {section === 'messages' && (
            <MessagesView
              accessToken={accessToken}
              onNotify={notify}
              onOpenFeed={() => {
                selectSection('feed');
                selectSocialSubpage('feed');
              }}
            />
          )}
          {section === 'communities' && <CommunitiesView accessToken={accessToken} onNotify={notify} />}
          {section === 'competitions' && <StudentCompetitionsView accessToken={accessToken} onNotify={notify} />}
          {section === 'passport' && <ProfilePassportView accessToken={accessToken} mode="passport" onNotify={notify} />}
          {section === 'learning' && <LearningHubView accessToken={accessToken} onNotify={notify} />}
          {section === 'events' && <StudentEventsView accessToken={accessToken} onNotify={notify} />}
          {section === 'leaderboard' && <LeaderboardView accessToken={accessToken} onNotify={notify} />}
          {section === 'experiences' && (
            <SpecialExperiencesView
              key={selectedExpType}
              accessToken={accessToken}
              initialType={selectedExpType}
              onNotify={notify}
            />
          )}
          {section === 'settings' && (
            <StudentSettingsView accessToken={accessToken} onNotify={notify} onSignOut={onSignOut} />
          )}
        </main>
      </div>

      {notifOpen && (
        <Modal title="Notifications" onClose={() => setNotifOpen(false)}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
              {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary sa-btn-sm"
                onClick={() => void markAllReadApi()}
              >
                Mark All Read
              </button>
              <button
                type="button"
                className="btn btn-secondary sa-btn-sm"
                disabled={notifications.length === 0}
                onClick={() => {
                  void apiRequest<{ deleted: number }>('/notifications/clear-all', accessToken, {
                    method: 'DELETE',
                  })
                    .then(() => {
                      notify('All notifications cleared', 'success');
                      void loadNotifications();
                    })
                    .catch((err) => {
                      notify(err instanceof Error ? err.message : 'Failed to clear notifications', 'error');
                    });
                }}
              >
                Clear All
              </button>
            </div>
          </div>
          {notifications.length === 0 ? (
            <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>You are all caught up.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    if (!n.isRead) {
                      void markNotificationReadApi(n.id);
                    }
                    setNotifOpen(false);
                    if (
                      n.actionUrl?.includes('/student/skillfolio') ||
                      n.actionUrl?.includes('/student/passport') ||
                      ['SKILL', 'PROJECT', 'CERTIFICATE', 'ACHIEVEMENT', 'BADGE', 'DISPUTE', 'RECOMMENDATION'].some(
                        (k) => n.type.toUpperCase().includes(k),
                      )
                    ) {
                      selectSection('passport');
                    } else if (
                      n.actionUrl?.includes('/student/events') ||
                      n.type.toUpperCase().includes('EVENT')
                    ) {
                      selectSection('events');
                    } else if (n.type.toUpperCase().includes('COMPETITION')) {
                      selectSection('competitions');
                    } else if (n.type.toUpperCase().includes('CLUB')) {
                      selectSection('communities');
                    } else if (n.type.toUpperCase().includes('MESSAGE')) {
                      selectSection('messages');
                    }
                  }}
                  style={{
                    padding: 12,
                    borderRadius: 14,
                    border: '1px solid rgba(255,255,255,0.1)',
                    background: n.isRead ? 'rgba(255,255,255,0.04)' : 'rgba(218, 123, 147, 0.16)',
                    textAlign: 'left',
                    cursor: 'pointer',
                    width: '100%',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#F4F8F8' }}>{n.title}</div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#C2D4D7', marginTop: 2 }}>{n.message}</div>
                </button>
              ))}
            </div>
          )}
        </Modal>
      )}

      {toast && <div className={`sa-toast ${toast.tone}`}>{toast.msg}</div>}
    </div>
  );
}
