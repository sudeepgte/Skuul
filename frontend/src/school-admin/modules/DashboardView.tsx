import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { EmptyState, StatusBadge, formatDate } from '../components/ui';
import type { AuditLogItem, SchoolAdminSection } from '../types';

interface DashboardData {
  kpis: {
    totalStudents: number;
    totalTeachers: number;
    pendingRegistrations: number;
    pendingTeachers: number;
    pendingStudents: number;
    activeClubs: number;
    upcomingEvents: number;
    activeCompetitions: number;
    verifiedAchievements: number;
  };
  pendingRegistrations: {
    id: string;
    userType: 'TEACHER' | 'STUDENT';
    name: string;
    email: string;
    identifier: string;
    registeredAt: string;
    status: string;
  }[];
  upcomingEvents: {
    id: string;
    name: string;
    category: string;
    startDate: string;
    venue: string | null;
    status: string;
    participantCount: number;
  }[];
  clubActivity: {
    id: string;
    name: string;
    category: string;
    coordinatorName: string;
    memberCount: number;
    nextActivity: { title: string; activityDate: string } | null;
    status: string;
  }[];
  competitionOverview: {
    id: string;
    competitionId: string;
    name: string;
    category: string;
    registrationDeadline: string;
    teamCount: number;
    status: string;
  }[];
  recentActivities: AuditLogItem[];
}

export function DashboardView({
  accessToken,
  onNavigate,
  onNotify,
}: {
  accessToken: string;
  onNavigate: (section: SchoolAdminSection) => void;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DashboardData>('/school-admin/dashboard', accessToken);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void load();
  }, [load]);

  async function quickAction(
    item: DashboardData['pendingRegistrations'][number],
    action: 'APPROVED' | 'REJECTED',
  ) {
    try {
      const endpoint =
        item.userType === 'TEACHER'
          ? `/teachers/${item.id}/status`
          : `/students/${item.id}/status`;
      const body =
        action === 'REJECTED'
          ? { status: action, rejectionReason: 'Rejected from dashboard review' }
          : { status: action };
      await apiRequest(endpoint, accessToken, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      onNotify(`${item.userType} ${action.toLowerCase()} successfully`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  }

  if (loading && !data) {
    return (
      <div className="sa-panel">
        <p style={{ margin: 0, color: 'var(--muted)' }}>Loading live dashboard metrics...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="sa-panel">
        <div className="alert alert-error">{error ?? 'Unable to load dashboard'}</div>
        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void load()}>
          Retry
        </button>
      </div>
    );
  }

  const cards: { label: string; value: number; target: SchoolAdminSection }[] = [
    { label: 'Total Students', value: data.kpis.totalStudents, target: 'students' },
    { label: 'Total Teachers', value: data.kpis.totalTeachers, target: 'teachers' },
    { label: 'Pending Registrations', value: data.kpis.pendingRegistrations, target: 'teachers' },
    { label: 'Active Clubs', value: data.kpis.activeClubs, target: 'clubs' },
    { label: 'Upcoming Events', value: data.kpis.upcomingEvents, target: 'events' },
    { label: 'Active Competitions', value: data.kpis.activeCompetitions, target: 'competitions' },
    { label: 'Verified Achievements', value: data.kpis.verifiedAchievements, target: 'achievements' },
  ];

  return (
    <>
      <div className="sa-kpi-grid">
        {cards.map((card) => (
          <button
            key={card.label}
            type="button"
            className="sa-kpi-card"
            onClick={() => onNavigate(card.target)}
          >
            <div className="sa-kpi-label">{card.label}</div>
            <div className="sa-kpi-val">{card.value}</div>
          </button>
        ))}
      </div>

      <div className="sa-grid-2">
        <div className="sa-panel">
          <div className="sa-panel-head">
            <h3 className="sa-panel-title">Pending Registrations</h3>
            <button
              type="button"
              className="btn btn-secondary sa-btn-sm"
              onClick={() => onNavigate(data.kpis.pendingTeachers > 0 ? 'teachers' : 'students')}
            >
              View All
            </button>
          </div>
          {data.pendingRegistrations.length === 0 ? (
            <EmptyState
              title="No pending registrations"
              description="All teacher and student registrations for your school have been reviewed."
            />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Type</th>
                    <th>ID</th>
                    <th>Date</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.pendingRegistrations.map((item) => (
                    <tr key={`${item.userType}-${item.id}`}>
                      <td>
                        <strong>{item.name}</strong>
                        <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{item.email}</div>
                      </td>
                      <td>
                        <StatusBadge status={item.userType} />
                      </td>
                      <td className="mono">{item.identifier}</td>
                      <td>{formatDate(item.registeredAt)}</td>
                      <td>
                        <div className="sa-actions">
                          <button
                            type="button"
                            className="btn btn-primary sa-btn-sm"
                            onClick={() => void quickAction(item, 'APPROVED')}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary sa-btn-sm"
                            onClick={() => void quickAction(item, 'REJECTED')}
                          >
                            Reject
                          </button>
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
          <div className="sa-panel-head">
            <h3 className="sa-panel-title">Upcoming Events</h3>
            <button
              type="button"
              className="btn btn-secondary sa-btn-sm"
              onClick={() => onNavigate('events')}
            >
              Manage Events
            </button>
          </div>
          {data.upcomingEvents.length === 0 ? (
            <EmptyState
              title="No upcoming events"
              description="Create and publish school or inter-school events to see them here."
              action={
                <button
                  type="button"
                  className="btn btn-primary sa-btn-sm"
                  onClick={() => onNavigate('events')}
                >
                  Create Event
                </button>
              }
            />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Date</th>
                    <th>Participants</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.upcomingEvents.map((ev) => (
                    <tr key={ev.id}>
                      <td>
                        <strong>{ev.name}</strong>
                        <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                          {ev.category} · {ev.venue ?? 'Venue TBA'}
                        </div>
                      </td>
                      <td>{formatDate(ev.startDate)}</td>
                      <td>{ev.participantCount}</td>
                      <td>
                        <StatusBadge status={ev.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="sa-grid-2">
        <div className="sa-panel">
          <div className="sa-panel-head">
            <h3 className="sa-panel-title">Club Activity</h3>
            <button
              type="button"
              className="btn btn-secondary sa-btn-sm"
              onClick={() => onNavigate('clubs')}
            >
              View Clubs
            </button>
          </div>
          {data.clubActivity.length === 0 ? (
            <EmptyState
              title="No clubs created yet"
              description="Start by creating a club and assigning a teacher coordinator."
            />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Club</th>
                    <th>Coordinator</th>
                    <th>Members</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.clubActivity.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.name}</strong>
                        <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                          {c.nextActivity
                            ? `Next: ${c.nextActivity.title} (${formatDate(c.nextActivity.activityDate)})`
                            : c.category}
                        </div>
                      </td>
                      <td>{c.coordinatorName}</td>
                      <td>{c.memberCount}</td>
                      <td>
                        <StatusBadge status={c.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="sa-panel">
          <div className="sa-panel-head">
            <h3 className="sa-panel-title">Competition Overview</h3>
            <button
              type="button"
              className="btn btn-secondary sa-btn-sm"
              onClick={() => onNavigate('competitions')}
            >
              Discover
            </button>
          </div>
          {data.competitionOverview.length === 0 ? (
            <EmptyState
              title="No competition entries"
              description="Discover published competitions and confirm school participation."
            />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Competition</th>
                    <th>Deadline</th>
                    <th>Teams</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.competitionOverview.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.name}</strong>
                        <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>{c.category}</div>
                      </td>
                      <td>{formatDate(c.registrationDeadline)}</td>
                      <td>{c.teamCount}</td>
                      <td>
                        <StatusBadge status={c.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="sa-panel">
        <div className="sa-panel-head">
          <h3 className="sa-panel-title">Recent Activities (Live Audit Log)</h3>
          <button
            type="button"
            className="btn btn-secondary sa-btn-sm"
            onClick={() => onNavigate('settings')}
          >
            Full Audit Log
          </button>
        </div>
        {data.recentActivities.length === 0 ? (
          <EmptyState
            title="No recorded activities yet"
            description="Approvals, profile updates, club actions, and announcements will appear here automatically."
          />
        ) : (
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Summary</th>
                  <th>Actor</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {data.recentActivities.map((log) => (
                  <tr key={log.id}>
                    <td className="mono">{log.action}</td>
                    <td>{log.summary}</td>
                    <td>{log.actorEmail}</td>
                    <td>{new Date(log.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
