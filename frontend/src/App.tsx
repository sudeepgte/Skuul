import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  type AuthSession,
  logoutSession,
  resetRestoreCache,
  restoreSessionOnce,
  setAuthHandlers,
} from './auth/authClient';
import { HomePage } from './pages/HomePage';
import { PublicPassportPage } from './pages/PublicPassportPage';
import { RegisterPage, type RegisterRole } from './pages/RegisterPage';
import { SchoolAdminDashboard } from './pages/SchoolAdminDashboard';
import { SignInPage } from './pages/SignInPage';
import { StudentDashboard } from './pages/StudentDashboard';
import { SuperAdminDashboard } from './pages/SuperAdminDashboard';
import { TeacherDashboard } from './pages/TeacherDashboard';
import './App.css';

type Page = 'home' | 'signin' | 'register' | 'public-passport' | 'super-admin' | 'school-admin' | 'teacher' | 'student';

function getInitialPage(): Page {
  const path = window.location.pathname;
  if (path.startsWith('/passport/')) return 'public-passport';
  if (path === '/super-admin' || path.startsWith('/super-admin/')) return 'super-admin';
  if (path === '/school-admin' || path.startsWith('/school-admin/')) return 'school-admin';
  if (path === '/teacher' || path.startsWith('/teacher/')) return 'teacher';
  if (path === '/student' || path.startsWith('/student/')) return 'student';
  if (path === '/register') return 'register';
  if (path === '/login') return 'signin';
  return 'home';
}

function roleToPage(role: string, email: string): Page {
  if (role === 'SUPER_ADMIN' || email.toLowerCase() === 'superadmin@skillskuul.com') {
    return 'super-admin';
  }
  if (role === 'SCHOOL_ADMIN') return 'school-admin';
  if (role === 'TEACHER') return 'teacher';
  return 'student';
}

const PROTECTED_PAGES: ReadonlySet<Page> = new Set([
  'super-admin',
  'school-admin',
  'teacher',
  'student',
]);

function isAuthorizedForPage(targetPage: Page, currentSession: AuthSession | null): boolean {
  if (!PROTECTED_PAGES.has(targetPage)) return true;
  if (!currentSession) return false;
  return roleToPage(currentSession.user.role, currentSession.user.email) === targetPage;
}

export function App() {
  const routerNavigate = useNavigate();
  const [page, setPage] = useState<Page>(getInitialPage);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [restoring, setRestoring] = useState<boolean>(() => {
    const p = getInitialPage();
    return ['super-admin', 'school-admin', 'teacher', 'student'].includes(p);
  });
  const [registerDropdownOpen, setRegisterDropdownOpen] = useState(false);
  const [selectedRegisterRole, setSelectedRegisterRole] = useState<RegisterRole>('SCHOOL_ADMIN');

  useEffect(() => {
    const onPopState = () => setPage(getInitialPage());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [restoreError, setRestoreError] = useState(false);

  function handleLogout() {
    setSession(null);
    void logoutSession();
    navigate('signin');
  }

  useEffect(() => {
    setAuthHandlers({
      onTokenRefreshed: (accessToken) => {
        setSession((prev) => (prev ? { ...prev, accessToken } : prev));
      },
      onUnauthorized: () => {
        setSession(null);
        setPage((current) => {
          if (PROTECTED_PAGES.has(current)) {
            if (window.location.pathname !== '/login') {
              window.history.replaceState({}, '', '/login');
            }
            return 'signin';
          }
          return current;
        });
      },
      onRemoteLogout: () => {
        setSession(null);
        setPage((current) => {
          if (PROTECTED_PAGES.has(current)) {
            if (window.location.pathname !== '/login') {
              window.history.replaceState({}, '', '/login');
            }
            return 'signin';
          }
          return current;
        });
      },
    });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const next = getInitialPage();
      if (PROTECTED_PAGES.has(next)) {
        if (!session) {
          window.history.replaceState({}, '', '/login');
          setPage('signin');
          return;
        }
        if (!isAuthorizedForPage(next, session)) {
          const allowed = roleToPage(session.user.role, session.user.email);
          navigate(allowed);
          return;
        }
      }
      setPage(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [session]);

  // Silent session restoration across full browser refreshes using HttpOnly refresh cookie
  useEffect(() => {
    if (session) {
      setRestoring(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { session: restored, retryableError } = await restoreSessionOnce();
        if (cancelled) return;
        if (!restored) {
          if (retryableError && PROTECTED_PAGES.has(getInitialPage())) {
            setRestoreError(true);
            return;
          }
          if (PROTECTED_PAGES.has(getInitialPage())) {
            navigate('signin');
          }
          return;
        }
        setRestoreError(false);
        setSession(restored);
        const current = getInitialPage();
        if (PROTECTED_PAGES.has(current)) {
          const allowed = roleToPage(restored.user.role, restored.user.email);
          if (current !== allowed) {
            navigate(allowed);
          } else {
            setPage(allowed);
          }
        }
      } finally {
        if (!cancelled) setRestoring(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function navigate(nextPage: Page) {
    setPage(nextPage);
    const pathMap: Record<Page, string> = {
      home: '/',
      register: '/register',
      signin: '/login',
      'super-admin': '/super-admin',
      'school-admin': '/school-admin/dashboard',
      teacher: '/teacher/dashboard',
      student: '/student',
      'public-passport': window.location.pathname,
    };
    const targetPath = pathMap[nextPage];
    if (window.location.pathname !== targetPath) {
      routerNavigate(targetPath);
    }
  }

  if (restoring) {
    return (
      <div
        style={{
          minHeight: '100svh',
          display: 'grid',
          placeItems: 'center',
          background: 'linear-gradient(155deg, #213740 0%, #182C31 100%)',
          color: '#F4F8F8',
          fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
          fontSize: '0.92rem',
          fontWeight: 600,
        }}
      >
        Restoring your secure Skiilskuul session…
      </div>
    );
  }

  if (restoreError) {
    return (
      <div
        style={{
          minHeight: '100svh',
          display: 'grid',
          placeItems: 'center',
          background: '#08121e',
          color: '#e6edf3',
          fontFamily: 'inherit',
          textAlign: 'center',
          padding: '1.5rem',
        }}
      >
        <div>
          <p style={{ marginBottom: '1rem' }}>Unable to reach the server to restore your session.</p>
          <button
            type="button"
            onClick={() => {
              resetRestoreCache();
              setRestoreError(false);
              setRestoring(true);
              window.location.reload();
            }}
            style={{
              padding: '0.6rem 1.2rem',
              borderRadius: '8px',
              border: 'none',
              background: '#f28b9c',
              color: '#08121e',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (page === 'public-passport') {
    const token = window.location.pathname.replace(/^\/passport\//, '').split('/')[0] ?? '';
    return <PublicPassportPage token={token} onBackHome={() => navigate('home')} />;
  }

  if (page === 'home') {
    return (
      <HomePage
        onNavigateSignIn={() => navigate('signin')}
        onNavigateRegister={(role) => {
          setSelectedRegisterRole(role);
          navigate('register');
        }}
      />
    );
  }

  if (page === 'register') {
    return (
      <RegisterPage
        role={selectedRegisterRole}
        onChangeRole={(nextRole) => setSelectedRegisterRole(nextRole)}
        onBackHome={() => navigate('home')}
        onNavigateSignIn={() => navigate('signin')}
      />
    );
  }

  if (page === 'signin') {
    return (
      <SignInPage
        onBackHome={() => navigate('home')}
        onNavigateRegister={(role) => {
          setSelectedRegisterRole(role);
          navigate('register');
        }}
        onSignedIn={(data) => {
          setSession(data);
          if (
            data.user.role === 'SUPER_ADMIN' ||
            data.user.email.toLowerCase() === 'superadmin@skillskuul.com'
          ) {
            navigate('super-admin');
          } else if (data.user.role === 'SCHOOL_ADMIN') {
            navigate('school-admin');
          } else if (data.user.role === 'TEACHER') {
            navigate('teacher');
          } else if (data.user.role === 'USER') {
            navigate('student');
          }
        }}
      />
    );
  }

  if (page === 'teacher' && session && isAuthorizedForPage('teacher', session)) {
    return (
      <TeacherDashboard
        accessToken={session.accessToken}
        teacherEmail={session.user.email}
        school={session.school ?? null}
        onSignOut={handleLogout}
      />
    );
  }

  if (page === 'student' && session && isAuthorizedForPage('student', session)) {
    return (
      <StudentDashboard
        accessToken={session.accessToken}
        studentEmail={session.user.email}
        school={session.school ?? null}
        onSignOut={handleLogout}
      />
    );
  }

  if (page === 'school-admin' && session && isAuthorizedForPage('school-admin', session)) {
    return (
      <SchoolAdminDashboard
        accessToken={session.accessToken}
        adminEmail={session.user.email}
        school={session.school ?? null}
        onSignOut={handleLogout}
      />
    );
  }

  if (page === 'super-admin') {
    if (session && isAuthorizedForPage('super-admin', session)) {
      return (
        <SuperAdminDashboard
          accessToken={session.accessToken}
          adminEmail={session.user.email}
          onSignOut={handleLogout}
        />
      );
    }
    return (
      <SignInPage
        title="Super Admin Sign In"
        subtitle="Sign in with your seeded Super Admin credentials."
        onBackHome={() => navigate('home')}
        onSignedIn={(data) => {
          setSession(data);
          if (data.user.role === 'SUPER_ADMIN') {
            navigate('super-admin');
          }
        }}
      />
    );
  }

  return (
    <div className="page-shell">
      <header className="navbar">
        <div className="navbar-inner">
          <button type="button" className="brand" onClick={() => navigate('home')}>
            <span className="brand-mark" aria-hidden="true">
              S
            </span>
            SkillSkuul
          </button>

          <nav className="nav-links" aria-label="Primary navigation">
            <button
              type="button"
              className="nav-btn"
              onClick={() => navigate('home')}
            >
              Home
            </button>
            <a className="nav-btn" href="#status" onClick={() => navigate('home')}>
              Status
            </a>
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setRegisterDropdownOpen((open) => !open)}
              >
                Register ▾
              </button>
              {registerDropdownOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 8px)',
                    right: 0,
                    minWidth: 170,
                    background: '#111827',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: 10,
                    padding: 6,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    zIndex: 50,
                    boxShadow: '0 10px 25px rgba(0,0,0,0.4)',
                  }}
                >
                  {(
                    [
                      { role: 'SCHOOL_ADMIN', label: 'School Admin' },
                      { role: 'TEACHER', label: 'Teacher' },
                      { role: 'USER', label: 'User' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.role}
                      type="button"
                      className="nav-btn"
                      style={{ textAlign: 'left', width: '100%', padding: '8px 12px' }}
                      onClick={() => {
                        setSelectedRegisterRole(item.role);
                        setRegisterDropdownOpen(false);
                        navigate('register');
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('signin')}
            >
              Login
            </button>
          </nav>
        </div>
      </header>

      <main className="main-content" />

      <footer className="footer">
        SkillSkuul · Local Development Shell (<span className="mono">localhost:5173</span>)
      </footer>
    </div>
  );
}

export default App;
