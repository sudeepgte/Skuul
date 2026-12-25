import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../school-admin/api';
import './active-sessions.css';

export interface SessionRecord {
  id: string;
  deviceType: string;
  browser: string;
  os: string;
  ipAddress: string | null;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  status: 'ACTIVE' | 'REVOKED' | 'EXPIRED';
  isCurrent: boolean;
}

interface SessionsResponse {
  activeSessions: SessionRecord[];
  recentHistory: SessionRecord[];
}

function fmtDateTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function ActiveSessionsPanel({
  accessToken,
  onNotify,
  onSignedOutEverywhere,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  onSignedOutEverywhere?: () => void;
}) {
  const [data, setData] = useState<SessionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest<SessionsResponse>('/auth/sessions', accessToken);
      setData(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load sessions', 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function revokeOne(sessionId: string) {
    if (busy) return;
    try {
      setBusy(sessionId);
      await apiRequest(`/auth/sessions/${sessionId}`, accessToken, { method: 'DELETE' });
      onNotify('Session revoked successfully', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not revoke session', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function revokeOthers() {
    if (busy) return;
    try {
      setBusy('others');
      const res = await apiRequest<{ revokedCount: number }>('/auth/sessions/revoke-others', accessToken, {
        method: 'POST',
      });
      onNotify(`Signed out ${res.revokedCount} other device(s)`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to revoke other sessions', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function logoutAll() {
    if (busy) return;
    try {
      setBusy('all');
      await apiRequest('/auth/logout-all', accessToken, { method: 'POST' });
      onNotify('Signed out from all devices', 'success');
      onSignedOutEverywhere?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to sign out everywhere', 'error');
    } finally {
      setBusy(null);
    }
  }

  const currentSession = data?.activeSessions.find((s) => s.isCurrent) ?? null;
  const revokedCount = data?.recentHistory.filter((s) => s.status === 'REVOKED').length ?? 0;

  return (
    <div className="as-wrap">
      <div className="as-head">
        <div>
          <h3 className="as-title">Session Management</h3>
          <p className="as-sub">
            Review active logins secured by HttpOnly rotating refresh tokens and revoke unfamiliar devices immediately.
          </p>
        </div>
        <div className="as-head-actions">
          <button type="button" className="as-btn" onClick={() => void load()} disabled={loading}>
            Refresh
          </button>
          <button type="button" className="as-btn" onClick={() => void revokeOthers()} disabled={busy !== null}>
            Sign Out Other Devices
          </button>
          <button type="button" className="as-btn danger" onClick={() => void logoutAll()} disabled={busy !== null}>
            Sign Out Everywhere
          </button>
        </div>
      </div>

      <div className="as-kpis">
        <div className="as-kpi pink">
          <span className="as-kpi-lbl">Active Sessions</span>
          <span className="as-kpi-val">{data?.activeSessions.length ?? 0}</span>
        </div>
        <div className="as-kpi teal">
          <span className="as-kpi-lbl">Current Device</span>
          <span className="as-kpi-val" style={{ fontSize: '0.96rem' }}>
            {currentSession ? `${currentSession.browser} · ${currentSession.os}` : '—'}
          </span>
        </div>
        <div className="as-kpi">
          <span className="as-kpi-lbl">Recently Revoked</span>
          <span className="as-kpi-val">{revokedCount}</span>
        </div>
        <div className="as-kpi">
          <span className="as-kpi-lbl">Last Login</span>
          <span className="as-kpi-val" style={{ fontSize: '0.86rem' }}>
            {fmtDateTime(data?.recentHistory[0]?.createdAt ?? null)}
          </span>
        </div>
      </div>

      <div className="as-section">
        <h4 className="as-sec-title">Active Sessions</h4>
        {loading && !data ? (
          <div className="as-empty">Loading active sessions…</div>
        ) : !data || data.activeSessions.length === 0 ? (
          <div className="as-empty">No active sessions recorded.</div>
        ) : (
          <div className="as-list">
            {data.activeSessions.map((s) => (
              <div key={s.id} className={`as-row ${s.isCurrent ? 'current' : ''}`}>
                <div>
                  <div className="as-device">
                    <strong>{s.browser}</strong> on <strong>{s.os}</strong> ({s.deviceType})
                    {s.isCurrent && <span className="as-badge current">Current Session</span>}
                  </div>
                  <div className="as-meta">
                    {s.ipAddress ? `IP ${s.ipAddress} · ` : ''}
                    Logged in {fmtDateTime(s.createdAt)} · Expires {fmtDateTime(s.expiresAt)}
                  </div>
                </div>
                {!s.isCurrent && (
                  <button
                    type="button"
                    className="as-btn danger"
                    disabled={busy === s.id}
                    onClick={() => void revokeOne(s.id)}
                  >
                    {busy === s.id ? 'Revoking…' : 'Revoke'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
