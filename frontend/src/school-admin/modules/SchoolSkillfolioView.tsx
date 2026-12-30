import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../components/ui';

type SchoolTab = 'OVERVIEW' | 'PORTFOLIOS' | 'VERIFICATION' | 'CERTIFICATES' | 'REPORTS';

interface SchoolRecentProject {
  id: string;
  title: string;
  shortDescription?: string | null;
  description?: string | null;
  category: string;
  projectStage?: string | null;
  projectSource?: string | null;
  relatedActivityName?: string | null;
  verificationStatus: string;
  visibility?: string | null;
  status?: string | null;
  startDate?: string | null;
  completedAt?: string | null;
  isTeamProject?: boolean;
  teamMembers?: string[];
  roleInProject?: string | null;
  problemStatement?: string | null;
  objective?: string | null;
  methodology?: string | null;
  outcome?: string | null;
  skillsUsed?: string[];
  toolsTechnologies?: string[];
  relatedSubjects?: string[];
  learningOutcomes?: string[];
  thumbnailFileId?: string | null;
  mediaFileIds?: string[];
  demoFileIds?: string[];
  docFileIds?: string[];
  presentationFileIds?: string[];
  videoUrl?: string | null;
  externalUrl?: string | null;
  githubUrl?: string | null;
  verifiedByRole?: string | null;
  verifiedAt?: string | null;
  reviewerRemarks?: string | null;
  verificationScope?: string | null;
  evidenceReviewed?: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
  student: { studentClass?: string | null; section?: string | null; user: { fullName: string | null } };
}

interface SchoolOverviewPayload {
  kpis: {
    totalPortfolios: number;
    totalProjects: number;
    pendingVerification: number;
    verifiedAchievements: number;
    certificatesSubmitted: number;
    activeStudentPortfolios: number;
  };
  recentProjects: SchoolRecentProject[];
  pendingItems: { id: string; title: string; category: string; achievementDate: string; student: { user: { fullName: string | null } } }[];
  recentAchievements: { id: string; title: string; category: string; verifiedAt: string | null; student: { user: { fullName: string | null } } }[];
  updatedPortfolios: { id: string; studentClass: string | null; section: string | null; portfolioUpdatedAt: string | null; user: { fullName: string | null } }[];
  achievementTrends: { category: string; count: number }[];
}

interface SchoolPortfolioRow {
  id: string;
  fullName: string;
  email: string;
  admissionNumber: string | null;
  studentClass: string | null;
  section: string | null;
  completionPercent: number;
  skillsCount: number;
  projectsCount: number;
  certificatesCount: number;
  verifiedAchievementCount: number;
  visibility: string;
  lastUpdated: string;
}

interface SchoolPortfolioDetail {
  id: string;
  admissionNumber: string | null;
  studentClass: string | null;
  section: string | null;
  profileVisibility: string;
  user: { fullName: string | null; email: string };
  skills: { id: string; name: string; status: string; isVerified: boolean }[];
  projects: { id: string; title: string; category: string; verificationStatus: string }[];
  certificates: { id: string; title: string; issuingOrganization: string; status: string }[];
  achievements: { id: string; title: string; category: string; status: string; verificationLevel: string }[];
  badgeAwards: { id: string; badge: { name: string } }[];
}

function SchoolProjectCover({ fileId, accessToken }: { fileId: string; accessToken: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [isVideo, setIsVideo] = useState(false);

  useEffect(() => {
    let active = true;
    let obj: string | null = null;
    fetch(`/api/v1/files/${fileId}/view`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        obj = URL.createObjectURL(blob);
        setIsVideo(blob.type.startsWith('video/'));
        setUrl(obj);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (obj) URL.revokeObjectURL(obj);
    };
  }, [accessToken, fileId]);

  if (!url) return null;
  if (isVideo) {
    return (
      <video
        src={url}
        controls
        preload="metadata"
        style={{ width: '100%', height: 180, objectFit: 'cover', borderRadius: 12, display: 'block' }}
      />
    );
  }
  return (
    <img
      src={url}
      alt="Project preview"
      loading="lazy"
      style={{ width: '100%', height: 180, objectFit: 'cover', borderRadius: 12, display: 'block' }}
    />
  );
}

function SchoolFilePreview({
  fileId,
  accessToken,
  label,
}: {
  fileId: string;
  accessToken: string;
  label: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [mime, setMime] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let obj: string | null = null;
    fetch(`/api/v1/files/${fileId}/view`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active) return;
        if (!blob) {
          setError(true);
          return;
        }
        obj = URL.createObjectURL(blob);
        setMime(blob.type || '');
        setUrl(obj);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
      if (obj) URL.revokeObjectURL(obj);
    };
  }, [accessToken, fileId]);

  if (error) {
    return (
      <div style={{ background: 'rgba(16,42,44,0.65)', padding: 12, borderRadius: 10, fontSize: '0.82rem' }}>
        {label} (preview unavailable)
      </div>
    );
  }
  if (!url) {
    return (
      <div style={{ background: 'rgba(16,42,44,0.65)', padding: 12, borderRadius: 10, fontSize: '0.82rem' }}>
        Loading {label}…
      </div>
    );
  }
  if (mime.startsWith('image/')) {
    return (
      <div style={{ background: 'rgba(16,42,44,0.65)', padding: 12, borderRadius: 10 }}>
        <img
          src={url}
          alt={label}
          style={{ width: '100%', maxHeight: 360, objectFit: 'contain', borderRadius: 8, background: 'rgba(0,0,0,0.2)' }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{label}</span>
          <a href={url} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>
            Open ↗
          </a>
        </div>
      </div>
    );
  }
  if (mime.startsWith('video/')) {
    return (
      <div style={{ background: 'rgba(16,42,44,0.65)', padding: 12, borderRadius: 10 }}>
        <video src={url} controls style={{ width: '100%', maxHeight: 360, borderRadius: 8 }} preload="metadata" />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{label}</span>
          <a href={url} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>
            Open ↗
          </a>
        </div>
      </div>
    );
  }
  if (mime === 'application/pdf') {
    return (
      <div style={{ background: 'rgba(16,42,44,0.65)', padding: 12, borderRadius: 10 }}>
        <iframe
          src={url}
          title={label}
          style={{ width: '100%', height: 420, border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, background: '#fff' }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{label} (PDF)</span>
          <a href={url} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>
            Open PDF ↗
          </a>
        </div>
      </div>
    );
  }
  return (
    <div style={{ background: 'rgba(16,42,44,0.65)', padding: 12, borderRadius: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
      <span style={{ fontSize: '0.85rem' }}>{label}{mime ? ` (${mime})` : ''}</span>
      <a href={url} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>
        Open / Download ↗
      </a>
    </div>
  );
}

export function SchoolSkillfolioView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<SchoolTab>('OVERVIEW');
  const [overview, setOverview] = useState<SchoolOverviewPayload | null>(null);
  const [portfolios, setPortfolios] = useState<SchoolPortfolioRow[]>([]);
  const [detail, setDetail] = useState<SchoolPortfolioDetail | null>(null);
  const [viewingProject, setViewingProject] = useState<SchoolRecentProject | null>(null);

  const [queue, setQueue] = useState<{
    achievements: { id: string; title: string; category: string; verificationLevel: string; status: string; evidenceFileId: string | null; achievementDate: string; student: { user: { fullName: string | null } } }[];
    projects: { id: string; title: string; category: string; projectSource: string; verificationStatus: string; docFileIds: string[]; student: { user: { fullName: string | null } } }[];
    certificates: { id: string; title: string; issuingOrganization: string; credentialId: string | null; issueDate: string; status: string; certificateFileId: string | null; competitionResultId: string | null; student: { user: { fullName: string | null } } }[];
    skills?: { id: string; name: string; category: string | null; level?: string | null; status: string; isVerified: boolean; evidenceFileId?: string | null; student: { user: { fullName: string | null } } }[];
  }>({ achievements: [], projects: [], certificates: [], skills: [] });

  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [queueFilter, setQueueFilter] = useState('');

  const [reviewTarget, setReviewTarget] = useState<{
    kind: 'ACHIEVEMENT' | 'PROJECT' | 'CERTIFICATE' | 'SKILL';
    id: string;
    title: string;
  } | null>(null);
  const [reviewAction, setReviewAction] = useState<'VERIFIED' | 'REJECTED' | 'ADDITIONAL_EVIDENCE_REQUIRED'>('VERIFIED');
  const [reviewRemarks, setReviewRemarks] = useState('');

  const [reportType, setReportType] = useState<'student-portfolio' | 'project-participation' | 'verified-achievements' | 'certificates' | 'class-summary' | 'achievement-categories'>('student-portfolio');
  const [report, setReport] = useState<{ title: string; totalRecords: number; columns: string[]; rows: Record<string, string | number | null>[] } | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const pQs = new URLSearchParams();
      if (search.trim()) pQs.set('search', search.trim());
      if (filterClass.trim()) pQs.set('studentClass', filterClass.trim());

      const qQs = new URLSearchParams();
      if (queueFilter) qQs.set('status', queueFilter);
      if (search.trim()) qQs.set('search', search.trim());

      const [ov, pRes, vRes] = await Promise.all([
        apiRequest<SchoolOverviewPayload>('/skillfolio/school/overview', accessToken),
        apiRequest<{ portfolios: SchoolPortfolioRow[] }>(`/skillfolio/school/students?${pQs}`, accessToken),
        apiRequest<typeof queue>(`/skillfolio/school/verification-queue?${qQs}`, accessToken),
      ]);
      setOverview(ov);
      setPortfolios(pRes.portfolios);
      setQueue(vRes);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load School Skillfolio', 'error');
    }
  }, [accessToken, filterClass, onNotify, queueFilter, search]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const loadReport = useCallback(async () => {
    try {
      const res = await apiRequest<typeof report>(`/skillfolio/school/reports/${reportType}`, accessToken);
      setReport(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load report', 'error');
    }
  }, [accessToken, onNotify, reportType]);

  useEffect(() => {
    if (tab === 'REPORTS') void loadReport();
  }, [tab, loadReport]);

  async function inspectStudent(id: string) {
    try {
      const res = await apiRequest<SchoolPortfolioDetail>(`/skillfolio/school/students/${id}`, accessToken);
      setDetail(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load student Skillfolio', 'error');
    }
  }

  async function submitReview(e: FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    try {
      if (reviewTarget.kind === 'ACHIEVEMENT') {
        await apiRequest(`/school-admin/achievements/${reviewTarget.id}/verify`, accessToken, {
          method: 'PATCH',
          body: JSON.stringify({
            status: reviewAction === 'VERIFIED' ? 'VERIFIED' : reviewAction === 'REJECTED' ? 'REJECTED' : 'PENDING',
            remarks: reviewRemarks,
          }),
        });
      } else if (reviewTarget.kind === 'PROJECT') {
        await apiRequest(`/skillfolio/school/projects/${reviewTarget.id}/review`, accessToken, {
          method: 'POST',
          body: JSON.stringify({ action: reviewAction, remarks: reviewRemarks }),
        });
      } else if (reviewTarget.kind === 'SKILL') {
        await apiRequest(`/skillfolio/school/skills/${reviewTarget.id}/review`, accessToken, {
          method: 'POST',
          body: JSON.stringify({
            action: reviewAction === 'VERIFIED' ? 'VERIFIED' : 'REJECTED',
            remarks: reviewRemarks,
          }),
        });
      } else {
        await apiRequest(`/skillfolio/school/certificates/${reviewTarget.id}/review`, accessToken, {
          method: 'POST',
          body: JSON.stringify({ action: reviewAction, remarks: reviewRemarks }),
        });
      }
      setReviewTarget(null);
      setReviewRemarks('');
      onNotify('Verification decision saved & student notified', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Review failed', 'error');
    }
  }

  if (viewingProject) {
    const p = viewingProject;
    const allMedia = Array.from(
      new Set([...(p.thumbnailFileId ? [p.thumbnailFileId] : []), ...(p.mediaFileIds ?? [])]),
    );
    return (
      <div className="sa-panel" style={{ display: 'flex', flexDirection: 'column', gap: 18, width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary sa-btn-sm"
            onClick={() => setViewingProject(null)}
          >
            ← Back to School Skillfolio
          </button>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <StatusBadge status={p.verificationStatus} />
            {p.visibility && <span className="tp-tag">Visibility: {p.visibility}</span>}
          </div>
        </div>

        <div>
          <h2 style={{ margin: 0, fontSize: '1.5rem', color: '#F5F7F6' }}>{p.title}</h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--muted)' }}>
            {p.student.user.fullName || 'Student'}
            {p.student.studentClass ? ` · Class ${p.student.studentClass}${p.student.section ? `-${p.student.section}` : ''}` : ''}
            {` · ${p.category}`}
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <span className="tp-tag">{p.category}</span>
          {p.projectStage && <span className="tp-tag">Stage: {p.projectStage.replace(/_/g, ' ')}</span>}
          {p.projectSource && <span className="tp-tag">Source: {p.projectSource.replace(/_/g, ' ')}</span>}
          {p.relatedActivityName && <span className="tp-tag">{p.relatedActivityName}</span>}
          {p.isTeamProject && <span className="tp-tag">Team Project</span>}
          {p.evidenceReviewed && <span className="tp-tag">Evidence Reviewed</span>}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, fontSize: '0.85rem' }}>
          {p.startDate && (
            <div style={{ background: 'rgba(16,42,44,0.65)', padding: 10, borderRadius: 10 }}>
              <strong style={{ display: 'block', fontSize: '0.7rem', color: 'var(--muted)', textTransform: 'uppercase' }}>Start Date</strong>
              {formatDate(p.startDate)}
            </div>
          )}
          {p.completedAt && (
            <div style={{ background: 'rgba(16,42,44,0.65)', padding: 10, borderRadius: 10 }}>
              <strong style={{ display: 'block', fontSize: '0.7rem', color: 'var(--muted)', textTransform: 'uppercase' }}>Completed</strong>
              {formatDate(p.completedAt)}
            </div>
          )}
          {p.roleInProject && (
            <div style={{ background: 'rgba(16,42,44,0.65)', padding: 10, borderRadius: 10 }}>
              <strong style={{ display: 'block', fontSize: '0.7rem', color: 'var(--muted)', textTransform: 'uppercase' }}>Role</strong>
              {p.roleInProject}
            </div>
          )}
          {p.teamMembers && p.teamMembers.length > 0 && (
            <div style={{ background: 'rgba(16,42,44,0.65)', padding: 10, borderRadius: 10 }}>
              <strong style={{ display: 'block', fontSize: '0.7rem', color: 'var(--muted)', textTransform: 'uppercase' }}>Team Members</strong>
              {p.teamMembers.join(', ')}
            </div>
          )}
          {p.verifiedByRole && (
            <div style={{ background: 'rgba(16,42,44,0.65)', padding: 10, borderRadius: 10 }}>
              <strong style={{ display: 'block', fontSize: '0.7rem', color: 'var(--muted)', textTransform: 'uppercase' }}>Verified By</strong>
              {p.verifiedByRole.replace(/_/g, ' ')}
            </div>
          )}
          {p.verifiedAt && (
            <div style={{ background: 'rgba(16,42,44,0.65)', padding: 10, borderRadius: 10 }}>
              <strong style={{ display: 'block', fontSize: '0.7rem', color: 'var(--muted)', textTransform: 'uppercase' }}>Verified At</strong>
              {formatDate(p.verifiedAt)}
            </div>
          )}
          {p.verificationScope && (
            <div style={{ background: 'rgba(16,42,44,0.65)', padding: 10, borderRadius: 10 }}>
              <strong style={{ display: 'block', fontSize: '0.7rem', color: 'var(--muted)', textTransform: 'uppercase' }}>Verification Scope</strong>
              {p.verificationScope}
            </div>
          )}
        </div>

        {p.shortDescription && (
          <div><h4 className="sa-panel-title">Summary</h4><p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{p.shortDescription}</p></div>
        )}
        {p.description && (
          <div><h4 className="sa-panel-title">Description</h4><p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{p.description}</p></div>
        )}
        {p.problemStatement && (
          <div><h4 className="sa-panel-title">Problem Statement</h4><p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{p.problemStatement}</p></div>
        )}
        {p.objective && (
          <div><h4 className="sa-panel-title">Objective</h4><p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{p.objective}</p></div>
        )}
        {p.methodology && (
          <div><h4 className="sa-panel-title">Methodology</h4><p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{p.methodology}</p></div>
        )}
        {p.outcome && (
          <div><h4 className="sa-panel-title">Outcome</h4><p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{p.outcome}</p></div>
        )}
        {p.reviewerRemarks && (
          <div style={{ background: 'rgba(16,42,44,0.65)', padding: 12, borderRadius: 10 }}>
            <h4 className="sa-panel-title">Reviewer Remarks</h4>
            <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{p.reviewerRemarks}</p>
          </div>
        )}
        {p.skillsUsed && p.skillsUsed.length > 0 && (
          <div>
            <h4 className="sa-panel-title">Skills Used</h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {p.skillsUsed.map((sk) => <span key={sk} className="tp-tag">{sk}</span>)}
            </div>
          </div>
        )}
        {p.toolsTechnologies && p.toolsTechnologies.length > 0 && (
          <div>
            <h4 className="sa-panel-title">Tools &amp; Technologies</h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {p.toolsTechnologies.map((t) => <span key={t} className="tp-tag">{t}</span>)}
            </div>
          </div>
        )}
        {p.relatedSubjects && p.relatedSubjects.length > 0 && (
          <div>
            <h4 className="sa-panel-title">Related Subjects</h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {p.relatedSubjects.map((s) => <span key={s} className="tp-tag">{s}</span>)}
            </div>
          </div>
        )}
        {p.learningOutcomes && p.learningOutcomes.length > 0 && (
          <div>
            <h4 className="sa-panel-title">Learning Outcomes</h4>
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {p.learningOutcomes.map((lo) => <li key={lo}>{lo}</li>)}
            </ul>
          </div>
        )}
        {allMedia.length > 0 && (
          <div>
            <h4 className="sa-panel-title">Images &amp; Media ({allMedia.length})</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12 }}>
              {allMedia.map((fid, idx) => (
                <SchoolFilePreview key={`m-${fid}`} fileId={fid} accessToken={accessToken} label={`Media ${idx + 1}`} />
              ))}
            </div>
          </div>
        )}
        {(p.demoFileIds?.length ?? 0) > 0 && (
          <div>
            <h4 className="sa-panel-title">Demos &amp; Videos ({p.demoFileIds?.length ?? 0})</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12 }}>
              {(p.demoFileIds ?? []).map((fid, idx) => (
                <SchoolFilePreview key={`dm-${fid}`} fileId={fid} accessToken={accessToken} label={`Demo / Video ${idx + 1}`} />
              ))}
            </div>
          </div>
        )}
        {(p.docFileIds?.length ?? 0) > 0 && (
          <div>
            <h4 className="sa-panel-title">Documents &amp; PDFs ({p.docFileIds?.length ?? 0})</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {(p.docFileIds ?? []).map((fid, idx) => (
                <SchoolFilePreview key={`dc-${fid}`} fileId={fid} accessToken={accessToken} label={`Document ${idx + 1}`} />
              ))}
            </div>
          </div>
        )}
        {(p.presentationFileIds?.length ?? 0) > 0 && (
          <div>
            <h4 className="sa-panel-title">Presentations ({p.presentationFileIds?.length ?? 0})</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {(p.presentationFileIds ?? []).map((fid, idx) => (
                <SchoolFilePreview key={`pr-${fid}`} fileId={fid} accessToken={accessToken} label={`Presentation ${idx + 1}`} />
              ))}
            </div>
          </div>
        )}
        {(p.externalUrl || p.videoUrl || p.githubUrl) && (
          <div>
            <h4 className="sa-panel-title">Links</h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {p.externalUrl && <a href={p.externalUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>External Link ↗</a>}
              {p.videoUrl && <a href={p.videoUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>Video Link ↗</a>}
              {p.githubUrl && <a href={p.githubUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textDecoration: 'none' }}>GitHub ↗</a>}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (detail) {
    const initials = (detail.user.fullName || detail.user.email || 'ST').slice(0, 2).toUpperCase();
    return (
      <div className="sa-panel" style={{ display: 'flex', flexDirection: 'column', gap: 20, width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary sa-btn-sm"
            onClick={() => setDetail(null)}
          >
            ← Back to School Skillfolio
          </button>
          <StatusBadge status={detail.profileVisibility} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 16, borderRadius: 14, background: 'rgba(16,42,44,0.65)', border: '1px solid rgba(255,255,255,0.08)' }}>
          <div style={{ width: 52, height: 52, borderRadius: '50%', background: '#DA7B93', color: '#fff', fontWeight: 700, fontSize: '1.1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            {initials}
          </div>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: '1.45rem', color: '#F5F7F6' }}>
              {detail.user.fullName || detail.user.email}
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--muted)' }}>
              {detail.user.email} · Admission: {detail.admissionNumber || '—'} · Class {detail.studentClass || '—'}{detail.section ? `-${detail.section}` : ''}
            </p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
          <div className="tp-kpi"><div className="tp-kpi-val">{detail.skills.length}</div><div className="tp-kpi-label">Skills</div></div>
          <div className="tp-kpi"><div className="tp-kpi-val">{detail.projects.length}</div><div className="tp-kpi-label">Projects</div></div>
          <div className="tp-kpi"><div className="tp-kpi-val">{detail.certificates.length}</div><div className="tp-kpi-label">Certificates</div></div>
          <div className="tp-kpi"><div className="tp-kpi-val">{detail.achievements.length}</div><div className="tp-kpi-label">Achievements</div></div>
          <div className="tp-kpi"><div className="tp-kpi-val">{detail.badgeAwards.length}</div><div className="tp-kpi-label">Badges</div></div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16, alignItems: 'stretch' }}>
          <div style={{ padding: 16, borderRadius: 14, background: 'rgba(16,42,44,0.55)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <h4 className="sa-panel-title" style={{ marginTop: 0 }}>Skills ({detail.skills.length})</h4>
            {detail.skills.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>No skills recorded yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {detail.skills.map((s) => (
                  <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                    <strong style={{ fontSize: '0.88rem' }}>{s.name}</strong>
                    <StatusBadge status={s.isVerified ? 'VERIFIED' : s.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ padding: 16, borderRadius: 14, background: 'rgba(16,42,44,0.55)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <h4 className="sa-panel-title" style={{ marginTop: 0 }}>Projects ({detail.projects.length})</h4>
            {detail.projects.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>No projects recorded yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {detail.projects.map((p) => (
                  <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                    <div>
                      <strong style={{ fontSize: '0.88rem' }}>{p.title}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{p.category}</div>
                    </div>
                    <StatusBadge status={p.verificationStatus} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ padding: 16, borderRadius: 14, background: 'rgba(16,42,44,0.55)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <h4 className="sa-panel-title" style={{ marginTop: 0 }}>Certificates ({detail.certificates.length})</h4>
            {detail.certificates.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>No certificates recorded yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {detail.certificates.map((c) => (
                  <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                    <div>
                      <strong style={{ fontSize: '0.88rem' }}>{c.title}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{c.issuingOrganization}</div>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ padding: 16, borderRadius: 14, background: 'rgba(16,42,44,0.55)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <h4 className="sa-panel-title" style={{ marginTop: 0 }}>Achievements ({detail.achievements.length})</h4>
            {detail.achievements.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>No achievements recorded yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {detail.achievements.map((a) => (
                  <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                    <div>
                      <strong style={{ fontSize: '0.88rem' }}>{a.title}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{a.category} · {a.verificationLevel}</div>
                    </div>
                    <StatusBadge status={a.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div style={{ padding: 16, borderRadius: 14, background: 'rgba(16,42,44,0.55)', border: '1px solid rgba(255,255,255,0.08)' }}>
          <h4 className="sa-panel-title" style={{ marginTop: 0 }}>Badges ({detail.badgeAwards.length})</h4>
          {detail.badgeAwards.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>No badges earned yet.</p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {detail.badgeAwards.map((b) => (
                <span key={b.id} className="tp-tag">{b.badge.name}</span>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sa-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.35rem', color: '#F5F7F6' }}>School Skillfolio Oversight</h2>
          <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#DA7B93' }}>
            Monitor student portfolios, school-level verifications, certificates & reports
          </p>
        </div>
        <div className="sa-tabs">
          <button type="button" className={`sa-tab ${tab === 'OVERVIEW' ? 'active' : ''}`} onClick={() => setTab('OVERVIEW')}>Overview</button>
          <button type="button" className={`sa-tab ${tab === 'PORTFOLIOS' ? 'active' : ''}`} onClick={() => setTab('PORTFOLIOS')}>Student Portfolios ({portfolios.length})</button>
          <button type="button" className={`sa-tab ${tab === 'VERIFICATION' ? 'active' : ''}`} onClick={() => setTab('VERIFICATION')}>Verification Queue ({overview?.kpis.pendingVerification ?? 0})</button>
          <button type="button" className={`sa-tab ${tab === 'CERTIFICATES' ? 'active' : ''}`} onClick={() => setTab('CERTIFICATES')}>Certificates ({queue.certificates.length})</button>
          <button type="button" className={`sa-tab ${tab === 'REPORTS' ? 'active' : ''}`} onClick={() => setTab('REPORTS')}>Reports</button>
        </div>
      </div>

      {tab === 'OVERVIEW' && overview && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="tp-kpi-grid">
            <div className="tp-kpi"><div className="tp-kpi-val">{overview.kpis.totalPortfolios}</div><div className="tp-kpi-label">Student Portfolios</div></div>
            <div className="tp-kpi"><div className="tp-kpi-val">{overview.kpis.totalProjects}</div><div className="tp-kpi-label">Student Projects</div></div>
            <div className="tp-kpi accent"><div className="tp-kpi-val">{overview.kpis.pendingVerification}</div><div className="tp-kpi-label">Pending Verification</div></div>
            <div className="tp-kpi"><div className="tp-kpi-val">{overview.kpis.verifiedAchievements}</div><div className="tp-kpi-label">Verified Achievements</div></div>
            <div className="tp-kpi"><div className="tp-kpi-val">{overview.kpis.certificatesSubmitted}</div><div className="tp-kpi-label">Certificates Submitted</div></div>
            <div className="tp-kpi"><div className="tp-kpi-val">{overview.kpis.activeStudentPortfolios}</div><div className="tp-kpi-label">Active Portfolios</div></div>
          </div>

          <div className="sa-grid-2">
            <div className="sa-panel">
              <h3 className="sa-panel-title">Recently Added Projects</h3>
              {overview.recentProjects.length === 0 ? <EmptyState title="No projects yet" description="Student portfolio projects appear here." /> : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
                  {overview.recentProjects.map((p) => {
                    const coverId = p.thumbnailFileId || p.mediaFileIds?.[0] || null;
                    return (
                      <article
                        key={p.id}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 10,
                          padding: 14,
                          borderRadius: 14,
                          background: 'rgba(16,42,44,0.72)',
                          border: '1px solid rgba(255,255,255,0.08)',
                        }}
                      >
                        {coverId && <SchoolProjectCover fileId={coverId} accessToken={accessToken} />}
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                            <strong style={{ fontSize: '1.02rem', color: '#F5F7F6' }}>{p.title}</strong>
                            <span className="tp-tag" style={{ flexShrink: 0 }}>{p.category}</span>
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                            {p.student.user.fullName || 'Student'}
                            {p.student.studentClass ? ` · Class ${p.student.studentClass}${p.student.section ? `-${p.student.section}` : ''}` : ''}
                            {' · '}
                            <StatusBadge status={p.verificationStatus} />
                          </div>
                        </div>
                        {(p.description || p.shortDescription) && (
                          <p
                            style={{
                              margin: 0,
                              fontSize: '0.84rem',
                              lineHeight: 1.45,
                              color: 'rgba(241,245,249,0.86)',
                              display: '-webkit-box',
                              WebkitLineClamp: 3,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                            }}
                          >
                            {p.description || p.shortDescription}
                          </p>
                        )}
                        <div style={{ marginTop: 'auto', paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.07)' }}>
                          <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setViewingProject(p)}>
                            View
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="sa-panel">
              <h3 className="sa-panel-title">Achievement Category Breakdown</h3>
              {overview.achievementTrends.length === 0 ? <EmptyState title="No achievement trends yet" description="Verified and pending achievements by category appear here." /> : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {overview.achievementTrends.map((t) => (
                    <span key={t.category} className="tp-tag">{t.category}: <strong>{t.count}</strong></span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'PORTFOLIOS' && (
        <div className="sa-panel">
          <div className="sa-toolbar" style={{ marginBottom: 14 }}>
            <input className="sa-input" style={{ maxWidth: 240 }} placeholder="Search name or admission no..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <input className="sa-input" style={{ maxWidth: 160 }} placeholder="Class..." value={filterClass} onChange={(e) => setFilterClass(e.target.value)} />
          </div>
          {portfolios.length === 0 ? (
            <EmptyState title="No student portfolios found" description="Approved students in your school appear here." />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead><tr><th>Student</th><th>Admission No.</th><th>Class</th><th>Completion</th><th>Skills</th><th>Projects</th><th>Certs</th><th>Verified Ach.</th><th>Visibility</th><th>Action</th></tr></thead>
                <tbody>
                  {portfolios.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.fullName}</strong><div style={{ fontSize: '0.73rem', color: 'var(--muted)' }}>{p.email}</div></td>
                      <td>{p.admissionNumber || '—'}</td>
                      <td>{p.studentClass || '—'}{p.section ? `-${p.section}` : ''}</td>
                      <td><strong>{p.completionPercent}%</strong></td>
                      <td>{p.skillsCount}</td>
                      <td>{p.projectsCount}</td>
                      <td>{p.certificatesCount}</td>
                      <td>{p.verifiedAchievementCount}</td>
                      <td><StatusBadge status={p.visibility} /></td>
                      <td><button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void inspectStudent(p.id)}>View Portfolio</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'VERIFICATION' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="sa-panel" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <input className="sa-input" style={{ maxWidth: 240 }} placeholder="Search records..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <select className="sa-select" style={{ maxWidth: 200 }} value={queueFilter} onChange={(e) => setQueueFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="PENDING">Pending Achievements</option>
              <option value="PENDING_REVIEW">Pending Projects</option>
              <option value="VERIFIED">Verified</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>

          <div className="sa-panel">
            <h3 className="sa-panel-title">School Achievements Verification ({queue.achievements.length})</h3>
            {queue.achievements.length === 0 ? <EmptyState title="No school achievements" description="Achievements appear here; external organiser awards remain locked." /> : (
              <div className="sa-table-wrap">
                <table className="sa-table">
                  <thead><tr><th>Achievement</th><th>Student</th><th>Category</th><th>Authority</th><th>Date</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {queue.achievements.map((a) => (
                      <tr key={a.id}>
                        <td><strong>{a.title}</strong></td>
                        <td>{a.student.user.fullName || 'Student'}</td>
                        <td>{a.category}</td>
                        <td><StatusBadge status={a.verificationLevel} /></td>
                        <td>{formatDate(a.achievementDate)}</td>
                        <td><StatusBadge status={a.status} /></td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {a.evidenceFileId && <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${a.evidenceFileId}/download`, accessToken, 'evidence')}>Evidence</button>}
                            {a.verificationLevel === 'EXTERNAL_ORGANISER' ? (
                              <span style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>Organiser Locked</span>
                            ) : (
                              <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => { setReviewTarget({ kind: 'ACHIEVEMENT', id: a.id, title: a.title }); setReviewAction('VERIFIED'); setReviewRemarks(''); }}>Review</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="sa-panel">
            <h3 className="sa-panel-title">School Skills Verification ({queue.skills?.length ?? 0})</h3>
            {(queue.skills?.length ?? 0) === 0 ? <EmptyState title="No school skills found" description="Submitted student skills appear here for verification." /> : (
              <div className="sa-table-wrap">
                <table className="sa-table">
                  <thead><tr><th>Skill</th><th>Student</th><th>Category</th><th>Level</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {(queue.skills ?? []).map((sk) => (
                      <tr key={sk.id}>
                        <td><strong>{sk.name}</strong></td>
                        <td>{sk.student.user.fullName || 'Student'}</td>
                        <td>{sk.category || '—'}</td>
                        <td>{sk.level || '—'}</td>
                        <td><StatusBadge status={sk.status} /></td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {sk.evidenceFileId && <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${sk.evidenceFileId}/download`, accessToken, 'skill-evidence')}>Evidence</button>}
                            <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => { setReviewTarget({ kind: 'SKILL', id: sk.id, title: sk.name }); setReviewAction('VERIFIED'); setReviewRemarks(''); }}>Review</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="sa-panel">
            <h3 className="sa-panel-title">School Projects Verification ({queue.projects.length})</h3>
            {queue.projects.length === 0 ? <EmptyState title="No school projects pending review" description="Submitted projects appear here." /> : (
              <div className="sa-table-wrap">
                <table className="sa-table">
                  <thead><tr><th>Project</th><th>Student</th><th>Category</th><th>Source</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {queue.projects.map((p) => (
                      <tr key={p.id}>
                        <td><strong>{p.title}</strong></td>
                        <td>{p.student.user.fullName || 'Student'}</td>
                        <td>{p.category}</td>
                        <td>{p.projectSource}</td>
                        <td><StatusBadge status={p.verificationStatus} /></td>
                        <td><button type="button" className="btn btn-primary sa-btn-sm" onClick={() => { setReviewTarget({ kind: 'PROJECT', id: p.id, title: p.title }); setReviewAction('VERIFIED'); setReviewRemarks(''); }}>Review</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'CERTIFICATES' && (
        <div className="sa-panel">
          <h3 className="sa-panel-title">School Certificate Monitoring ({queue.certificates.length})</h3>
          {queue.certificates.length === 0 ? <EmptyState title="No submitted certificates" description="Student and official competition certificates appear here." /> : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead><tr><th>Student</th><th>Certificate</th><th>Issuer</th><th>Credential ID</th><th>Issue Date</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {queue.certificates.map((c) => (
                    <tr key={c.id}>
                      <td><strong>{c.student.user.fullName || 'Student'}</strong></td>
                      <td>{c.title}</td>
                      <td>{c.issuingOrganization}</td>
                      <td>{c.credentialId || '—'}</td>
                      <td>{formatDate(c.issueDate)}</td>
                      <td><StatusBadge status={c.status} /></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {c.certificateFileId && <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${c.certificateFileId}/download`, accessToken, `cert-${c.id}`)}>Download</button>}
                          {c.competitionResultId ? (
                            <span style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>Official Award</span>
                          ) : (
                            <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => { setReviewTarget({ kind: 'CERTIFICATE', id: c.id, title: c.title }); setReviewAction('VERIFIED'); setReviewRemarks(''); }}>Review</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'REPORTS' && (
        <div className="sa-panel">
          <div className="sa-toolbar" style={{ marginBottom: 14 }}>
            <select className="sa-select" style={{ maxWidth: 260 }} value={reportType} onChange={(e) => setReportType(e.target.value as typeof reportType)}>
              <option value="student-portfolio">Student Portfolio Report</option>
              <option value="project-participation">Project Participation Report</option>
              <option value="verified-achievements">Verified Achievement Report</option>
              <option value="certificates">Certificate Report</option>
              <option value="class-summary">Class-wise Portfolio Summary</option>
              <option value="achievement-categories">Achievement Category Report</option>
            </select>
            {(['csv', 'xlsx', 'pdf'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                className="btn btn-primary sa-btn-sm"
                onClick={() => void apiDownload(`/skillfolio/school/reports/${reportType}/export?format=${fmt}`, accessToken, `school-skillfolio-${reportType}.${fmt}`)}
              >
                Export {fmt.toUpperCase()}
              </button>
            ))}
          </div>
          {!report || report.rows.length === 0 ? <EmptyState title="No report records" description="Data populates as students build their Skillfolios." /> : (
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
                  {report.rows.map((r, idx) => <tr key={idx}>{report.columns.map((c) => <td key={c}>{String(r[c] ?? '—')}</td>)}</tr>)}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {reviewTarget && (
        <Modal title={`School Review (${reviewTarget.kind}): ${reviewTarget.title}`} onClose={() => setReviewTarget(null)}>
          <form onSubmit={(e) => void submitReview(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sa-field">
              <label>Decision</label>
              <select className="sa-select" value={reviewAction} onChange={(e) => setReviewAction(e.target.value as typeof reviewAction)}>
                <option value="VERIFIED">Verify</option>
                {reviewTarget.kind !== 'ACHIEVEMENT' && (
                  <option value="ADDITIONAL_EVIDENCE_REQUIRED">Request Additional Evidence</option>
                )}
                <option value="REJECTED">Reject (Remarks Required)</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Remarks</label>
              <textarea className="sa-textarea" required={reviewAction !== 'VERIFIED'} value={reviewRemarks} onChange={(e) => setReviewRemarks(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Save Decision</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
