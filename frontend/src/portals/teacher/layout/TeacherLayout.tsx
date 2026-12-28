import {
  Component,
  type ErrorInfo,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { apiRequest } from '../../../school-admin/api';
import '../../../school-admin/school-admin.css';
import type { NotificationItem, SchoolSummary } from '../../../school-admin/types';
import '../../../teacher-portal/modules/teacher-inbox.css';
import '../../../teacher-portal/teacher-theme.css';
import type { TeacherSection } from '../../../teacher-portal/types';
import { findTeacherNavItem, TEACHER_SECTION_TO_PATH } from '../navigation';
import { TeacherHeader } from './TeacherHeader';
import { TeacherSidebar } from './TeacherSidebar';

export interface TeacherLayoutProps {
  accessToken: string;
  teacherEmail: string;
  school: SchoolSummary | null;
  onSignOut: () => void;
}

export interface TeacherOutletContext {
  accessToken: string;
  teacherEmail: string;
  school: SchoolSummary | null;
  notify: (msg: string, tone: 'success' | 'error') => void;
  navigateToSection: (section: TeacherSection) => void;
  setMessagesUnread: (count: number) => void;
  setInboxUnread: (count: number) => void;
  onSignOut: () => void;
}

export function useTeacherContext(): TeacherOutletContext {
  return useOutletContext<TeacherOutletContext>();
}

function TeacherLoadingFallback({ label }: { label: string }) {
  return (
    <div className="sa-panel" role="status" aria-live="polite" style={{ padding: 28 }}>
      <span style={{ color: '#b4cace', fontSize: '0.9rem', fontWeight: 600 }}>
        Loading {label}...
      </span>
    </div>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class TeacherErrorBoundary extends Component<
  { resetKey: string; children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred while loading this module.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[TeacherErrorBoundary]', error, info);
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="sa-panel" role="alert" style={{ padding: 28 }}>
          <h2 style={{ margin: '0 0 8px', fontSize: '1.15rem' }}>Unable to load this module</h2>
          <p style={{ margin: '0 0 16px', color: '#b4cace', fontSize: '0.88rem' }}>
            {this.state.message}
          </p>
          <button
            type="button"
            className="ti-action-btn primary"
            onClick={() => this.setState({ hasError: false, message: '' })}
          >
            Try Again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function TeacherLayout({
  accessToken,
  teacherEmail,
  school,
  onSignOut,
}: TeacherLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();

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

  const navigateToSection = useCallback(
    (section: TeacherSection) => {
      navigate(TEACHER_SECTION_TO_PATH[section]);
      setDrawerOpen(false);
    },
    [navigate],
  );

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

  const activeMeta = findTeacherNavItem(location.pathname);
  const todayLabel = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    [],
  );

  const outletContext: TeacherOutletContext = {
    accessToken,
    teacherEmail,
    school,
    notify,
    navigateToSection,
    setMessagesUnread,
    setInboxUnread,
    onSignOut,
  };

  return (
    <div className="tp-app">
      {drawerOpen && (
        <div
          className="tp-mobile-backdrop"
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <TeacherSidebar
        teacherEmail={teacherEmail}
        school={school}
        drawerOpen={drawerOpen}
        messagesUnread={messagesUnread}
        inboxUnread={inboxUnread}
        onCloseDrawer={() => setDrawerOpen(false)}
        onSignOut={onSignOut}
      />

      <main className="tp-main">
        <TeacherHeader
          activeMeta={activeMeta}
          todayLabel={todayLabel}
          teacherEmail={teacherEmail}
          accessToken={accessToken}
          notifOpen={notifOpen}
          notifications={notifications}
          unreadCount={unreadCount}
          onToggleDrawer={() => setDrawerOpen((prev) => !prev)}
          onToggleNotif={() => setNotifOpen((prev) => !prev)}
          onLoadNotifications={loadNotifications}
          onNavigateSection={navigateToSection}
        />

        {toast && (
          <div
            className={`alert ${toast.tone === 'success' ? 'alert-success' : 'alert-error'}`}
            role="status"
          >
            {toast.msg}
          </div>
        )}

        <TeacherErrorBoundary resetKey={location.pathname}>
          <Suspense fallback={<TeacherLoadingFallback label={activeMeta.label} />}>
            <Outlet context={outletContext} />
          </Suspense>
        </TeacherErrorBoundary>
      </main>
    </div>
  );
}
