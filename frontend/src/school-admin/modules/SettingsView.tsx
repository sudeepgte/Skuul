import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../api';
import { EmptyState, StatusBadge, formatDate } from '../components/ui';
import { ActiveSessionsPanel } from '../../components/ActiveSessionsPanel';
import type { AuditLogItem } from '../types';
import './announcements.css';
import './reports.css';

export type SettingsTab = 'PREFERENCES' | 'ACADEMIC_YEARS' | 'ACCOUNT' | 'SESSIONS' | 'AUDIT_LOGS';
type Tab = SettingsTab;

interface SettingsData {
  settings: {
    timezone: string;
    defaultContactEmail: string | null;
    defaultContactPhone: string | null;
    notifyRegistrations: boolean;
    notifyEvents: boolean;
    notifyCompetitions: boolean;
    notifyAchievements: boolean;
    notifyAnnouncements: boolean;
  };
  account: { id: string; email: string; fullName: string | null; mobileNumber: string | null };
  academicYears: { id: string; name: string; startDate: string; endDate: string; isCurrent: boolean }[];
}

interface SessionItem {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  expiresAt: string;
}

export function SettingsView({
  accessToken,
  onNotify,
  onSignOut,
  activeTab,
  onTabChange,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  onSignOut?: () => void;
  activeTab?: SettingsTab;
  onTabChange?: (tab: SettingsTab) => void;
}) {
  const [internalTab, setInternalTab] = useState<Tab>(activeTab ?? 'PREFERENCES');
  const tab = activeTab ?? internalTab;
  const setTab = useCallback(
    (next: Tab) => {
      if (onTabChange) onTabChange(next);
      else setInternalTab(next);
    },
    [onTabChange],
  );
  const [data, setData] = useState<SettingsData | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [prefs, setPrefs] = useState({
    timezone: 'Asia/Kolkata',
    defaultContactEmail: '',
    defaultContactPhone: '',
    notifyRegistrations: true,
    notifyEvents: true,
    notifyCompetitions: true,
    notifyAchievements: true,
    notifyAnnouncements: true,
  });
  const [account, setAccount] = useState({ fullName: '', mobileNumber: '' });
  const [pwd, setPwd] = useState({ currentPassword: '', newPassword: '' });
  const [yearForm, setYearForm] = useState({ name: '', startDate: '', endDate: '', isCurrent: true });

  const load = useCallback(async () => {
    try {
      const [sRes, sessRes, aRes] = await Promise.all([
        apiRequest<SettingsData>('/school-admin/settings', accessToken),
        apiRequest<{ sessions: SessionItem[] }>('/school-admin/settings/sessions', accessToken),
        apiRequest<{ items: AuditLogItem[] }>('/school-admin/audit-logs?limit=50', accessToken),
      ]);
      setData(sRes);
      setPrefs({
        timezone: sRes.settings.timezone,
        defaultContactEmail: sRes.settings.defaultContactEmail ?? '',
        defaultContactPhone: sRes.settings.defaultContactPhone ?? '',
        notifyRegistrations: sRes.settings.notifyRegistrations,
        notifyEvents: sRes.settings.notifyEvents,
        notifyCompetitions: sRes.settings.notifyCompetitions,
        notifyAchievements: sRes.settings.notifyAchievements,
        notifyAnnouncements: sRes.settings.notifyAnnouncements,
      });
      setAccount({
        fullName: sRes.account.fullName ?? '',
        mobileNumber: sRes.account.mobileNumber ?? '',
      });
      setSessions(sessRes.sessions);
      setAuditLogs(aRes.items);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load settings', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function savePrefs(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/school-admin/settings', accessToken, {
        method: 'PATCH',
        body: JSON.stringify({
          ...prefs,
          defaultContactEmail: prefs.defaultContactEmail || null,
          defaultContactPhone: prefs.defaultContactPhone || null,
        }),
      });
      onNotify('Settings saved', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    }
  }

  async function saveAccount(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/school-admin/settings/account', accessToken, {
        method: 'PATCH',
        body: JSON.stringify(account),
      });
      onNotify('Account updated', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update account', 'error');
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/school-admin/settings/change-password', accessToken, {
        method: 'POST',
        body: JSON.stringify(pwd),
      });
      setPwd({ currentPassword: '', newPassword: '' });
      onNotify('Password changed successfully', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Password change failed', 'error');
    }
  }

  async function createYear(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/school-admin/settings/academic-years', accessToken, {
        method: 'POST',
        body: JSON.stringify(yearForm),
      });
      setYearForm({ name: '', startDate: '', endDate: '', isCurrent: false });
      onNotify('Academic year added', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add academic year', 'error');
    }
  }

  return (
    <div className="sa-panel">
      <div className="sa-tabs sa-rep-tabs">
        {(
          [
            ['PREFERENCES', 'Preferences & Notifications'],
            ['ACADEMIC_YEARS', 'Academic Years'],
            ['ACCOUNT', 'Account & Password'],
            ['SESSIONS', `Active Sessions (${sessions.length})`],
            ['AUDIT_LOGS', `Audit Logs (${auditLogs.length})`],
          ] as [Tab, string][]
        ).map(([k, l]) => (
          <button key={k} type="button" className={`sa-tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>

      {tab === 'PREFERENCES' && (
        <form onSubmit={(e) => void savePrefs(e)}>
          <div className="sa-form-grid">
            <div className="sa-field">
              <label>School Timezone</label>
              <input className="sa-input" value={prefs.timezone} onChange={(e) => setPrefs((p) => ({ ...p, timezone: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Default Contact Email</label>
              <input className="sa-input" type="email" value={prefs.defaultContactEmail} onChange={(e) => setPrefs((p) => ({ ...p, defaultContactEmail: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Default Contact Phone</label>
              <input className="sa-input" value={prefs.defaultContactPhone} onChange={(e) => setPrefs((p) => ({ ...p, defaultContactPhone: e.target.value }))} />
            </div>
          </div>
          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(
              [
                ['notifyRegistrations', 'Registration notifications'],
                ['notifyEvents', 'Event notifications'],
                ['notifyCompetitions', 'Competition notifications'],
                ['notifyAchievements', 'Achievement notifications'],
                ['notifyAnnouncements', 'System announcements'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.88rem' }}>
                <input
                  type="checkbox"
                  checked={prefs[key]}
                  onChange={(e) => setPrefs((p) => ({ ...p, [key]: e.target.checked }))}
                />
                {label}
              </label>
            ))}
          </div>
          <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 14 }}>
            Save Preferences
          </button>
        </form>
      )}

      {tab === 'ACADEMIC_YEARS' && (
        <>
          <form onSubmit={(e) => void createYear(e)} className="sa-form-grid" style={{ marginBottom: 14 }}>
            <input className="sa-input" required placeholder="e.g. 2026-2027" value={yearForm.name} onChange={(e) => setYearForm((y) => ({ ...y, name: e.target.value }))} />
            <input className="sa-input" type="date" required value={yearForm.startDate} onChange={(e) => setYearForm((y) => ({ ...y, startDate: e.target.value }))} />
            <input className="sa-input" type="date" required value={yearForm.endDate} onChange={(e) => setYearForm((y) => ({ ...y, endDate: e.target.value }))} />
            <button type="submit" className="btn btn-primary sa-btn-sm">
              Add Year
            </button>
          </form>
          {data?.academicYears.length ? (
            <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Period</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {data.academicYears.map((y) => (
                  <tr key={y.id}>
                    <td>{y.name}</td>
                    <td>
                      {formatDate(y.startDate)} – {formatDate(y.endDate)}
                    </td>
                    <td>
                      <StatusBadge status={y.isCurrent ? 'ACTIVE' : 'DRAFT'} />
                    </td>
                    <td>
                      {!y.isCurrent && (
                        <button
                          type="button"
                          className="btn btn-secondary sa-btn-sm"
                          onClick={() =>
                            void apiRequest(`/school-admin/settings/academic-years/${y.id}/current`, accessToken, {
                              method: 'PATCH',
                            }).then(() => load())
                          }
                        >
                          Set Current
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          ) : (
            <EmptyState title="No academic years configured" description="Add academic years to organize historical records cleanly." />
          )}
        </>
      )}

      {tab === 'ACCOUNT' && (
        <div className="sa-grid-2">
          <form onSubmit={(e) => void saveAccount(e)}>
            <h4 style={{ marginTop: 0 }}>Account Profile</h4>
            <div className="sa-field">
              <label>Full Name</label>
              <input className="sa-input" value={account.fullName} onChange={(e) => setAccount((a) => ({ ...a, fullName: e.target.value }))} />
            </div>
            <div className="sa-field" style={{ marginTop: 10 }}>
              <label>Mobile Number</label>
              <input className="sa-input" value={account.mobileNumber} onChange={(e) => setAccount((a) => ({ ...a, mobileNumber: e.target.value }))} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 12 }}>
              Update Account
            </button>
          </form>

          <form onSubmit={(e) => void changePassword(e)}>
            <h4 style={{ marginTop: 0 }}>Change Password</h4>
            <div className="sa-field">
              <label>Current Password</label>
              <input className="sa-input" type="password" required value={pwd.currentPassword} onChange={(e) => setPwd((p) => ({ ...p, currentPassword: e.target.value }))} />
            </div>
            <div className="sa-field" style={{ marginTop: 10 }}>
              <label>New Password (min 8 chars)</label>
              <input className="sa-input" type="password" minLength={8} required value={pwd.newPassword} onChange={(e) => setPwd((p) => ({ ...p, newPassword: e.target.value }))} />
            </div>
            <button type="submit" className="btn btn-secondary sa-btn-sm" style={{ marginTop: 12 }}>
              Change Password
            </button>
          </form>
        </div>
      )}

      {tab === 'SESSIONS' && (
        <ActiveSessionsPanel
          accessToken={accessToken}
          onNotify={onNotify}
          onSignedOutEverywhere={onSignOut}
        />
      )}

      {tab === 'AUDIT_LOGS' &&
        (auditLogs.length === 0 ? (
          <EmptyState title="No audit logs yet" description="Sensitive operations are automatically recorded here." />
        ) : (
          <>
            <div className="sa-table-wrap sa-ann-desktop-table">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Entity</th>
                    <th>Summary</th>
                    <th>Actor</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="mono">{log.action}</td>
                      <td>{log.entityType}</td>
                      <td>{log.summary}</td>
                      <td>{log.actorEmail}</td>
                      <td>{new Date(log.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="sa-ann-mobile-list">
              {auditLogs.map((log) => (
                <article key={`m-${log.id}`} className="sa-ann-card">
                  <div className="sa-ann-card-top">
                    <strong className="mono" style={{ fontSize: '0.86rem', color: '#F5F7F6', overflowWrap: 'anywhere' }}>
                      {log.action}
                    </strong>
                    <span className="tp-tag" style={{ flexShrink: 0 }}>{log.entityType}</span>
                  </div>
                  {log.summary && (
                    <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.45, color: 'rgba(241,245,249,0.88)', overflowWrap: 'anywhere' }}>
                      {log.summary}
                    </p>
                  )}
                  <div className="sa-ann-card-meta">
                    <span>Actor: <strong>{log.actorEmail}</strong></span>
                    <span>{new Date(log.createdAt).toLocaleString()}</span>
                  </div>
                </article>
              ))}
            </div>
          </>
        ))}
    </div>
  );
}
