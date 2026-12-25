import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, StatusBadge, formatDate } from '../../school-admin/components/ui';

interface SettingsPayload {
  privacy: { profileVisibility: string; projectVisibility: string; achievementVisibility: string };
  notifications: Record<string, boolean>;
  schoolInfo: {
    schoolName: string;
    schoolCode: string;
    admissionNumber: string | null;
    studentClass: string | null;
    section: string | null;
    academicYear: string | null;
    status: string;
  };
  consents: { id: string; consentType: string; status: string; consentVersion: string; submittedAt: string | null }[];
  sessions: { id: string; userAgent: string | null; ipAddress: string | null; createdAt: string }[];
}

export function StudentSettingsView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [privacy, setPrivacy] = useState({ profileVisibility: 'SCHOOL', projectVisibility: 'SCHOOL', achievementVisibility: 'SCHOOL' });
  const [notifs, setNotifs] = useState<Record<string, boolean>>({});
  const [pwd, setPwd] = useState({ currentPassword: '', newPassword: '' });

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<SettingsPayload>('/student-portal/settings', accessToken);
      setData(res);
      setPrivacy(res.privacy);
      setNotifs(res.notifications);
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
      await apiRequest('/student-portal/settings', accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ ...privacy, ...notifs }),
      });
      onNotify('Settings updated', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/student-portal/settings/change-password', accessToken, {
        method: 'POST',
        body: JSON.stringify(pwd),
      });
      setPwd({ currentPassword: '', newPassword: '' });
      onNotify('Password changed', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Password change failed', 'error');
    }
  }

  if (!data) return <div className="sa-panel">Loading settings...</div>;

  return (
    <>
      <div className="sa-panel">
        <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>School Information (Read-Only)</h3>
        <div className="sa-grid-2" style={{ fontSize: '0.88rem' }}>
          <div><strong>School:</strong> {data.schoolInfo.schoolName} ({data.schoolInfo.schoolCode})</div>
          <div><strong>Admission No.:</strong> <span className="mono">{data.schoolInfo.admissionNumber ?? '-'}</span></div>
          <div><strong>Class / Section:</strong> {data.schoolInfo.studentClass ?? '-'} {data.schoolInfo.section ?? ''}</div>
          <div><strong>Status:</strong> <StatusBadge status={data.schoolInfo.status} /></div>
        </div>
      </div>

      <div className="sa-panel">
        <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Privacy &amp; Notification Preferences</h3>
        <form onSubmit={(e) => void savePrefs(e)}>
          <div className="sa-form-grid">
            <div className="sa-field">
              <label>Profile Visibility</label>
              <select className="sa-select" value={privacy.profileVisibility} onChange={(e) => setPrivacy((p) => ({ ...p, profileVisibility: e.target.value }))}>
                <option value="SCHOOL">School Only</option>
                <option value="PUBLIC">Public</option>
                <option value="PRIVATE">Private</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Project Visibility</label>
              <select className="sa-select" value={privacy.projectVisibility} onChange={(e) => setPrivacy((p) => ({ ...p, projectVisibility: e.target.value }))}>
                <option value="SCHOOL">School Only</option>
                <option value="PUBLIC">Public</option>
                <option value="PRIVATE">Private</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Achievement Visibility</label>
              <select className="sa-select" value={privacy.achievementVisibility} onChange={(e) => setPrivacy((p) => ({ ...p, achievementVisibility: e.target.value }))}>
                <option value="SCHOOL">School Only</option>
                <option value="PUBLIC">Public</option>
                <option value="PRIVATE">Private</option>
              </select>
            </div>
          </div>
          <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 6 }}>
            {Object.entries(notifs).map(([key, val]) => (
              <label key={key} style={{ display: 'flex', gap: 8, fontSize: '0.84rem' }}>
                <input type="checkbox" checked={val} onChange={(e) => setNotifs((n) => ({ ...n, [key]: e.target.checked }))} />
                {key.replace(/^notify/, '').replace(/([A-Z])/g, ' $1').trim()}
              </label>
            ))}
          </div>
          <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 12 }}>Save Preferences</button>
        </form>
      </div>

      <div className="sa-grid-2">
        <div className="sa-panel">
          <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Parent/Guardian Consent Status</h3>
          {data.consents.length === 0 ? (
            <EmptyState title="No consent records" description="Required consents are recorded during registration and parent verification." />
          ) : (
            <table className="sa-table">
              <thead><tr><th>Type</th><th>Version</th><th>Status</th><th>Date</th></tr></thead>
              <tbody>
                {data.consents.map((c) => (
                  <tr key={c.id}>
                    <td>{c.consentType.replace(/_/g, ' ')}</td>
                    <td className="mono">v{c.consentVersion}</td>
                    <td><StatusBadge status={c.status} /></td>
                    <td>{formatDate(c.submittedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="sa-panel">
          <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Change Password</h3>
          <form onSubmit={(e) => void changePassword(e)}>
            <div className="sa-field"><label>Current Password</label><input className="sa-input" type="password" required value={pwd.currentPassword} onChange={(e) => setPwd((p) => ({ ...p, currentPassword: e.target.value }))} /></div>
            <div className="sa-field" style={{ marginTop: 8 }}><label>New Password (min 8 chars)</label><input className="sa-input" type="password" minLength={8} required value={pwd.newPassword} onChange={(e) => setPwd((p) => ({ ...p, newPassword: e.target.value }))} /></div>
            <button type="submit" className="btn btn-secondary sa-btn-sm" style={{ marginTop: 10 }}>Update Password</button>
          </form>
        </div>
      </div>

      <div className="sa-panel">
        <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Active Sessions ({data.sessions.length})</h3>
        <table className="sa-table">
          <thead><tr><th>Device</th><th>IP</th><th>Created</th><th>Action</th></tr></thead>
          <tbody>
            {data.sessions.map((s) => (
              <tr key={s.id}>
                <td>{s.userAgent || 'Browser'}</td>
                <td className="mono">{s.ipAddress || '-'}</td>
                <td>{formatDate(s.createdAt)}</td>
                <td>
                  <button
                    type="button"
                    className="btn btn-secondary sa-btn-sm"
                    onClick={() =>
                      void apiRequest(`/student-portal/settings/sessions/${s.id}`, accessToken, { method: 'DELETE' }).then(() => load())
                    }
                  >
                    Revoke
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
