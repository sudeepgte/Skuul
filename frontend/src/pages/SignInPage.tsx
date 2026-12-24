import { useState, type FormEvent } from 'react';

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
  title?: string;
  subtitle?: string;
  onSignedIn?: (data: {
    accessToken: string;
    user: { id: string; email: string; status: string; role: string };
    school?: { id: string; name: string; code: string; status: string } | null;
  }) => void;
}

export function SignInPage({ onBackHome, title, subtitle, onSignedIn }: SignInPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
        setError(payload.error?.message ?? 'Invalid credentials.');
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
      setError(
        'Unable to reach the authentication API. Verify the backend is running and CORS allows http://localhost:5173.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <h1>{title ?? 'Sign in'}</h1>
        <p className="subtitle">
          {subtitle ?? 'Authenticate with your provisioned SkillSkuul account.'}
        </p>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        {signedInUser ? (
          <div>
            <div className="alert alert-success" role="status">
              Signed in as <strong>{signedInUser.email}</strong> ({signedInUser.status}).
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%' }}
              onClick={onBackHome}
            >
              Back to Home
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)}>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={submitting}
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        <p className="auth-note">
          Public registration is currently disabled. Tokens are never stored in{' '}
          <span className="mono">localStorage</span> or{' '}
          <span className="mono">sessionStorage</span>.
        </p>
      </div>
    </div>
  );
}
