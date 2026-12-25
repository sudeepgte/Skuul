import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { StatusBadge, formatDate } from '../../school-admin/components/ui';

interface SettingsData {
  profile: {
    fullName: string | null;
    email: string;
    mobileNumber: string | null;
    bio: string | null;
    employeeId: string | null;
    department: string | null;
    subject: string | null;
    designation: string | null;
    qualification: string | null;
    status: string;
  };
  school: { name: string; code: string; status: string };
  notifications: Record<string, boolean>;
  privacy: Record<string, boolean>;
  sessions: { id: string; userAgent: string | null; ipAddress: string | null; createdAt: string }[];
}

export function SettingsView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [data, setData] = useState<SettingsData | null>(null);
  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [bio, setBio] = useState('');
  const [prefs, setPrefs] = useState<Record<string, boolean>>({});
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<SettingsData>('/teacher-portal/settings', accessToken);
      setData(res);
      setFullName(res.profile.fullName ?? '');
      setMobileNumber(res.profile.mobileNumber ?? '');
      setBio(res.profile.bio ?? '');
      setPrefs({ ...res.notifications, ...res.privacy });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load settings', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/teacher-portal/settings', accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ fullName, mobileNumber, bio, ...prefs }),
      });
      onNotify('Settings saved', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/teacher-portal/settings/change-password', accessToken, {
        method: 'POST',
        body: JSON.stringify(pw),
      });
      setPw({ currentPassword: '', newPassword: '' });
      onNotify('Password updated securely', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to change password', 'error');
    }
  }

  async function revoke(id: string) {
    try {
      await apiRequest(`/teacher-portal/settings/sessions/${id}`, accessToken, { method: 'DELETE' });
      onNotify('Session revoked', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to revoke session', 'error');
    }
  }

  if (!data) return <div className="sa-panel">Loading settings...</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sa-panel">
        <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Official Association (Read-Only)</h3>
        <div style={{ fontSize: '0.88rem' }}>
          <strong>School:</strong> {data.school.name} ({data.school.code}) · <strong>Employee ID:</strong> {data.profile.employeeId ?? '—'} · <strong>Status:</strong> <StatusBadge status={data.profile.status} />
        </div>
      </div>

      <form className="sa-panel" onSubmit={(e) => void saveProfile(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 className="sa-panel-title">Profile, Notifications & Privacy</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div className="sa-field"><label>Full Name</label><input className="sa-input" value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
          <div className="sa-field"><label>Mobile Number</label><input className="sa-input" value={mobileNumber} onChange={(e) => setMobileNumber(e.target.value)} /></div>
        </div>
        <div className="sa-field"><label>Bio</label><textarea className="sa-textarea" value={bio} onChange={(e) => setBio(e.target.value)} /></div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
          {Object.entries(prefs).map(([key, val]) => {
            const label = key
              .replace(/^notify/, 'Notify: ')
              .replace(/^show/, 'Show: ')
              .replace(/([A-Z])/g, ' $1')
              .replace(/:\s+/, ': ')
              .trim();
            return (
              <label key={key} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.86rem' }}>
                <input type="checkbox" checked={val} onChange={(e) => setPrefs((p) => ({ ...p, [key]: e.target.checked }))} />
                <span>{label}</span>
              </label>
            );
          })}
        </div>

        <div><button type="submit" className="btn btn-primary sa-btn-sm">Save Preferences</button></div>
      </form>

      <form className="sa-panel" onSubmit={(e) => void changePassword(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h3 className="sa-panel-title">Change Password</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div className="sa-field"><label>Current Password</label><input type="password" className="sa-input" required value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></div>
          <div className="sa-field"><label>New Password (min 8 chars)</label><input type="password" className="sa-input" required minLength={8} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></div>
        </div>
        <div><button type="submit" className="btn btn-primary sa-btn-sm">Update Password</button></div>
      </form>

      <div className="sa-panel">
        <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Active Sessions ({data.sessions.length})</h3>
        <table className="sa-table">
          <thead><tr><th>Device / Agent</th><th>IP</th><th>Started</th><th>Action</th></tr></thead>
          <tbody>
            {data.sessions.map((s) => (
              <tr key={s.id}>
                <td>{s.userAgent?.slice(0, 60) || 'Browser'}</td>
                <td>{s.ipAddress || '—'}</td>
                <td>{formatDate(s.createdAt)}</td>
                <td><button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void revoke(s.id)}>Revoke</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
