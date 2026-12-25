import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, StatusBadge } from '../../school-admin/components/ui';
import { TalentPassportWorkspace } from './TalentPassportWorkspace';

const INTEREST_OPTIONS = ['Science', 'Technology', 'Robotics', 'Sports', 'Music', 'Dance', 'Art', 'Literature'];

interface ProfilePayload {
  user: { id: string; email: string; fullName: string | null; mobileNumber: string | null };
  school: { id: string; name: string; code: string; city: string | null; board: string | null };
  profile: {
    username: string | null;
    bio: string | null;
    city: string | null;
    dateOfBirth: string | null;
    admissionNumber: string | null;
    studentClass: string | null;
    section: string | null;
    academicYear: string | null;
    status: string;
    profileVisibility: string;
    projectVisibility: string;
    achievementVisibility: string;
  };
  interests: string[];
  skills: { id: string; name: string; description: string | null; isVerified: boolean }[];
  projects: { id: string; title: string; category: string; description: string | null; visibility: string; externalUrl: string | null }[];
  achievements: { id: string; title: string; category: string; status: string; achievementDate: string; evidenceFileId: string | null }[];
  certificates: { id: string; rankOrAward: string; certificateFileId: string; publishedAt: string; competition: { name: string; organiserName: string } }[];
}

export function ProfilePassportView({
  accessToken,
  mode,
  onNotify,
}: {
  accessToken: string;
  mode: 'profile' | 'passport';
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [data, setData] = useState<ProfilePayload | null>(null);
  const [form, setForm] = useState({ fullName: '', username: '', bio: '', city: '', mobileNumber: '' });
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [savingProfile, setSavingProfile] = useState(false);
  const [skillName, setSkillName] = useState('');

  const load = useCallback(async (syncForm = false) => {
    try {
      const res = await apiRequest<ProfilePayload>('/student-portal/profile', accessToken);
      setData(res);
      if (syncForm) {
        setForm({
          fullName: res.user.fullName ?? '',
          username: res.profile.username ?? '',
          bio: res.profile.bio ?? '',
          city: res.profile.city ?? '',
          mobileNumber: res.user.mobileNumber ?? '',
        });
        setSelectedInterests(res.interests ?? []);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load profile', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load(true);
  }, [load]);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    if (savingProfile) return;
    try {
      setSavingProfile(true);
      const [profileRes, interestsRes] = await Promise.all([
        apiRequest<ProfilePayload>('/student-portal/profile', accessToken, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: form.fullName.trim(),
            username: form.username.trim(),
            bio: form.bio.trim(),
            city: form.city.trim(),
            mobileNumber: form.mobileNumber.trim(),
          }),
        }),
        apiRequest<{ interests: string[] }>('/student-portal/profile/interests', accessToken, {
          method: 'PATCH',
          body: JSON.stringify({ interests: selectedInterests }),
        }),
      ]);
      const savedInterests = interestsRes.interests ?? selectedInterests;
      setData({ ...profileRes, interests: savedInterests });
      setForm({
        fullName: profileRes.user.fullName ?? '',
        username: profileRes.profile.username ?? '',
        bio: profileRes.profile.bio ?? '',
        city: profileRes.profile.city ?? '',
        mobileNumber: profileRes.user.mobileNumber ?? '',
      });
      setSelectedInterests(savedInterests);
      onNotify('Profile and interests saved', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  function toggleInterest(interest: string) {
    setSelectedInterests((prev) =>
      prev.includes(interest) ? prev.filter((item) => item !== interest) : [...prev, interest],
    );
  }

  async function addSkill(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/student-portal/profile/skills', accessToken, {
        method: 'POST',
        body: JSON.stringify({ name: skillName }),
      });
      setSkillName('');
      onNotify('Self-declared skill added (unverified)', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add skill', 'error');
    }
  }

  if (mode === 'passport') {
    return <TalentPassportWorkspace accessToken={accessToken} onNotify={onNotify} />;
  }

  if (!data) return <div className="sa-panel">Loading...</div>;

  return (
    <>
      {mode === 'profile' && (
        <>
          <div className="sa-panel">
            <h3 className="sa-panel-title" style={{ marginBottom: 12 }}>Official School Identity (School-Managed, Read-Only)</h3>
            <div className="sa-grid-2" style={{ fontSize: '0.88rem' }}>
              <div><strong>School:</strong> {data.school.name} ({data.school.code})</div>
              <div><strong>Admission No.:</strong> <span className="mono">{data.profile.admissionNumber ?? '-'}</span></div>
              <div><strong>Class / Section:</strong> {data.profile.studentClass ?? '-'} {data.profile.section ? `- ${data.profile.section}` : ''}</div>
              <div><strong>Academic Year:</strong> {data.profile.academicYear ?? '-'}</div>
            </div>
          </div>

          <div className="sa-panel">
            <h3 className="sa-panel-title" style={{ marginBottom: 12 }}>Personal Information</h3>
            <form onSubmit={(e) => void saveProfile(e)}>
              <div className="sa-form-grid">
                <div className="sa-field"><label>Full Name</label><input className="sa-input" value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} /></div>
                <div className="sa-field"><label>Username</label><input className="sa-input" value={form.username} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} /></div>
                <div className="sa-field"><label>City</label><input className="sa-input" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} /></div>
                <div className="sa-field"><label>Mobile</label><input className="sa-input" value={form.mobileNumber} onChange={(e) => setForm((f) => ({ ...f, mobileNumber: e.target.value }))} /></div>
              </div>
              <div className="sa-field" style={{ marginTop: 10 }}>
                <label>Bio</label>
                <textarea className="sa-textarea" value={form.bio} onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))} />
              </div>
              <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 12 }} disabled={savingProfile}>
                {savingProfile ? 'Saving…' : 'Save Profile'}
              </button>
            </form>
          </div>

          <div className="sa-panel">
            <h3 className="sa-panel-title" style={{ marginBottom: 8 }}>Interests</h3>
            <div className="st-chip-list">
              {INTEREST_OPTIONS.map((i) => {
                const isSelected = selectedInterests.includes(i);
                return (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={isSelected}
                    className={`st-chip ${isSelected ? 'active' : ''}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => toggleInterest(i)}
                  >
                    {i}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      <div className="sa-panel">
        <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Skills (Self-Declared vs Verified)</h3>
        <form onSubmit={(e) => void addSkill(e)} className="sa-toolbar">
          <input
            className="sa-input"
            style={{ flex: '1 1 260px', maxWidth: 380, minWidth: 0 }}
            required
            placeholder="Add a skill (e.g. Python, Robotics)"
            value={skillName}
            onChange={(e) => setSkillName(e.target.value)}
          />
          <button type="submit" className="btn btn-primary sa-btn-sm">Add Skill</button>
        </form>
        {data.skills.length === 0 ? (
          <EmptyState title="No skills added" description="Add skills to build your Talent Passport. Self-declared skills stay unverified until reviewed." />
        ) : (
          <div className="st-chip-list">
            {data.skills.map((s) => (
              <span key={s.id} className="st-chip">
                {s.name} <StatusBadge status={s.isVerified ? 'VERIFIED' : 'PENDING'} />
              </span>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
