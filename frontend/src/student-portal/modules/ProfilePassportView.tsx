import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../../school-admin/api';
import { EmptyState, StatusBadge, formatDate } from '../../school-admin/components/ui';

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
  const [skillName, setSkillName] = useState('');
  const [projectForm, setProjectForm] = useState({ title: '', category: 'Science', description: '', externalUrl: '' });
  const [achForm, setAchForm] = useState({ title: '', category: 'ACADEMIC', achievementDate: '', description: '' });
  const [evidenceFileId, setEvidenceFileId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<ProfilePayload>('/student-portal/profile', accessToken);
      setData(res);
      setForm({
        fullName: res.user.fullName ?? '',
        username: res.profile.username ?? '',
        bio: res.profile.bio ?? '',
        city: res.profile.city ?? '',
        mobileNumber: res.user.mobileNumber ?? '',
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load profile', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/student-portal/profile', accessToken, {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      onNotify('Profile saved', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  }

  async function toggleInterest(interest: string) {
    if (!data) return;
    const next = data.interests.includes(interest)
      ? data.interests.filter((i) => i !== interest)
      : [...data.interests, interest];
    await apiRequest('/student-portal/profile/interests', accessToken, {
      method: 'PATCH',
      body: JSON.stringify({ interests: next }),
    });
    await load();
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

  async function addProject(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/student-portal/passport/projects', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          ...projectForm,
          externalUrl: projectForm.externalUrl || undefined,
        }),
      });
      setProjectForm({ title: '', category: 'Science', description: '', externalUrl: '' });
      onNotify('Project added to Talent Passport', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add project', 'error');
    }
  }

  async function submitAchievement(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/student-portal/passport/achievements', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          ...achForm,
          evidenceFileId: evidenceFileId ?? undefined,
        }),
      });
      setAchForm({ title: '', category: 'ACADEMIC', achievementDate: '', description: '' });
      setEvidenceFileId(null);
      onNotify('Achievement submitted for verification (Pending)', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to submit achievement', 'error');
    }
  }

  async function uploadEvidence(file: File | undefined) {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'ACHIEVEMENT_EVIDENCE');
      const saved = await apiRequest<{ id: string }>('/files/upload', accessToken, { method: 'POST', body: fd });
      setEvidenceFileId(saved.id);
      onNotify('Evidence attached', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed', 'error');
    }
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
              <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 12 }}>Save Profile</button>
            </form>
          </div>

          <div className="sa-panel">
            <h3 className="sa-panel-title" style={{ marginBottom: 8 }}>Interests</h3>
            <div className="st-chip-list">
              {INTEREST_OPTIONS.map((i) => (
                <button
                  key={i}
                  type="button"
                  className={`st-chip ${data.interests.includes(i) ? 'active' : ''}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => void toggleInterest(i)}
                >
                  {i}
                </button>
              ))}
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

      {mode === 'passport' && (
        <>
          <div className="sa-panel">
            <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Projects</h3>
            <form onSubmit={(e) => void addProject(e)} className="sa-form-grid" style={{ marginBottom: 14 }}>
              <input className="sa-input" required placeholder="Project title" value={projectForm.title} onChange={(e) => setProjectForm((p) => ({ ...p, title: e.target.value }))} />
              <input className="sa-input" required placeholder="Category" value={projectForm.category} onChange={(e) => setProjectForm((p) => ({ ...p, category: e.target.value }))} />
              <input className="sa-input" placeholder="External URL (optional)" value={projectForm.externalUrl} onChange={(e) => setProjectForm((p) => ({ ...p, externalUrl: e.target.value }))} />
              <button type="submit" className="btn btn-primary sa-btn-sm">Add Project</button>
            </form>
            {data.projects.length === 0 ? (
              <EmptyState title="No projects yet" description="Showcase your creative and academic projects here." />
            ) : (
              <div className="sa-grid-2">
                {data.projects.map((p) => (
                  <div key={p.id} className="st-post-card">
                    <strong>{p.title}</strong>
                    <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{p.category} · <StatusBadge status={p.visibility} /></div>
                    {p.description && <p style={{ fontSize: '0.84rem' }}>{p.description}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="sa-panel">
            <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Achievements &amp; Evidence Verification</h3>
            <form onSubmit={(e) => void submitAchievement(e)} className="sa-form-grid" style={{ marginBottom: 14 }}>
              <input className="sa-input" required placeholder="Achievement title" value={achForm.title} onChange={(e) => setAchForm((a) => ({ ...a, title: e.target.value }))} />
              <select className="sa-select" value={achForm.category} onChange={(e) => setAchForm((a) => ({ ...a, category: e.target.value }))}>
                <option value="ACADEMIC">Academic</option>
                <option value="SPORTS">Sports</option>
                <option value="CULTURAL">Cultural</option>
                <option value="COMPETITION">Competition</option>
                <option value="PROJECT">Project</option>
                <option value="CLUB">Club</option>
                <option value="EXTERNAL_CERTIFICATE">External Certificate</option>
              </select>
              <input className="sa-input" type="date" required value={achForm.achievementDate} onChange={(e) => setAchForm((a) => ({ ...a, achievementDate: e.target.value }))} />
              <input className="sa-input" type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => void uploadEvidence(e.target.files?.[0])} />
              <button type="submit" className="btn btn-primary sa-btn-sm">Submit for Verification</button>
            </form>
            {data.achievements.length === 0 ? (
              <EmptyState title="No achievements submitted" description="Submitted achievements remain PENDING until reviewed by an authorised verifier." />
            ) : (
              <table className="sa-table">
                <thead><tr><th>Title</th><th>Category</th><th>Date</th><th>Status</th><th>Evidence</th></tr></thead>
                <tbody>
                  {data.achievements.map((a) => (
                    <tr key={a.id}>
                      <td>{a.title}</td>
                      <td>{a.category}</td>
                      <td>{formatDate(a.achievementDate)}</td>
                      <td><StatusBadge status={a.status} /></td>
                      <td>
                        {a.evidenceFileId ? (
                          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${a.evidenceFileId}/download`, accessToken, 'evidence')}>Download</button>
                        ) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="sa-panel">
            <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Issued Certificates</h3>
            {data.certificates.length === 0 ? (
              <EmptyState title="No certificates issued yet" description="Official certificates published by competition organisers appear here." />
            ) : (
              <table className="sa-table">
                <thead><tr><th>Competition</th><th>Award</th><th>Published</th><th>Action</th></tr></thead>
                <tbody>
                  {data.certificates.map((c) => (
                    <tr key={c.id}>
                      <td>{c.competition.name}</td>
                      <td>{c.rankOrAward}</td>
                      <td>{formatDate(c.publishedAt)}</td>
                      <td>
                        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${c.certificateFileId}/download`, accessToken, 'certificate.pdf')}>Download</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </>
  );
}
