import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import { ErrorPanel, LoadingPanel, MetricCard, Pill, SimpleBarChart, fmtDate } from '../components/SuperAdminUi';
import type { SuperAdminSection } from '../types';

interface DashboardData {
  rangeDays: number;
  overview: {
    totalSchools: number;
    activeSchools: number;
    totalUsers: number;
    totalStudents: number;
    totalTeachers: number;
    totalParents: number;
    totalSchoolAdmins: number;
    activeUsers: number;
  };
  activity: {
    dailyActiveUsers: number;
    monthlyActiveUsers: number;
    newRegistrations: number;
    activeLearningActivities: number;
    competitions: number;
    events: number;
    communityPosts: number;
    contentPublished: number;
  };
  financial: {
    totalRevenue: number;
    subscriptionRevenue: number;
    successfulPayments: number;
    pendingPayments: number;
    failedPayments: number;
    activeSubscriptions: number;
    expiredSubscriptions: number;
  };
  approvals: {
    pendingSchools: number;
    pendingTeachers: number;
    pendingAchievements: number;
    pendingChangeRequests: number;
  };
  safety: {
    pendingReports: number;
    flaggedContent: number;
    securityAlerts: number;
    openSupportTickets: number;
    suspendedUsers: number;
  };
  trends: {
    registrations: { date: string; total: number; students: number; teachers: number }[];
    schools: { date: string; count: number }[];
  };
  recentActivity: { id: string; actorEmail: string; action: string; moduleKey: string; summary: string; createdAt: string }[];
  recentSchools: { id: string; name: string; code: string; status: string; createdAt: string }[];
}

export function DashboardOverviewView({
  accessToken,
  onNavigate,
  canAccess,
}: {
  accessToken: string;
  onNavigate: (s: SuperAdminSection) => void;
  canAccess: (key: SuperAdminSection) => boolean;
}) {
  const [rangeDays, setRangeDays] = useState(30);
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest<DashboardData>(`/super-admin/dashboard?rangeDays=${rangeDays}`, accessToken);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load platform dashboard');
    }
  }, [accessToken, rangeDays]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorPanel message={error} onRetry={() => void load()} />;
  if (!data) return <LoadingPanel text="Loading platform command centre…" />;

  const { overview, activity, financial, approvals, safety } = data;

  return (
    <>
      <div className="sap-panel" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14, background: 'linear-gradient(135deg, rgba(47,68,84,0.78) 0%, rgba(28,51,52,0.92) 100%)' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>Platform Command Centre</h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--sap-muted)' }}>
            Live cross-platform metrics across schools, educators, learners, governance, and verified billing.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <select className="sap-select" value={rangeDays} onChange={(e) => setRangeDays(Number(e.target.value))} aria-label="Date range">
            <option value={7}>Last 7 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={90}>Last 90 Days</option>
            <option value={365}>Last 365 Days</option>
          </select>
          {canAccess('schools') && (
            <button type="button" className="sap-btn sap-btn-primary" onClick={() => onNavigate('schools')}>Add / Review Schools</button>
          )}
          {canAccess('competitions') && (
            <button type="button" className="sap-btn sap-btn-teal" onClick={() => onNavigate('competitions')}>Competitions</button>
          )}
          {canAccess('notifications') && (
            <button type="button" className="sap-btn sap-btn-secondary" onClick={() => onNavigate('notifications')}>Broadcast</button>
          )}
        </div>
      </div>

      {/* 8 Platform Overview Metrics */}
      <div className="sap-kpi-grid">
        <MetricCard label="Total Schools" value={overview.totalSchools} hint={`${overview.activeSchools} active`} tone="pink" />
        <MetricCard label="Active Schools" value={overview.activeSchools} hint="Approved campuses" tone="teal" />
        <MetricCard label="Total Users" value={overview.totalUsers} hint={`${overview.activeUsers} active accounts`} />
        <MetricCard label="Total Students" value={overview.totalStudents} hint="Registered student profiles" tone="pink" />
        <MetricCard label="Total Teachers" value={overview.totalTeachers} hint="Faculty accounts" tone="teal" />
        <MetricCard label="Parent Records" value={overview.totalParents} hint="Students with consent records" />
        <MetricCard label="School Admins" value={overview.totalSchoolAdmins} hint="Campus administrators" />
        <MetricCard label="Active Users" value={overview.activeUsers} hint={`DAU: ${activity.dailyActiveUsers} · MAU: ${activity.monthlyActiveUsers}`} tone="burgundy" />
      </div>

      {/* Activity + Financial Summary */}
      <div className="sap-grid-2">
        <section className="sap-panel">
          <div className="sap-panel-head">
            <div>
              <h3 className="sap-panel-title">Platform Activity ({data.rangeDays}d)</h3>
              <div className="sap-panel-sub">Server-derived engagement across learning and community modules</div>
            </div>
          </div>
          <div className="sap-kpi-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <MetricCard label="New Registrations" value={activity.newRegistrations} />
            <MetricCard label="Active Learning" value={activity.activeLearningActivities} tone="teal" />
            <MetricCard label="Published Competitions" value={activity.competitions} tone="pink" />
            <MetricCard label="Published Events" value={activity.events} />
            <MetricCard label="Community Posts" value={activity.communityPosts} />
            <MetricCard label="Platform Content" value={activity.contentPublished} />
          </div>
        </section>

        <section className="sap-panel">
          <div className="sap-panel-head">
            <div>
              <h3 className="sap-panel-title">Financial Overview</h3>
              <div className="sap-panel-sub">Computed strictly from gateway-verified successful transactions</div>
            </div>
          </div>
          <div className="sap-kpi-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <MetricCard label="Verified Revenue" value={`₹${financial.totalRevenue.toLocaleString()}`} tone="burgundy" />
            <MetricCard label="Active Subscriptions" value={financial.activeSubscriptions} tone="teal" />
            <MetricCard label="Successful Payments" value={financial.successfulPayments} />
            <MetricCard label="Pending / Failed" value={`${financial.pendingPayments} / ${financial.failedPayments}`} hint={`${financial.expiredSubscriptions} expired plans`} />
          </div>
        </section>
      </div>

      {/* Charts + Approvals + Safety */}
      <div className="sap-grid-3">
        <section className="sap-panel">
          <h3 className="sap-panel-title" style={{ marginBottom: 12 }}>Registration Trend</h3>
          <SimpleBarChart
            color="#DA7B93"
            data={data.trends.registrations.slice(-8).map((r) => ({ label: r.date.slice(5), value: r.total }))}
          />
        </section>

        <section className="sap-panel">
          <h3 className="sap-panel-title" style={{ marginBottom: 12 }}>Pending Approvals</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9, fontSize: '0.82rem' }}>
            <button type="button" className="sap-btn sap-btn-secondary" style={{ justifyContent: 'space-between', width: '100%', height: 'auto', minHeight: 36, padding: '7px 12px' }} onClick={() => onNavigate('schools')}>
              <span style={{ whiteSpace: 'normal', textAlign: 'left' }}>School Applications</span><Pill label={`${approvals.pendingSchools}`} />
            </button>
            <button type="button" className="sap-btn sap-btn-secondary" style={{ justifyContent: 'space-between', width: '100%', height: 'auto', minHeight: 36, padding: '7px 12px' }} onClick={() => onNavigate('teachers')}>
              <span style={{ whiteSpace: 'normal', textAlign: 'left' }}>Teacher Verifications</span><Pill label={`${approvals.pendingTeachers}`} />
            </button>
            <button type="button" className="sap-btn sap-btn-secondary" style={{ justifyContent: 'space-between', width: '100%', height: 'auto', minHeight: 36, padding: '7px 12px' }} onClick={() => onNavigate('talent_passport')}>
              <span style={{ whiteSpace: 'normal', textAlign: 'left' }}>Achievement Reviews</span><Pill label={`${approvals.pendingAchievements}`} />
            </button>
            <button type="button" className="sap-btn sap-btn-secondary" style={{ justifyContent: 'space-between', width: '100%', height: 'auto', minHeight: 36, padding: '7px 12px' }} onClick={() => onNavigate('schools')}>
              <span style={{ whiteSpace: 'normal', textAlign: 'left' }}>Profile Change Requests</span><Pill label={`${approvals.pendingChangeRequests}`} />
            </button>
          </div>
        </section>

        <section className="sap-panel">
          <h3 className="sap-panel-title" style={{ marginBottom: 12 }}>Safety &amp; Support</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9, fontSize: '0.82rem' }}>
            <button type="button" className="sap-btn sap-btn-secondary" style={{ justifyContent: 'space-between', width: '100%', height: 'auto', minHeight: 36, padding: '7px 12px' }} onClick={() => onNavigate('reports')}>
              <span style={{ whiteSpace: 'normal', textAlign: 'left' }}>Open Moderation Reports</span><Pill label={`${safety.pendingReports}`} />
            </button>
            <button type="button" className="sap-btn sap-btn-secondary" style={{ justifyContent: 'space-between', width: '100%', height: 'auto', minHeight: 36, padding: '7px 12px' }} onClick={() => onNavigate('social_feed')}>
              <span style={{ whiteSpace: 'normal', textAlign: 'left' }}>Flagged Feed Posts</span><Pill label={`${safety.flaggedContent}`} />
            </button>
            <button type="button" className="sap-btn sap-btn-secondary" style={{ justifyContent: 'space-between', width: '100%', height: 'auto', minHeight: 36, padding: '7px 12px' }} onClick={() => onNavigate('safety')}>
              <span style={{ whiteSpace: 'normal', textAlign: 'left' }}>Unresolved Security Alerts</span><Pill label={`${safety.securityAlerts}`} />
            </button>
            <button type="button" className="sap-btn sap-btn-secondary" style={{ justifyContent: 'space-between', width: '100%', height: 'auto', minHeight: 36, padding: '7px 12px' }} onClick={() => onNavigate('support')}>
              <span style={{ whiteSpace: 'normal', textAlign: 'left' }}>Open Support Tickets</span><Pill label={`${safety.openSupportTickets}`} />
            </button>
          </div>
        </section>
      </div>

      {/* Recent Audit Activity + Recent Schools */}
      <div className="sap-grid-2">
        <section className="sap-panel">
          <div className="sap-panel-head">
            <h3 className="sap-panel-title">Recent Administrative Activity</h3>
            {canAccess('safety') && (
              <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => onNavigate('safety')}>View Audit Logs</button>
            )}
          </div>
          {data.recentActivity.length === 0 ? (
            <div style={{ color: 'var(--sap-muted)', fontSize: '0.82rem' }}>No platform audit actions recorded yet.</div>
          ) : (
            <div className="sap-table-wrap">
              <table className="sap-table">
                <thead><tr><th>Action</th><th>Actor</th><th>Date</th></tr></thead>
                <tbody>
                  {data.recentActivity.map((log) => (
                    <tr key={log.id}>
                      <td><div style={{ fontWeight: 600 }}>{log.summary}</div><div style={{ fontSize: '0.72rem', color: 'var(--sap-muted)' }}>{log.moduleKey} · {log.action}</div></td>
                      <td>{log.actorEmail}</td>
                      <td>{fmtDate(log.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="sap-panel">
          <div className="sap-panel-head">
            <h3 className="sap-panel-title">Recently Registered Schools</h3>
            {canAccess('schools') && (
              <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => onNavigate('schools')}>Manage All</button>
            )}
          </div>
          <div className="sap-table-wrap">
            <table className="sap-table">
              <thead><tr><th>School</th><th>Code</th><th>Status</th><th>Created</th></tr></thead>
              <tbody>
                {data.recentSchools.map((s) => (
                  <tr key={s.id}>
                    <td style={{ fontWeight: 600 }}>{s.name}</td>
                    <td><code>{s.code}</code></td>
                    <td><Pill label={s.status} /></td>
                    <td>{fmtDate(s.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
