import { useState, type FormEvent } from 'react';
import heroCampusImg from '../assets/landing/skl-hero-campus.jpg';
import { AuthHeader, type AuthRegisterRole } from '../auth/AuthHeader';
import '../auth/auth.css';
import { ArrowRight, CheckMark } from '../landing/LandingIcons';

const API_BASE_URL = '/api/v1';

interface LoginResponse {
  success: boolean;
  data?: {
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
  };
  error?: {
    message: string;
  };
}

interface SignInPageProps {
  onBackHome: () => void;
  onNavigateRegister?: (role: AuthRegisterRole) => void;
  title?: string;
  subtitle?: string;
  onSignedIn?: (data: {
    accessToken: string;
    user: { id: string; email: string; status: string; role: string };
    school?: { id: string; name: string; code: string; status: string } | null;
  }) => void;
}

export function SignInPage({
  onBackHome,
  onNavigateRegister,
  title,
  subtitle,
  onSignedIn,
}: SignInPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedInUser, setSignedInUser] = useState<{ email: string; status: string } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const payload = (await response.json()) as LoginResponse;

      if (!response.ok || !payload.success || !payload.data) {
        if (response.status === 401) {
          setError(
            'Invalid credentials, or your account is still pending approval / inactive. If you recently registered, please wait for School Admin verification.',
          );
        } else {
          setError(payload.error?.message ?? 'Unable to sign in. Please try again.');
        }
        return;
      }

      // Access token is intentionally kept in memory only (never localStorage/sessionStorage).
      setSignedInUser({
        email: payload.data.user.email,
        status: payload.data.user.status,
      });
      setPassword('');
      onSignedIn?.(payload.data);
    } catch {
      setError('Unable to reach the authentication API. Please verify the backend is running.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="sk-auth-page">
      <AuthHeader
        activePage="signin"
        onNavigateHome={onBackHome}
        onNavigateSignIn={() => undefined}
        onNavigateRegister={(r) => onNavigateRegister?.(r)}
      />

      <main className="sk-auth-main sk-auth-login-grid">
        <section className="sk-auth-card">
          <h1>{title ?? 'Welcome Back'}</h1>
          <p className="sk-auth-subtitle">
            {subtitle ?? 'Sign in to continue your Skiilskuul campus journey.'}
          </p>

          {error && (
            <div className="sk-alert sk-alert-err" role="alert">
              {error}
            </div>
          )}

          {signedInUser ? (
            <div>
              <div className="sk-alert sk-alert-ok" role="status">
                Signed in as <strong>{signedInUser.email}</strong> ({signedInUser.status}).
              </div>
              <button type="button" className="sk-btn-ghost" style={{ width: '100%' }} onClick={onBackHome}>
                Back to Home
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)}>
              <div className="sk-field" style={{ marginBottom: 16 }}>
                <label htmlFor="email">Email Address</label>
                <input
                  id="email"
                  className="sk-input"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="sk-field" style={{ marginBottom: 22 }}>
                <label htmlFor="password">Password</label>
                <div className="sk-pw-wrap">
                  <input
                    id="password"
                    className="sk-input"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={8}
                    required
                  />
                  <button
                    type="button"
                    className="sk-pw-toggle"
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="sk-btn-purple"
                style={{ width: '100%' }}
                disabled={submitting}
              >
                <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
                <ArrowRight size={17} />
              </button>
            </form>
          )}

          {onNavigateRegister && (
            <p className="sk-auth-footer-note">
              New to Skiilskuul?{' '}
              <button type="button" className="sk-auth-link" onClick={() => onNavigateRegister('USER')}>
                Student
              </button>
              {' · '}
              <button type="button" className="sk-auth-link" onClick={() => onNavigateRegister('TEACHER')}>
                Teacher
              </button>
              {' · '}
              <button type="button" className="sk-auth-link" onClick={() => onNavigateRegister('SCHOOL_ADMIN')}>
                School
              </button>
            </p>
          )}

          <p className="sk-auth-footer-note" style={{ fontSize: '0.76rem', marginTop: 12 }}>
            Protected session: access tokens are held in memory only and refresh sessions use
            secure <span className="mono">HttpOnly</span> cookies.
          </p>
        </section>

        <section className="sk-auth-visual">
          <div className="sk-auth-eyebrow">
            <span className="sk-auth-dot" />
            <span>Learn · Connect · Grow</span>
          </div>
          <h2>
            Welcome Back to <span className="sk-auth-accent">Your Campus.</span>
          </h2>
          <p>
            Continue learning, connecting, and discovering opportunities with your verified school
            community on Skiilskuul.
          </p>

          <div className="sk-auth-visual-wrap">
            <div className="sk-auth-orb-pink" aria-hidden="true" />
            <div className="sk-auth-orb-teal" aria-hidden="true" />
            <div className="sk-auth-photo-card">
              <img src={heroCampusImg} alt="Skiilskuul students collaborating on campus" />
            </div>
          </div>

          <div className="sk-auth-benefits">
            <div className="sk-auth-benefit">
              <span className="sk-auth-benefit-dot"><CheckMark size={13} /></span>
              <span>Learning Hub, assignments &amp; quizzes</span>
            </div>
            <div className="sk-auth-benefit">
              <span className="sk-auth-benefit-dot"><CheckMark size={13} /></span>
              <span>Clubs, competitions &amp; campus events</span>
            </div>
            <div className="sk-auth-benefit">
              <span className="sk-auth-benefit-dot"><CheckMark size={13} /></span>
              <span>Your verified Talent Passport portfolio</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="sk-auth-bottom-footer">
        © 2026 Skiilskuul. All rights reserved. · Learn · Connect · Grow
      </footer>
    </div>
  );
}
