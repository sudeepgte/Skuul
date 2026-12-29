import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyPanel, ErrorPanel, LoadingPanel, Pager, Pill, SaModal, fmtDate } from '../components/SuperAdminUi';
import type { PaginationMeta } from '../types';

type AdminTab = 'ANALYTICS' | 'PORTFOLIOS' | 'ESCALATIONS' | 'TAXONOMY' | 'BADGES_SOURCES' | 'RULES_AUDIT';

interface AnalyticsPayload {
  kpis: {
    totalSkillfolios: number;
    totalProjects: number;
    totalCertificates: number;
    totalAchievements: number;
    verifiedRecords: number;
    pendingVerification: number;
    rejectedRecords: number;
    activeSchools: number;
    avgVerificationTurnaroundHours: number;
  };
  projectCategoryDistribution: { category: string; count: number }[];
  achievementCategoryDistribution: { category: string; count: number }[];
}

interface AdminPortfolioRow {
  portfolioId: string;
  studentName: string;
  school: { id: string; name: string; code: string } | null;
  studentClass: string | null;
  section: string | null;
  visibility: string;
  accountStatus: string;
  skillsCount: number;
  projectsCount: number;
  certificatesCount: number;
  achievementsCount: number;
  verifiedAchievementsCount: number;
}

interface TaxonomyPayload {
  skillCategories: { id: string; kind: string; name: string; defaultAuthority: string; parentCategory: string | null; description: string | null; sortOrder: number; isActive: boolean }[];
  projectCategories: { id: string; kind: string; name: string; defaultAuthority: string; description: string | null; allowedEvidenceTypes: string[]; sortOrder: number; isActive: boolean }[];
  certificateCategories: { id: string; kind: string; name: string; defaultAuthority: string; isActive: boolean }[];
  achievementCategories: { id: string; kind: string; name: string; defaultAuthority: string; isActive: boolean }[];
  controlledSkills: { id: string; name: string; categoryName: string; parentCategory: string | null; isActive: boolean }[];
  recognisedSources: { id: string; name: string; category: string; website: string | null; verificationUrlPattern: string | null; verificationMethod: string; isRecognised: boolean; isActive: boolean }[];
  verificationRules: { id: string; recordType: string; label: string; normalAuthority: string; allowTeacher: boolean; allowSchoolAdmin: boolean; allowExternal: boolean; allowSuperAdmin: boolean; requireEvidence: boolean; notes: string | null }[];
  badgeDefinitions: { id: string; code: string; name: string; description: string; category: string; criteriaSummary: string; ruleType: string; requiredVerification: boolean; issuingAuthority: string; isActive: boolean }[];
}

export function SuperAdminSkillfolioView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify?: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<AdminTab>('ANALYTICS');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [localMsg, setLocalMsg] = useState<string | null>(null);

  const toast = useCallback(
    (msg: string, tone: 'success' | 'error') => {
      if (onNotify) onNotify(msg, tone);
      else {
        setLocalMsg(msg);
        window.setTimeout(() => setLocalMsg(null), 3500);
      }
    },
    [onNotify],
  );

  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [portfolios, setPortfolios] = useState<AdminPortfolioRow[]>([]);
  const [schools, setSchools] = useState<{ id: string; name: string }[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [filterSchool, setFilterSchool] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [search, setSearch] = useState('');

  const [escSection, setEscSection] = useState<'ESCALATED' | 'FRAUD' | 'PENDING' | 'VERIFIED' | 'REJECTED'>('ESCALATED');
  const [escalations, setEscalations] = useState<{
    disputes: { id: string; recordTitle: string; entityType: string; originalStatus: string; reason: string; isSuspectedFraud: boolean; status: string; createdAt: string; school: { name: string }; student: { user: { fullName: string | null } } }[];
    achievements: { id: string; title: string; category: string; status: string; verificationLevel: string; school: { name: string }; student: { user: { fullName: string | null } } }[];
    projects: { id: string; title: string; category: string; verificationStatus: string; student: { school: { name: string } | null; user: { fullName: string | null } } }[];
    certificates: { id: string; title: string; issuingOrganization: string; status: string; school: { name: string }; student: { user: { fullName: string | null } } }[];
  }>({ disputes: [], achievements: [], projects: [], certificates: [] });

  const [resolveTarget, setResolveTarget] = useState<{ id: string; title: string } | null>(null);
  const [resolveForm, setResolveForm] = useState({
    status: 'RESOLVED',
    resolutionNote: '',
    isSuspectedFraud: false,
    applyVerifiedOverride: false,
    suspendRecord: false,
  });

  const [taxonomy, setTaxonomy] = useState<TaxonomyPayload | null>(null);
  const [catForm, setCatForm] = useState({ kind: 'SKILL', name: '', description: '', defaultAuthority: 'TEACHER', parentCategory: '' });
  const [skillCatItem, setSkillCatItem] = useState({ name: '', categoryName: 'Programming and Technology', description: '' });
  const [sourceForm, setSourceForm] = useState({ name: '', category: 'Technical', website: '', verificationUrlPattern: '', verificationMethod: 'CREDENTIAL_URL' });
  const [badgeForm, setBadgeForm] = useState({ code: '', name: '', category: 'STEM', description: '', criteriaSummary: '', ruleType: 'CATEGORY_VERIFIED', requiredVerification: true });

  const [competitions, setCompetitions] = useState<{ id: string; name: string }[]>([]);
  const [awardForm, setAwardForm] = useState({ competitionId: '', studentId: '', rankOrAward: '', remarks: '', credentialUrl: '' });
  const [auditLogs, setAuditLogs] = useState<{ id: string; action: string; entityType: string; actorEmail: string; summary: string; createdAt: string }[]>([]);

  const loadPortfolios = useCallback(
    async (page = 1) => {
      const qs = new URLSearchParams({ page: String(page) });
      if (filterSchool) qs.set('schoolId', filterSchool);
      if (filterClass.trim()) qs.set('studentClass', filterClass.trim());
      if (search.trim()) qs.set('search', search.trim());
      const pRes = await apiRequest<{ items: AdminPortfolioRow[]; schools: { id: string; name: string }[]; pagination: PaginationMeta }>(
        `/skillfolio/admin/portfolios?${qs}`,
        accessToken,
      );
      setPortfolios(pRes.items);
      setSchools(pRes.schools);
      setMeta(pRes.pagination);
    },
    [accessToken, filterClass, filterSchool, search],
  );

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [anRes, taxRes, escRes, logRes, compRes] = await Promise.all([
        apiRequest<AnalyticsPayload>('/skillfolio/admin/overview', accessToken),
        apiRequest<TaxonomyPayload>('/skillfolio/admin/taxonomy', accessToken),
        apiRequest<typeof escalations>(`/skillfolio/admin/escalations?section=${escSection}`, accessToken),
        apiRequest<{ items: typeof auditLogs }>('/skillfolio/admin/audit-logs', accessToken),
        apiRequest<{ items: { id: string; name: string }[] }>('/super-admin/competitions?limit=30', accessToken),
      ]);
      setAnalytics(anRes);
      setTaxonomy(taxRes);
      setEscalations(escRes);
      setAuditLogs(logRes.items);
      setCompetitions(compRes.items);
      await loadPortfolios(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Skillfolio governance console');
    } finally {
      setLoading(false);
    }
  }, [accessToken, escSection, loadPortfolios]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function resolveDispute(e: FormEvent) {
    e.preventDefault();
    if (!resolveTarget) return;
    try {
      await apiRequest(`/skillfolio/admin/escalations/${resolveTarget.id}/resolve`, accessToken, {
        method: 'POST',
        body: JSON.stringify(resolveForm),
      });
      setResolveTarget(null);
      toast('Dispute resolution recorded & audit logged', 'success');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Resolution failed', 'error');
    }
  }

  async function addCategory(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/skillfolio/admin/categories', accessToken, { method: 'POST', body: JSON.stringify(catForm) });
      setCatForm({ kind: 'SKILL', name: '', description: '', defaultAuthority: 'TEACHER', parentCategory: '' });
      toast('Category saved', 'success');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Save failed', 'error');
    }
  }

  async function toggleCategory(id: string) {
    try {
      await apiRequest(`/skillfolio/admin/categories/${id}/toggle`, accessToken, { method: 'PATCH' });
      toast('Category status toggled', 'success');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Toggle failed', 'error');
    }
  }

  async function addControlledSkill(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/skillfolio/admin/skills-catalog', accessToken, { method: 'POST', body: JSON.stringify(skillCatItem) });
      setSkillCatItem({ name: '', categoryName: taxonomy?.skillCategories[0]?.name || 'Other', description: '' });
      toast('Controlled skill added', 'success');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed', 'error');
    }
  }

  async function addRecognisedSource(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/skillfolio/admin/recognised-sources', accessToken, { method: 'POST', body: JSON.stringify(sourceForm) });
      setSourceForm({ name: '', category: 'Technical', website: '', verificationUrlPattern: '', verificationMethod: 'CREDENTIAL_URL' });
      toast('Recognised issuer source added', 'success');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed', 'error');
    }
  }

  async function addBadge(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/skillfolio/admin/badges', accessToken, {
        method: 'POST',
        body: JSON.stringify({ ...badgeForm, ruleConfig: { minCount: 1 } }),
      });
      setBadgeForm({ code: '', name: '', category: 'STEM', description: '', criteriaSummary: '', ruleType: 'CATEGORY_VERIFIED', requiredVerification: true });
      toast('Badge definition saved', 'success');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to create badge', 'error');
    }
  }

  async function updateRule(rule: TaxonomyPayload['verificationRules'][number], patch: Partial<TaxonomyPayload['verificationRules'][number]>) {
    try {
      await apiRequest(`/skillfolio/admin/verification-rules/${rule.id}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({
          normalAuthority: patch.normalAuthority ?? rule.normalAuthority,
          allowTeacher: patch.allowTeacher ?? rule.allowTeacher,
          allowSchoolAdmin: patch.allowSchoolAdmin ?? rule.allowSchoolAdmin,
          allowExternal: patch.allowExternal ?? rule.allowExternal,
          allowSuperAdmin: patch.allowSuperAdmin ?? rule.allowSuperAdmin,
          requireEvidence: patch.requireEvidence ?? rule.requireEvidence,
          notes: rule.notes ?? undefined,
        }),
      });
      toast(`Rule "${rule.recordType}" updated`, 'success');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Rule update failed', 'error');
    }
  }

  async function publishCompAward(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/skillfolio/admin/competition-awards', accessToken, {
        method: 'POST',
        body: JSON.stringify(awardForm),
      });
      setAwardForm({ competitionId: '', studentId: '', rankOrAward: '', remarks: '', credentialUrl: '' });
      toast('Official competition award & Skillfolio achievement published', 'success');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Publish failed', 'error');
    }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void loadAll()} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {localMsg && (
        <div style={{ padding: '10px 14px', borderRadius: 10, background: '#376E6F', color: '#fff', fontWeight: 700, fontSize: '0.84rem' }}>
          {localMsg}
        </div>
      )}

      <div className="sap-panel">
        <div className="sap-panel-head">
          <div>
            <h2 className="sap-panel-title">Skillfolio Platform Governance</h2>
            <div className="sap-panel-sub">Platform taxonomy, verification authority matrix, badges, recognised sources, disputes & audit</div>
          </div>
          <div className="sap-tabs" style={{ marginBottom: 0 }}>
            <button type="button" className={`sap-tab ${tab === 'ANALYTICS' ? 'active' : ''}`} onClick={() => setTab('ANALYTICS')}>Analytics</button>
            <button type="button" className={`sap-tab ${tab === 'PORTFOLIOS' ? 'active' : ''}`} onClick={() => setTab('PORTFOLIOS')}>All Skillfolios</button>
            <button type="button" className={`sap-tab ${tab === 'ESCALATIONS' ? 'active' : ''}`} onClick={() => setTab('ESCALATIONS')}>Escalations & Audit</button>
            <button type="button" className={`sap-tab ${tab === 'TAXONOMY' ? 'active' : ''}`} onClick={() => setTab('TAXONOMY')}>Categories & Skills</button>
            <button type="button" className={`sap-tab ${tab === 'BADGES_SOURCES' ? 'active' : ''}`} onClick={() => setTab('BADGES_SOURCES')}>Badges & Issuers</button>
            <button type="button" className={`sap-tab ${tab === 'RULES_AUDIT' ? 'active' : ''}`} onClick={() => setTab('RULES_AUDIT')}>Verification Rules & Awards</button>
          </div>
        </div>
      </div>

      {loading || !analytics || !taxonomy ? (
        <LoadingPanel />
      ) : (
        <>
          {tab === 'ANALYTICS' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="tp-kpi-grid">
                <div className="tp-kpi"><div className="tp-kpi-val">{analytics.kpis.totalSkillfolios}</div><div className="tp-kpi-label">Total Skillfolios</div></div>
                <div className="tp-kpi"><div className="tp-kpi-val">{analytics.kpis.totalProjects}</div><div className="tp-kpi-label">Total Projects</div></div>
                <div className="tp-kpi"><div className="tp-kpi-val">{analytics.kpis.totalCertificates}</div><div className="tp-kpi-label">Certificates</div></div>
                <div className="tp-kpi"><div className="tp-kpi-val">{analytics.kpis.totalAchievements}</div><div className="tp-kpi-label">Achievements</div></div>
                <div className="tp-kpi accent"><div className="tp-kpi-val">{analytics.kpis.verifiedRecords}</div><div className="tp-kpi-label">Verified Records</div></div>
                <div className="tp-kpi"><div className="tp-kpi-val">{analytics.kpis.pendingVerification}</div><div className="tp-kpi-label">Pending Queue</div></div>
                <div className="tp-kpi"><div className="tp-kpi-val">{analytics.kpis.activeSchools}</div><div className="tp-kpi-label">Active Schools</div></div>
                <div className="tp-kpi"><div className="tp-kpi-val">{analytics.kpis.avgVerificationTurnaroundHours}h</div><div className="tp-kpi-label">Avg Turnaround</div></div>
              </div>

              <div className="sap-grid-2">
                <div className="sap-panel">
                  <h3 className="sap-panel-title">Project Category Distribution</h3>
                  {analytics.projectCategoryDistribution.length === 0 ? <EmptyPanel title="No project stats yet" description="Categories populate as students publish projects." /> : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                      {analytics.projectCategoryDistribution.map((c) => (
                        <Pill key={c.category} label={`${c.category}: ${c.count}`} />
                      ))}
                    </div>
                  )}
                </div>
                <div className="sap-panel">
                  <h3 className="sap-panel-title">Achievement Category Distribution</h3>
                  {analytics.achievementCategoryDistribution.length === 0 ? <EmptyPanel title="No achievement stats yet" description="Categories populate as students submit achievements." /> : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                      {analytics.achievementCategoryDistribution.map((c) => (
                        <Pill key={c.category} label={`${c.category}: ${c.count}`} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'PORTFOLIOS' && (
            <div className="sap-panel">
              <div className="sap-toolbar">
                <input className="sap-input" placeholder="Search student or school..." value={search} onChange={(e) => setSearch(e.target.value)} />
                <select className="sap-select" value={filterSchool} onChange={(e) => setFilterSchool(e.target.value)}>
                  <option value="">All Schools</option>
                  {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <input className="sap-input" style={{ maxWidth: 140 }} placeholder="Class..." value={filterClass} onChange={(e) => setFilterClass(e.target.value)} />
                <button type="button" className="sap-btn sap-btn-primary sap-btn-sm" onClick={() => void loadPortfolios(1)}>Filter</button>
              </div>
              {portfolios.length === 0 ? <EmptyPanel title="No Skillfolios matched" description="Adjust filters above." /> : (
                <>
                  <div className="sap-table-wrap">
                    <table className="sap-table">
                      <thead><tr><th>Portfolio ID</th><th>Student</th><th>School</th><th>Class</th><th>Skills</th><th>Projects</th><th>Certs</th><th>Verified Ach.</th><th>Visibility</th></tr></thead>
                      <tbody>
                        {portfolios.map((p) => (
                          <tr key={p.portfolioId}>
                            <td><code>{p.portfolioId.slice(0, 8)}</code></td>
                            <td><strong>{p.studentName}</strong></td>
                            <td>{p.school?.name ?? '—'}</td>
                            <td>{p.studentClass || '—'}{p.section ? `-${p.section}` : ''}</td>
                            <td>{p.skillsCount}</td>
                            <td>{p.projectsCount}</td>
                            <td>{p.certificatesCount}</td>
                            <td>{p.verifiedAchievementsCount}</td>
                            <td><Pill label={p.visibility} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pager meta={meta} onPage={(p) => void loadPortfolios(p)} />
                </>
              )}
            </div>
          )}

          {tab === 'ESCALATIONS' && (
            <div className="sap-panel">
              <div className="sap-tabs" style={{ marginBottom: 14 }}>
                {(['ESCALATED', 'FRAUD', 'PENDING', 'VERIFIED', 'REJECTED'] as const).map((sec) => (
                  <button key={sec} type="button" className={`sap-tab ${escSection === sec ? 'active' : ''}`} onClick={() => setEscSection(sec)}>
                    {sec}
                  </button>
                ))}
              </div>
              {(escSection === 'ESCALATED' || escSection === 'FRAUD') ? (
                escalations.disputes.length === 0 ? (
                  <EmptyPanel title={`No ${escSection.toLowerCase()} items`} description="Disputed records and suspected fraud escalations appear here." />
                ) : (
                  <div className="sap-table-wrap">
                    <table className="sap-table">
                      <thead><tr><th>Record</th><th>Type</th><th>School / Student</th><th>Original</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
                      <tbody>
                        {escalations.disputes.map((d) => (
                          <tr key={d.id}>
                            <td><strong>{d.recordTitle}</strong>{d.isSuspectedFraud && <Pill label="SUSPECTED FRAUD" />}</td>
                            <td>{d.entityType}</td>
                            <td>{d.school.name} · {d.student.user.fullName || 'Student'}</td>
                            <td><Pill label={d.originalStatus} /></td>
                            <td style={{ maxWidth: 240 }}>{d.reason}</td>
                            <td><Pill label={d.status} /></td>
                            <td>
                              <button
                                type="button"
                                className="sap-btn sap-btn-primary sap-btn-sm"
                                onClick={() => {
                                  setResolveTarget({ id: d.id, title: d.recordTitle });
                                  setResolveForm({ status: 'RESOLVED', resolutionNote: '', isSuspectedFraud: d.isSuspectedFraud, applyVerifiedOverride: false, suspendRecord: false });
                                }}
                              >
                                Resolve
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div><strong>Achievements ({escalations.achievements.length})</strong>: {escalations.achievements.map((a) => `${a.title} (${a.school.name})`).join(' · ') || 'None'}</div>
                  <div><strong>Projects ({escalations.projects.length})</strong>: {escalations.projects.map((p) => `${p.title} (${p.student.school?.name || '—'})`).join(' · ') || 'None'}</div>
                  <div><strong>Certificates ({escalations.certificates.length})</strong>: {escalations.certificates.map((c) => `${c.title} (${c.issuingOrganization})`).join(' · ') || 'None'}</div>
                </div>
              )}
            </div>
          )}

          {tab === 'TAXONOMY' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <form className="sap-panel" onSubmit={(e) => void addCategory(e)} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <div className="sap-field"><label>Domain</label><select className="sap-select" value={catForm.kind} onChange={(e) => setCatForm((f) => ({ ...f, kind: e.target.value }))}><option value="SKILL">Skill Category</option><option value="PROJECT">Project Category</option><option value="CERTIFICATE">Certificate Category</option><option value="ACHIEVEMENT">Achievement Category</option></select></div>
                <div className="sap-field"><label>Category Name *</label><input className="sap-input" required value={catForm.name} onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))} /></div>
                <div className="sap-field"><label>Default Authority</label><select className="sap-select" value={catForm.defaultAuthority} onChange={(e) => setCatForm((f) => ({ ...f, defaultAuthority: e.target.value }))}><option value="TEACHER">Teacher</option><option value="SCHOOL_ADMIN">School Admin</option><option value="EXTERNAL_ORGANISER">External Organiser</option><option value="SELF_ONLY">Self-Declared</option></select></div>
                <button type="submit" className="sap-btn sap-btn-primary">Add Category</button>
              </form>

              <div className="sap-panel">
                <h3 className="sap-panel-title" style={{ marginBottom: 10 }}>Configured Categories</h3>
                <div className="sap-table-wrap">
                  <table className="sap-table">
                    <thead><tr><th>Kind</th><th>Name</th><th>Default Authority</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {[
                        ...taxonomy.skillCategories,
                        ...taxonomy.projectCategories,
                        ...taxonomy.certificateCategories,
                        ...taxonomy.achievementCategories,
                      ].map((c) => (
                        <tr key={c.id}>
                          <td>{c.kind}</td>
                          <td><strong>{c.name}</strong></td>
                          <td>{c.defaultAuthority}</td>
                          <td><Pill label={c.isActive ? 'ACTIVE' : 'INACTIVE'} /></td>
                          <td><button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => void toggleCategory(c.id)}>{c.isActive ? 'Disable' : 'Enable'}</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <form className="sap-panel" onSubmit={(e) => void addControlledSkill(e)} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <div className="sap-field"><label>Controlled Skill Name *</label><input className="sap-input" required value={skillCatItem.name} onChange={(e) => setSkillCatItem((f) => ({ ...f, name: e.target.value }))} /></div>
                <div className="sap-field"><label>Skill Category</label><select className="sap-select" value={skillCatItem.categoryName} onChange={(e) => setSkillCatItem((f) => ({ ...f, categoryName: e.target.value }))}>{taxonomy.skillCategories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}</select></div>
                <button type="submit" className="sap-btn sap-btn-primary">Add Controlled Skill</button>
              </form>
            </div>
          )}

          {tab === 'BADGES_SOURCES' && (
            <div className="sap-grid-2">
              <div className="sap-panel">
                <h3 className="sap-panel-title" style={{ marginBottom: 10 }}>Recognised Certificate Issuers</h3>
                <form onSubmit={(e) => void addRecognisedSource(e)} style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
                  <input className="sap-input" required placeholder="Issuer Name *" value={sourceForm.name} onChange={(e) => setSourceForm((f) => ({ ...f, name: e.target.value }))} />
                  <input className="sap-input" required placeholder="Category *" value={sourceForm.category} onChange={(e) => setSourceForm((f) => ({ ...f, category: e.target.value }))} />
                  <input className="sap-input" placeholder="Verification URL Pattern" value={sourceForm.verificationUrlPattern} onChange={(e) => setSourceForm((f) => ({ ...f, verificationUrlPattern: e.target.value }))} />
                  <button type="submit" className="sap-btn sap-btn-primary sap-btn-sm">Add Recognised Issuer</button>
                </form>
                <div style={{ display: 'grid', gap: 6 }}>
                  {taxonomy.recognisedSources.map((s) => (
                    <div key={s.id} style={{ padding: 8, borderRadius: 8, background: 'rgba(255,255,255,0.03)', display: 'flex', justifyContent: 'space-between' }}>
                      <span><strong>{s.name}</strong> ({s.category})</span>
                      <Pill label={s.verificationMethod} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="sap-panel">
                <h3 className="sap-panel-title" style={{ marginBottom: 10 }}>Badge Rules & Definitions</h3>
                <form onSubmit={(e) => void addBadge(e)} style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
                  <input className="sap-input" required placeholder="Code e.g. AI_BUILDER *" value={badgeForm.code} onChange={(e) => setBadgeForm((f) => ({ ...f, code: e.target.value }))} />
                  <input className="sap-input" required placeholder="Badge Name *" value={badgeForm.name} onChange={(e) => setBadgeForm((f) => ({ ...f, name: e.target.value }))} />
                  <input className="sap-input" required placeholder="Criteria Summary *" value={badgeForm.criteriaSummary} onChange={(e) => setBadgeForm((f) => ({ ...f, criteriaSummary: e.target.value }))} />
                  <textarea className="sap-textarea" required placeholder="Description *" value={badgeForm.description} onChange={(e) => setBadgeForm((f) => ({ ...f, description: e.target.value }))} />
                  <button type="submit" className="sap-btn sap-btn-primary sap-btn-sm">Create Badge Rule</button>
                </form>
                <div style={{ display: 'grid', gap: 6 }}>
                  {taxonomy.badgeDefinitions.map((b) => (
                    <div key={b.id} style={{ padding: 8, borderRadius: 8, background: 'rgba(255,255,255,0.03)' }}>
                      <strong>{b.name}</strong> ({b.ruleType}) — <span style={{ fontSize: '0.76rem', color: 'var(--sap-muted)' }}>{b.criteriaSummary}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'RULES_AUDIT' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="sap-panel">
                <h3 className="sap-panel-title" style={{ marginBottom: 10 }}>Skillfolio Verification Authority Matrix</h3>
                <div className="sap-table-wrap">
                  <table className="sap-table">
                    <thead><tr><th>Record Type</th><th>Normal Authority</th><th>Teacher</th><th>School Admin</th><th>External</th><th>Super Admin</th></tr></thead>
                    <tbody>
                      {taxonomy.verificationRules.map((r) => (
                        <tr key={r.id}>
                          <td><strong>{r.label}</strong><div style={{ fontSize: '0.72rem', color: 'var(--sap-muted)' }}>{r.notes}</div></td>
                          <td><Pill label={r.normalAuthority} /></td>
                          <td><input type="checkbox" checked={r.allowTeacher} onChange={(e) => void updateRule(r, { allowTeacher: e.target.checked })} /></td>
                          <td><input type="checkbox" checked={r.allowSchoolAdmin} onChange={(e) => void updateRule(r, { allowSchoolAdmin: e.target.checked })} /></td>
                          <td><input type="checkbox" checked={r.allowExternal} onChange={(e) => void updateRule(r, { allowExternal: e.target.checked })} /></td>
                          <td><input type="checkbox" checked={r.allowSuperAdmin} onChange={(e) => void updateRule(r, { allowSuperAdmin: e.target.checked })} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <form className="sap-panel" onSubmit={(e) => void publishCompAward(e)} style={{ display: 'grid', gap: 10 }}>
                <h3 className="sap-panel-title" style={{ margin: 0 }}>Publish Official Competition Result into Student Skillfolio</h3>
                <div className="sap-grid-2">
                  <div className="sap-field"><label>Competition *</label><select className="sap-select" required value={awardForm.competitionId} onChange={(e) => setAwardForm((f) => ({ ...f, competitionId: e.target.value }))}><option value="">Select competition</option>{competitions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                  <div className="sap-field"><label>Student Profile UUID *</label><input className="sap-input" required value={awardForm.studentId} onChange={(e) => setAwardForm((f) => ({ ...f, studentId: e.target.value }))} placeholder="Portfolio ID from All Skillfolios table" /></div>
                  <div className="sap-field"><label>Official Rank / Award *</label><input className="sap-input" required value={awardForm.rankOrAward} onChange={(e) => setAwardForm((f) => ({ ...f, rankOrAward: e.target.value }))} placeholder="e.g. Gold Medal — 1st Place" /></div>
                  <div className="sap-field"><label>Official Verification URL</label><input className="sap-input" value={awardForm.credentialUrl} onChange={(e) => setAwardForm((f) => ({ ...f, credentialUrl: e.target.value }))} placeholder="https://..." /></div>
                </div>
                <div><button type="submit" className="sap-btn sap-btn-primary sap-btn-sm">Publish Verified Result & Sync Skillfolio</button></div>
              </form>

              <div className="sap-panel">
                <h3 className="sap-panel-title" style={{ marginBottom: 10 }}>Immutable Skillfolio Audit Trail</h3>
                {auditLogs.length === 0 ? <EmptyPanel title="No audit logs yet" description="Sensitive verification & dispute actions appear here." /> : (
                  <div className="sap-table-wrap">
                    <table className="sap-table">
                      <thead><tr><th>Action</th><th>Entity</th><th>Actor</th><th>Summary</th><th>Timestamp</th></tr></thead>
                      <tbody>
                        {auditLogs.slice(0, 20).map((log) => (
                          <tr key={log.id}>
                            <td><code>{log.action}</code></td>
                            <td>{log.entityType}</td>
                            <td>{log.actorEmail}</td>
                            <td>{log.summary}</td>
                            <td>{fmtDate(log.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {resolveTarget && (
        <SaModal title={`Resolve Dispute: ${resolveTarget.title}`} onClose={() => setResolveTarget(null)}>
          <form onSubmit={(e) => void resolveDispute(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="sap-field">
              <label>Decision Status</label>
              <select className="sap-select" value={resolveForm.status} onChange={(e) => setResolveForm((f) => ({ ...f, status: e.target.value }))}>
                <option value="RESOLVED">Resolved</option>
                <option value="REJECTED">Dispute Rejected (Keep Original Decision)</option>
                <option value="SUSPENDED">Suspend Record (Fraud / Invalid)</option>
              </select>
            </div>
            <label style={{ display: 'flex', gap: 8, fontSize: '0.84rem' }}><input type="checkbox" checked={resolveForm.isSuspectedFraud} onChange={(e) => setResolveForm((f) => ({ ...f, isSuspectedFraud: e.target.checked }))} /> Flag as Suspected Fraud</label>
            <label style={{ display: 'flex', gap: 8, fontSize: '0.84rem' }}><input type="checkbox" checked={resolveForm.suspendRecord} onChange={(e) => setResolveForm((f) => ({ ...f, suspendRecord: e.target.checked, applyVerifiedOverride: false }))} /> Suspend & Reject Record in Student Skillfolio</label>
            <label style={{ display: 'flex', gap: 8, fontSize: '0.84rem' }}><input type="checkbox" checked={resolveForm.applyVerifiedOverride} onChange={(e) => setResolveForm((f) => ({ ...f, applyVerifiedOverride: e.target.checked, suspendRecord: false }))} /> Override & Mark Record Verified (only within escalated dispute authority)</label>
            <div className="sap-field">
              <label>Mandatory Resolution & Audit Remarks *</label>
              <textarea className="sap-textarea" required minLength={4} value={resolveForm.resolutionNote} onChange={(e) => setResolveForm((f) => ({ ...f, resolutionNote: e.target.value }))} />
            </div>
            <button type="submit" className="sap-btn sap-btn-primary">Save Resolution</button>
          </form>
        </SaModal>
      )}
    </div>
  );
}
