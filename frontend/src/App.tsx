import { useEffect, useState } from 'react';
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

interface AuthSession {
  accessToken: string;
  user: {
    id: string;
    email: string;
    status: string;
    role: string;
  };
  school?: {
    id: string;
    name: string;
    code: string;
    status: string;
  } | null;
}

function getInitialPage(): Page {
  const path = window.location.pathname;
  if (path.startsWith('/passport/')) return 'public-passport';
  if (path === '/super-admin') return 'super-admin';
  if (path === '/school-admin') return 'school-admin';
  if (path === '/teacher') return 'teacher';
  if (path === '/student') return 'student';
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

let inFlightRestore: Promise<AuthSession | null> | null = null;

function restoreSessionOnce(): Promise<AuthSession | null> {
  if (!inFlightRestore) {
    inFlightRestore = (async () => {
      try {
        const refreshRes = await fetch('/api/v1/auth/refresh', {
          method: 'POST',
          credentials: 'include',
        });
        if (!refreshRes.ok) return null;
        const refreshJson = (await refreshRes.json()) as { data?: { accessToken?: string } };
        const accessToken = refreshJson.data?.accessToken;
        if (!accessToken) return null;

        const meRes = await fetch('/api/v1/auth/me', {
          headers: { Authorization: `Bearer ${accessToken}` },
          credentials: 'include',
        });
        if (!meRes.ok) return null;
        const meJson = (await meRes.json()) as {
          data?: {
            id: string;
            email: string;
            status: string;
            role: string;
            school?: AuthSession['school'];
          };
        };
        if (!meJson.data) return null;
        return {
          accessToken,
          user: {
            id: meJson.data.id,
            email: meJson.data.email,
            status: meJson.data.status,
            role: meJson.data.role,
          },
          school: meJson.data.school ?? null,
        };
      } catch {
        return null;
      }
    })();
  }
  return inFlightRestore;
}

function App() {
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

  // Silent session restoration across full browser refreshes using HttpOnly refresh cookie
  useEffect(() => {
    if (session) {
      setRestoring(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const restored = await restoreSessionOnce();
        if (cancelled) return;
        if (!restored) {
          if (['super-admin', 'school-admin', 'teacher', 'student'].includes(getInitialPage())) {
            navigate('signin');
          }
          return;
        }
        setSession(restored);
        const current = getInitialPage();
        if (['super-admin', 'school-admin', 'teacher', 'student'].includes(current)) {
          setPage(roleToPage(restored.user.role, restored.user.email));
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
      'school-admin': '/school-admin',
      teacher: '/teacher',
      student: '/student',
      'public-passport': window.location.pathname,
    };
    const targetPath = pathMap[nextPage];
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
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

  if (page === 'teacher' && session) {
    return (
      <TeacherDashboard
        accessToken={session.accessToken}
        teacherEmail={session.user.email}
        school={session.school ?? null}
        onSignOut={() => {
          setSession(null);
          navigate('home');
        }}
      />
    );
  }

  if (page === 'student' && session) {
    return (
      <StudentDashboard
        accessToken={session.accessToken}
        studentEmail={session.user.email}
        school={session.school ?? null}
        onSignOut={() => {
          setSession(null);
          navigate('home');
        }}
      />
    );
  }

  if (page === 'school-admin' && session) {
    return (
      <SchoolAdminDashboard
        accessToken={session.accessToken}
        adminEmail={session.user.email}
        school={session.school ?? null}
        onSignOut={() => {
          setSession(null);
          navigate('home');
        }}
      />
    );
  }

  if (page === 'super-admin') {
    if (
      session &&
      (session.user.role === 'SUPER_ADMIN' ||
        session.user.email.toLowerCase() === 'superadmin@skillskuul.com')
    ) {
      return (
        <SuperAdminDashboard
          accessToken={session.accessToken}
          adminEmail={session.user.email}
          onSignOut={() => {
            setSession(null);
            navigate('home');
          }}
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
