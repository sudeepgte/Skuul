export interface AuthUser {
  id: string;
  email: string;
  status: string;
  role: string;
}

export interface AuthSchool {
  id: string;
  name: string;
  code: string;
  status: string;
}

export interface AuthSession {
  accessToken: string;
  user: AuthUser;
  school?: AuthSchool | null;
}

export type RefreshResult =
  | { ok: true; accessToken: string }
  | { ok: false; unauthorized: boolean; status: number; retryAfterMs?: number };

type AuthEventMessage =
  | { type: 'LOGOUT' }
  | { type: 'TOKEN_REFRESHED'; accessToken: string };

interface AuthHandlers {
  onTokenRefreshed?: (accessToken: string) => void;
  onUnauthorized?: () => void;
  onRemoteLogout?: () => void;
}

let handlers: AuthHandlers = {};
let inFlightRefresh: Promise<RefreshResult> | null = null;
let inFlightRestore: Promise<{ session: AuthSession | null; retryableError: boolean }> | null = null;
let backendUnavailableUntil = 0;
const BACKEND_COOLDOWN_MS = 5000;

const channel =
  typeof window !== 'undefined' && 'BroadcastChannel' in window
    ? new BroadcastChannel('skillskuul_auth')
    : null;

if (channel) {
  channel.onmessage = (event: MessageEvent<AuthEventMessage>) => {
    const msg = event.data;
    if (!msg) return;
    if (msg.type === 'LOGOUT') {
      handlers.onRemoteLogout?.();
    } else if (msg.type === 'TOKEN_REFRESHED' && msg.accessToken) {
      handlers.onTokenRefreshed?.(msg.accessToken);
    }
  };
}

export function setAuthHandlers(next: AuthHandlers): void {
  handlers = next;
}

function parseRetryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds > 0) {
    return seconds * 1000;
  }
  return undefined;
}

export async function refreshAccessToken(): Promise<RefreshResult> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  if (Date.now() < backendUnavailableUntil) {
    return { ok: false, unauthorized: false, status: 503 };
  }

  inFlightRefresh = (async (): Promise<RefreshResult> => {
    try {
      const res = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        credentials: 'include',
      });

      if (res.status === 401 || res.status === 403) {
        backendUnavailableUntil = 0;
        handlers.onUnauthorized?.();
        return { ok: false, unauthorized: true, status: res.status };
      }

      if (res.status === 429) {
        return {
          ok: false,
          unauthorized: false,
          status: 429,
          retryAfterMs: parseRetryAfterMs(res.headers.get('Retry-After')),
        };
      }

      if (res.status >= 500) {
        backendUnavailableUntil = Date.now() + BACKEND_COOLDOWN_MS;
        return { ok: false, unauthorized: false, status: res.status };
      }

      if (!res.ok) {
        return { ok: false, unauthorized: false, status: res.status };
      }

      backendUnavailableUntil = 0;

      const json = (await res.json().catch(() => null)) as {
        data?: { accessToken?: string };
      } | null;
      const accessToken = json?.data?.accessToken;
      if (!accessToken) {
        return { ok: false, unauthorized: false, status: 500 };
      }

      handlers.onTokenRefreshed?.(accessToken);
      channel?.postMessage({ type: 'TOKEN_REFRESHED', accessToken } satisfies AuthEventMessage);
      return { ok: true, accessToken };
    } catch {
      // Network error: preserve recoverable state, do not log out, and back off briefly
      backendUnavailableUntil = Date.now() + BACKEND_COOLDOWN_MS;
      return { ok: false, unauthorized: false, status: 0 };
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export async function restoreSessionOnce(): Promise<{
  session: AuthSession | null;
  retryableError: boolean;
}> {
  if (inFlightRestore) {
    return inFlightRestore;
  }

  inFlightRestore = (async () => {
    const refresh = await refreshAccessToken();
    if (!refresh.ok) {
      return { session: null, retryableError: !refresh.unauthorized };
    }

    try {
      const meRes = await fetch('/api/v1/auth/me', {
        headers: { Authorization: `Bearer ${refresh.accessToken}` },
        credentials: 'include',
      });

      if (meRes.status === 401) {
        handlers.onUnauthorized?.();
        return { session: null, retryableError: false };
      }

      if (!meRes.ok) {
        return { session: null, retryableError: true };
      }

      const meJson = (await meRes.json().catch(() => null)) as {
        data?: {
          id: string;
          email: string;
          status: string;
          role: string;
          school?: AuthSchool | null;
        };
      } | null;

      if (!meJson?.data) {
        return { session: null, retryableError: true };
      }

      return {
        session: {
          accessToken: refresh.accessToken,
          user: {
            id: meJson.data.id,
            email: meJson.data.email,
            status: meJson.data.status,
            role: meJson.data.role,
          },
          school: meJson.data.school ?? null,
        },
        retryableError: false,
      };
    } catch {
      return { session: null, retryableError: true };
    }
  })();

  return inFlightRestore;
}

export function resetRestoreCache(): void {
  inFlightRestore = null;
}

export async function logoutSession(): Promise<void> {
  channel?.postMessage({ type: 'LOGOUT' } satisfies AuthEventMessage);
  try {
    await fetch('/api/v1/auth/logout', {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Ignore network errors; local session is still cleared
  }
}
