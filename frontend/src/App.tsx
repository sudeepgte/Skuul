import { useEffect, useState } from 'react';
import { HomePage } from './pages/HomePage';
import { RegisterPage, type RegisterRole } from './pages/RegisterPage';
import { SchoolAdminDashboard } from './pages/SchoolAdminDashboard';
import { SignInPage } from './pages/SignInPage';
import { StudentDashboard } from './pages/StudentDashboard';
import { SuperAdminDashboard } from './pages/SuperAdminDashboard';
import { TeacherDashboard } from './pages/TeacherDashboard';
import './App.css';

type Page = 'home' | 'signin' | 'register' | 'super-admin' | 'school-admin' | 'teacher' | 'student';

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
  if (path === '/super-admin') return 'super-admin';
  if (path === '/register') return 'register';
  if (path === '/login') return 'signin';
  return 'home';
}

function App() {
  const [page, setPage] = useState<Page>(getInitialPage);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [registerDropdownOpen, setRegisterDropdownOpen] = useState(false);
  const [selectedRegisterRole, setSelectedRegisterRole] = useState<RegisterRole>('SCHOOL_ADMIN');

  useEffect(() => {
    const onPopState = () => setPage(getInitialPage());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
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
    };
    const targetPath = pathMap[nextPage];
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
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

      <main className="main-content">
        {page === 'school-admin' && session && (
          <SchoolAdminDashboard
            accessToken={session.accessToken}
            adminEmail={session.user.email}
            school={session.school ?? null}
            onSignOut={() => {
              setSession(null);
              navigate('home');
            }}
          />
        )}
      </main>

      <footer className="footer">
        SkillSkuul · Local Development Shell (<span className="mono">localhost:5173</span>)
      </footer>
    </div>
  );
}

export default App;
