import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../school-admin/api';
import { Modal, StatusBadge } from '../school-admin/components/ui';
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
import type { TeacherSection } from '../teacher-portal/types';

interface TeacherDashboardProps {
  accessToken: string;
  teacherEmail: string;
  school: SchoolSummary | null;
  onSignOut: () => void;
}

// Exact 13 Teacher Dashboard sidebar modules.
const TEACHER_NAV: { key: TeacherSection; label: string; subtitle: string }[] = [
  { key: 'dashboard', label: 'Dashboard', subtitle: 'Overview of your assigned classes, submissions, and activities' },
  { key: 'classes', label: 'My Classes', subtitle: 'Classes, sections, subjects, and students assigned by School Admin' },
  { key: 'students', label: 'Student Profiles', subtitle: 'Permitted profiles, interests, projects, and guidance notes' },
  { key: 'announcements', label: 'Announcements', subtitle: 'Classroom announcements delivered to assigned students' },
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

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const activeMeta = TEACHER_NAV.find((i) => i.key === section) ?? TEACHER_NAV[0];

  return (
    <div className="sa-shell">
      <aside className="sa-sidebar" aria-label="Teacher Dashboard Navigation">
        <div className="sa-school-head">
          <div className="sa-school-name">{school?.name ?? 'Teacher Workspace'}</div>
          <div className="sa-school-meta mono">
            {school?.code ? `${school.code} · ` : ''}
            {teacherEmail}
          </div>
          <div style={{ marginTop: 6 }}>
            <StatusBadge status={school?.status ?? 'APPROVED'} />
          </div>
        </div>

        <nav className="sa-nav">
          {TEACHER_NAV.map((item) => (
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

      <main className="sa-main">
        <header className="sa-topbar">
          <div>
            <h1>{activeMeta.label}</h1>
            <p>{activeMeta.subtitle}</p>
          </div>
          <div className="sa-topbar-actions">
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

        {toast && (
          <div
            className={`alert ${toast.tone === 'success' ? 'alert-success' : 'alert-error'}`}
            role="status"
            style={{ marginBottom: 14 }}
          >
            {toast.msg}
          </div>
        )}

        {section === 'dashboard' && (
          <DashboardView accessToken={accessToken} onNavigate={setSection} onNotify={notify} />
        )}
        {section === 'classes' && (
          <MyClassesView accessToken={accessToken} onNavigate={setSection} onNotify={notify} />
        )}
        {section === 'students' && (
          <StudentProfilesView accessToken={accessToken} onNotify={notify} />
        )}
        {section === 'announcements' && (
          <AnnouncementsView accessToken={accessToken} onNotify={notify} />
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
          <SettingsView accessToken={accessToken} onNotify={notify} />
        )}
      </main>

      {notifOpen && (
        <Modal title="Notifications" onClose={() => setNotifOpen(false)}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
            <button
              type="button"
              className="btn btn-secondary sa-btn-sm"
              onClick={() =>
                void apiRequest('/notifications/read-all', accessToken, { method: 'PATCH' }).then(() =>
                  loadNotifications(),
                )
              }
            >
              Mark all read
            </button>
          </div>
          {notifications.length === 0 ? (
            <div style={{ fontSize: '0.86rem', color: 'var(--muted)' }}>No notifications yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {notifications.map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    border: '1px solid rgba(255,255,255,0.1)',
                    opacity: n.isRead ? 0.72 : 1,
                  }}
                >
                  <div style={{ fontWeight: 600 }}>{n.title}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{n.message}</div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
