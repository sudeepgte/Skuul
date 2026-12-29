import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiDownload, apiRequest } from '../api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../components/ui';
import './events-management.css';

interface EventItem {
  id: string;
  name: string;
  category: string;
  startDate: string;
  endDate: string;
  venue: string | null;
  visibility: 'SCHOOL_ONLY' | 'INTER_SCHOOL';
  status: string;
  _count: { registrations: number; invitations: number };
}

interface IncomingInvite {
  id: string;
  status: string;
  hostSchool: { id: string; name: string; code: string };
  hostEvent: {
    id: string;
    name: string;
    category: string;
    description?: string | null;
    startDate: string;
    endDate?: string;
    startTime?: string | null;
    endTime?: string | null;
    venue: string | null;
    venueType?: string | null;
    onlineLink?: string | null;
    registrationDeadline?: string | null;
    maxParticipants?: number | null;
    eligibleParticipants?: string | null;
    gradeEligibility?: string | null;
    instructions?: string | null;
    contactPerson?: string | null;
  };
}

interface SchoolDirectoryItem {
  id: string;
  name: string;
  code: string;
  city: string | null;
}

export type EventsTab = 'OVERVIEW' | 'EVENTS' | 'INVITATIONS';

interface EventsOverview {
  totalEvents: number;
  publishedEvents: number;
  upcomingEvents: number;
  ongoingEvents: number;
  completedEvents: number;
  draftEvents: number;
  pendingApprovals: number;
  totalRegistrations: number;
  pendingRegistrations: number;
  participatingSchools: number;
}

export function EventsManagementView({
  accessToken,
  onNotify,
  activeTab,
  onTabChange,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  activeTab?: EventsTab;
  onTabChange?: (tab: EventsTab) => void;
}) {
  const navigate = useNavigate();
  const [internalTab, setInternalTab] = useState<EventsTab>(activeTab ?? 'EVENTS');
  const tab = activeTab ?? internalTab;
  const setTab = useCallback(
    (next: EventsTab) => {
      if (onTabChange) onTabChange(next);
      else setInternalTab(next);
    },
    [onTabChange],
  );
  const [events, setEvents] = useState<EventItem[]>([]);
  const [overview, setOverview] = useState<EventsOverview | null>(null);
  const [incoming, setIncoming] = useState<IncomingInvite[]>([]);
  const [schoolsDir, setSchoolsDir] = useState<SchoolDirectoryItem[]>([]);
  const [inviteEvent, setInviteEvent] = useState<EventItem | null>(null);
  const [invitedSchoolsMap, setInvitedSchoolsMap] = useState<Record<string, string>>({});
  const [viewingInvite, setViewingInvite] = useState<IncomingInvite | null>(null);
  const [selectedSchoolIds, setSelectedSchoolIds] = useState<string[]>([]);
  const [regEvent, setRegEvent] = useState<EventItem | null>(null);
  const [regList, setRegList] = useState<
    { id: string; participantName: string; participantType: string; status: string; attendanceStatus: string }[]
  >([]);
  const [participantName, setParticipantName] = useState('');

  const load = useCallback(async () => {
    try {
      const [eRes, oRes, iRes, sRes] = await Promise.all([
        apiRequest<{ events: EventItem[] }>('/school-admin/events', accessToken),
        apiRequest<EventsOverview>('/school-admin/events/overview', accessToken).catch(() => null),
        apiRequest<{ invitations: IncomingInvite[] }>('/school-admin/events/invitations/incoming', accessToken),
        apiRequest<{ schools: SchoolDirectoryItem[] }>('/school-admin/events/schools-directory', accessToken),
      ]);
      setEvents(eRes.events);
      if (oRes) setOverview(oRes);
      setIncoming(iRes.invitations);
      setSchoolsDir(sRes.schools);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load events', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function updateStatus(id: string, status: string) {
    try {
      await apiRequest(`/school-admin/events/${id}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify(`Event marked ${status}`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  }

  async function openRegistrationsModal(ev: EventItem) {
    setRegEvent(ev);
    try {
      const full = await apiRequest<{
        registrations?: {
          id: string;
          participantName: string;
          participantType: string;
          status: string;
          attendanceStatus: string;
        }[];
      }>(`/school-admin/events/${ev.id}`, accessToken);
      setRegList(full.registrations ?? []);
    } catch {
      setRegList([]);
    }
  }

  async function reviewRegistration(regId: string, action: 'APPROVE' | 'REJECT' | 'WAITLIST' | 'CANCEL') {
    if (!regEvent) return;
    try {
      await apiRequest(`/school-admin/events/registrations/${regId}/review`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      onNotify(`Registration ${action.toLowerCase()}d`, 'success');
      await openRegistrationsModal(regEvent);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Review failed', 'error');
    }
  }

  async function sendInvites(e: FormEvent) {
    e.preventDefault();
    if (!inviteEvent || selectedSchoolIds.length === 0) return;
    try {
      const res = await apiRequest<{ invitedCount: number }>(
        `/school-admin/events/${inviteEvent.id}/invite-schools`,
        accessToken,
        { method: 'POST', body: JSON.stringify({ schoolIds: selectedSchoolIds }) },
      );
      setInviteEvent(null);
      setSelectedSchoolIds([]);
      onNotify(`Invited ${res.invitedCount} school(s)`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invite failed', 'error');
    }
  }

  async function addReg(e: FormEvent) {
    e.preventDefault();
    if (!regEvent) return;
    try {
      await apiRequest(`/school-admin/events/${regEvent.id}/registrations`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ participantName }),
      });
      setParticipantName('');
      setRegEvent(null);
      onNotify('Participant registered', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Registration failed', 'error');
    }
  }

  return (
    <div className="sa-panel ev-panel">
      <div className="ev-header">
        <div className="ev-tabs">
          <button type="button" className={`ev-tab ${tab === 'OVERVIEW' ? 'active' : ''}`} onClick={() => setTab('OVERVIEW')}>
            Overview
          </button>
          <button type="button" className={`ev-tab ${tab === 'EVENTS' ? 'active' : ''}`} onClick={() => setTab('EVENTS')}>
            Events ({events.length})
          </button>
          <button type="button" className={`ev-tab ${tab === 'INVITATIONS' ? 'active' : ''}`} onClick={() => setTab('INVITATIONS')}>
            Incoming Invitations ({incoming.length})
          </button>
          
    </div>
        <button
          type="button"
          className="btn btn-primary sa-btn-sm"
          onClick={() => navigate('/school-admin/events/create')}
        >
          + Create Event
        </button>
        
    </div>

      {tab === 'OVERVIEW' && (
        <div className="sa-kpi-grid" style={{ marginBottom: '1.25rem' }}>
          <div className="sa-kpi-card"><span className="sa-kpi-label">Total Events</span><strong className="sa-kpi-val">{overview?.totalEvents ?? events.length}</strong></div>
          <div className="sa-kpi-card"><span className="sa-kpi-label">Published</span><strong className="sa-kpi-val">{overview?.publishedEvents ?? 0}</strong></div>
          <div className="sa-kpi-card"><span className="sa-kpi-label">Upcoming</span><strong className="sa-kpi-val">{overview?.upcomingEvents ?? 0}</strong></div>
          <div className="sa-kpi-card"><span className="sa-kpi-label">Completed</span><strong className="sa-kpi-val">{overview?.completedEvents ?? 0}</strong></div>
          <div className="sa-kpi-card"><span className="sa-kpi-label">Drafts</span><strong className="sa-kpi-val">{overview?.draftEvents ?? 0}</strong></div>
          <div className="sa-kpi-card"><span className="sa-kpi-label">Registrations</span><strong className="sa-kpi-val">{overview?.totalRegistrations ?? 0}</strong></div>
          <div className="sa-kpi-card"><span className="sa-kpi-label">Pending Regs</span><strong className="sa-kpi-val">{overview?.pendingRegistrations ?? 0}</strong></div>
          <div className="sa-kpi-card"><span className="sa-kpi-label">Participating Schools</span><strong className="sa-kpi-val">{overview?.participatingSchools ?? 0}</strong></div>
          
    </div>
      )}

      {tab === 'EVENTS' &&
        (events.length === 0 ? (
          <EmptyState title="No events yet" description="Create school-only or inter-school events to manage registrations and attendance." />
        ) : (
          <div className="ev-table-wrap">
            <table className="ev-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Dates</th>
                  <th>Visibility</th>
                  <th>Registrations</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev.id}>
                    <td>
                      <strong>{ev.name}</strong>
                      <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                        {ev.category} · {ev.venue ?? 'Venue TBA'}
                        
    </div>
                    </td>
                    <td>
                      {formatDate(ev.startDate)} – {formatDate(ev.endDate)}
                    </td>
                    <td>
                      <StatusBadge status={ev.visibility} />
                    </td>
                    <td>{ev._count.registrations}</td>
                    <td>
                      <StatusBadge status={ev.status} />
                    </td>
                    <td>
                      <div className="sa-actions">
                        {ev.status === 'DRAFT' && (
                          <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void updateStatus(ev.id, 'PUBLISHED')}>
                            Publish
                          </button>
                        )}
                        {ev.status === 'PUBLISHED' && (
                          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void updateStatus(ev.id, 'COMPLETED')}>
                            Complete
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-secondary sa-btn-sm"
                          onClick={() => void openRegistrationsModal(ev)}
                        >
                          Registrations ({ev._count.registrations})
                        </button>
                        {ev.status !== 'COMPLETED' && ev.status !== 'CANCELLED' && (
                          <button
                            type="button"
                            className="btn btn-secondary sa-btn-sm"
                            onClick={() => navigate(`/school-admin/events/${ev.id}/edit`)}
                          >
                            Edit
                          </button>
                        )}
                        {ev.visibility === 'INTER_SCHOOL' && (
                          <button
                            type="button"
                            className="btn btn-secondary sa-btn-sm"
                            onClick={async () => {
                              setInviteEvent(ev);
                              setSelectedSchoolIds([]);
                              try {
                                const full = await apiRequest<{
                                  invitations?: { invitedSchoolId: string; status: string }[];
                                }>(`/school-admin/events/${ev.id}`, accessToken);
                                const map: Record<string, string> = {};
                                for (const inv of full.invitations ?? []) {
                                  map[inv.invitedSchoolId] = inv.status;
                                }
                                setInvitedSchoolsMap(map);
                              } catch {
                                setInvitedSchoolsMap({});
                              }
                            }}
                          >
                            Invite Schools
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-secondary sa-btn-sm"
                          onClick={() => void apiDownload(`/school-admin/events/${ev.id}/export`, accessToken, `event-${ev.id.slice(0, 8)}.csv`)}
                        >
                          CSV
                        </button>
                        
    </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            
    </div>
        ))}

      {tab === 'INVITATIONS' &&
        (incoming.length === 0 ? (
          <EmptyState title="No inter-school invitations" description="Invitations from other approved schools appear here." />
        ) : (
          <div className="ev-table-wrap">
            <table className="ev-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Host School</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {incoming.map((inv) => (
                  <tr key={inv.id}>
                    <td>{inv.hostEvent.name}</td>
                    <td>{inv.hostSchool.name}</td>
                    <td>{formatDate(inv.hostEvent.startDate)}</td>
                    <td>
                      <StatusBadge status={inv.status} />
                    </td>
                    <td>
                      <div className="sa-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setViewingInvite(inv)}>
                          View Details
                        </button>
                      {inv.status === 'PENDING' && (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary sa-btn-sm"
                            onClick={() =>
                              void apiRequest(`/school-admin/events/invitations/${inv.id}`, accessToken, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: 'ACCEPTED' }),
                              }).then(() => load())
                            }
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary sa-btn-sm"
                            onClick={() =>
                              void apiRequest(`/school-admin/events/invitations/${inv.id}`, accessToken, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: 'DECLINED' }),
                              }).then(() => load())
                            }
                          >
                            Decline
                          </button>
                        </>
                      )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}


      {regEvent && (
        <Modal title={`Registrations: ${regEvent.name}`} onClose={() => setRegEvent(null)}>
          <div style={{ display: 'grid', gap: '1rem', maxHeight: '70vh', overflowY: 'auto' }}>
            <form onSubmit={(e) => void addReg(e)} className="sa-toolbar">
              <input
                className="sa-input"
                required
                placeholder="Add Participant / Student Name"
                value={participantName}
                onChange={(e) => setParticipantName(e.target.value)}
              />
              <button type="submit" className="btn btn-primary sa-btn-sm">
                Add Participant
              </button>
            </form>
            {regList.length === 0 ? (
              <EmptyState title="No registrations yet" description="Student and manual registrations will appear here." />
            ) : (
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Participant</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {regList.map((r) => (
                    <tr key={r.id}>
                      <td>{r.participantName}</td>
                      <td><StatusBadge status={r.status} /></td>
                      <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {r.status !== 'APPROVED' && (
                          <button
                            type="button"
                            className="btn btn-primary sa-btn-sm"
                            onClick={() => void reviewRegistration(r.id, 'APPROVE')}
                          >
                            Approve
                          </button>
                        )}
                        {r.status !== 'REJECTED' && (
                          <button
                            type="button"
                            className="btn btn-secondary sa-btn-sm"
                            onClick={() => void reviewRegistration(r.id, 'REJECT')}
                          >
                            Reject
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Modal>
      )}

      {inviteEvent && (
        <Modal title={`Invite Schools: ${inviteEvent.name}`} onClose={() => setInviteEvent(null)}>
          {schoolsDir.length === 0 ? (
            <EmptyState title="No other approved schools" description="Other approved schools on the platform will appear here." />
          ) : (
            <form onSubmit={(e) => void sendInvites(e)}>
              {schoolsDir.map((s) => {
                const existingStatus = invitedSchoolsMap[s.id];
                return (
                  <label key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', opacity: existingStatus ? 0.65 : 1 }}>
                    <input
                      type="checkbox"
                      disabled={Boolean(existingStatus)}
                      checked={Boolean(existingStatus) || selectedSchoolIds.includes(s.id)}
                      onChange={(e) =>
                        setSelectedSchoolIds((prev) =>
                          e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id),
                        )
                      }
                    />
                    <span>
                      {s.name} ({s.code})
                    </span>
                    {existingStatus && <StatusBadge status={existingStatus} />}
                  </label>
                );
              })}
              <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 12 }}>
                Send Invitations
              </button>
            </form>
          )}
        </Modal>
      )}
      
    {viewingInvite && (
        <Modal title={viewingInvite.hostEvent.name} onClose={() => setViewingInvite(null)}>
          <div style={{ display: 'grid', gap: '0.85rem', maxHeight: '72vh', overflowY: 'auto', paddingRight: 4 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
              <StatusBadge status={viewingInvite.status} />
              <span style={{ fontSize: '0.84rem', opacity: 0.75 }}>{viewingInvite.hostEvent.category}</span>
              <span style={{ fontSize: '0.84rem', opacity: 0.75 }}>· Hosted by {viewingInvite.hostSchool.name}</span>
            </div>
            {viewingInvite.hostEvent.description && (
              <div style={{ padding: '0.75rem', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', fontSize: '0.9rem', lineHeight: 1.5 }}>
                {viewingInvite.hostEvent.description}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.65rem', fontSize: '0.88rem' }}>
              <div><strong>Start Date:</strong> {formatDate(viewingInvite.hostEvent.startDate)}{viewingInvite.hostEvent.startTime ? ` at ${viewingInvite.hostEvent.startTime}` : ''}</div>
              {viewingInvite.hostEvent.endDate && (
                <div><strong>End Date:</strong> {formatDate(viewingInvite.hostEvent.endDate)}{viewingInvite.hostEvent.endTime ? ` at ${viewingInvite.hostEvent.endTime}` : ''}</div>
              )}
              {viewingInvite.hostEvent.registrationDeadline && (
                <div><strong>Registration Deadline:</strong> {formatDate(viewingInvite.hostEvent.registrationDeadline)}</div>
              )}
              <div><strong>Mode:</strong> {viewingInvite.hostEvent.venueType ?? 'PHYSICAL'}</div>
              {viewingInvite.hostEvent.venue && <div><strong>Venue:</strong> {viewingInvite.hostEvent.venue}</div>}
              {viewingInvite.hostEvent.maxParticipants != null && (
                <div><strong>Max Participants:</strong> {viewingInvite.hostEvent.maxParticipants}</div>
              )}
              {viewingInvite.hostEvent.eligibleParticipants && (
                <div><strong>Eligible:</strong> {viewingInvite.hostEvent.eligibleParticipants}</div>
              )}
              {viewingInvite.hostEvent.gradeEligibility && (
                <div><strong>Grades / Classes:</strong> {viewingInvite.hostEvent.gradeEligibility}</div>
              )}
              {viewingInvite.hostEvent.contactPerson && (
                <div><strong>Contact Person:</strong> {viewingInvite.hostEvent.contactPerson}</div>
              )}
            </div>
            {viewingInvite.hostEvent.instructions && (
              <div style={{ padding: '0.75rem', borderRadius: 10, background: 'rgba(242,139,156,0.08)', border: '1px solid rgba(242,139,156,0.25)', fontSize: '0.86rem' }}>
                <strong style={{ display: 'block', marginBottom: 4 }}>Participation Instructions</strong>
                {viewingInvite.hostEvent.instructions}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
