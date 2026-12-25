import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';
import './talent-passport.css';

const SKILL_CATEGORIES = [
  'Programming', 'Science', 'Robotics', 'Mathematics', 'Communication',
  'Leadership', 'Sports', 'Music', 'Art and Design', 'Literature', 'Entrepreneurship', 'Other',
];
const PROFICIENCY_LEVELS = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'];
const PROJECT_CATEGORIES = [
  'Science', 'Technology', 'Robotics', 'Coding', 'Art', 'Research', 'Entrepreneurship', 'Social Impact', 'Other',
];

type Tab = 'OVERVIEW' | 'SKILLS' | 'PROJECTS' | 'ACHIEVEMENTS' | 'CERTIFICATES' | 'MILESTONES' | 'VISIBILITY';

interface SkillRow {
  id: string;
  name: string;
  category: string;
  proficiencyLevel: string;
  description: string | null;
  evidenceFileId: string | null;
  status: string;
  reviewerRemarks: string | null;
  isVerified: boolean;
  verifiedAt: string | null;
  verifiedBy: { id: string; fullName: string | null; role: string } | null;
}

interface ProjectRow {
  id: string;
  title: string;
  category: string;
  description: string | null;
  skillsUsed: string[];
  mediaFileIds: string[];
  externalUrl: string | null;
  githubUrl: string | null;
  teamMembers: string[];
  completedAt: string | null;
  status: 'DRAFT' | 'PUBLISHED';
  visibility: string;
}

interface AchievementRow {
  id: string;
  title: string;
  category: string;
  issuingOrganization: string | null;
  description: string | null;
  status: string;
  achievementDate: string;
  evidenceFileId: string | null;
  reviewerRemarks: string | null;
  verifiedAt: string | null;
  verifications: { id: string; action: string; remarks: string | null; createdAt: string }[];
}

interface PassportPayload {
  user: { id: string; email: string; fullName: string | null };
  school: { id: string; name: string; code: string; city: string | null; board: string | null };
  profile: {
    username: string | null;
    bio: string | null;
    studentClass: string | null;
    section: string | null;
    academicYear: string | null;
    profileVisibility: string;
    projectVisibility: string;
    achievementVisibility: string;
  };
  interests: string[];
  skills: SkillRow[];
  projects: ProjectRow[];
  achievements: AchievementRow[];
  certificates: { id: string; rankOrAward: string; certificateFileId: string; publishedAt: string; competition: { name: string; organiserName: string } }[];
  milestones: { id: string; kind: string; title: string; subject: string; status: string; score: number | null; date: string }[];
  share: { id: string; token: string; createdAt: string; isActive: boolean } | null;
  stats: {
    completionPercent: number;
    totalSkills: number;
    verifiedSkills: number;
    pendingSkills: number;
    totalProjects: number;
    publishedProjects: number;
    totalAchievements: number;
    verifiedAchievements: number;
    pendingAchievements: number;
    totalCertificates: number;
    totalMilestones: number;
  };
}

export function TalentPassportWorkspace({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [data, setData] = useState<PassportPayload | null>(null);
  const [tab, setTab] = useState<Tab>('OVERVIEW');
  const [skillForm, setSkillForm] = useState({ name: '', category: 'Programming', proficiencyLevel: 'INTERMEDIATE', description: '' });
  const [skillEvidenceId, setSkillEvidenceId] = useState<string | null>(null);
  const [editingProject, setEditingProject] = useState<ProjectRow | null>(null);
  const [projectForm, setProjectForm] = useState({
    title: '', category: 'Robotics', description: '', skillsUsed: '', externalUrl: '', githubUrl: '', teamMembers: '', status: 'PUBLISHED', visibility: 'SCHOOL',
  });
  const [projectMediaIds, setProjectMediaIds] = useState<string[]>([]);
  const [achForm, setAchForm] = useState({ title: '', category: 'ACADEMIC', issuingOrganization: '', achievementDate: '', description: '' });
  const [achEvidenceId, setAchEvidenceId] = useState<string | null>(null);
  const [resubmitTarget, setResubmitTarget] = useState<AchievementRow | null>(null);
  const [resubmitDesc, setResubmitDesc] = useState('');
  const [resubmitFileId, setResubmitFileId] = useState<string | null>(null);
  const [vis, setVis] = useState({ profileVisibility: 'SCHOOL', projectVisibility: 'SCHOOL', achievementVisibility: 'SCHOOL' });

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<PassportPayload>('/student-portal/passport', accessToken);
      setData(res);
      setVis({
        profileVisibility: res.profile.profileVisibility,
        projectVisibility: res.profile.projectVisibility,
        achievementVisibility: res.profile.achievementVisibility,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load Talent Passport', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function uploadFile(file: File | undefined, category: string, onDone: (id: string) => void) {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', category);
      const saved = await apiRequest<{ id: string }>('/files/upload', accessToken, { method: 'POST', body: fd });
      onDone(saved.id);
      onNotify('File uploaded securely', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed', 'error');
    }
  }

  async function addSkill(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/student-portal/profile/skills', accessToken, {
        method: 'POST',
        body: JSON.stringify({ ...skillForm, evidenceFileId: skillEvidenceId ?? undefined }),
      });
      setSkillForm({ name: '', category: 'Programming', proficiencyLevel: 'INTERMEDIATE', description: '' });
      setSkillEvidenceId(null);
      onNotify('Skill added to your Talent Passport', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add skill', 'error');
    }
  }

  async function requestSkillVerify(skill: SkillRow) {
    try {
      await apiRequest(`/student-portal/profile/skills/${skill.id}/request-verification`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ evidenceFileId: skill.evidenceFileId ?? undefined }),
      });
      onNotify(`Verification requested for "${skill.name}"`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to request verification', 'error');
    }
  }

  async function deleteSkill(id: string) {
    try {
      await apiRequest(`/student-portal/profile/skills/${id}`, accessToken, { method: 'DELETE' });
      onNotify('Skill removed', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cannot remove skill', 'error');
    }
  }

  function startEditProject(p: ProjectRow) {
    setEditingProject(p);
    setProjectForm({
      title: p.title,
      category: p.category,
      description: p.description ?? '',
      skillsUsed: p.skillsUsed.join(', '),
      externalUrl: p.externalUrl ?? '',
      githubUrl: p.githubUrl ?? '',
      teamMembers: p.teamMembers.join(', '),
      status: p.status,
      visibility: p.visibility,
    });
    setProjectMediaIds(p.mediaFileIds ?? []);
  }

  function resetProjectForm() {
    setEditingProject(null);
    setProjectForm({ title: '', category: 'Robotics', description: '', skillsUsed: '', externalUrl: '', githubUrl: '', teamMembers: '', status: 'PUBLISHED', visibility: 'SCHOOL' });
    setProjectMediaIds([]);
  }

  async function saveProject(e: FormEvent) {
    e.preventDefault();
    const payload = {
      title: projectForm.title.trim(),
      category: projectForm.category,
      description: projectForm.description.trim() || undefined,
      skillsUsed: projectForm.skillsUsed.split(',').map((s) => s.trim()).filter(Boolean),
      teamMembers: projectForm.teamMembers.split(',').map((s) => s.trim()).filter(Boolean),
      externalUrl: projectForm.externalUrl.trim() || undefined,
      githubUrl: projectForm.githubUrl.trim() || undefined,
      mediaFileIds: projectMediaIds,
      status: projectForm.status,
      visibility: projectForm.visibility,
    };
    try {
      if (editingProject) {
        await apiRequest(`/student-portal/passport/projects/${editingProject.id}`, accessToken, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onNotify('Project updated', 'success');
      } else {
        await apiRequest('/student-portal/passport/projects', accessToken, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify('Project saved to Talent Passport', 'success');
      }
      resetProjectForm();
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save project', 'error');
    }
  }

  async function deleteProject(id: string) {
    try {
      await apiRequest(`/student-portal/passport/projects/${id}`, accessToken, { method: 'DELETE' });
      onNotify('Project deleted', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  }

  async function submitAchievement(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/student-portal/passport/achievements', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          ...achForm,
          issuingOrganization: achForm.issuingOrganization.trim() || undefined,
          evidenceFileId: achEvidenceId ?? undefined,
        }),
      });
      setAchForm({ title: '', category: 'ACADEMIC', issuingOrganization: '', achievementDate: '', description: '' });
      setAchEvidenceId(null);
      onNotify('Achievement submitted for verification (Pending)', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Submission failed', 'error');
    }
  }

  async function submitResubmission(e: FormEvent) {
    e.preventDefault();
    if (!resubmitTarget) return;
    try {
      await apiRequest(`/student-portal/passport/achievements/${resubmitTarget.id}/resubmit`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({
          description: resubmitDesc.trim() || undefined,
          evidenceFileId: resubmitFileId ?? undefined,
        }),
      });
      setResubmitTarget(null);
      setResubmitDesc('');
      setResubmitFileId(null);
      onNotify('Achievement resubmitted for verification', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Resubmission failed', 'error');
    }
  }

  async function saveVisibility(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/student-portal/profile', accessToken, {
        method: 'PATCH',
        body: JSON.stringify(vis),
      });
      onNotify('Visibility settings updated', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update visibility', 'error');
    }
  }

  async function generateShare() {
    try {
      await apiRequest('/student-portal/passport/share', accessToken, { method: 'POST' });
      onNotify('Shareable Talent Passport link generated', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to generate share link', 'error');
    }
  }

  async function revokeShare() {
    try {
      await apiRequest('/student-portal/passport/share', accessToken, { method: 'DELETE' });
      onNotify('Shareable link revoked immediately', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to revoke link', 'error');
    }
  }

  if (!data) return <div className="sa-panel">Loading Talent Passport…</div>;

  const initials = (data.user.fullName || 'ST')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const shareUrl = data.share ? `${window.location.origin}/passport/${data.share.token}` : null;

  return (
    <div className="tp-wrap">
      <div className="tp-hero">
        <div className="tp-identity">
          <div className="tp-avatar">{initials}</div>
          <div>
            <h2 className="tp-name">{data.user.fullName || 'Student'}</h2>
            <div className="tp-meta">
              {data.school.name}
              {data.profile.studentClass ? ` · Class ${data.profile.studentClass}` : ''}
              {data.profile.section ? `-${data.profile.section}` : ''}
              {data.profile.academicYear ? ` · ${data.profile.academicYear}` : ''}
            </div>
            {data.profile.bio && <p style={{ fontSize: '0.84rem', color: '#d7e5e5', margin: '6px 0 0' }}>{data.profile.bio}</p>}
          </div>
        </div>
        <div className="tp-completion">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#d7e5e5' }}>
            <span>Passport Completion</span>
            <strong>{data.stats.completionPercent}%</strong>
          </div>
          <div className="tp-bar-track">
            <div className="tp-bar-fill" style={{ width: `${data.stats.completionPercent}%` }} />
          </div>
          <div style={{ fontSize: '0.72rem', color: '#b2c6c5', marginTop: 6 }}>
            Visibility: <StatusBadge status={data.profile.profileVisibility} />
          </div>
        </div>
      </div>

      <div className="tp-kpi-grid">
        <div className="tp-kpi"><div className="tp-kpi-val">{data.stats.totalSkills}</div><div className="tp-kpi-label">Total Skills</div></div>
        <div className="tp-kpi accent"><div className="tp-kpi-val">{data.stats.verifiedSkills}</div><div className="tp-kpi-label">Verified Skills</div></div>
        <div className="tp-kpi"><div className="tp-kpi-val">{data.stats.publishedProjects}</div><div className="tp-kpi-label">Projects</div></div>
        <div className="tp-kpi accent"><div className="tp-kpi-val">{data.stats.verifiedAchievements}</div><div className="tp-kpi-label">Verified Achievements</div></div>
        <div className="tp-kpi"><div className="tp-kpi-val">{data.stats.totalCertificates}</div><div className="tp-kpi-label">Certificates</div></div>
        <div className="tp-kpi"><div className="tp-kpi-val">{data.stats.totalMilestones}</div><div className="tp-kpi-label">Learning Milestones</div></div>
      </div>

      <div className="tp-tabs" role="tablist">
        {(
          [
            ['OVERVIEW', 'Overview'],
            ['SKILLS', `Skills (${data.stats.totalSkills})`],
            ['PROJECTS', `Projects (${data.stats.totalProjects})`],
            ['ACHIEVEMENTS', `Achievements (${data.stats.totalAchievements})`],
            ['CERTIFICATES', `Certificates (${data.stats.totalCertificates})`],
            ['MILESTONES', `Milestones (${data.stats.totalMilestones})`],
            ['VISIBILITY', 'Visibility & Share'],
          ] as [Tab, string][]
        ).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={`tp-tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'OVERVIEW' && (
        <div className="sa-grid-2">
          <div className="sa-panel">
            <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Verified &amp; Pending Skills</h3>
            {data.skills.length === 0 ? (
              <EmptyState title="No skills yet" description="Add skills in the Skills tab and request teacher verification." />
            ) : (
              <div className="tp-tag-row">
                {data.skills.map((s) => (
                  <span key={s.id} className="tp-tag">
                    {s.name} · <StatusBadge status={s.status} />
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="sa-panel">
            <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Recent Achievements</h3>
            {data.achievements.length === 0 ? (
              <EmptyState title="No achievements yet" description="Submit achievements with evidence for verification." />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {data.achievements.slice(0, 4).map((a) => (
                  <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem' }}>
                    <span><strong>{a.title}</strong> · {formatDate(a.achievementDate)}</span>
                    <StatusBadge status={a.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'SKILLS' && (
        <div className="sa-panel">
          <h3 className="sa-panel-title" style={{ marginBottom: 12 }}>Add Skill</h3>
          <form onSubmit={(e) => void addSkill(e)} className="sa-form-grid" style={{ marginBottom: 16 }}>
            <input className="sa-input" required placeholder="Skill name (e.g. Python)" value={skillForm.name} onChange={(e) => setSkillForm((f) => ({ ...f, name: e.target.value }))} />
            <select className="sa-select" value={skillForm.category} onChange={(e) => setSkillForm((f) => ({ ...f, category: e.target.value }))}>
              {SKILL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select className="sa-select" value={skillForm.proficiencyLevel} onChange={(e) => setSkillForm((f) => ({ ...f, proficiencyLevel: e.target.value }))}>
              {PROFICIENCY_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
            <input className="sa-input" placeholder="Short description (optional)" value={skillForm.description} onChange={(e) => setSkillForm((f) => ({ ...f, description: e.target.value }))} />
            <input className="sa-input" type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => void uploadFile(e.target.files?.[0], 'ACHIEVEMENT_EVIDENCE', setSkillEvidenceId)} />
            <button type="submit" className="btn btn-primary sa-btn-sm">Add Skill</button>
          </form>

          {data.skills.length === 0 ? (
            <EmptyState title="No skills added" description="Add your first skill and submit it for teacher verification." />
          ) : (
            <div className="tp-card-grid">
              {data.skills.map((s) => (
                <div key={s.id} className="tp-card">
                  <div className="tp-card-head">
                    <div>
                      <strong>{s.name}</strong>
                      <div style={{ fontSize: '0.76rem', color: '#b2c6c5' }}>{s.category} · {s.proficiencyLevel}</div>
                    </div>
                    <StatusBadge status={s.status} />
                  </div>
                  {s.description && <p style={{ fontSize: '0.82rem', margin: 0 }}>{s.description}</p>}
                  {s.verifiedAt && (
                    <div style={{ fontSize: '0.74rem', color: '#35c99a' }}>
                      Verified by {s.verifiedBy?.fullName || 'Authorized Reviewer'} · {formatDate(s.verifiedAt)}
                    </div>
                  )}
                  {s.reviewerRemarks && <div className="tp-remarks">Remarks: {s.reviewerRemarks}</div>}
                  <div className="tp-card-actions">
                    {s.evidenceFileId && (
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${s.evidenceFileId}/download`, accessToken, 'skill-evidence')}>Evidence</button>
                    )}
                    {!s.isVerified && s.status !== 'PENDING' && (
                      <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void requestSkillVerify(s)}>
                        Request Verification
                      </button>
                    )}
                    {!s.isVerified && (
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void deleteSkill(s.id)}>
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'PROJECTS' && (
        <div className="sa-panel">
          <h3 className="sa-panel-title" style={{ marginBottom: 12 }}>
            {editingProject ? `Edit Project: ${editingProject.title}` : 'Add Project'}
          </h3>
          <form onSubmit={(e) => void saveProject(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
            <div className="sa-form-grid">
              <input className="sa-input" required placeholder="Project title" value={projectForm.title} onChange={(e) => setProjectForm((p) => ({ ...p, title: e.target.value }))} />
              <select className="sa-select" value={projectForm.category} onChange={(e) => setProjectForm((p) => ({ ...p, category: e.target.value }))}>
                {PROJECT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select className="sa-select" value={projectForm.status} onChange={(e) => setProjectForm((p) => ({ ...p, status: e.target.value }))}>
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft</option>
              </select>
              <select className="sa-select" value={projectForm.visibility} onChange={(e) => setProjectForm((p) => ({ ...p, visibility: e.target.value }))}>
                <option value="SCHOOL">School Only</option>
                <option value="PUBLIC">Public</option>
                <option value="PRIVATE">Private</option>
              </select>
              <input className="sa-input" placeholder="Skills/tech (comma separated)" value={projectForm.skillsUsed} onChange={(e) => setProjectForm((p) => ({ ...p, skillsUsed: e.target.value }))} />
              <input className="sa-input" placeholder="Live URL (optional)" value={projectForm.externalUrl} onChange={(e) => setProjectForm((p) => ({ ...p, externalUrl: e.target.value }))} />
              <input className="sa-input" placeholder="GitHub URL (optional)" value={projectForm.githubUrl} onChange={(e) => setProjectForm((p) => ({ ...p, githubUrl: e.target.value }))} />
              <input className="sa-input" placeholder="Team members (comma separated)" value={projectForm.teamMembers} onChange={(e) => setProjectForm((p) => ({ ...p, teamMembers: e.target.value }))} />
            </div>
            <textarea className="sa-textarea" placeholder="Project description" value={projectForm.description} onChange={(e) => setProjectForm((p) => ({ ...p, description: e.target.value }))} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              <input className="sa-input" style={{ maxWidth: 280 }} type="file" accept=".png,.jpg,.jpeg,.webp" onChange={(e) => void uploadFile(e.target.files?.[0], 'PROJECT_IMAGE', (id) => setProjectMediaIds((prev) => [...prev, id]))} />
              {projectMediaIds.length > 0 && <span style={{ fontSize: '0.78rem', color: '#35c99a' }}>{projectMediaIds.length} image(s) attached</span>}
              <button type="submit" className="btn btn-primary sa-btn-sm">{editingProject ? 'Save Changes' : 'Save Project'}</button>
              {editingProject && <button type="button" className="btn btn-secondary sa-btn-sm" onClick={resetProjectForm}>Cancel</button>}
            </div>
          </form>

          {data.projects.length === 0 ? (
            <EmptyState title="No projects yet" description="Showcase your robotics, coding, science, and creative projects." />
          ) : (
            <div className="tp-card-grid">
              {data.projects.map((p) => (
                <div key={p.id} className="tp-card">
                  <div className="tp-card-head">
                    <div>
                      <strong>{p.title}</strong>
                      <div style={{ fontSize: '0.76rem', color: '#b2c6c5' }}>{p.category} · {p.status}</div>
                    </div>
                    <StatusBadge status={p.visibility} />
                  </div>
                  {p.description && <p style={{ fontSize: '0.82rem', margin: 0 }}>{p.description}</p>}
                  {p.skillsUsed.length > 0 && (
                    <div className="tp-tag-row">{p.skillsUsed.map((sk) => <span key={sk} className="tp-tag">{sk}</span>)}</div>
                  )}
                  <div className="tp-card-actions">
                    {p.externalUrl && <a href={p.externalUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm">Live Link</a>}
                    {p.githubUrl && <a href={p.githubUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm">GitHub</a>}
                    <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => startEditProject(p)}>Edit</button>
                    <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void deleteProject(p.id)}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'ACHIEVEMENTS' && (
        <div className="sa-panel">
          <h3 className="sa-panel-title" style={{ marginBottom: 12 }}>Submit Achievement for Verification</h3>
          <form onSubmit={(e) => void submitAchievement(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
            <div className="sa-form-grid">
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
              <input className="sa-input" placeholder="Issuing organization (optional)" value={achForm.issuingOrganization} onChange={(e) => setAchForm((a) => ({ ...a, issuingOrganization: e.target.value }))} />
              <input className="sa-input" type="date" required value={achForm.achievementDate} onChange={(e) => setAchForm((a) => ({ ...a, achievementDate: e.target.value }))} />
            </div>
            <textarea className="sa-textarea" placeholder="Description" value={achForm.description} onChange={(e) => setAchForm((a) => ({ ...a, description: e.target.value }))} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              <input className="sa-input" style={{ maxWidth: 280 }} type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => void uploadFile(e.target.files?.[0], 'ACHIEVEMENT_EVIDENCE', setAchEvidenceId)} />
              {achEvidenceId && <span style={{ fontSize: '0.78rem', color: '#35c99a' }}>Evidence attached</span>}
              <button type="submit" className="btn btn-primary sa-btn-sm">Submit for Verification</button>
            </div>
          </form>

          {data.achievements.length === 0 ? (
            <EmptyState title="No achievements submitted" description="Submitted achievements remain PENDING until reviewed by an authorised verifier." />
          ) : (
            <div className="tp-card-grid">
              {data.achievements.map((a) => (
                <div key={a.id} className="tp-card">
                  <div className="tp-card-head">
                    <div>
                      <strong>{a.title}</strong>
                      <div style={{ fontSize: '0.76rem', color: '#b2c6c5' }}>
                        {a.category}{a.issuingOrganization ? ` · ${a.issuingOrganization}` : ''} · {formatDate(a.achievementDate)}
                      </div>
                    </div>
                    <StatusBadge status={a.status} />
                  </div>
                  {a.description && <p style={{ fontSize: '0.82rem', margin: 0 }}>{a.description}</p>}
                  {a.reviewerRemarks && <div className="tp-remarks">Remarks: {a.reviewerRemarks}</div>}
                  <div className="tp-card-actions">
                    {a.evidenceFileId && (
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${a.evidenceFileId}/download`, accessToken, 'evidence')}>Download Evidence</button>
                    )}
                    {a.status !== 'VERIFIED' && (
                      <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => { setResubmitTarget(a); setResubmitDesc(a.description ?? ''); }}>
                        Resubmit
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'CERTIFICATES' && (
        <div className="sa-panel">
          <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Issued Certificates</h3>
          {data.certificates.length === 0 ? (
            <EmptyState title="No certificates issued yet" description="Official certificates published by competition organisers appear here." />
          ) : (
            <table className="sa-table">
              <thead><tr><th>Competition</th><th>Organiser</th><th>Award</th><th>Published</th><th>Action</th></tr></thead>
              <tbody>
                {data.certificates.map((c) => (
                  <tr key={c.id}>
                    <td>{c.competition.name}</td>
                    <td>{c.competition.organiserName}</td>
                    <td>{c.rankOrAward}</td>
                    <td>{formatDate(c.publishedAt)}</td>
                    <td><button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${c.certificateFileId}/download`, accessToken, 'certificate.pdf')}>Download</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'MILESTONES' && (
        <div className="sa-panel">
          <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Learning Milestones</h3>
          {data.milestones.length === 0 ? (
            <EmptyState title="No learning milestones yet" description="Completed assignments and quizzes from Learning Hub appear here automatically." />
          ) : (
            <table className="sa-table">
              <thead><tr><th>Type</th><th>Title</th><th>Subject</th><th>Score</th><th>Status</th><th>Date</th></tr></thead>
              <tbody>
                {data.milestones.map((m) => (
                  <tr key={m.id}>
                    <td>{m.kind}</td>
                    <td>{m.title}</td>
                    <td>{m.subject}</td>
                    <td>{m.score !== null ? m.score : '—'}</td>
                    <td><StatusBadge status={m.status} /></td>
                    <td>{formatDate(m.date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'VISIBILITY' && (
        <div className="sa-grid-2">
          <form className="sa-panel" onSubmit={(e) => void saveVisibility(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h3 className="sa-panel-title">Portfolio Visibility</h3>
            <div className="sa-field">
              <label>Profile Visibility</label>
              <select className="sa-select" value={vis.profileVisibility} onChange={(e) => setVis((v) => ({ ...v, profileVisibility: e.target.value }))}>
                <option value="PRIVATE">Private (Only You)</option>
                <option value="SCHOOL">School Only</option>
                <option value="PUBLIC">Public (Shareable)</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Default Project Visibility</label>
              <select className="sa-select" value={vis.projectVisibility} onChange={(e) => setVis((v) => ({ ...v, projectVisibility: e.target.value }))}>
                <option value="PRIVATE">Private</option>
                <option value="SCHOOL">School Only</option>
                <option value="PUBLIC">Public</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Achievement Visibility</label>
              <select className="sa-select" value={vis.achievementVisibility} onChange={(e) => setVis((v) => ({ ...v, achievementVisibility: e.target.value }))}>
                <option value="PRIVATE">Private</option>
                <option value="SCHOOL">School Only</option>
                <option value="PUBLIC">Public</option>
              </select>
            </div>
            <div><button type="submit" className="btn btn-primary sa-btn-sm">Save Visibility Settings</button></div>
          </form>

          <div className="sa-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h3 className="sa-panel-title">Shareable Talent Passport</h3>
            <p style={{ fontSize: '0.84rem', color: '#b2c6c5', margin: 0 }}>
              Share links expose only your permitted public profile, verified skills, public projects, and verified achievements. Private documents, email, phone, and admission number are never shown.
            </p>
            {shareUrl ? (
              <div className="tp-share-box">
                <code style={{ fontSize: '0.78rem', wordBreak: 'break-all' }}>{shareUrl}</code>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-secondary sa-btn-sm"
                    onClick={() => {
                      void navigator.clipboard?.writeText(shareUrl);
                      onNotify('Share link copied', 'success');
                    }}
                  >
                    Copy Link
                  </button>
                  <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void revokeShare()}>
                    Revoke Link
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void generateShare()}>
                  Generate Share Link
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {resubmitTarget && (
        <Modal title={`Resubmit Achievement: ${resubmitTarget.title}`} onClose={() => setResubmitTarget(null)}>
          <form onSubmit={(e) => void submitResubmission(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sa-field">
              <label>Updated Description</label>
              <textarea className="sa-textarea" value={resubmitDesc} onChange={(e) => setResubmitDesc(e.target.value)} />
            </div>
            <div className="sa-field">
              <label>Upload Updated Evidence (optional)</label>
              <input className="sa-input" type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => void uploadFile(e.target.files?.[0], 'ACHIEVEMENT_EVIDENCE', setResubmitFileId)} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Resubmit for Verification</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
