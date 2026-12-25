import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, StatusBadge, formatDate } from '../../school-admin/components/ui';
import { TeacherNavIcon } from '../teacher-icons';
import type { TeacherDashboardData, TeacherSection } from '../types';

export function DashboardView({
  accessToken,
  onNavigate,
  onNotify,
}: {
  accessToken: string;
  onNavigate: (section: TeacherSection) => void;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<TeacherDashboardData>('/teacher-portal/dashboard', accessToken);
      setData(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load dashboard';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return <div className="sa-panel">Loading live teacher dashboard metrics…</div>;
  }

  if (error || !data) {
    return (
      <div className="sa-panel">
        <div className="alert alert-error">{error ?? 'Unable to load dashboard data'}</div>
        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void load()}>
          Retry
        </button>
      </div>
    );
  }

  const kpis: { label: string; value: number; target: TeacherSection; tone: string }[] = [
    { label: 'Assigned Classes', value: data.metrics.assignedClasses, target: 'classes', tone: 'pink' },
    { label: 'Total Students', value: data.metrics.totalStudents, target: 'students', tone: 'teal' },
    { label: 'Active Assignments', value: data.metrics.activeAssignments, target: 'assignments', tone: '' },
    { label: 'Pending Submissions', value: data.metrics.pendingSubmissions, target: 'assignments', tone: 'burgundy' },
    { label: 'Active Quizzes', value: data.metrics.activeQuizzes, target: 'quizzes', tone: 'teal' },
    { label: 'Club Activities', value: data.metrics.clubActivities, target: 'clubs', tone: '' },
    { label: 'Pending Achievements', value: data.metrics.pendingAchievements, target: 'achievements', tone: 'pink' },
  ];

  const rawParts = (data.teacher.fullName || 'Educator').trim().split(/\s+/);
  const firstName = /^(dr|mr|mrs|ms|prof)\.?$/i.test(rawParts[0]) && rawParts[1]
    ? `${rawParts[0]} ${rawParts[1]}`
    : rawParts[0];
  const heroPills = Array.from(
    new Set([data.teacher.schoolName, data.teacher.department, data.teacher.subject].filter(Boolean)),
  );

  return (
    <>
      <section className="tp-hero">
        <div>
          <div className="tp-hero-eyebrow">Welcome Back</div>
          <h2 className="tp-hero-title">
            Hello, <span>{firstName}!</span>
          </h2>
          <p className="tp-hero-sub">
            Manage your assigned classes, publish learning activities, and support student growth.
          </p>
          <div className="tp-hero-pills">
            {heroPills.map((pill) => (
              <span key={pill} className="tp-hero-pill">{pill}</span>
            ))}
          </div>
        </div>
        <div className="tp-hero-actions">
          <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => onNavigate('assignments')}>
            + Create Assignment
          </button>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => onNavigate('inbox')}>
            Open Inbox
          </button>
        </div>
      </section>

      <div className="tp-kpi-row">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            className={`tp-kpi-card ${kpi.tone}`}
            onClick={() => onNavigate(kpi.target)}
          >
            <div className="tp-kpi-top">
              <span className="tp-kpi-label">{kpi.label}</span>
              <span className="tp-kpi-icon">
                <TeacherNavIcon section={kpi.target} />
              </span>
            </div>
            <div className="tp-kpi-val">{kpi.value}</div>
          </button>
        ))}
      </div>

      <div className="sa-panel">
        <div className="sa-panel-head" style={{ marginBottom: 10 }}>
          <h3 className="sa-panel-title">Quick Actions</h3>
        </div>
        <div className="tp-quick-grid">
          <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => onNavigate('assignments')}>Create Assignment</button>
          <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => onNavigate('quizzes')}>Create Quiz</button>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => onNavigate('content')}>Upload Content</button>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => onNavigate('announcements')}>Publish Announcement</button>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => onNavigate('classes')}>My Classes</button>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => onNavigate('achievements')}>Review Achievements</button>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => onNavigate('progress')}>Student Progress</button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 16, marginBottom: 16 }}>
        <div className="sa-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
            <h3 className="sa-panel-title">My Classes</h3>
            <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => onNavigate('classes')}>View All</button>
          </div>
          {data.myClasses.length === 0 ? (
            <EmptyState
              title="No assigned classes yet"
              description="Ask your School Admin to assign your classes, sections, and subjects."
            />
          ) : (
            <table className="sa-table">
              <thead>
                <tr><th>Class</th><th>Subject</th><th>Students</th><th>Next Activity</th></tr>
              </thead>
              <tbody>
                {data.myClasses.map((c) => (
                  <tr key={c.assignmentId ?? `${c.className}-${c.section}-${c.subject}`}>
                    <td><strong>{c.className}{c.section ? `-${c.section}` : ''}</strong></td>
                    <td>{c.subject}</td>
                    <td>{c.studentCount}</td>
                    <td>{c.nextActivity ? `${c.nextActivity.title} (${formatDate(c.nextActivity.deadline)})` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="sa-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
            <h3 className="sa-panel-title">Pending Work</h3>
            <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => onNavigate('assignments')}>Review</button>
          </div>
          {data.pendingWork.length === 0 ? (
            <EmptyState
              title="No pending assignments"
              description="Assignments awaiting submissions or grading will appear here."
            />
          ) : (
            <table className="sa-table">
              <thead>
                <tr><th>Assignment</th><th>Class</th><th>Deadline</th><th>Submitted / Review</th></tr>
              </thead>
              <tbody>
                {data.pendingWork.map((w) => (
                  <tr key={w.id}>
                    <td><strong>{w.title}</strong></td>
                    <td>{w.className}{w.section ? `-${w.section}` : ''}</td>
                    <td>{formatDate(w.deadline)}</td>
                    <td>{w.submittedCount}/{w.totalEligible} ({w.pendingReviewCount} pending)</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 16 }}>
        <div className="sa-panel">
          <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Upcoming Club Activities</h3>
          {data.upcomingActivities.length === 0 ? (
            <EmptyState
              title="No upcoming activities"
              description="Schedule activities inside Club Management for clubs you coordinate."
            />
          ) : (
            <table className="sa-table">
              <thead>
                <tr><th>Activity</th><th>Club</th><th>Date</th><th>Location</th></tr>
              </thead>
              <tbody>
                {data.upcomingActivities.map((act) => (
                  <tr key={act.id}>
                    <td><strong>{act.title}</strong></td>
                    <td>{act.clubName}</td>
                    <td>{formatDate(act.date)}{act.startTime ? ` · ${act.startTime}` : ''}</td>
                    <td>{act.location || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="sa-panel">
          <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Recent Student Activity</h3>
          {data.recentActivity.length === 0 ? (
            <EmptyState
              title="No recent student activity"
              description="Submissions, quiz attempts, achievements, and club joins will appear here live."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.recentActivity.map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--sa-border, rgba(255,255,255,0.08))',
                  }}
                >
                  <div>
                    <StatusBadge status={ev.type} />{' '}
                    <strong>{ev.studentName}</strong> {ev.summary}
                  </div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{formatDate(ev.occurredAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
