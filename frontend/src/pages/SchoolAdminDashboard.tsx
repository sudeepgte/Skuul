import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../school-admin/api';
import { Modal, StatusBadge } from '../school-admin/components/ui';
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
import type { NotificationItem, SchoolAdminSection, SchoolSummary } from '../school-admin/types';

interface SchoolAdminDashboardProps {
  accessToken: string;
  adminEmail: string;
  school: SchoolSummary | null;
  onSignOut: () => void;
}

// Exact 13 School Admin sidebar modules (intentionally NO separate Classes Management module).
const NAV_ITEMS: { key: SchoolAdminSection; label: string; subtitle: string }[] = [
  { key: 'dashboard', label: 'Dashboard', subtitle: 'Real-time overview of your school operations' },
  { key: 'profile', label: 'School Profile', subtitle: 'School identity, leadership, documents, and change requests' },
  { key: 'teachers', label: 'Teacher Management', subtitle: 'Registrations, assignments, invitations, and bulk onboarding' },
  { key: 'students', label: 'Student Management', subtitle: 'Registrations, academic grouping, invitations, and bulk import' },
  { key: 'clubs', label: 'Clubs Management', subtitle: 'Clubs, coordinators, memberships, activities, and reports' },
  { key: 'events', label: 'Events Management', subtitle: 'School & inter-school events, invitations, and participants' },
  { key: 'competitions', label: 'Competition Management', subtitle: 'Discover competitions, manage teams, and view official results' },
  { key: 'announcements', label: 'Announcements', subtitle: 'Targeted school-wide communications and delivery tracking' },
  { key: 'learning', label: 'Learning Activities', subtitle: 'Read-only monitoring of teacher assignments and quizzes' },
  { key: 'achievements', label: 'Achievements', subtitle: 'Student achievement evidence and verification workflows' },
  { key: 'reports', label: 'Reports', subtitle: 'Live PostgreSQL reports with CSV, Excel, and PDF exports' },
  { key: 'consents', label: 'Parent & Consent Management', subtitle: 'Privacy-protected consent tracking, reminders, and history' },
  { key: 'settings', label: 'Settings', subtitle: 'School preferences, academic years, account, sessions, and audit logs' },
];

export function SchoolAdminDashboard({
  accessToken,
  adminEmail,
  school,
  onSignOut,
}: SchoolAdminDashboardProps) {
  const isApproved = school?.status === 'APPROVED';
  const [section, setSection] = useState<SchoolAdminSection>('dashboard');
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
        '/notifications?limit=20',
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

  if (!isApproved || !school) {
    return (
      <div className="auth-wrapper">
        <div className="auth-card" style={{ maxWidth: 640, width: '100%' }}>
          <h1>Pending Super Admin Verification</h1>
          <p className="subtitle">
            Signed in as <span className="mono">{adminEmail}</span>
          </p>
          <div className="alert alert-error" role="status">
            {school ? (
              <>
                Your school <strong>{school.name}</strong> (Code:{' '}
                <span className="mono">{school.code}</span>) currently has status{' '}
                <strong className="mono">{school.status}</strong>. Your School Admin Dashboard will
                open once the Super Admin approves your school.
              </>
            ) : (
              'No school is linked to this account yet. Please contact Super Admin.'
            )}
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: '100%', marginTop: 12 }}
            onClick={onSignOut}
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const activeMeta = NAV_ITEMS.find((i) => i.key === section) ?? NAV_ITEMS[0];

  return (
    <div className="sa-shell">
      <aside className="sa-sidebar" aria-label="School Admin Navigation">
        <div className="sa-school-head">
          <div className="sa-school-name">{school.name}</div>
          <div className="sa-school-meta mono">
            {school.code} · {adminEmail}
          </div>
          <div style={{ marginTop: 6 }}>
            <StatusBadge status={school.status} />
          </div>
        </div>

        <nav className="sa-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`sa-nav-btn ${section === item.key ? 'active' : ''}`}
              onClick={() => setSection(item.key)}
            >
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <button
          type="button"
          className="btn btn-secondary sa-btn-sm"
          style={{ width: '100%', marginTop: 6 }}
          onClick={onSignOut}
        >
          Sign Out
        </button>
      </aside>

      <section className="sa-main">
        <header className="sa-topbar">
          <div>
            <h1 className="sa-page-title">{activeMeta.label}</h1>
            <p className="sa-page-sub">{activeMeta.subtitle}</p>
          </div>
          <div className="sa-actions">
            <button
              type="button"
              className="btn btn-secondary sa-btn-sm"
              onClick={() => {
                setNotifOpen(true);
                void loadNotifications();
              }}
            >
              Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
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
        {section === 'settings' && <SettingsView accessToken={accessToken} onNotify={notify} />}
      </section>

      {notifOpen && (
        <Modal title="Notifications" onClose={() => setNotifOpen(false)}>
          <div style={{ marginBottom: 10 }}>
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
          {notifications.length === 0 ? (
            <p style={{ color: 'var(--muted)', fontSize: '0.88rem' }}>No notifications yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {notifications.map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: 10,
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                    background: n.isRead ? 'var(--bg)' : 'var(--primary-soft)',
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{n.title}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{n.message}</div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}

      {toast && <div className={`sa-toast ${toast.tone}`}>{toast.msg}</div>}
    </div>
  );
}
