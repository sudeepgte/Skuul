import { useCallback, useEffect, useState } from 'react';
import sidebarOrbsImg from '../assets/student/sidebar-orbs.jpg';
import { MenuIcon } from '../landing/icons';
import { LandingLogoMark } from '../landing/LandingIcons';
import { apiRequest } from '../school-admin/api';
import { StatusBadge } from '../school-admin/components/ui';
import { AchievementsView } from '../school-admin/modules/AchievementsView';
import { AnnouncementsView } from '../school-admin/modules/AnnouncementsView';
import { ClubsManagementView } from '../school-admin/modules/ClubsManagementView';
import { CompetitionManagementView } from '../school-admin/modules/CompetitionManagementView';
import { DashboardView } from '../school-admin/modules/DashboardView';
import { EventsManagementView } from '../school-admin/modules/EventsManagementView';
import { LearningActivitiesView } from '../school-admin/modules/LearningActivitiesView';
import { ParentConsentView } from '../school-admin/modules/ParentConsentView';
import { ReportsView } from '../school-admin/modules/ReportsView';
import { SchoolProfileView } from '../school-admin/modules/SchoolProfileView';
import { SettingsView } from '../school-admin/modules/SettingsView';
import { StudentManagementView } from '../school-admin/modules/StudentManagementView';
import { TeacherManagementView } from '../school-admin/modules/TeacherManagementView';
import '../school-admin/school-admin.css';
import '../school-admin/school-admin-theme.css';
import type { NotificationItem, SchoolAdminSection, SchoolSummary } from '../school-admin/types';
import { BellIcon, LogoutIcon } from '../student-portal/student-icons';

interface SchoolAdminDashboardProps {
  accessToken: string;
  adminEmail: string;
  school: SchoolSummary | null;
  onSignOut: () => void;
}

const NAV_ITEMS: { key: SchoolAdminSection; label: string; subtitle: string; code: string }[] = [
  { key: 'dashboard', label: 'Dashboard', subtitle: 'Real-time overview of your school operations', code: 'DB' },
  { key: 'profile', label: 'School Profile', subtitle: 'School identity, leadership, documents, and change requests', code: 'SP' },
  { key: 'teachers', label: 'Teacher Management', subtitle: 'Registrations, assignments, invitations, and bulk onboarding', code: 'TM' },
  { key: 'students', label: 'Student Management', subtitle: 'Registrations, academic grouping, invitations, and bulk import', code: 'SM' },
  { key: 'clubs', label: 'Clubs Management', subtitle: 'Clubs, coordinators, memberships, activities, and reports', code: 'CM' },
  { key: 'events', label: 'Events Management', subtitle: 'School & inter-school events, invitations, and participants', code: 'EM' },
  { key: 'competitions', label: 'Competition Management', subtitle: 'Discover competitions, manage teams, and view official results', code: 'CP' },
  { key: 'announcements', label: 'Announcements', subtitle: 'Targeted school-wide communications and delivery tracking', code: 'AN' },
  { key: 'learning', label: 'Learning Activities', subtitle: 'Read-only monitoring of teacher assignments and quizzes', code: 'LA' },
  { key: 'achievements', label: 'Achievements', subtitle: 'Student achievement evidence and verification workflows', code: 'AC' },
  { key: 'reports', label: 'Reports', subtitle: 'Live PostgreSQL reports with CSV, Excel, and PDF exports', code: 'RP' },
  { key: 'consents', label: 'Parent & Consent Management', subtitle: 'Privacy-protected consent tracking, reminders, and history', code: 'PC' },
  { key: 'settings', label: 'Settings', subtitle: 'School preferences, academic years, account, sessions, and audit logs', code: 'ST' },
];

export function SchoolAdminDashboard({
  accessToken,
  adminEmail,
  school,
  onSignOut,
}: SchoolAdminDashboardProps) {
  const isApproved = school?.status === 'APPROVED';
  const [section, setSection] = useState<SchoolAdminSection>('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const notify = useCallback((msg: string, tone: 'success' | 'error') => {
    setToast({ msg, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3500);
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!isApproved) return;
    try {
      const res = await apiRequest<{ items: NotificationItem[]; unreadCount: number }>(
        '/notifications?limit=25',
        accessToken,
      );
      setNotifications(res.items);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore transient error
    }
  }, [accessToken, isApproved]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  async function markNotificationRead(item: NotificationItem) {
    try {
      if (!item.isRead) {
        await apiRequest(`/notifications/${item.id}/read`, accessToken, { method: 'PATCH' });
        await loadNotifications();
      }
      const t = item.type.toUpperCase();
      if (t.includes('TEACHER')) setSection('teachers');
      else if (t.includes('STUDENT')) setSection('students');
      else if (t.includes('ACHIEVEMENT')) setSection('achievements');
      else if (t.includes('EVENT')) setSection('events');
      else if (t.includes('COMPETITION')) setSection('competitions');
      else if (t.includes('CLUB')) setSection('clubs');
      else if (t.includes('SCHOOL')) setSection('profile');
      setNotifOpen(false);
    } catch {
      // ignore
    }
  }

  if (!isApproved || !school) {
    return (
      <div className="sa-app-shell" style={{ gridTemplateColumns: '1fr', placeItems: 'center' }}>
        <div className="sa-panel" style={{ maxWidth: 580, width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <LandingLogoMark size={34} />
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.15rem' }}>Skiilskuul</div>
              <div style={{ fontSize: '0.68rem', color: '#DA7B93', fontWeight: 700, textTransform: 'uppercase' }}>
                School Admin Verification
              </div>
            </div>
          </div>
          <h1 style={{ margin: '0 0 6px', fontSize: '1.4rem' }}>Pending Super Admin Verification</h1>
          <p style={{ margin: '0 0 14px', fontSize: '0.86rem', color: 'var(--muted)' }}>
            Signed in as <code>{adminEmail}</code>
          </p>
          <div style={{ padding: 14, borderRadius: 14, background: 'rgba(46,21,27,0.65)', border: '1px solid rgba(218,123,147,0.35)', fontSize: '0.88rem', lineHeight: 1.5 }}>
            {school ? (
              <>
                Your school <strong>{school.name}</strong> (Code: <code>{school.code}</code>) currently has status{' '}
                <strong>{school.status}</strong>. Your School Admin Dashboard will open once Super Admin approves your registration.
              </>
            ) : (
              'No school is linked to this account yet. Please contact Super Admin.'
            )}
          </div>
          <button type="button" className="btn btn-secondary" style={{ width: '100%', marginTop: 14 }} onClick={onSignOut}>
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const activeMeta = NAV_ITEMS.find((i) => i.key === section) ?? NAV_ITEMS[0];
  const initials =
    school.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'SA';

  return (
    <div className="sa-app-shell">
      <div
        className={`sa-drawer-backdrop ${mobileOpen ? 'open' : ''}`}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      <aside className={`sa-sidebar ${mobileOpen ? 'open' : ''}`} aria-label="School Admin Navigation">
        <div className="sa-brand-row">
          <div className="sa-brand-left">
            <LandingLogoMark size={32} />
            <div>
              <div className="sa-brand-title">Skiilskuul</div>
              <div className="sa-brand-sub">School Admin</div>
            </div>
          </div>
          <button
            type="button"
            className="sa-bell-btn sa-mobile-close-btn"
            style={{ width: 28, height: 28 }}
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
          >
            ×
          </button>
        </div>

        <nav className="sa-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`sa-nav-btn ${section === item.key ? 'active' : ''}`}
              onClick={() => {
                setSection(item.key);
                setMobileOpen(false);
              }}
            >
              <span style={{ fontSize: '0.68rem', opacity: 0.78, width: 18, textAlign: 'center', fontWeight: 800 }}>
                {item.code}
              </span>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sa-sidebar-orbs" aria-hidden="true">
          <img src={sidebarOrbsImg} alt="" />
        </div>

        <div className="sa-sidebar-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
            <span className="sa-avatar-circle" aria-hidden="true">{initials}</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#FFFFFF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={school.name}>
                {school.name}
              </div>
              <div style={{ fontSize: '0.66rem', color: '#B4C8CB', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {school.code}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign Out"
            title="Sign Out"
            style={{ width: 30, height: 30, borderRadius: 9, border: 'none', background: 'transparent', color: '#E2ECEE', cursor: 'pointer', display: 'grid', placeItems: 'center', flexShrink: 0 }}
          >
            <LogoutIcon size={17} />
          </button>
        </div>
      </aside>

      <main className="sa-main">
        <header className="sa-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <button
              type="button"
              className="sa-bell-btn sa-mobile-menu-btn"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
            >
              <MenuIcon />
            </button>
            <div>
              <h1 className="sa-page-title">{section === 'dashboard' ? 'School Dashboard' : activeMeta.label}</h1>
              <p className="sa-page-sub">{activeMeta.subtitle}</p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <StatusBadge status={school.status} />
            <div className="sa-bell-wrap">
              <button
                type="button"
                className="sa-bell-btn"
                aria-label="Notifications"
                aria-expanded={notifOpen}
                onClick={() => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  if (next) void loadNotifications();
                }}
              >
                <BellIcon size={18} />
                {unreadCount > 0 && <span className="sa-bell-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
              </button>

              {notifOpen && (
                <div className="sa-notif-popover" role="dialog" aria-label="Notifications panel">
                  <div className="sa-notif-head">
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>Notifications</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                        {unreadCount} unread
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary sa-btn-sm"
                      onClick={() =>
                        void apiRequest('/notifications/read-all', accessToken, { method: 'PATCH' }).then(() =>
                          loadNotifications(),
                        )
                      }
                    >
                      Mark All Read
                    </button>
                  </div>

                  <div className="sa-notif-list">
                    {notifications.length === 0 ? (
                      <div style={{ padding: 20, textAlign: 'center', fontSize: '0.84rem', color: 'var(--muted)' }}>
                        You are all caught up.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          className={`sa-notif-item ${n.isRead ? '' : 'unread'}`}
                          onClick={() => void markNotificationRead(n)}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                            <strong style={{ fontSize: '0.82rem' }}>{n.title}</strong>
                            {!n.isRead && (
                              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#DA7B93', flexShrink: 0, marginTop: 4 }} />
                            )}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: '#BFD2D5', marginTop: 3, lineHeight: 1.35 }}>
                            {n.message}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: '#91ACB0', marginTop: 5 }}>
                            {n.type.replace(/_/g, ' ')} · {new Date(n.createdAt).toLocaleString()}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              className="sa-avatar-circle"
              style={{ cursor: 'pointer' }}
              title="School Profile"
              onClick={() => setSection('profile')}
            >
              {initials}
            </button>
          </div>
        </header>

        {section === 'dashboard' && (
          <DashboardView accessToken={accessToken} onNavigate={setSection} onNotify={notify} />
        )}
        {section === 'profile' && <SchoolProfileView accessToken={accessToken} onNotify={notify} />}
        {section === 'teachers' && (
          <TeacherManagementView accessToken={accessToken} schoolCode={school.code} onNotify={notify} />
        )}
        {section === 'students' && (
          <StudentManagementView accessToken={accessToken} schoolCode={school.code} onNotify={notify} />
        )}
        {section === 'clubs' && <ClubsManagementView accessToken={accessToken} onNotify={notify} />}
        {section === 'events' && <EventsManagementView accessToken={accessToken} onNotify={notify} />}
        {section === 'competitions' && (
          <CompetitionManagementView accessToken={accessToken} onNotify={notify} />
        )}
        {section === 'announcements' && (
          <AnnouncementsView accessToken={accessToken} onNotify={notify} />
        )}
        {section === 'learning' && (
          <LearningActivitiesView accessToken={accessToken} onNotify={notify} />
        )}
        {section === 'achievements' && (
          <AchievementsView accessToken={accessToken} onNotify={notify} />
        )}
        {section === 'reports' && <ReportsView accessToken={accessToken} onNotify={notify} />}
        {section === 'consents' && <ParentConsentView accessToken={accessToken} onNotify={notify} />}
        {section === 'settings' && (
          <SettingsView accessToken={accessToken} onNotify={notify} onSignOut={onSignOut} />
        )}
      </main>

      {toast && <div className={`sa-toast ${toast.tone}`}>{toast.msg}</div>}
    </div>
  );
}
