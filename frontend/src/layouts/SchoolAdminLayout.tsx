import {
  Component,
  type ErrorInfo,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useState,
} from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import sidebarOrbsImg from '../assets/student/sidebar-orbs.jpg';
import { MenuIcon } from '../landing/icons';
import { LandingLogoMark } from '../landing/LandingIcons';
import { apiRequest } from '../school-admin/api';
import { StatusBadge } from '../school-admin/components/ui';
import {
  findNavItemByPath,
  SCHOOL_ADMIN_NAV_ITEMS,
  SECTION_TO_PATH,
} from '../school-admin/navigation';
import '../school-admin/school-admin.css';
import '../school-admin/school-admin-theme.css';
import type { NotificationItem, SchoolAdminSection, SchoolSummary } from '../school-admin/types';
import { BellIcon, LogoutIcon } from '../student-portal/student-icons';

export interface SchoolAdminLayoutProps {
  accessToken: string;
  adminEmail: string;
  school: SchoolSummary | null;
  onSignOut: () => void;
}

export interface SchoolAdminOutletContext {
  accessToken: string;
  adminEmail: string;
  school: SchoolSummary;
  notify: (msg: string, tone: 'success' | 'error') => void;
  navigateToSection: (section: SchoolAdminSection) => void;
  onSignOut: () => void;
}

export function useSchoolAdminContext(): SchoolAdminOutletContext {
  return useOutletContext<SchoolAdminOutletContext>();
}

function ModuleLoadingFallback({ label }: { label: string }) {
  return (
    <div className="sa-panel" role="status" aria-live="polite" style={{ padding: 28 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span
          aria-hidden="true"
          style={{
            width: 18,
            height: 18,
            borderRadius: '50%',
            border: '2px solid rgba(218, 123, 147, 0.25)',
            borderTopColor: '#DA7B93',
            animation: 'sa-spin 0.8s linear infinite',
            flexShrink: 0,
          }}
        />
        <span style={{ color: 'var(--muted)', fontSize: '0.9rem', fontWeight: 600 }}>
          Loading {label}...
        </span>
      </div>
    </div>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class SchoolAdminErrorBoundary extends Component<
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
    console.error('[SchoolAdminErrorBoundary]', error, info);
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
          <p style={{ margin: '0 0 16px', color: 'var(--muted)', fontSize: '0.88rem' }}>
            {this.state.message}
          </p>
          <button
            type="button"
            className="btn btn-secondary sa-btn-sm"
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

export function SchoolAdminLayout({
  accessToken,
  adminEmail,
  school,
  onSignOut,
}: SchoolAdminLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const isApproved = school?.status === 'APPROVED';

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

  const navigateToSection = useCallback(
    (section: SchoolAdminSection) => {
      navigate(SECTION_TO_PATH[section]);
      setMobileOpen(false);
    },
    [navigate],
  );

  const loadNotifications = useCallback(async () => {
    if (!isApproved) return;
    try {
      const res = await apiRequest<{ items: NotificationItem[]; unreadCount: number }>(
        '/notifications?limit=25',
        accessToken,
      );
      const clearedKey = `sa_notif_cleared_at_${school?.id ?? adminEmail}`;
      const clearedAt = Number(localStorage.getItem(clearedKey) || 0);
      const visible = clearedAt
        ? res.items.filter((n) => new Date(n.createdAt).getTime() > clearedAt)
        : res.items;
      setNotifications(visible);
      setUnreadCount(visible.filter((n) => !n.isRead).length);
    } catch {
      // ignore transient error
    }
  }, [accessToken, isApproved, school?.id, adminEmail]);

  async function clearAllNotifications() {
    try {
      await apiRequest('/notifications/read-all', accessToken, { method: 'PATCH' });
    } catch {
      // ignore
    }
    const clearedKey = `sa_notif_cleared_at_${school?.id ?? adminEmail}`;
    localStorage.setItem(clearedKey, String(Date.now()));
    setNotifications([]);
    setUnreadCount(0);
    notify('All notifications cleared', 'success');
  }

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
      if (t.includes('TEACHER')) navigateToSection('teachers');
      else if (t.includes('STUDENT')) navigateToSection('students');
      else if (t.includes('ACHIEVEMENT')) navigateToSection('achievements');
      else if (t.includes('EVENT')) navigateToSection('events');
      else if (t.includes('COMPETITION')) navigateToSection('competitions');
      else if (t.includes('CLUB')) navigateToSection('clubs');
      else if (t.includes('SCHOOL')) navigateToSection('profile');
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
          <div
            style={{
              padding: 14,
              borderRadius: 14,
              background: 'rgba(46,21,27,0.65)',
              border: '1px solid rgba(218,123,147,0.35)',
              fontSize: '0.88rem',
              lineHeight: 1.5,
            }}
          >
            {school ? (
              <>
                Your school <strong>{school.name}</strong> (Code: <code>{school.code}</code>) currently has status{' '}
                <strong>{school.status}</strong>. Your School Admin Dashboard will open once Super Admin approves your registration.
              </>
            ) : (
              'No school is linked to this account yet. Please contact Super Admin.'
            )}
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: '100%', marginTop: 14 }}
            onClick={onSignOut}
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const activeMeta = findNavItemByPath(location.pathname);
  const initials =
    school.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'SA';

  const outletContext: SchoolAdminOutletContext = {
    accessToken,
    adminEmail,
    school,
    notify,
    navigateToSection,
    onSignOut,
  };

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

        <nav className="sa-nav" aria-label="School Admin modules">
          {SCHOOL_ADMIN_NAV_ITEMS.map((item) => (
            <NavLink
              key={item.key}
              to={item.fullPath}
              className={({ isActive }) => `sa-nav-btn${isActive ? ' active' : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              <span style={{ fontSize: '0.68rem', opacity: 0.78, width: 18, textAlign: 'center', fontWeight: 800 }}>
                {item.code}
              </span>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sa-sidebar-orbs" aria-hidden="true">
          <img src={sidebarOrbsImg} alt="" />
        </div>

        <div className="sa-sidebar-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
            <span className="sa-avatar-circle" aria-hidden="true">
              {initials}
            </span>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: '#FFFFFF',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
                title={school.name}
              >
                {school.name}
              </div>
              <div
                style={{
                  fontSize: '0.66rem',
                  color: '#B4C8CB',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {school.code}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign Out"
            title="Sign Out"
            style={{
              width: 30,
              height: 30,
              borderRadius: 9,
              border: 'none',
              background: 'transparent',
              color: '#E2ECEE',
              cursor: 'pointer',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
            }}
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
              <h1 className="sa-page-title">{activeMeta.pageTitle}</h1>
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
                {unreadCount > 0 && (
                  <span className="sa-bell-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
                )}
              </button>

              {notifOpen && (
                <div className="sa-notif-popover" role="dialog" aria-label="Notifications panel">
                  <div className="sa-notif-head">
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>Notifications</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>{unreadCount} unread</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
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
                      <button
                        type="button"
                        className="btn btn-secondary sa-btn-sm"
                        disabled={notifications.length === 0}
                        onClick={() => void clearAllNotifications()}
                      >
                        Clear All
                      </button>
                    </div>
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
                              <span
                                style={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: '50%',
                                  background: '#DA7B93',
                                  flexShrink: 0,
                                  marginTop: 4,
                                }}
                              />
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
              onClick={() => navigateToSection('profile')}
            >
              {initials}
            </button>
          </div>
        </header>

        <SchoolAdminErrorBoundary resetKey={location.pathname}>
          <Suspense fallback={<ModuleLoadingFallback label={activeMeta.label} />}>
            <Outlet context={outletContext} />
          </Suspense>
        </SchoolAdminErrorBoundary>
      </main>

      {toast && <div className={`sa-toast ${toast.tone}`}>{toast.msg}</div>}
    </div>
  );
}
