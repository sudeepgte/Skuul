import { useCallback, useEffect, useState } from 'react';
import sidebarOrbs from '../assets/student/sidebar-orbs.jpg';
import { apiRequest } from '../school-admin/api';
import '../school-admin/school-admin.css';
import type { NotificationItem, SchoolSummary } from '../school-admin/types';
import { AchievementVerificationView } from '../teacher-portal/modules/AchievementVerificationView';
import { AnnouncementsView } from '../teacher-portal/modules/AnnouncementsView';
import { AssignmentsView } from '../teacher-portal/modules/AssignmentsView';
import { ClubManagementView } from '../teacher-portal/modules/ClubManagementView';
import { CompetitionSupportView } from '../teacher-portal/modules/CompetitionSupportView';
import { DashboardView } from '../teacher-portal/modules/DashboardView';
import { LearningContentView } from '../teacher-portal/modules/LearningContentView';
import { MyClassesView } from '../teacher-portal/modules/MyClassesView';
import { QuizManagerView } from '../teacher-portal/modules/QuizManagerView';
import { ReportsView } from '../teacher-portal/modules/ReportsView';
import { SettingsView } from '../teacher-portal/modules/SettingsView';
import { StudentProfilesView } from '../teacher-portal/modules/StudentProfilesView';
import { StudentProgressView } from '../teacher-portal/modules/StudentProgressView';
import { TeacherInboxView } from '../teacher-portal/modules/TeacherInboxView';
import { TeacherMessagesView } from '../teacher-portal/modules/TeacherMessagesView';
import '../teacher-portal/modules/teacher-inbox.css';
import { BellIcon, BrandCapIcon, SignOutIcon, TeacherNavIcon } from '../teacher-portal/teacher-icons';
import '../teacher-portal/teacher-theme.css';
import type { TeacherSection } from '../teacher-portal/types';

interface TeacherDashboardProps {
  accessToken: string;
  teacherEmail: string;
  school: SchoolSummary | null;
  onSignOut: () => void;
}

const TEACHER_NAV: { key: TeacherSection; label: string; subtitle: string }[] = [
  { key: 'dashboard', label: 'Dashboard', subtitle: 'Overview of your assigned classes, submissions, and activities' },
  { key: 'classes', label: 'My Classes', subtitle: 'Classes, sections, subjects, and students assigned by School Admin' },
  { key: 'students', label: 'Student Profiles', subtitle: 'Permitted profiles, interests, projects, and guidance notes' },
  { key: 'announcements', label: 'Announcements', subtitle: 'Classroom announcements delivered to assigned students' },
  { key: 'messages', label: 'Messages', subtitle: 'Direct and group conversations with students and colleagues' },
  { key: 'inbox', label: 'Inbox', subtitle: 'Official emails, registration updates, and school notices' },
  { key: 'content', label: 'Learning Content', subtitle: 'Upload and share notes, slides, videos, and study guides' },
  { key: 'assignments', label: 'Assignments', subtitle: 'Create assignments, review submissions, and release marks' },
  { key: 'quizzes', label: 'Quiz Manager', subtitle: 'Build quizzes, monitor attempts, and release results' },
  { key: 'clubs', label: 'Club Management', subtitle: 'Manage assigned clubs, schedule activities, and track attendance' },
  { key: 'competitions', label: 'Competition Support', subtitle: 'Discover competitions and recommend eligible students' },
  { key: 'progress', label: 'Student Progress', subtitle: 'Live learning progress computed from real assessments' },
  { key: 'achievements', label: 'Achievement Verification', subtitle: 'Review and verify eligible student achievements' },
  { key: 'reports', label: 'Reports', subtitle: 'Server-aggregated teacher reports with CSV, XLSX, and PDF exports' },
  { key: 'settings', label: 'Settings', subtitle: 'Profile, notifications, privacy, password, and active sessions' },
];

export function TeacherDashboard({
  accessToken,
  teacherEmail,
  school,
  onSignOut,
}: TeacherDashboardProps) {
  const [section, setSection] = useState<TeacherSection>('dashboard');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [messagesUnread, setMessagesUnread] = useState(0);
  const [inboxUnread, setInboxUnread] = useState(0);

  const notify = useCallback((msg: string, tone: 'success' | 'error') => {
    setToast({ msg, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3500);
  }, []);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: NotificationItem[]; unreadCount: number }>(
        '/notifications?limit=20',
        accessToken,
      );
      setNotifications(res.items);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore transient error
    }
  }, [accessToken]);

  const loadMessagesUnread = useCallback(async () => {
    try {
      const res = await apiRequest<{ totalUnread: number }>(
        '/teacher-portal/messages/conversations',
        accessToken,
      );
      setMessagesUnread(res.totalUnread);
    } catch {
      // ignore transient error
    }
  }, [accessToken]);

  const loadInboxUnread = useCallback(async () => {
    try {
      const res = await apiRequest<{ counts: { unread: number } }>(
        '/teacher-portal/inbox?limit=1',
        accessToken,
      );
      setInboxUnread(res.counts.unread);
    } catch {
      // ignore transient error
    }
  }, [accessToken]);

  useEffect(() => {
    void loadNotifications();
    void loadMessagesUnread();
    void loadInboxUnread();
  }, [loadNotifications, loadMessagesUnread, loadInboxUnread]);

  const activeMeta = TEACHER_NAV.find((i) => i.key === section) ?? TEACHER_NAV[0];
  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const teacherInitials = teacherEmail.slice(0, 2).toUpperCase();

  function navigateTo(next: TeacherSection) {
    setSection(next);
    setDrawerOpen(false);
  }

  return (
    <div className="tp-app">
      {drawerOpen && (
        <div
          className="tp-mobile-backdrop"
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <aside
        className={`tp-sidebar ${drawerOpen ? 'open' : ''}`}
        aria-label="Teacher Dashboard Navigation"
      >
        <div className="tp-brand">
          <div className="tp-brand-left">
            <div className="tp-brand-mark">
              <BrandCapIcon />
            </div>
            <div>
              <div className="tp-brand-title">Skiilskuul</div>
              <div className="tp-brand-sub">Teacher Portal</div>
            </div>
          </div>
        </div>

        <nav className="tp-nav">
          {TEACHER_NAV.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`tp-nav-btn ${section === item.key ? 'active' : ''}`}
              onClick={() => navigateTo(item.key)}
            >
              <TeacherNavIcon section={item.key} />
              <span>{item.label}</span>
              {item.key === 'messages' && messagesUnread > 0 && (
                <span className="tp-nav-badge">{messagesUnread}</span>
              )}
              {item.key === 'inbox' && inboxUnread > 0 && (
                <span className="tp-nav-badge">{inboxUnread}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="tp-sidebar-orbs" aria-hidden="true">
          <img src={sidebarOrbs} alt="" />
        </div>

        <div className="tp-profile-footer">
          <div className="tp-profile-left">
            <div className="tp-avatar">{teacherInitials}</div>
            <div style={{ minWidth: 0 }}>
              <div className="tp-profile-name">{school?.name ?? 'Teacher Workspace'}</div>
              <div className="tp-profile-meta">{teacherEmail}</div>
            </div>
          </div>
          <button
            type="button"
            className="tp-signout-btn"
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign Out"
          >
            <SignOutIcon />
          </button>
        </div>
      </aside>

      <main className="tp-main">
        <header className="tp-header">
          <div className="tp-header-left">
            <button
              type="button"
              className="tp-hamburger"
              aria-label="Open navigation menu"
              onClick={() => setDrawerOpen((prev) => !prev)}
            >
              ☰
            </button>
            <div>
              <h1>{activeMeta.label}</h1>
              <p>{activeMeta.subtitle}</p>
            </div>
          </div>

          <div className="tp-header-right">
            <span className="tp-date-pill">{todayLabel}</span>

            <div className="tn-wrap">
              <button
                type="button"
                className="tn-bell-btn"
                aria-expanded={notifOpen}
                aria-label="Toggle notifications"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  void loadNotifications();
                }}
              >
                <BellIcon />
                <span>Notifications</span>
                {unreadCount > 0 && <span className="tn-badge">{unreadCount}</span>}
              </button>

              {notifOpen && (
                <div className="tn-dropdown" role="menu" aria-label="Notifications dropdown">
                  <div className="tn-drop-head">
                    <strong style={{ fontSize: '0.88rem', color: '#fff' }}>
                      Notifications {unreadCount > 0 ? `(${unreadCount} unread)` : ''}
                    </strong>
                    <button
                      type="button"
                      className="ti-action-btn"
                      onClick={() =>
                        void apiRequest('/notifications/read-all', accessToken, {
                          method: 'PATCH',
                        }).then(() => loadNotifications())
                      }
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="tn-drop-list">
                    {notifications.length === 0 ? (
                      <div className="ti-empty" style={{ padding: '24px 16px' }}>
                        No notifications yet.
                      </div>
                    ) : (
                      notifications.slice(0, 12).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          className={`tn-drop-item ${n.isRead ? '' : 'unread'}`}
                          onClick={() => {
                            if (!n.isRead) {
                              void apiRequest(`/notifications/${n.id}/read`, accessToken, {
                                method: 'PATCH',
                              }).then(() => loadNotifications());
                            }
                            setNotifOpen(false);
                            if (n.type === 'NEW_MESSAGE') setSection('messages');
                            else if (n.type.includes('CLASS')) setSection('classes');
                            else setSection('inbox');
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                            <span style={{ fontWeight: 700, fontSize: '0.82rem' }}>{n.title}</span>
                            {!n.isRead && <span className="ti-unread-dot" style={{ marginTop: 4 }} />}
                          </div>
                          <span style={{ fontSize: '0.76rem', color: '#b4cace' }}>{n.message}</span>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="tn-drop-foot">
                    <button
                      type="button"
                      className="ti-action-btn primary"
                      style={{ width: '100%' }}
                      onClick={() => {
                        setNotifOpen(false);
                        setSection('inbox');
                      }}
                    >
                      View all in Inbox
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="tp-avatar" title={teacherEmail}>
              {teacherInitials}
            </div>
          </div>
        </header>

        {toast && (
          <div
            className={`alert ${toast.tone === 'success' ? 'alert-success' : 'alert-error'}`}
            role="status"
          >
            {toast.msg}
          </div>
        )}

        {section === 'dashboard' && (
          <DashboardView accessToken={accessToken} onNavigate={navigateTo} onNotify={notify} />
        )}
        {section === 'classes' && (
          <MyClassesView accessToken={accessToken} onNavigate={navigateTo} onNotify={notify} />
        )}
        {section === 'students' && (
          <StudentProfilesView accessToken={accessToken} onNotify={notify} />
        )}
        {section === 'announcements' && (
          <AnnouncementsView accessToken={accessToken} onNotify={notify} />
        )}
        {section === 'messages' && (
          <TeacherMessagesView
            accessToken={accessToken}
            onNotify={notify}
            onUnreadChange={setMessagesUnread}
          />
        )}
        {section === 'inbox' && (
          <TeacherInboxView
            accessToken={accessToken}
            onNavigate={navigateTo}
            onNotify={notify}
            onUnreadChange={setInboxUnread}
          />
        )}
        {section === 'content' && (
          <LearningContentView accessToken={accessToken} onNotify={notify} />
        )}
        {section === 'assignments' && (
          <AssignmentsView accessToken={accessToken} onNotify={notify} />
        )}
        {section === 'quizzes' && (
          <QuizManagerView accessToken={accessToken} onNotify={notify} />
        )}
        {section === 'clubs' && (
          <ClubManagementView accessToken={accessToken} onNotify={notify} />
        )}
        {section === 'competitions' && (
          <CompetitionSupportView accessToken={accessToken} onNotify={notify} />
        )}
        {section === 'progress' && (
          <StudentProgressView accessToken={accessToken} onNotify={notify} />
        )}
        {section === 'achievements' && (
          <AchievementVerificationView accessToken={accessToken} onNotify={notify} />
        )}
        {section === 'reports' && (
          <ReportsView accessToken={accessToken} onNotify={notify} />
        )}
        {section === 'settings' && (
          <SettingsView accessToken={accessToken} onNotify={notify} onSignOut={onSignOut} />
        )}
      </main>
    </div>
  );
}
