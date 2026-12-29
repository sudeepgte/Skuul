import { useCallback, useEffect, useState } from 'react';
import { useRealtimeNotifications } from '../hooks/useRealtimeNotifications';
import { MenuIcon, SearchIcon } from '../landing/icons';
import { LandingLogoMark } from '../landing/LandingIcons';
import { apiRequest } from '../school-admin/api';
import { LogoutIcon } from '../student-portal/student-icons';
import { Pill, SaModal } from '../super-admin/components/SuperAdminUi';
import {
  AnalyticsReportsView,
  PaymentsView,
  PlatformSettingsView,
  RolesPermissionsView,
  SubscriptionsView,
} from '../super-admin/modules/BusinessViews';
import { DashboardOverviewView } from '../super-admin/modules/DashboardOverviewView';
import {
  ClubsCommunitiesView,
  CompetitionsMgmtView,
  ContentMgmtView,
  EventsMgmtView,
  SocialFeedModView,
} from '../super-admin/modules/EcosystemViews';
import { LearningHubMgmtView } from '../super-admin/modules/LearningHubMgmtView';
import {
  LeaderboardsMgmtView,
  NotificationsMgmtView,
  SpecialExperiencesMgmtView,
  TalentPassportMgmtView,
} from '../super-admin/modules/GrowthViews';
import {
  ReportsModerationView,
  SafetySecurityView,
  SupportMgmtView,
} from '../super-admin/modules/OpsViews';
import {
  ParentsDirectoryView,
  SchoolAdminsView,
  StudentsDirectoryView,
  TeachersDirectoryView,
  UsersDirectoryView,
} from '../super-admin/modules/PeopleViews';
import { SchoolsDirectoryView } from '../super-admin/modules/SchoolsDirectoryView';
import '../super-admin/super-admin.css';
import {
  ALL_NAV_ITEMS,
  SUPER_ADMIN_NAV_GROUPS,
  type SuperAdminMe,
  type SuperAdminSection,
} from '../super-admin/types';

interface SuperAdminDashboardProps {
  accessToken: string;
  adminEmail: string;
  onSignOut: () => void;
}

interface GlobalSearchResult {
  schools: { id: string; name: string; code: string; status: string }[];
  users: { id: string; email: string; fullName: string | null; role: string; status: string }[];
  competitions: { id: string; name: string; status: string }[];
  events: { id: string; name: string; status: string }[];
  tickets: { id: string; ticketNumber: string; subject: string; status: string }[];
  transactions: { id: string; transactionRef: string; status: string }[];
}

function sectionFromPath(pathname: string): SuperAdminSection {
  if (pathname === '/super-admin/school-management') return 'schools';
  const match = pathname.match(/^\/super-admin\/([a-z0-9-]+)$/);
  if (match) {
    const candidate = match[1] as SuperAdminSection;
    if (SUPER_ADMIN_NAV_GROUPS.some((g) => g.items.some((item) => item.key === candidate))) {
      return candidate;
    }
  }
  return 'dashboard';
}

function pathFromSection(section: SuperAdminSection): string {
  if (section === 'dashboard') return '/super-admin';
  if (section === 'schools') return '/super-admin/school-management';
  return `/super-admin/${section}`;
}

export function SuperAdminDashboard({
  accessToken,
  adminEmail,
  onSignOut,
}: SuperAdminDashboardProps) {
  const [section, setSection] = useState<SuperAdminSection>(() => sectionFromPath(window.location.pathname));
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navFilter, setNavFilter] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    command: true,
    directory: true,
    ecosystem: true,
    growth: true,
    safety: true,
    business: true,
  });
  const [me, setMe] = useState<SuperAdminMe | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GlobalSearchResult | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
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

  const notify = useCallback((msg: string, tone: 'success' | 'error') => {
    setToast({ msg, tone });
    window.setTimeout(() => setToast((curr) => (curr?.msg === msg ? null : curr)), 3500);
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<SuperAdminMe>('/super-admin/me', accessToken)
      .then((res) => {
        if (!active) return;
        setMe(res);
      })
      .catch(() => {
        // Guard enforced server-side on every module endpoint
      });
    return () => {
      active = false;
    };
  }, [accessToken]);

  const canAccess = useCallback(
    (key: SuperAdminSection) => {
      if (!me) return true; // backend strictly enforces before rendering data
      if (me.isRoot) return true;
      return me.allowedModules.includes(key);
    },
    [me],
  );

  const activeItem = ALL_NAV_ITEMS.find((i) => i.key === section) ?? ALL_NAV_ITEMS[0];

  useEffect(() => {
    const onPopState = () => {
      setSection(sectionFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function selectSection(next: SuperAdminSection) {
    setSection(next);
    const targetPath = pathFromSection(next);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function runGlobalSearch(q: string) {
    setSearchQuery(q);
    if (q.trim().length < 2) {
      setSearchResults(null);
      return;
    }
    try {
      const res = await apiRequest<GlobalSearchResult>(
        `/super-admin/search?q=${encodeURIComponent(q.trim())}`,
        accessToken,
      );
      setSearchResults(res);
    } catch {
      // ignore transient error
    }
  }

  const initials = (adminEmail.slice(0, 2) || 'SA').toUpperCase();
  const normalizedFilter = navFilter.trim().toLowerCase();

  return (
    <div className={`sa-plat ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <div
        className={`sap-backdrop ${mobileOpen ? 'open' : ''}`}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      <aside className={`sap-sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Super Admin Navigation">
        <div className="sap-brand">
          <div className="sap-brand-left">
            <LandingLogoMark size={32} />
            {!collapsed && (
              <div>
                <div className="sap-brand-title">Skiilskuul</div>
                <div className="sap-brand-sub">Super Admin</div>
              </div>
            )}
          </div>
          <button
            type="button"
            className="sap-collapse-btn"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed((c) => !c)}
          >
            {collapsed ? '›' : '‹'}
          </button>
        </div>

        {!collapsed && (
          <input
            className="sap-nav-search"
            placeholder="Filter 26 modules…"
            value={navFilter}
            onChange={(e) => setNavFilter(e.target.value)}
            aria-label="Filter navigation modules"
          />
        )}

        <nav className="sap-nav-scroll">
          {SUPER_ADMIN_NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter(
              (item) =>
                canAccess(item.key) &&
                (!normalizedFilter || item.label.toLowerCase().includes(normalizedFilter)),
            );
            if (visibleItems.length === 0) return null;
            const isOpen = Boolean(normalizedFilter) || openGroups[group.id] !== false;
            return (
              <div key={group.id}>
                {!collapsed && (
                  <button
                    type="button"
                    className="sap-nav-group-btn"
                    onClick={() => setOpenGroups((g) => ({ ...g, [group.id]: !isOpen }))}
                  >
                    <span>{group.label}</span>
                    <span>{isOpen ? '−' : '+'}</span>
                  </button>
                )}
                {(collapsed || isOpen) && (
                  <div className="sap-nav-items">
                    {visibleItems.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        className={`sap-nav-item ${section === item.key ? 'active' : ''}`}
                        title={collapsed ? item.label : undefined}
                        onClick={() => selectSection(item.key)}
                      >
                        <span className="sap-nav-dot">{item.short}</span>
                        {!collapsed && <span className="sap-nav-label">{item.label}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="sap-sidebar-footer">
          <span className="sap-avatar" aria-hidden="true">{initials}</span>
          {!collapsed && (
            <div className="sap-footer-meta">
              <div className="sap-footer-name" title={adminEmail}>{adminEmail}</div>
              <div className="sap-footer-role">{me?.roleName ?? 'Platform Admin'}</div>
            </div>
          )}
          <button
            type="button"
            className="sap-collapse-btn"
            title="Sign Out"
            aria-label="Sign Out"
            onClick={onSignOut}
          >
            <LogoutIcon size={16} />
          </button>
        </div>
      </aside>

      <div className="sap-main-col">
        <header className="sap-topbar">
          <div className="sap-top-left">
            <button
              type="button"
              className="sap-collapse-btn sap-mobile-menu"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
            >
              <MenuIcon />
            </button>
            <div>
              <h1 className="sap-page-title">{activeItem.label}</h1>
              <div className="sap-breadcrumb">Super Admin / {activeItem.description}</div>
            </div>
          </div>

          <div className="sap-top-right">
            <button
              type="button"
              className="sap-collapse-btn"
              aria-label="Platform Notifications"
              title="Notifications"
              onClick={() => {
                setNotifOpen(true);
                void loadNotifications();
              }}
              style={{ position: 'relative', width: 'auto', padding: '0 10px', gap: 6, display: 'inline-flex', alignItems: 'center' }}
            >
              <span>🔔</span>
              {unreadCount > 0 && (
                <span
                  style={{
                    background: '#DA7B93',
                    color: '#2E151B',
                    borderRadius: 999,
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    padding: '1px 6px',
                  }}
                >
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              className="sap-search-trigger"
              onClick={() => {
                setSearchOpen(true);
                setSearchQuery('');
                setSearchResults(null);
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <SearchIcon />
                <span>Global search…</span>
              </span>
              <span style={{ fontSize: '0.68rem', opacity: 0.6 }}>⌘K</span>
            </button>
            {me && <Pill label={me.roleName} />}
          </div>
        </header>

        <main className="sap-workspace">
          {section === 'dashboard' && (
            <DashboardOverviewView accessToken={accessToken} onNavigate={selectSection} canAccess={canAccess} />
          )}
          {section === 'schools' && <SchoolsDirectoryView accessToken={accessToken} onNotify={notify} />}
          {section === 'users' && <UsersDirectoryView accessToken={accessToken} onNotify={notify} />}
          {section === 'students' && <StudentsDirectoryView accessToken={accessToken} />}
          {section === 'teachers' && <TeachersDirectoryView accessToken={accessToken} onNotify={notify} />}
          {section === 'parents' && <ParentsDirectoryView accessToken={accessToken} />}
          {section === 'school_admins' && <SchoolAdminsView accessToken={accessToken} onNotify={notify} />}
          {section === 'content' && <ContentMgmtView accessToken={accessToken} onNotify={notify} />}
          {section === 'social_feed' && <SocialFeedModView accessToken={accessToken} onNotify={notify} />}
          {section === 'communities' && <ClubsCommunitiesView accessToken={accessToken} onNotify={notify} mode="communities" />}
          {section === 'clubs' && <ClubsCommunitiesView accessToken={accessToken} onNotify={notify} mode="clubs" />}
          {section === 'learning_hub' && <LearningHubMgmtView accessToken={accessToken} onNotify={notify} />}
          {section === 'competitions' && <CompetitionsMgmtView accessToken={accessToken} onNotify={notify} />}
          {section === 'events' && <EventsMgmtView accessToken={accessToken} onNotify={notify} />}
          {section === 'talent_passport' && <TalentPassportMgmtView accessToken={accessToken} onNotify={notify} />}
          {section === 'leaderboards' && <LeaderboardsMgmtView accessToken={accessToken} onNotify={notify} />}
          {section === 'special_experiences' && <SpecialExperiencesMgmtView accessToken={accessToken} onNotify={notify} />}
          {section === 'notifications' && <NotificationsMgmtView accessToken={accessToken} onNotify={notify} />}
          {section === 'reports' && <ReportsModerationView accessToken={accessToken} onNotify={notify} />}
          {section === 'safety' && <SafetySecurityView accessToken={accessToken} onNotify={notify} />}
          {section === 'support' && <SupportMgmtView accessToken={accessToken} onNotify={notify} />}
          {section === 'subscriptions' && <SubscriptionsView accessToken={accessToken} onNotify={notify} />}
          {section === 'payments' && <PaymentsView accessToken={accessToken} />}
          {section === 'analytics' && <AnalyticsReportsView accessToken={accessToken} onNotify={notify} />}
          {section === 'roles' && <RolesPermissionsView accessToken={accessToken} onNotify={notify} />}
          {section === 'settings' && (
            <PlatformSettingsView accessToken={accessToken} onNotify={notify} onSignOut={onSignOut} />
          )}
        </main>
      </div>

      {searchOpen && (
        <SaModal title="Permission-Aware Global Search" onClose={() => setSearchOpen(false)}>
          <input
            autoFocus
            className="sap-input"
            style={{ width: '100%', marginBottom: 14 }}
            placeholder="Search schools, users, competitions, events, tickets, transactions…"
            value={searchQuery}
            onChange={(e) => void runGlobalSearch(e.target.value)}
          />
          {searchResults ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: '0.84rem' }}>
              {searchResults.schools.length > 0 && (
                <div>
                  <strong style={{ color: '#DA7B93' }}>Schools</strong>
                  {searchResults.schools.map((s) => (
                    <div key={s.id} style={{ padding: '6px 0', display: 'flex', justifyContent: 'space-between' }}>
                      <span>{s.name} (<code>{s.code}</code>)</span>
                      <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => { setSearchOpen(false); selectSection('schools'); }}>Open</button>
                    </div>
                  ))}
                </div>
              )}
              {searchResults.users.length > 0 && (
                <div>
                  <strong style={{ color: '#DA7B93' }}>Users</strong>
                  {searchResults.users.map((u) => (
                    <div key={u.id} style={{ padding: '6px 0', display: 'flex', justifyContent: 'space-between' }}>
                      <span>{u.fullName ?? u.email} ({u.role})</span>
                      <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => { setSearchOpen(false); selectSection('users'); }}>Open</button>
                    </div>
                  ))}
                </div>
              )}
              {searchResults.competitions.length > 0 && (
                <div>
                  <strong style={{ color: '#DA7B93' }}>Competitions</strong>
                  {searchResults.competitions.map((c) => <div key={c.id} style={{ padding: '4px 0' }}>{c.name}</div>)}
                </div>
              )}
              {searchResults.tickets.length > 0 && (
                <div>
                  <strong style={{ color: '#DA7B93' }}>Support Tickets</strong>
                  {searchResults.tickets.map((t) => <div key={t.id} style={{ padding: '4px 0' }}>{t.ticketNumber} — {t.subject}</div>)}
                </div>
              )}
              {searchResults.schools.length === 0 &&
                searchResults.users.length === 0 &&
                searchResults.competitions.length === 0 &&
                searchResults.events.length === 0 &&
                searchResults.tickets.length === 0 &&
                searchResults.transactions.length === 0 && (
                  <div style={{ color: 'var(--sap-muted)' }}>No authorized records matched "{searchQuery}".</div>
                )}
            </div>
          ) : (
            <div style={{ fontSize: '0.82rem', color: 'var(--sap-muted)' }}>Type at least 2 characters to search across permitted modules.</div>
          )}
        </SaModal>
      )}

      {notifOpen && (
        <SaModal title="Platform Notifications" onClose={() => setNotifOpen(false)}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ fontSize: '0.84rem', color: 'var(--sap-muted)' }}>
              {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}
            </span>
            <button
              type="button"
              className="sap-btn sap-btn-secondary"
              style={{ padding: '4px 10px', fontSize: '0.76rem' }}
              onClick={() => void markAllReadApi()}
            >
              Mark All Read
            </button>
          </div>
          {notifications.length === 0 ? (
            <div style={{ color: 'var(--sap-muted)', fontSize: '0.88rem' }}>No notifications yet.</div>
          ) : (
            <div style={{ display: 'grid', gap: 8, maxHeight: '60vh', overflowY: 'auto' }}>
              {notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    if (!n.isRead) {
                      void markNotificationReadApi(n.id);
                    }
                    setNotifOpen(false);
                    if (n.type.toUpperCase().includes('EVENT') || n.actionUrl?.includes('events')) {
                      selectSection('events');
                    } else if (
                      n.actionUrl?.includes('talent_passport') ||
                      ['DISPUTE', 'SKILLFOLIO', 'CERTIFICATE', 'ACHIEVEMENT'].some((k) =>
                        n.type.toUpperCase().includes(k),
                      )
                    ) {
                      selectSection('talent_passport');
                    }
                  }}
                  style={{
                    textAlign: 'left',
                    padding: 12,
                    borderRadius: 12,
                    border: '1px solid rgba(255,255,255,0.1)',
                    background: n.isRead ? 'rgba(255,255,255,0.03)' : 'rgba(218, 123, 147, 0.16)',
                    cursor: 'pointer',
                    color: '#F5F9F9',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                    <strong style={{ fontSize: '0.86rem' }}>{n.title}</strong>
                    <span style={{ fontSize: '0.7rem', color: 'var(--sap-muted)', whiteSpace: 'nowrap' }}>
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--sap-muted)', marginTop: 3 }}>{n.message}</div>
                </button>
              ))}
            </div>
          )}
        </SaModal>
      )}

      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: 18,
            right: 18,
            zIndex: 200,
            padding: '10px 16px',
            borderRadius: 12,
            background: toast.tone === 'success' ? '#376E6F' : '#4B232C',
            border: `1px solid ${toast.tone === 'success' ? 'rgba(142,212,204,0.45)' : 'rgba(218,123,147,0.55)'}`,
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: '0.84rem',
            boxShadow: '0 14px 28px -8px rgba(0,0,0,0.55)',
          }}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
