import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';

type SubTab = 'EXPLORER' | 'PROJECTS' | 'ACHIEVEMENTS' | 'CERTIFICATES' | 'RECOMMENDATIONS' | 'REPORTS';

interface ScopedStudentRow {
  id: string;
  fullName: string;
  studentClass: string | null;
  section: string | null;
  academicYear: string | null;
  profileVisibility: string;
  interests: string[];
  skills: { id: string; name: string; category: string; proficiencyLevel: string; isVerified: boolean }[];
  counts: {
    skills: number;
    verifiedSkills: number;
    projects: number;
    verifiedProjects: number;
    pendingProjects: number;
    certificates: number;
    verifiedAchievements: number;
    pendingAchievements: number;
    badges: number;
  };
}

interface ReviewProjectItem {
  id: string;
  title: string;
  category: string;
  shortDescription: string | null;
  description: string | null;
  projectSource: string;
  verificationStatus: string;
  skillsUsed: string[];
  toolsTechnologies: string[];
  learningOutcomes: string[];
  mediaFileIds: string[];
  docFileIds: string[];
  externalUrl: string | null;
  githubUrl: string | null;
  reviewerRemarks: string | null;
  updatedAt: string;
  student: { id: string; studentClass: string | null; section: string | null; user: { id: string; fullName: string | null } };
}

interface ReviewAchItem {
  id: string;
  title: string;
  category: string;
  categoryName: string | null;
  achievementDate: string;
  issuingOrganization: string | null;
  evidenceFileId: string | null;
  verificationLevel: string;
  status: string;
  reviewerRemarks: string | null;
  student: { id: string; studentClass: string | null; section: string | null; user: { id: string; fullName: string | null } };
  verifications: { id: string; action: string; remarks: string | null; createdAt: string; reviewer?: { id: string; fullName: string | null } }[];
}

interface ReviewSkillItem {
  id: string;
  name: string;
  category: string;
  proficiencyLevel: string;
  description: string | null;
  evidenceFileId: string | null;
  evidenceUrl: string | null;
  status: string;
  reviewerRemarks: string | null;
  student: { id: string; studentClass: string | null; section: string | null; user: { id: string; fullName: string | null } };
}

interface ReviewCertItem {
  id: string;
  title: string;
  category: string;
  issuingOrganization: string;
  credentialId: string | null;
  issueDate: string;
  certificateFileId: string | null;
  credentialUrl: string | null;
  competitionResultId: string | null;
  status: string;
  reviewerRemarks: string | null;
  student: { id: string; studentClass: string | null; section: string | null; user: { id: string; fullName: string | null } };
}

interface RecommendationItem {
  id: string;
  targetType: string;
  opportunityName: string;
  reason: string;
  status: string;
  createdAt: string;
  student: { id: string; studentClass: string | null; section: string | null; user: { fullName: string | null } };
}

interface ScopedPortfolioDetail {
  student: { id: string; fullName: string; studentClass: string | null; section: string | null; bio: string | null; careerInterests: string[]; profileVisibility: string };
  interests: string[];
  skills: { id: string; name: string; category: string; proficiencyLevel: string; status: string; isVerified: boolean }[];
  projects: { id: string; title: string; category: string; verificationStatus: string; shortDescription: string | null }[];
  certificates: { id: string; title: string; issuingOrganization: string; status: string }[];
  achievements: { id: string; title: string; category: string; status: string; achievementDate: string }[];
  badges: { id: string; badge: { name: string; category: string } }[];
}

export function TeacherSkillfolioView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<SubTab>('EXPLORER');
  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterSection, setFilterSection] = useState('');
  const [filterSubject, setFilterSubject] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [achScopeTab, setAchScopeTab] = useState<'ALL' | 'PENDING' | 'VERIFIED' | 'REJECTED' | 'MINE' | 'SKILLS'>('PENDING');

  const [students, setStudents] = useState<ScopedStudentRow[]>([]);
  const [assignments, setAssignments] = useState<{ className: string; section: string | null; subject: string }[]>([]);
  const [selectedPortfolio, setSelectedPortfolio] = useState<ScopedPortfolioDetail | null>(null);

  const [projects, setProjects] = useState<ReviewProjectItem[]>([]);
  const [achievements, setAchievements] = useState<ReviewAchItem[]>([]);
  const [skills, setSkills] = useState<ReviewSkillItem[]>([]);
  const [certificates, setCertificates] = useState<ReviewCertItem[]>([]);

  const [projectTarget, setProjectTarget] = useState<ReviewProjectItem | null>(null);
  const [projAction, setProjAction] = useState<'VERIFIED' | 'ADDITIONAL_EVIDENCE_REQUIRED' | 'REJECTED'>('VERIFIED');
  const [projQuality, setProjQuality] = useState('CLEAR_AND_COMPLETE');
  const [projOutcomes, setProjOutcomes] = useState('');
  const [projScope, setProjScope] = useState('CLASSROOM_WORK');
  const [projRemarks, setProjRemarks] = useState('');

  const [achTarget, setAchTarget] = useState<ReviewAchItem | null>(null);
  const [achAction, setAchAction] = useState<'VERIFIED' | 'INFO_REQUESTED' | 'REJECTED'>('VERIFIED');
  const [achRemarks, setAchRemarks] = useState('');

  const [skillTarget, setSkillTarget] = useState<ReviewSkillItem | null>(null);
  const [skillAction, setSkillAction] = useState<'VERIFIED' | 'RESUBMISSION_REQUIRED' | 'REJECTED'>('VERIFIED');
  const [skillRemarks, setSkillRemarks] = useState('');

  const [certTarget, setCertTarget] = useState<ReviewCertItem | null>(null);
  const [certAction, setCertAction] = useState<'VERIFIED' | 'ADDITIONAL_EVIDENCE_REQUIRED' | 'REJECTED'>('VERIFIED');
  const [certRemarks, setCertRemarks] = useState('');

  const [recommendations, setRecommendations] = useState<RecommendationItem[]>([]);
  const [opportunities, setOpportunities] = useState<{
    competitions: { id: string; name: string }[];
    events: { id: string; name: string }[];
    clubs: { id: string; name: string }[];
    pathways: { id: string; title: string }[];
  }>({ competitions: [], events: [], clubs: [], pathways: [] });
  const [recForm, setRecForm] = useState({
    studentId: '',
    targetType: 'COMPETITION',
    targetId: '',
    opportunityName: '',
    reason: '',
    relevantSkills: '',
  });

  const [reportType, setReportType] = useState<'portfolio-summary' | 'project-reviews' | 'achievement-verification' | 'verified-certificates'>('portfolio-summary');
  const [report, setReport] = useState<{ title: string; totalRecords: number; columns: string[]; rows: Record<string, string | number | null>[] } | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (filterClass.trim()) qs.set('className', filterClass.trim());
      if (filterSection.trim()) qs.set('section', filterSection.trim());
      if (filterSubject.trim()) qs.set('subject', filterSubject.trim());

      const rqs = new URLSearchParams();
      if (filterStatus) rqs.set('status', filterStatus);
      if (achScopeTab === 'MINE') rqs.set('myVerifiedOnly', 'true');

      const [studRes, revRes, recRes] = await Promise.all([
        apiRequest<{ students: ScopedStudentRow[]; assignments: { className: string; section: string | null; subject: string }[] }>(
          `/skillfolio/teacher/students?${qs}`,
          accessToken,
        ),
        apiRequest<{
          projects: ReviewProjectItem[];
          achievements: ReviewAchItem[];
          skills: ReviewSkillItem[];
          certificates: ReviewCertItem[];
        }>(`/skillfolio/teacher/reviews?${rqs}`, accessToken),
        apiRequest<{
          recommendations: RecommendationItem[];
          opportunities: typeof opportunities;
        }>('/skillfolio/teacher/recommendations', accessToken),
      ]);

      setStudents(studRes.students);
      setAssignments(studRes.assignments);
      setProjects(revRes.projects);
      setAchievements(revRes.achievements);
      setSkills(revRes.skills);
      setCertificates(revRes.certificates);
      setRecommendations(recRes.recommendations);
      setOpportunities(recRes.opportunities);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load Teacher Skillfolio workspace', 'error');
    }
  }, [accessToken, achScopeTab, filterClass, filterSection, filterStatus, filterSubject, onNotify, search]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const loadReport = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (filterClass.trim()) qs.set('className', filterClass.trim());
      if (filterSection.trim()) qs.set('section', filterSection.trim());
      const res = await apiRequest<{ title: string; totalRecords: number; columns: string[]; rows: Record<string, string | number | null>[] }>(
        `/skillfolio/teacher/reports/${reportType}${qs.toString() ? `?${qs}` : ''}`,
        accessToken,
      );
      setReport(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to generate report', 'error');
    }
  }, [accessToken, filterClass, filterSection, onNotify, reportType]);

  useEffect(() => {
    if (tab === 'REPORTS') void loadReport();
  }, [tab, loadReport]);

  async function openStudentDetail(studentId: string) {
    try {
      const detail = await apiRequest<ScopedPortfolioDetail>(`/skillfolio/teacher/students/${studentId}`, accessToken);
      setSelectedPortfolio(detail);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Access denied or unavailable', 'error');
    }
  }

  async function submitProjectReview(e: FormEvent) {
    e.preventDefault();
    if (!projectTarget) return;
    try {
      await apiRequest(`/skillfolio/teacher/projects/${projectTarget.id}/review`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          action: projAction,
          evidenceQuality: projQuality,
          learningOutcomesNote: projOutcomes.trim() || undefined,
          verificationScope: projScope,
          remarks: projRemarks.trim() || undefined,
        }),
      });
      setProjectTarget(null);
      onNotify(`Project ${projAction.replace(/_/g, ' ').toLowerCase()}`, 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Review failed', 'error');
    }
  }

  async function submitAchReview(e: FormEvent) {
    e.preventDefault();
    if (!achTarget) return;
    try {
      await apiRequest(`/skillfolio/teacher/achievements/${achTarget.id}/review`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ action: achAction, remarks: achRemarks }),
      });
      setAchTarget(null);
      onNotify(`Achievement ${achAction.replace(/_/g, ' ').toLowerCase()}`, 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Review failed', 'error');
    }
  }

  async function submitSkillReview(e: FormEvent) {
    e.preventDefault();
    if (!skillTarget) return;
    try {
      await apiRequest(`/skillfolio/teacher/skills/${skillTarget.id}/review`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ status: skillAction, remarks: skillRemarks }),
      });
      setSkillTarget(null);
      onNotify(`Skill ${skillAction.replace(/_/g, ' ').toLowerCase()}`, 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Skill review failed', 'error');
    }
  }

  async function submitCertReview(e: FormEvent) {
    e.preventDefault();
    if (!certTarget) return;
    try {
      await apiRequest(`/skillfolio/teacher/certificates/${certTarget.id}/review`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ action: certAction, remarks: certRemarks }),
      });
      setCertTarget(null);
      onNotify(`Certificate ${certAction.replace(/_/g, ' ').toLowerCase()}`, 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Certificate review failed', 'error');
    }
  }

  async function submitRecommendation(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/skillfolio/teacher/recommendations', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          studentId: recForm.studentId,
          targetType: recForm.targetType,
          targetId: recForm.targetId || undefined,
          opportunityName: recForm.opportunityName.trim(),
          reason: recForm.reason.trim(),
          relevantSkills: recForm.relevantSkills.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      });
      setRecForm({ studentId: '', targetType: 'COMPETITION', targetId: '', opportunityName: '', reason: '', relevantSkills: '' });
      onNotify('Student recommendation sent', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save recommendation', 'error');
    }
  }

  const pendingProjectsCount = projects.filter((p) => p.verificationStatus === 'PENDING_REVIEW').length;
  const pendingAchCount = achievements.filter((a) => a.status === 'PENDING').length;
  const pendingCertCount = certificates.filter((c) => c.status === 'PENDING_VERIFICATION').length;

  const filteredAchievements = achievements.filter((a) => {
    if (achScopeTab === 'PENDING') return a.status === 'PENDING';
    if (achScopeTab === 'VERIFIED') return a.status === 'VERIFIED';
    if (achScopeTab === 'REJECTED') return a.status === 'REJECTED';
    return true;
  });

  const uniqueClasses = Array.from(new Set(assignments.map((a) => a.className)));
  const uniqueSubjects = Array.from(new Set(assignments.map((a) => a.subject)));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sa-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.35rem', color: '#F5F7F6' }}>Skillfolio Review & Mentoring</h2>
          <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#DA7B93' }}>
            Assigned classes scope · Classroom work verification, portfolio exploration & recommendations
          </p>
        </div>
        <div className="sa-tabs">
          <button type="button" className={`sa-tab ${tab === 'EXPLORER' ? 'active' : ''}`} onClick={() => setTab('EXPLORER')}>
            Portfolio Explorer ({students.length})
          </button>
          <button type="button" className={`sa-tab ${tab === 'PROJECTS' ? 'active' : ''}`} onClick={() => setTab('PROJECTS')}>
            Project Reviews ({pendingProjectsCount})
          </button>
          <button type="button" className={`sa-tab ${tab === 'ACHIEVEMENTS' ? 'active' : ''}`} onClick={() => setTab('ACHIEVEMENTS')}>
            Achievements & Skills ({pendingAchCount})
          </button>
          <button type="button" className={`sa-tab ${tab === 'CERTIFICATES' ? 'active' : ''}`} onClick={() => setTab('CERTIFICATES')}>
            Certificates ({pendingCertCount})
          </button>
          <button type="button" className={`sa-tab ${tab === 'RECOMMENDATIONS' ? 'active' : ''}`} onClick={() => setTab('RECOMMENDATIONS')}>
            Recommendations ({recommendations.length})
          </button>
          <button type="button" className={`sa-tab ${tab === 'REPORTS' ? 'active' : ''}`} onClick={() => setTab('REPORTS')}>
            Reports
          </button>
        </div>
      </div>

      {tab === 'EXPLORER' && (
        <div className="sa-panel">
          <div className="sa-toolbar" style={{ marginBottom: 14 }}>
            <input className="sa-input" style={{ maxWidth: 220 }} placeholder="Search student name..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <select className="sa-select" style={{ maxWidth: 160 }} value={filterClass} onChange={(e) => setFilterClass(e.target.value)}>
              <option value="">All Assigned Classes</option>
              {uniqueClasses.map((c) => <option key={c} value={c}>Class {c}</option>)}
            </select>
            <input className="sa-input" style={{ maxWidth: 130 }} placeholder="Section..." value={filterSection} onChange={(e) => setFilterSection(e.target.value)} />
            <select className="sa-select" style={{ maxWidth: 180 }} value={filterSubject} onChange={(e) => setFilterSubject(e.target.value)}>
              <option value="">All Assigned Subjects</option>
              {uniqueSubjects.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          {students.length === 0 ? (
            <EmptyState title="No assigned student portfolios" description="Only approved students in your assigned classes and sections appear here." />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead><tr><th>Student</th><th>Class</th><th>Top Skills</th><th>Projects (Verified)</th><th>Certificates</th><th>Verified Ach.</th><th>Badges</th><th>Action</th></tr></thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s.id}>
                      <td><strong>{s.fullName}</strong></td>
                      <td>{s.studentClass || '—'}{s.section ? `-${s.section}` : ''}</td>
                      <td>{s.skills.slice(0, 3).map((sk) => sk.name).join(', ') || '—'}</td>
                      <td>{s.counts.projects} ({s.counts.verifiedProjects})</td>
                      <td>{s.counts.certificates}</td>
                      <td>{s.counts.verifiedAchievements}</td>
                      <td>{s.counts.badges}</td>
                      <td>
                        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void openStudentDetail(s.id)}>
                          Inspect Portfolio
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'PROJECTS' && (
        <div className="sa-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <h3 className="sa-panel-title" style={{ margin: 0 }}>Classroom & Student Project Reviews</h3>
            <select className="sa-select" style={{ maxWidth: 220 }} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="">All Submitted / Reviewed</option>
              <option value="PENDING_REVIEW">Pending Review</option>
              <option value="ADDITIONAL_EVIDENCE_REQUIRED">Additional Evidence Req.</option>
              <option value="VERIFIED">Verified</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
          {projects.length === 0 ? (
            <EmptyState title="No projects matching filters" description="Projects submitted for review by assigned students appear here." />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead><tr><th>Student</th><th>Project</th><th>Category</th><th>Source</th><th>Updated</th><th>Status</th><th>Evidence</th><th>Action</th></tr></thead>
                <tbody>
                  {projects.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.student.user.fullName || 'Student'}</strong><div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>{p.student.studentClass}{p.student.section ? `-${p.student.section}` : ''}</div></td>
                      <td><strong>{p.title}</strong>{p.shortDescription && <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{p.shortDescription.slice(0, 90)}</div>}</td>
                      <td>{p.category}</td>
                      <td>{p.projectSource}</td>
                      <td>{formatDate(p.updatedAt)}</td>
                      <td><StatusBadge status={p.verificationStatus} /></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {p.docFileIds[0] && (
                            <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${p.docFileIds[0]}/download`, accessToken, `project-${p.id}.pdf`)}>Doc</button>
                          )}
                          {p.githubUrl && <a href={p.githubUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm">Repo</a>}
                          {p.externalUrl && <a href={p.externalUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm">Live</a>}
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-primary sa-btn-sm"
                          onClick={() => {
                            setProjectTarget(p);
                            setProjAction('VERIFIED');
                            setProjRemarks(p.reviewerRemarks ?? '');
                            setProjOutcomes('');
                          }}
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'ACHIEVEMENTS' && (
        <div className="sa-panel">
          <div className="sa-tabs" style={{ marginBottom: 14 }}>
            <button type="button" className={`sa-tab ${achScopeTab === 'PENDING' ? 'active' : ''}`} onClick={() => setAchScopeTab('PENDING')}>Pending ({pendingAchCount})</button>
            <button type="button" className={`sa-tab ${achScopeTab === 'VERIFIED' ? 'active' : ''}`} onClick={() => setAchScopeTab('VERIFIED')}>Verified Achievements</button>
            <button type="button" className={`sa-tab ${achScopeTab === 'REJECTED' ? 'active' : ''}`} onClick={() => setAchScopeTab('REJECTED')}>Rejected</button>
            <button type="button" className={`sa-tab ${achScopeTab === 'MINE' ? 'active' : ''}`} onClick={() => setAchScopeTab('MINE')}>My Verified Records</button>
            <button type="button" className={`sa-tab ${achScopeTab === 'SKILLS' ? 'active' : ''}`} onClick={() => setAchScopeTab('SKILLS')}>Skills Queue ({skills.length})</button>
          </div>

          {achScopeTab === 'SKILLS' ? (
            skills.length === 0 ? (
              <EmptyState title="No skill verification requests" description="Student skills requesting verification appear here." />
            ) : (
              <div className="sa-table-wrap">
                <table className="sa-table">
                  <thead><tr><th>Student</th><th>Skill</th><th>Category</th><th>Level</th><th>Status</th><th>Evidence</th><th>Action</th></tr></thead>
                  <tbody>
                    {skills.map((s) => (
                      <tr key={s.id}>
                        <td><strong>{s.student.user.fullName || 'Student'}</strong></td>
                        <td><strong>{s.name}</strong></td>
                        <td>{s.category}</td>
                        <td>{s.proficiencyLevel}</td>
                        <td><StatusBadge status={s.status} /></td>
                        <td>{s.evidenceFileId ? <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${s.evidenceFileId}/download`, accessToken, 'skill-evidence')}>View</button> : '—'}</td>
                        <td><button type="button" className="btn btn-primary sa-btn-sm" onClick={() => { setSkillTarget(s); setSkillAction('VERIFIED'); setSkillRemarks(s.reviewerRemarks ?? ''); }}>Review</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : filteredAchievements.length === 0 ? (
            <EmptyState title="No achievements in this view" description="External organiser records stay locked; classroom and school requests appear for your assigned classes." />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead><tr><th>Student</th><th>Achievement</th><th>Category</th><th>Level</th><th>Date</th><th>Status</th><th>Evidence</th><th>Action</th></tr></thead>
                <tbody>
                  {filteredAchievements.map((a) => {
                    const locked = a.verificationLevel === 'EXTERNAL_ORGANISER';
                    return (
                      <tr key={a.id}>
                        <td><strong>{a.student.user.fullName || 'Student'}</strong></td>
                        <td><strong>{a.title}</strong></td>
                        <td>{a.categoryName || a.category}</td>
                        <td>{a.verificationLevel}</td>
                        <td>{formatDate(a.achievementDate)}</td>
                        <td><StatusBadge status={a.status} /></td>
                        <td>{a.evidenceFileId ? <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${a.evidenceFileId}/download`, accessToken, 'evidence')}>View</button> : '—'}</td>
                        <td>
                          {locked ? (
                            <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>Organiser Verified</span>
                          ) : (
                            <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => { setAchTarget(a); setAchAction('VERIFIED'); setAchRemarks(a.reviewerRemarks ?? ''); }}>
                              Review
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'CERTIFICATES' && (
        <div className="sa-panel">
          <h3 className="sa-panel-title" style={{ margin: '0 0 12px' }}>Student Certificates Review</h3>
          {certificates.length === 0 ? (
            <EmptyState title="No certificates submitted" description="Certificates submitted by assigned students appear here for verification." />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead><tr><th>Student</th><th>Title</th><th>Issuer</th><th>Issue Date</th><th>Status</th><th>Evidence / URL</th><th>Action</th></tr></thead>
                <tbody>
                  {certificates.map((c) => (
                    <tr key={c.id}>
                      <td><strong>{c.student.user.fullName || 'Student'}</strong></td>
                      <td><strong>{c.title}</strong>{c.credentialId && <div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>ID: {c.credentialId}</div>}</td>
                      <td>{c.issuingOrganization}</td>
                      <td>{formatDate(c.issueDate)}</td>
                      <td><StatusBadge status={c.status} /></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {c.certificateFileId && <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${c.certificateFileId}/download`, accessToken, `cert-${c.id}`)}>File</button>}
                          {c.credentialUrl && <a href={c.credentialUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm">Verify URL</a>}
                        </div>
                      </td>
                      <td>
                        {c.competitionResultId ? (
                          <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>Official Organiser</span>
                        ) : (
                          <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => { setCertTarget(c); setCertAction('VERIFIED'); setCertRemarks(c.reviewerRemarks ?? ''); }}>
                            Review
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'RECOMMENDATIONS' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form className="sa-panel sa-form-grid" onSubmit={(e) => void submitRecommendation(e)}>
            <div style={{ gridColumn: '1 / -1' }}>
              <h3 className="sa-panel-title" style={{ margin: 0 }}>Recommend Assigned Student</h3>
              <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Recommendations notify students about opportunities without altering verified records.</div>
            </div>
            <div className="sa-field">
              <label>Student *</label>
              <select className="sa-select" required value={recForm.studentId} onChange={(e) => setRecForm((f) => ({ ...f, studentId: e.target.value }))}>
                <option value="">Select assigned student</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.studentClass || '—'})</option>)}
              </select>
            </div>
            <div className="sa-field">
              <label>Opportunity Type *</label>
              <select className="sa-select" value={recForm.targetType} onChange={(e) => setRecForm((f) => ({ ...f, targetType: e.target.value, targetId: '', opportunityName: '' }))}>
                <option value="COMPETITION">Competition</option>
                <option value="EVENT">School Event</option>
                <option value="CLUB">School Club</option>
                <option value="LEARNING_PATHWAY">Learning Pathway</option>
                <option value="PROJECT">Project Opportunity</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Select Known Opportunity (Optional)</label>
              <select
                className="sa-select"
                value={recForm.targetId}
                onChange={(e) => {
                  const id = e.target.value;
                  const list =
                    recForm.targetType === 'COMPETITION'
                      ? opportunities.competitions.map((x) => ({ id: x.id, label: x.name }))
                      : recForm.targetType === 'EVENT'
                        ? opportunities.events.map((x) => ({ id: x.id, label: x.name }))
                        : recForm.targetType === 'CLUB'
                          ? opportunities.clubs.map((x) => ({ id: x.id, label: x.name }))
                          : opportunities.pathways.map((x) => ({ id: x.id, label: x.title }));
                  const found = list.find((x) => x.id === id);
                  setRecForm((f) => ({ ...f, targetId: id, opportunityName: found ? found.label : f.opportunityName }));
                }}
              >
                <option value="">Custom opportunity name</option>
                {(recForm.targetType === 'COMPETITION'
                  ? opportunities.competitions.map((x) => ({ id: x.id, label: x.name }))
                  : recForm.targetType === 'EVENT'
                    ? opportunities.events.map((x) => ({ id: x.id, label: x.name }))
                    : recForm.targetType === 'CLUB'
                      ? opportunities.clubs.map((x) => ({ id: x.id, label: x.name }))
                      : opportunities.pathways.map((x) => ({ id: x.id, label: x.title }))
                ).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
            <div className="sa-field">
              <label>Opportunity Name *</label>
              <input className="sa-input" required value={recForm.opportunityName} onChange={(e) => setRecForm((f) => ({ ...f, opportunityName: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Relevant Skills (comma-separated)</label>
              <input className="sa-input" value={recForm.relevantSkills} onChange={(e) => setRecForm((f) => ({ ...f, relevantSkills: e.target.value }))} />
            </div>
            <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
              <label>Recommendation Reason *</label>
              <textarea className="sa-textarea" required value={recForm.reason} onChange={(e) => setRecForm((f) => ({ ...f, reason: e.target.value }))} />
            </div>
            <div><button type="submit" className="btn btn-primary sa-btn-sm">Send Recommendation</button></div>
          </form>

          <div className="sa-panel">
            <h3 className="sa-panel-title" style={{ margin: '0 0 10px' }}>Sent Recommendations ({recommendations.length})</h3>
            {recommendations.length === 0 ? (
              <EmptyState title="No recommendations sent yet" description="Use the form above to recommend eligible students." />
            ) : (
              <div className="sa-table-wrap">
                <table className="sa-table">
                  <thead><tr><th>Student</th><th>Type</th><th>Opportunity</th><th>Reason</th><th>Status</th><th>Date</th></tr></thead>
                  <tbody>
                    {recommendations.map((r) => (
                      <tr key={r.id}>
                        <td><strong>{r.student.user.fullName || 'Student'}</strong></td>
                        <td>{r.targetType}</td>
                        <td>{r.opportunityName}</td>
                        <td>{r.reason}</td>
                        <td><StatusBadge status={r.status} /></td>
                        <td>{formatDate(r.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'REPORTS' && (
        <div className="sa-panel">
          <div className="sa-toolbar" style={{ marginBottom: 14 }}>
            <select className="sa-select" style={{ maxWidth: 240 }} value={reportType} onChange={(e) => setReportType(e.target.value as typeof reportType)}>
              <option value="portfolio-summary">Student Portfolio Summary</option>
              <option value="project-reviews">Project Review Report</option>
              <option value="achievement-verification">Achievement Verification Report</option>
              <option value="verified-certificates">Verified Certificate Report</option>
            </select>
            <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void loadReport()}>Refresh</button>
            {(['csv', 'xlsx', 'pdf'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                className="btn btn-primary sa-btn-sm"
                onClick={() => void apiDownload(`/skillfolio/teacher/reports/${reportType}/export?format=${fmt}`, accessToken, `teacher-skillfolio-${reportType}.${fmt}`)}
              >
                Export {fmt.toUpperCase()}
              </button>
            ))}
          </div>
          {!report || report.rows.length === 0 ? (
            <EmptyState title="No Skillfolio report records" description="Data from your assigned students will populate here." />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    {report.columns.map((c) => (
                      <th key={c}>{c.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (m) => m.toUpperCase())}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row, idx) => (
                    <tr key={idx}>{report.columns.map((c) => <td key={c}>{String(row[c] ?? '—')}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {selectedPortfolio && (
        <Modal title={`Skillfolio: ${selectedPortfolio.student.fullName}`} onClose={() => setSelectedPortfolio(null)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
              Class {selectedPortfolio.student.studentClass || '—'}{selectedPortfolio.student.section ? `-${selectedPortfolio.student.section}` : ''} · Visibility: <StatusBadge status={selectedPortfolio.student.profileVisibility} />
            </div>
            {selectedPortfolio.student.bio && <p style={{ margin: 0, fontSize: '0.86rem' }}>{selectedPortfolio.student.bio}</p>}
            <div><strong>Skills ({selectedPortfolio.skills.length})</strong>: {selectedPortfolio.skills.map((k) => `${k.name} [${k.status}]`).join(', ') || 'None'}</div>
            <div><strong>Projects ({selectedPortfolio.projects.length})</strong>: {selectedPortfolio.projects.map((p) => `${p.title} [${p.verificationStatus}]`).join(', ') || 'None'}</div>
            <div><strong>Certificates ({selectedPortfolio.certificates.length})</strong>: {selectedPortfolio.certificates.map((c) => `${c.title} [${c.status}]`).join(', ') || 'None'}</div>
            <div><strong>Achievements ({selectedPortfolio.achievements.length})</strong>: {selectedPortfolio.achievements.map((a) => `${a.title} [${a.status}]`).join(', ') || 'None'}</div>
          </div>
        </Modal>
      )}

      {projectTarget && (
        <Modal title={`Review Project: ${projectTarget.title}`} onClose={() => setProjectTarget(null)}>
          <form onSubmit={(e) => void submitProjectReview(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '72vh', overflowY: 'auto', paddingRight: 4 }}>
            <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
              Student: <strong>{projectTarget.student.user.fullName}</strong> · Source: {projectTarget.projectSource}
            </div>
            {projectTarget.description && <p style={{ margin: 0, fontSize: '0.84rem' }}>{projectTarget.description}</p>}
            <div className="sa-field">
              <label>Review Decision</label>
              <select className="sa-select" value={projAction} onChange={(e) => setProjAction(e.target.value as typeof projAction)}>
                <option value="VERIFIED">Verify Project</option>
                <option value="ADDITIONAL_EVIDENCE_REQUIRED">Request Additional Evidence</option>
                <option value="REJECTED">Reject (Reason Required)</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Quality of Evidence</label>
              <select className="sa-select" value={projQuality} onChange={(e) => setProjQuality(e.target.value)}>
                <option value="CLEAR_AND_COMPLETE">Clear & Complete</option>
                <option value="SUFFICIENT">Sufficient</option>
                <option value="NEEDS_CLARIFICATION">Needs Clarification</option>
                <option value="INSUFFICIENT">Insufficient</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Verification Scope</label>
              <select className="sa-select" value={projScope} onChange={(e) => setProjScope(e.target.value)}>
                <option value="CLASSROOM_WORK">Classroom Work</option>
                <option value="CLUB_ACTIVITY">Club Activity</option>
                <option value="SCHOOL_DEMONSTRATION">School Demonstration</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Relevant Learning Outcomes</label>
              <textarea className="sa-textarea" rows={2} value={projOutcomes} onChange={(e) => setProjOutcomes(e.target.value)} />
            </div>
            <div className="sa-field">
              <label>Reviewer Remarks {(projAction === 'REJECTED' || projAction === 'ADDITIONAL_EVIDENCE_REQUIRED') ? '*' : ''}</label>
              <textarea className="sa-textarea" required={projAction !== 'VERIFIED'} value={projRemarks} onChange={(e) => setProjRemarks(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Submit Project Review</button>
          </form>
        </Modal>
      )}

      {achTarget && (
        <Modal title={`Review Achievement: ${achTarget.title}`} onClose={() => setAchTarget(null)}>
          <form onSubmit={(e) => void submitAchReview(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sa-field">
              <label>Decision</label>
              <select className="sa-select" value={achAction} onChange={(e) => setAchAction(e.target.value as typeof achAction)}>
                <option value="VERIFIED">Verify (Appears in Skillfolio)</option>
                <option value="INFO_REQUESTED">Request Additional Evidence</option>
                <option value="REJECTED">Reject (Reason Required)</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Reviewer Remarks</label>
              <textarea className="sa-textarea" required={achAction === 'REJECTED'} value={achRemarks} onChange={(e) => setAchRemarks(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Submit Review</button>
          </form>
        </Modal>
      )}

      {skillTarget && (
        <Modal title={`Review Skill: ${skillTarget.name}`} onClose={() => setSkillTarget(null)}>
          <form onSubmit={(e) => void submitSkillReview(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sa-field">
              <label>Decision</label>
              <select className="sa-select" value={skillAction} onChange={(e) => setSkillAction(e.target.value as typeof skillAction)}>
                <option value="VERIFIED">Verify Skill</option>
                <option value="RESUBMISSION_REQUIRED">Request Resubmission</option>
                <option value="REJECTED">Reject</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Remarks</label>
              <textarea className="sa-textarea" required={skillAction === 'REJECTED'} value={skillRemarks} onChange={(e) => setSkillRemarks(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Submit Skill Review</button>
          </form>
        </Modal>
      )}

      {certTarget && (
        <Modal title={`Review Certificate: ${certTarget.title}`} onClose={() => setCertTarget(null)}>
          <form onSubmit={(e) => void submitCertReview(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>Issuer: {certTarget.issuingOrganization} · Credential ID: {certTarget.credentialId || '—'}</div>
            <div className="sa-field">
              <label>Decision</label>
              <select className="sa-select" value={certAction} onChange={(e) => setCertAction(e.target.value as typeof certAction)}>
                <option value="VERIFIED">Verify Certificate</option>
                <option value="ADDITIONAL_EVIDENCE_REQUIRED">Request Additional Evidence</option>
                <option value="REJECTED">Reject</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Reviewer Remarks</label>
              <textarea className="sa-textarea" required={certAction !== 'VERIFIED'} value={certRemarks} onChange={(e) => setCertRemarks(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Submit Certificate Review</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
