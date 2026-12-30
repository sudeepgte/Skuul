import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';
import { AuthFileThumb } from './skillfolio/AuthFileThumb';
import { SkillfolioProjectWizard } from './skillfolio/SkillfolioProjectWizard';
import {
  AchievementsTab,
  BadgesTab,
  CertificatesTab,
  PortfolioPreviewTab,
  VerificationHistoryTab,
  type HistoryEntry,
} from './skillfolio/SkillfolioSecondaryTabs';
import {
  PROFICIENCY_LEVELS,
  VISIBILITY_OPTIONS,
  type DisputeRow,
  type ProjectRow,
  type SkillRow,
  type SkillfolioOverviewPayload,
  type SkillfolioTab,
} from './skillfolio/skillfolio.types';
import './skillfolio/skillfolio.css';
import './talent-passport.css';

const TABS: { key: SkillfolioTab; label: string }[] = [
  { key: 'OVERVIEW', label: 'Overview' },
  { key: 'SKILLS', label: 'My Skills' },
  { key: 'PROJECTS', label: 'My Projects' },
  { key: 'CERTIFICATES', label: 'My Certificates' },
  { key: 'ACHIEVEMENTS', label: 'My Achievements' },
  { key: 'BADGES', label: 'My Badges' },
  { key: 'PORTFOLIO', label: 'Portfolio & Share' },
  { key: 'HISTORY', label: 'Verification History' },
  { key: 'SETTINGS', label: 'Settings & Privacy' },
];

export function TalentPassportWorkspace({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [overview, setOverview] = useState<SkillfolioOverviewPayload | null>(null);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [disputes, setDisputes] = useState<DisputeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<SkillfolioTab>('OVERVIEW');

  // Project wizard state & draft recovery via URL param (?projectDraftId=...)
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardProject, setWizardProject] = useState<ProjectRow | null>(null);
  const [socialImportOpen, setSocialImportOpen] = useState(false);
  const [importForm, setImportForm] = useState({
    postId: '',
    mode: 'CREATE_NEW' as 'CREATE_NEW' | 'LINK_EXISTING',
    existingProjectId: '',
    title: '',
    category: 'Technology',
  });

  // Profile intro / career interests edit modal
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    bio: '',
    interestsText: '',
    careerInterestsText: '',
  });

  // Skill Add & Edit state
  const [skillForm, setSkillForm] = useState({
    name: '',
    category: '',
    proficiencyLevel: 'INTERMEDIATE',
    experienceDuration: '',
    relatedSubject: '',
    relatedProjectId: '',
    evidenceUrl: '',
    evidenceFileId: '',
    visibility: 'SCHOOL',
    description: '',
    declarationAccepted: false,
    requestVerification: false,
  });
  const [editingSkill, setEditingSkill] = useState<SkillRow | null>(null);

  const load = useCallback(async () => {
    try {
      const [ov, hist] = await Promise.all([
        apiRequest<SkillfolioOverviewPayload>('/skillfolio/student/overview', accessToken),
        apiRequest<{ entries: HistoryEntry[]; disputes: DisputeRow[] }>(
          '/skillfolio/student/verification-history',
          accessToken,
        ),
      ]);
      setOverview(ov);
      setHistoryEntries(hist.entries);
      setDisputes(hist.disputes);
      setSkillForm((prev) => ({
        ...prev,
        category: prev.category || ov.taxonomy.skillCategories[0]?.name || 'Programming and Technology',
      }));

      const draftParam = new URLSearchParams(window.location.search).get('projectDraftId');
      if (draftParam) {
        const matched = ov.projects.find((p) => p.id === draftParam);
        if (matched) {
          setTab('PROJECTS');
          setWizardProject(matched);
          setWizardOpen(true);
        }
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load Skillfolio', 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function uploadSkillEvidence(file: File | undefined) {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'SKILL_EVIDENCE');
      const saved = await apiRequest<{ id: string }>('/files/upload', accessToken, { method: 'POST', body: fd });
      setSkillForm((f) => ({ ...f, evidenceFileId: saved.id }));
      onNotify('Skill evidence uploaded securely', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed', 'error');
    }
  }

  function resetSkillForm(defaultCat: string) {
    setEditingSkill(null);
    setSkillForm({
      name: '',
      category: defaultCat,
      proficiencyLevel: 'INTERMEDIATE',
      experienceDuration: '',
      relatedSubject: '',
      relatedProjectId: '',
      evidenceUrl: '',
      evidenceFileId: '',
      visibility: overview?.profile.profileVisibility || 'SCHOOL',
      description: '',
      declarationAccepted: false,
      requestVerification: false,
    });
  }

  async function saveSkill(e: FormEvent) {
    e.preventDefault();
    if (!skillForm.declarationAccepted) {
      onNotify('Please confirm the skill declaration checkbox', 'error');
      return;
    }
    try {
      const payload = {
        name: skillForm.name.trim(),
        category: skillForm.category,
        proficiencyLevel: skillForm.proficiencyLevel,
        description: skillForm.description.trim() || undefined,
        experienceDuration: skillForm.experienceDuration.trim() || undefined,
        relatedSubject: skillForm.relatedSubject.trim() || undefined,
        relatedProjectId: skillForm.relatedProjectId || undefined,
        evidenceUrl: skillForm.evidenceUrl.trim() || undefined,
        evidenceFileId: skillForm.evidenceFileId || undefined,
        visibility: skillForm.visibility,
        declarationAccepted: skillForm.declarationAccepted,
        requestVerification: skillForm.requestVerification,
      };
      if (editingSkill) {
        await apiRequest(`/skillfolio/student/skills/${editingSkill.id}`, accessToken, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onNotify('Skill updated', 'success');
      } else {
        await apiRequest('/skillfolio/student/skills', accessToken, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify(
          skillForm.requestVerification
            ? 'Skill added and sent for reviewer verification'
            : 'Skill added to your Skillfolio (Self-declared)',
          'success',
        );
      }
      resetSkillForm(overview?.taxonomy.skillCategories[0]?.name || 'Programming and Technology');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save skill', 'error');
    }
  }

  async function requestSkillVerification(skill: SkillRow) {
    try {
      await apiRequest(`/skillfolio/student/skills/${skill.id}/request-verification`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ evidenceFileId: skill.evidenceFileId ?? undefined }),
      });
      onNotify(`Verification requested for "${skill.name}"`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to request verification', 'error');
    }
  }

  async function deleteSkill(id: string) {
    try {
      await apiRequest(`/skillfolio/student/skills/${id}`, accessToken, { method: 'DELETE' });
      onNotify('Skill removed', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cannot remove skill', 'error');
    }
  }

  async function deleteProject(id: string) {
    try {
      await apiRequest(`/skillfolio/student/projects/${id}`, accessToken, { method: 'DELETE' });
      onNotify('Project removed', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  }

  async function submitProjectReview(projectId: string) {
    try {
      await apiRequest(`/skillfolio/student/projects/${projectId}/submit`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ mode: 'SUBMIT_FOR_REVIEW' }),
      });
      onNotify('Project submitted for teacher/school verification', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Submit failed', 'error');
    }
  }

  async function shareProjectToFeed(projectId: string) {
    try {
      await apiRequest(`/skillfolio/student/projects/${projectId}/share-feed`, accessToken, {
        method: 'POST',
      });
      onNotify('Project showcased on Social Feed', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Share to feed failed', 'error');
    }
  }

  async function handleImportSocialPost(e: FormEvent) {
    e.preventDefault();
    try {
      const saved = await apiRequest<ProjectRow>('/skillfolio/student/projects/import-social', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          postId: importForm.postId,
          mode: importForm.mode,
          existingProjectId: importForm.mode === 'LINK_EXISTING' ? importForm.existingProjectId : undefined,
          title: importForm.mode === 'CREATE_NEW' ? importForm.title.trim() || undefined : undefined,
          category: importForm.category,
        }),
      });
      setSocialImportOpen(false);
      onNotify(
        importForm.mode === 'CREATE_NEW'
          ? 'Social post imported as structured project draft — complete details to publish'
          : 'Social post linked to existing project',
        'success',
      );
      await load();
      if (importForm.mode === 'CREATE_NEW') {
        openProjectWizard(saved);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Import failed', 'error');
    }
  }

  async function saveProfileSummary(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/skillfolio/student/portfolio/settings', accessToken, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: profileForm.fullName.trim() || undefined,
          bio: profileForm.bio.trim(),
          interests: profileForm.interestsText.split(',').map((x) => x.trim()).filter(Boolean),
          careerInterests: profileForm.careerInterestsText.split(',').map((x) => x.trim()).filter(Boolean),
        }),
      });
      setEditProfileOpen(false);
      onNotify('Profile summary & career interests saved', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', 'error');
    }
  }

  async function respondRecommendation(id: string, status: 'ACCEPTED' | 'DECLINED') {
    try {
      await apiRequest(`/skillfolio/student/recommendations/${id}/respond`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify(`Recommendation ${status.toLowerCase()}`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  }

  function openProjectWizard(project: ProjectRow | null) {
    setWizardProject(project);
    setWizardOpen(true);
    const url = new URL(window.location.href);
    if (project) {
      url.searchParams.set('projectDraftId', project.id);
    } else {
      url.searchParams.delete('projectDraftId');
    }
    window.history.replaceState({}, '', url.toString());
  }

  if (loading || !overview) {
    return (
      <div className="tp-wrap">
        <div className="tp-page-header">
          <h1 className="tp-page-title">Skillfolio</h1>
          <p className="tp-page-tagline">Your Skills. Your Work. Your Story.</p>
        </div>
        <div className="sa-panel">Loading Skillfolio workspace…</div>
      </div>
    );
  }

  if (wizardOpen) {
    return (
      <SkillfolioProjectWizard
        key={wizardProject?.id ?? 'new-project'}
        accessToken={accessToken}
        overview={overview}
        initialProject={wizardProject}
        onNotify={onNotify}
        onClose={() => {
          setWizardOpen(false);
          setWizardProject(null);
        }}
        onSaved={load}
      />
    );
  }

  const initials = (overview.user.fullName || 'ST')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="tp-wrap">
      <div className="tp-page-header">
        <h1 className="tp-page-title">Skillfolio</h1>
        <p className="tp-page-tagline">Your Skills. Your Work. Your Story.</p>
      </div>

      <nav className="skf-subnav" aria-label="Skillfolio Sections">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`skf-subnav-btn ${tab === item.key ? 'active' : ''}`}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {tab === 'OVERVIEW' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Hero Profile Summary */}
          <div className="tp-hero">
            <div className="tp-identity">
              <div className="tp-avatar">
                {overview.user.profilePictureFileId ? (
                  <AuthFileThumb
                    fileId={overview.user.profilePictureFileId}
                    accessToken={accessToken}
                    alt="Profile"
                    className="tp-avatar"
                  />
                ) : (
                  initials || 'ST'
                )}
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h2 className="tp-name">{overview.user.fullName || 'Student'}</h2>
                  <button
                    type="button"
                    className="btn btn-secondary sa-btn-sm"
                    onClick={() => {
                      setProfileForm({
                        fullName: overview.user.fullName ?? '',
                        bio: overview.profile.bio ?? '',
                        interestsText: overview.profile.interests.join(', '),
                        careerInterestsText: overview.profile.careerInterests.join(', '),
                      });
                      setEditProfileOpen(true);
                    }}
                  >
                    Edit Intro & Interests
                  </button>
                </div>
                <div className="tp-meta">
                  {overview.school.name}
                  {overview.profile.studentClass ? ` · Class ${overview.profile.studentClass}` : ''}
                  {overview.profile.section ? `-${overview.profile.section}` : ''}
                  {overview.profile.academicYear ? ` · ${overview.profile.academicYear}` : ''}
                </div>
                {overview.profile.bio && (
                  <p style={{ fontSize: '0.86rem', color: '#D7E5E5', margin: '8px 0 6px' }}>{overview.profile.bio}</p>
                )}
                <div className="tp-tag-row" style={{ marginTop: 6 }}>
                  {overview.profile.interests.map((i) => (
                    <span key={i} className="tp-tag">{i}</span>
                  ))}
                  {overview.profile.careerInterests.map((ci) => (
                    <span key={ci} className="tp-tag" style={{ borderColor: 'rgba(218,123,147,0.45)', color: '#F4A5B9' }}>
                      Career: {ci}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="tp-completion">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#D7E5E5' }}>
                <span>Portfolio Completion</span>
                <strong>{overview.stats.completionPercent}%</strong>
              </div>
              <div className="tp-bar-track">
                <div className="tp-bar-fill" style={{ width: `${overview.stats.completionPercent}%` }} />
              </div>
              <div style={{ fontSize: '0.74rem', color: '#B2C6C5', marginTop: 8 }}>
                Visibility: <StatusBadge status={overview.profile.profileVisibility} />
              </div>
            </div>
          </div>

          {/* 6 KPI Cards */}
          <div className="tp-kpi-grid">
            <div className="tp-kpi"><div className="tp-kpi-val">{overview.stats.totalSkills}</div><div className="tp-kpi-label">Total Skills</div></div>
            <div className="tp-kpi"><div className="tp-kpi-val">{overview.stats.totalProjects}</div><div className="tp-kpi-label">Total Projects</div></div>
            <div className="tp-kpi accent"><div className="tp-kpi-val">{overview.stats.verifiedProjects}</div><div className="tp-kpi-label">Verified Projects</div></div>
            <div className="tp-kpi"><div className="tp-kpi-val">{overview.stats.certificatesEarned}</div><div className="tp-kpi-label">Certificates Earned</div></div>
            <div className="tp-kpi accent"><div className="tp-kpi-val">{overview.stats.verifiedAchievements}</div><div className="tp-kpi-label">Verified Achievements</div></div>
            <div className="tp-kpi"><div className="tp-kpi-val">{overview.stats.badgesEarned}</div><div className="tp-kpi-label">Badges Earned</div></div>
          </div>

          {/* Completion Breakdown */}
          <div className="sa-panel">
            <h3 className="sa-panel-title" style={{ margin: '0 0 10px' }}>Portfolio Completion Breakdown</h3>
            <div className="skf-completion-list">
              {overview.completionSections.map((sec) => (
                <div key={sec.key} className={`skf-completion-item ${sec.completed ? 'done' : ''}`}>
                  <span className="skf-check-dot">{sec.completed ? '✓' : '○'}</span>
                  <div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#F5F7F6' }}>{sec.label}</div>
                    <div style={{ fontSize: '0.74rem', color: '#9CB6BA', marginTop: 2 }}>{sec.hint}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Featured Skills & Featured Projects */}
          <div className="sa-grid-2">
            <div className="sa-panel">
              <div className="tp-card-head" style={{ marginBottom: 10 }}>
                <h3 className="sa-panel-title" style={{ margin: 0 }}>Featured Skills</h3>
                <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setTab('SKILLS')}>Manage</button>
              </div>
              {overview.featuredSkills.length === 0 ? (
                <EmptyState title="No skills documented" description="Add your technical, creative, or leadership skills in My Skills." />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {overview.featuredSkills.map((sk) => (
                    <div key={sk.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 10, background: 'rgba(16,42,44,0.65)' }}>
                      <div>
                        <strong style={{ fontSize: '0.88rem' }}>{sk.name}</strong>
                        <div style={{ fontSize: '0.74rem', color: '#9CB6BA' }}>{sk.category} · {sk.proficiencyLevel}</div>
                      </div>
                      <StatusBadge status={sk.isVerified ? 'VERIFIED' : sk.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="sa-panel">
              <div className="tp-card-head" style={{ marginBottom: 10 }}>
                <h3 className="sa-panel-title" style={{ margin: 0 }}>Featured Projects</h3>
                <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setTab('PROJECTS')}>All Projects</button>
              </div>
              {overview.featuredProjects.length === 0 ? (
                <EmptyState title="No published projects yet" description="Use My Projects to document what you have created." />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {overview.featuredProjects.map((p) => (
                    <div key={p.id} style={{ padding: '10px 12px', borderRadius: 12, background: 'rgba(16,42,44,0.65)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                      <div>
                        <strong style={{ fontSize: '0.9rem' }}>{p.title}</strong>
                        <div style={{ fontSize: '0.74rem', color: '#9CB6BA' }}>
                          {p.category}{p.completedAt ? ` · ${formatDate(p.completedAt)}` : ''}
                        </div>
                        {(p.shortDescription || p.description) && (
                          <div style={{ fontSize: '0.8rem', color: '#D7E5E5', marginTop: 4 }}>
                            {(p.shortDescription || p.description)!.slice(0, 110)}
                          </div>
                        )}
                      </div>
                      <StatusBadge status={p.verificationStatus} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recent Achievements & Certificates + Teacher Recommendations */}
          <div className="sa-grid-2">
            <div className="sa-panel">
              <div className="tp-card-head" style={{ marginBottom: 10 }}>
                <h3 className="sa-panel-title" style={{ margin: 0 }}>Recent Achievements</h3>
                <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setTab('ACHIEVEMENTS')}>View All</button>
              </div>
              {overview.achievements.length === 0 ? (
                <EmptyState title="No achievements yet" description="Submit milestones or earn competition results." />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {overview.achievements.slice(0, 4).map((a) => (
                    <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 10, background: 'rgba(16,42,44,0.65)' }}>
                      <div>
                        <strong style={{ fontSize: '0.86rem' }}>{a.title}</strong>
                        <div style={{ fontSize: '0.73rem', color: '#9CB6BA' }}>
                          {a.categoryName || a.category}{a.issuingOrganization ? ` · ${a.issuingOrganization}` : ''} · {formatDate(a.achievementDate)}
                        </div>
                      </div>
                      <StatusBadge status={a.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="sa-panel">
              <div className="tp-card-head" style={{ marginBottom: 10 }}>
                <h3 className="sa-panel-title" style={{ margin: 0 }}>Recent Certificates</h3>
                <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setTab('CERTIFICATES')}>View All</button>
              </div>
              {overview.certificates.length === 0 ? (
                <EmptyState title="No certificates yet" description="Add certificates or unlock official competition certificates." />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {overview.certificates.slice(0, 4).map((c) => (
                    <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 10, background: 'rgba(16,42,44,0.65)' }}>
                      <div>
                        <strong style={{ fontSize: '0.86rem' }}>{c.title}</strong>
                        <div style={{ fontSize: '0.73rem', color: '#9CB6BA' }}>
                          {c.issuingOrganization} · {formatDate(c.issueDate)}
                        </div>
                      </div>
                      <StatusBadge status={c.isVerified ? 'VERIFIED' : c.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {overview.recommendations.length > 0 && (
            <div className="sa-panel">
              <h3 className="sa-panel-title" style={{ margin: '0 0 10px' }}>Teacher Recommendations</h3>
              <div className="tp-card-grid">
                {overview.recommendations.map((rec) => (
                  <div key={rec.id} className="tp-card">
                    <div className="tp-card-head">
                      <strong>{rec.opportunityName}</strong>
                      <StatusBadge status={rec.status} />
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#DA7B93', fontWeight: 700 }}>
                      {rec.targetType} · Recommended by {rec.teacher.user.fullName || 'Teacher'}
                    </div>
                    <p style={{ margin: 0, fontSize: '0.82rem', color: '#DCE9EC' }}>{rec.reason}</p>
                    {rec.status === 'RECOMMENDED' && (
                      <div className="tp-card-actions">
                        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void respondRecommendation(rec.id, 'ACCEPTED')}>Accept</button>
                        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void respondRecommendation(rec.id, 'DECLINED')}>Decline</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'SKILLS' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form className="sa-panel sa-form-grid" onSubmit={(e) => void saveSkill(e)}>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h3 className="sa-panel-title" style={{ margin: 0 }}>{editingSkill ? `Edit Skill: ${editingSkill.name}` : 'Add Skill to Skillfolio'}</h3>
                <div style={{ fontSize: '0.78rem', color: '#B2C6C5' }}>
                  Self-declared skills do not require approval to list and never display a Verified badge without reviewer evidence verification.
                </div>
              </div>
              {editingSkill && (
                <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => resetSkillForm(overview.taxonomy.skillCategories[0]?.name || 'Other')}>
                  Cancel Edit
                </button>
              )}
            </div>
            <div className="sa-field">
              <label>Skill Name *</label>
              <input
                className="sa-input"
                list="controlled-skills-list"
                required
                value={skillForm.name}
                onChange={(e) => setSkillForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Python, Embedded Robotics, Debate"
              />
              <datalist id="controlled-skills-list">
                {overview.taxonomy.controlledSkills.map((sk) => (
                  <option key={sk.id} value={sk.name} />
                ))}
              </datalist>
            </div>
            <div className="sa-field">
              <label>Skill Category *</label>
              <select className="sa-select" value={skillForm.category} onChange={(e) => setSkillForm((f) => ({ ...f, category: e.target.value }))}>
                {overview.taxonomy.skillCategories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div className="sa-field">
              <label>Proficiency Level *</label>
              <select className="sa-select" value={skillForm.proficiencyLevel} onChange={(e) => setSkillForm((f) => ({ ...f, proficiencyLevel: e.target.value }))}>
                {PROFICIENCY_LEVELS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
            <div className="sa-field">
              <label>Experience Duration (Optional)</label>
              <input className="sa-input" value={skillForm.experienceDuration} onChange={(e) => setSkillForm((f) => ({ ...f, experienceDuration: e.target.value }))} placeholder="e.g. 1.5 years / 2 semesters" />
            </div>
            <div className="sa-field">
              <label>Related Subject (Optional)</label>
              <input className="sa-input" value={skillForm.relatedSubject} onChange={(e) => setSkillForm((f) => ({ ...f, relatedSubject: e.target.value }))} placeholder="e.g. Computer Science" />
            </div>
            <div className="sa-field">
              <label>Related Project (Optional)</label>
              <select className="sa-select" value={skillForm.relatedProjectId} onChange={(e) => setSkillForm((f) => ({ ...f, relatedProjectId: e.target.value }))}>
                <option value="">None</option>
                {overview.projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </div>
            <div className="sa-field">
              <label>Supporting Evidence Link (Optional)</label>
              <input className="sa-input" value={skillForm.evidenceUrl} onChange={(e) => setSkillForm((f) => ({ ...f, evidenceUrl: e.target.value }))} placeholder="https://..." />
            </div>
            <div className="sa-field">
              <label>Supporting Attachment (Optional)</label>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={(e) => void uploadSkillEvidence(e.target.files?.[0])} />
              {skillForm.evidenceFileId && <span style={{ fontSize: '0.74rem', color: '#35C99A' }}>Evidence attached ✓</span>}
            </div>
            <div className="sa-field">
              <label>Visibility *</label>
              <select className="sa-select" value={skillForm.visibility} onChange={(e) => setSkillForm((f) => ({ ...f, visibility: e.target.value }))}>
                {VISIBILITY_OPTIONS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
              </select>
            </div>
            <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
              <label>Description / Context</label>
              <textarea className="sa-textarea" rows={2} value={skillForm.description} onChange={(e) => setSkillForm((f) => ({ ...f, description: e.target.value }))} placeholder="How have you applied this skill?" />
            </div>
            <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
              <label className="skf-declaration-box">
                <input type="checkbox" checked={skillForm.declarationAccepted} onChange={(e) => setSkillForm((f) => ({ ...f, declarationAccepted: e.target.checked }))} />
                <span><strong>Declaration *:</strong> This entry accurately reflects my current skill capability (proficiency level is self-assessed until verified).</span>
              </label>
            </div>
            {!editingSkill && (
              <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.84rem' }}>
                  <input type="checkbox" checked={skillForm.requestVerification} onChange={(e) => setSkillForm((f) => ({ ...f, requestVerification: e.target.checked }))} />
                  Request reviewer verification immediately (requires evidence link or attachment above)
                </label>
              </div>
            )}
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className="btn btn-primary sa-btn-sm">{editingSkill ? 'Update Skill' : 'Save Skill'}</button>
            </div>
          </form>

          {overview.skills.length === 0 ? (
            <div className="sa-panel">
              <EmptyState title="No skills yet" description="Add your skills above to build your Skillfolio." />
            </div>
          ) : (
            <div className="tp-card-grid">
              {overview.skills.map((sk) => (
                <div key={sk.id} className="tp-card">
                  <div className="tp-card-head">
                    <div>
                      <strong>{sk.name}</strong>
                      <div style={{ fontSize: '0.76rem', color: '#9CB6BA' }}>{sk.category} · {sk.proficiencyLevel}{sk.experienceDuration ? ` · ${sk.experienceDuration}` : ''}</div>
                    </div>
                    <StatusBadge status={sk.isVerified ? 'VERIFIED' : sk.status} />
                  </div>
                  {sk.description && <p style={{ margin: 0, fontSize: '0.83rem', color: '#DCE9EC' }}>{sk.description}</p>}
                  {sk.reviewerRemarks && <div className="tp-remarks">Reviewer: {sk.reviewerRemarks}</div>}
                  <div className="tp-card-actions">
                    {sk.evidenceFileId && (
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${sk.evidenceFileId}/download`, accessToken, `skill-${sk.id}`)}>
                        Evidence
                      </button>
                    )}
                    {!sk.isVerified && (
                      <>
                        <button
                          type="button"
                          className="btn btn-secondary sa-btn-sm"
                          onClick={() => {
                            setEditingSkill(sk);
                            setSkillForm({
                              name: sk.name,
                              category: sk.category,
                              proficiencyLevel: sk.proficiencyLevel,
                              experienceDuration: sk.experienceDuration ?? '',
                              relatedSubject: sk.relatedSubject ?? '',
                              relatedProjectId: sk.relatedProjectId ?? '',
                              evidenceUrl: sk.evidenceUrl ?? '',
                              evidenceFileId: sk.evidenceFileId ?? '',
                              visibility: sk.visibility,
                              description: sk.description ?? '',
                              declarationAccepted: true,
                              requestVerification: false,
                            });
                          }}
                        >
                          Edit
                        </button>
                        {sk.status !== 'PENDING' && (
                          <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void requestSkillVerification(sk)}>
                            Request Verification
                          </button>
                        )}
                        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void deleteSkill(sk.id)}>
                          Remove
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'PROJECTS' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="sa-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h3 className="sa-panel-title" style={{ margin: 0 }}>My Projects ({overview.projects.length})</h3>
              <div style={{ fontSize: '0.8rem', color: '#B2C6C5' }}>
                Build structured portfolio projects with our 6-step guided wizard & autosave, or import eligible posts from your Social Feed.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary sa-btn-sm"
                onClick={() => {
                  setImportForm({
                    postId: overview.linkableSources.socialPosts[0]?.id ?? '',
                    mode: 'CREATE_NEW',
                    existingProjectId: overview.projects[0]?.id ?? '',
                    title: '',
                    category: overview.taxonomy.projectCategories[0]?.name || 'Technology',
                  });
                  setSocialImportOpen(true);
                }}
              >
                Import from Social Feed
              </button>
              <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => openProjectWizard(null)}>
                + Create Structured Project
              </button>
            </div>
          </div>

          {overview.projects.length === 0 ? (
            <div className="sa-panel">
              <EmptyState title="No projects added yet" description="Click '+ Create Structured Project' to launch the 6-step Skillfolio project builder." />
            </div>
          ) : (
            <div className="tp-card-grid">
              {overview.projects.map((p) => (
                <div key={p.id} className="tp-card">
                  {p.thumbnailFileId && (
                    <AuthFileThumb fileId={p.thumbnailFileId} accessToken={accessToken} alt={p.title} />
                  )}
                  <div className="tp-card-head">
                    <div>
                      <strong>{p.title}</strong>
                      <div style={{ fontSize: '0.75rem', color: '#9CB6BA' }}>
                        {p.category} · Stage: {p.projectStage} · Source: {p.projectSource}
                      </div>
                    </div>
                    <StatusBadge status={p.verificationStatus} />
                  </div>
                  {(p.shortDescription || p.description) && (
                    <p style={{ margin: 0, fontSize: '0.83rem', color: '#DCE9EC' }}>
                      {(p.shortDescription || p.description)!.slice(0, 180)}
                    </p>
                  )}
                  {p.skillsUsed.length > 0 && (
                    <div className="tp-tag-row">
                      {p.skillsUsed.slice(0, 6).map((sk) => <span key={sk} className="tp-tag">{sk}</span>)}
                    </div>
                  )}
                  {p.reviewerRemarks && <div className="tp-remarks">Reviewer ({p.verifiedByRole || 'Staff'}): {p.reviewerRemarks}</div>}
                  <div className="tp-card-actions">
                    <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => openProjectWizard(p)}>
                      {p.verificationStatus === 'DRAFT' ? 'Resume Draft' : 'Open / Edit'}
                    </button>
                    {p.verificationStatus !== 'VERIFIED' && p.verificationStatus !== 'PENDING_REVIEW' && (
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void submitProjectReview(p.id)}>
                        Submit for Verification
                      </button>
                    )}
                    {p.verificationStatus !== 'DRAFT' && (
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void shareProjectToFeed(p.id)}>
                        Share to Feed
                      </button>
                    )}
                    {p.verificationStatus !== 'VERIFIED' && (
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void deleteProject(p.id)}>
                        Delete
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
        <CertificatesTab accessToken={accessToken} overview={overview} onNotify={onNotify} onReload={load} />
      )}

      {tab === 'ACHIEVEMENTS' && (
        <AchievementsTab accessToken={accessToken} overview={overview} onNotify={onNotify} onReload={load} />
      )}

      {tab === 'BADGES' && <BadgesTab overview={overview} />}

      {(tab === 'PORTFOLIO' || tab === 'SETTINGS') && (
        <PortfolioPreviewTab accessToken={accessToken} overview={overview} onNotify={onNotify} onReload={load} />
      )}

      {tab === 'HISTORY' && (
        <VerificationHistoryTab
          accessToken={accessToken}
          entries={historyEntries}
          disputes={disputes}
          onNotify={onNotify}
          onReload={load}
        />
      )}

      {editProfileOpen && (
        <Modal title="Edit Portfolio Intro & Career Interests" onClose={() => setEditProfileOpen(false)}>
          <form onSubmit={(e) => void saveProfileSummary(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="sa-field">
              <label>Display Name</label>
              <input className="sa-input" value={profileForm.fullName} onChange={(e) => setProfileForm((f) => ({ ...f, fullName: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Portfolio Introduction</label>
              <textarea className="sa-textarea" rows={3} value={profileForm.bio} onChange={(e) => setProfileForm((f) => ({ ...f, bio: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Interests (comma-separated)</label>
              <input className="sa-input" value={profileForm.interestsText} onChange={(e) => setProfileForm((f) => ({ ...f, interestsText: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Career Interests (comma-separated)</label>
              <input className="sa-input" value={profileForm.careerInterestsText} onChange={(e) => setProfileForm((f) => ({ ...f, careerInterestsText: e.target.value }))} placeholder="e.g. Robotics Engineering, Data Science" />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Save Intro & Interests</button>
          </form>
        </Modal>
      )}

      {socialImportOpen && (
        <Modal title="Import Social Feed Post into Skillfolio" onClose={() => setSocialImportOpen(false)}>
          <form onSubmit={(e) => void handleImportSocialPost(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#B2C6C5' }}>
              Importing preserves your original post attribution and media without auto-verifying the project from likes or views.
            </p>
            {overview.linkableSources.socialPosts.length === 0 ? (
              <EmptyState title="No eligible Social Feed posts" description="Publish a post in Social Feed first, then import or link it here." />
            ) : (
              <>
                <div className="sa-field">
                  <label>Select Your Post *</label>
                  <select className="sa-select" required value={importForm.postId} onChange={(e) => setImportForm((f) => ({ ...f, postId: e.target.value }))}>
                    {overview.linkableSources.socialPosts.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        [{sp.postType}] {sp.content.slice(0, 70)} {sp.linkedProject ? '(Already linked)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sa-field">
                  <label>Import Mode</label>
                  <select className="sa-select" value={importForm.mode} onChange={(e) => setImportForm((f) => ({ ...f, mode: e.target.value as 'CREATE_NEW' | 'LINK_EXISTING' }))}>
                    <option value="CREATE_NEW">Create New Structured Project Draft</option>
                    <option value="LINK_EXISTING">Link to Existing Skillfolio Project</option>
                  </select>
                </div>
                {importForm.mode === 'CREATE_NEW' ? (
                  <>
                    <div className="sa-field">
                      <label>Project Title (Optional)</label>
                      <input className="sa-input" value={importForm.title} onChange={(e) => setImportForm((f) => ({ ...f, title: e.target.value }))} placeholder="Auto-filled from post if blank" />
                    </div>
                    <div className="sa-field">
                      <label>Category</label>
                      <select className="sa-select" value={importForm.category} onChange={(e) => setImportForm((f) => ({ ...f, category: e.target.value }))}>
                        {overview.taxonomy.projectCategories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                      </select>
                    </div>
                  </>
                ) : (
                  <div className="sa-field">
                    <label>Target Existing Project *</label>
                    <select className="sa-select" required value={importForm.existingProjectId} onChange={(e) => setImportForm((f) => ({ ...f, existingProjectId: e.target.value }))}>
                      {overview.projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                    </select>
                  </div>
                )}
                <button type="submit" className="btn btn-primary sa-btn-sm">
                  {importForm.mode === 'CREATE_NEW' ? 'Import & Open Project Wizard' : 'Link Post to Project'}
                </button>
              </>
            )}
          </form>
        </Modal>
      )}
    </div>
  );
}
