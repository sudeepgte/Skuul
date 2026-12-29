import { useEffect, useState } from 'react';
import { StatusBadge, formatDate } from '../school-admin/components/ui';
import '../student-portal/modules/talent-passport.css';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4001/api/v1').replace(/\/$/, '');

interface PublicPassportData {
  student: {
    fullName: string;
    username: string | null;
    bio: string | null;
    city: string | null;
    studentClass: string | null;
    section: string | null;
    academicYear: string | null;
    school: { name: string; board: string | null; city: string | null } | null;
    interests: string[];
  };
  verifiedSkills: { id: string; name: string; category: string; proficiencyLevel: string; verifiedAt: string | null }[];
  projects: {
    id: string;
    title: string;
    category: string;
    description: string | null;
    skillsUsed: string[];
    externalUrl: string | null;
    githubUrl: string | null;
    completedAt: string | null;
  }[];
  verifiedAchievements: {
    id: string;
    title: string;
    category: string;
    issuingOrganization: string | null;
    achievementDate: string;
    verifiedAt: string | null;
  }[];
  certificates: {
    id: string;
    rankOrAward: string;
    publishedAt: string;
    competition: { name: string; organiserName: string };
  }[];
  badges?: { id: string; name: string; category: string; description: string; issuedAt: string }[];
  sharedAt: string;
}

export function PublicPassportPage({ token, onBackHome }: { token: string; onBackHome: () => void }) {
  const [data, setData] = useState<PublicPassportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        const res = await fetch(`${API_BASE}/public/passport/${encodeURIComponent(token)}`);
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(json?.message ?? 'This Skillfolio is private, revoked, or does not exist.');
        }
        if (active) setData(json?.data ?? json);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load Skillfolio');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return (
      <div className="tp-public-shell">
        <div className="tp-public-container">
          <div className="tp-card">Loading verified Skillfolio…</div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="tp-public-shell">
        <div className="tp-public-container">
          <div className="tp-card" style={{ textAlign: 'center', padding: 36 }}>
            <h2 style={{ margin: '0 0 8px' }}>Skillfolio Unavailable</h2>
            <p style={{ color: '#b2c6c5', margin: '0 0 18px' }}>{error ?? 'This share link is no longer active.'}</p>
            <button type="button" className="btn btn-primary" onClick={onBackHome}>
              Back to Skiilskuul
            </button>
          </div>
        </div>
      </div>
    );
  }

  const initials = data.student.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="tp-public-shell">
      <div className="tp-public-container">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ color: '#da7b93', letterSpacing: '0.03em' }}>SKIILSKUUL · VERIFIED SKILLFOLIO</strong>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={onBackHome}>
            Visit Skiilskuul
          </button>
        </div>

        <div className="tp-hero">
          <div className="tp-identity">
            <div className="tp-avatar">{initials || 'ST'}</div>
            <div>
              <h1 className="tp-name">{data.student.fullName}</h1>
              <div className="tp-meta">
                {data.student.school?.name ?? 'Skiilskuul Student'}
                {data.student.studentClass ? ` · Class ${data.student.studentClass}` : ''}
                {data.student.section ? `-${data.student.section}` : ''}
                {data.student.city ? ` · ${data.student.city}` : ''}
              </div>
              {data.student.bio && <p style={{ fontSize: '0.88rem', color: '#d7e5e5', margin: '8px 0 0' }}>{data.student.bio}</p>}
            </div>
          </div>
        </div>

        <div className="tp-kpi-grid">
          <div className="tp-kpi accent"><div className="tp-kpi-val">{data.verifiedSkills.length}</div><div className="tp-kpi-label">Verified Skills</div></div>
          <div className="tp-kpi"><div className="tp-kpi-val">{data.projects.length}</div><div className="tp-kpi-label">Public Projects</div></div>
          <div className="tp-kpi"><div className="tp-kpi-val">{data.verifiedAchievements.length}</div><div className="tp-kpi-label">Verified Achievements</div></div>
          <div className="tp-kpi"><div className="tp-kpi-val">{data.certificates.length}</div><div className="tp-kpi-label">Certificates</div></div>
        </div>

        <div className="tp-card">
          <h3 className="sa-panel-title" style={{ margin: 0 }}>Verified Skills</h3>
          {data.verifiedSkills.length === 0 ? (
            <p style={{ color: '#b2c6c5', fontSize: '0.86rem', margin: 0 }}>No publicly verified skills yet.</p>
          ) : (
            <div className="tp-tag-row">
              {data.verifiedSkills.map((s) => (
                <span key={s.id} className="tp-tag">
                  {s.name} · {s.category} · <StatusBadge status="VERIFIED" />
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="tp-card">
          <h3 className="sa-panel-title" style={{ margin: 0 }}>Public Projects</h3>
          {data.projects.length === 0 ? (
            <p style={{ color: '#b2c6c5', fontSize: '0.86rem', margin: 0 }}>No public projects shared yet.</p>
          ) : (
            <div className="tp-card-grid">
              {data.projects.map((p) => (
                <div key={p.id} className="tp-card">
                  <strong>{p.title}</strong>
                  <div style={{ fontSize: '0.78rem', color: '#b2c6c5' }}>{p.category}{p.completedAt ? ` · ${formatDate(p.completedAt)}` : ''}</div>
                  {p.description && <p style={{ fontSize: '0.84rem', margin: 0 }}>{p.description}</p>}
                  {p.skillsUsed.length > 0 && (
                    <div className="tp-tag-row">{p.skillsUsed.map((sk) => <span key={sk} className="tp-tag">{sk}</span>)}</div>
                  )}
                  <div className="tp-card-actions">
                    {p.externalUrl && <a href={p.externalUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm">Live Link</a>}
                    {p.githubUrl && <a href={p.githubUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm">GitHub</a>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {data.verifiedAchievements.length > 0 && (
          <div className="tp-card">
            <h3 className="sa-panel-title" style={{ margin: 0 }}>Verified Achievements</h3>
            <div className="tp-card-grid">
              {data.verifiedAchievements.map((a) => (
                <div key={a.id} className="tp-card">
                  <div className="tp-card-head">
                    <strong>{a.title}</strong>
                    <StatusBadge status="VERIFIED" />
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#b2c6c5' }}>
                    {a.category}{a.issuingOrganization ? ` · ${a.issuingOrganization}` : ''} · {formatDate(a.achievementDate)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {data.certificates.length > 0 && (
          <div className="tp-card">
            <h3 className="sa-panel-title" style={{ margin: 0 }}>Verified Certificates</h3>
            <div className="tp-card-grid">
              {data.certificates.map((c) => (
                <div key={c.id} className="tp-card">
                  <strong>{c.rankOrAward}</strong>
                  <div style={{ fontSize: '0.78rem', color: '#b2c6c5' }}>
                    {c.competition.organiserName} · {formatDate(c.publishedAt)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {data.badges && data.badges.length > 0 && (
          <div className="tp-card">
            <h3 className="sa-panel-title" style={{ margin: 0 }}>Earned Badges</h3>
            <div className="tp-tag-row">
              {data.badges.map((b) => (
                <span key={b.id} className="tp-tag">
                  {b.name} ({b.category})
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
