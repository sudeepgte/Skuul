import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiDownload, apiRequest } from '../api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../components/ui';
import { ClubCoverImage } from '../components/ClubCoverImage';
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
    bannerFileId?: string | null;
    attachmentFileId?: string | null;
    startDate: string;
    endDate?: string;
    startTime?: string | null;
    endTime?: string | null;
    venue: string | null;
    venueType?: string | null;
    addressLine1?: string | null;
    addressLine2?: string | null;
    city?: string | null;
    state?: string | null;
    pinCode?: string | null;
    country?: string | null;
    meetingPlatform?: string | null;
    onlineLink?: string | null;
    joiningInstructions?: string | null;
    registrationRequired?: boolean | null;
    registrationDeadline?: string | null;
    approvalMode?: string | null;
    allowWaitlist?: boolean | null;
    maxParticipants?: number | null;
    eligibleParticipants?: string | null;
    gradeEligibility?: string | null;
    instructions?: string | null;
    contactPerson?: string | null;
    contactDesignation?: string | null;
    contactEmail?: string | null;
    contactPhone?: string | null;
    visibility?: string | null;
    status?: string | null;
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

  async function deleteEvent(ev: EventItem) {
    if (!window.confirm(`Delete "${ev.name}"? This action cannot be undone.`)) return;
    try {
      await apiRequest(`/school-admin/events/${ev.id}`, accessToken, { method: 'DELETE' });
      onNotify('Event deleted', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete event', 'error');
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
                        <button
                          type="button"
                          className="btn btn-secondary sa-btn-sm"
                          style={{ color: '#ef4444', borderColor: 'rgba(239,68,68,0.35)' }}
                          onClick={() => void deleteEvent(ev)}
                        >
                          Delete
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
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setViewingInvite(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(8, 16, 20, 0.78)',
            backdropFilter: 'blur(6px)',
            overflowY: 'auto',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            padding: '24px 16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '96vw',
              maxWidth: 1280,
              background: '#16252b',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: 16,
              padding: 24,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              boxShadow: '0 24px 64px rgba(0,0,0,0.55)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#f5f8f7' }}>{viewingInvite.hostEvent.name}</h2>
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setViewingInvite(null)}>Close</button>
            </div>
            {viewingInvite.hostEvent.bannerFileId && (
              <ClubCoverImage
                fileId={viewingInvite.hostEvent.bannerFileId}
                accessToken={accessToken}
                alt={viewingInvite.hostEvent.name}
                style={{ width: '100%', maxHeight: 280, objectFit: 'cover', borderRadius: 12, border: '1px solid rgba(255,255,255,0.1)' }}
              />
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <StatusBadge status={viewingInvite.status} />
              <span style={{ fontSize: '0.78rem', padding: '3px 10px', borderRadius: 999, background: 'rgba(242,139,156,0.14)', color: '#f28b9c', border: '1px solid rgba(242,139,156,0.3)' }}>
                {viewingInvite.hostEvent.category}
              </span>
              {viewingInvite.hostEvent.status && <StatusBadge status={viewingInvite.hostEvent.status} />}
              <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                Organised by <strong style={{ color: '#f5f8f7' }}>{viewingInvite.hostSchool.name}</strong>
              </span>
            </div>

            {viewingInvite.hostEvent.description && (
              <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 6, color: '#f5f8f7' }}>Event Overview</div>
                <div style={{ fontSize: '0.88rem', lineHeight: 1.55, color: '#b5c9cb' }}>{viewingInvite.hostEvent.description}</div>
              </div>
            )}

            <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 10, color: '#f5f8f7' }}>Date &amp; Schedule</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, fontSize: '0.85rem' }}>
                <div>
                  <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Start Date &amp; Time</div>
                  <div style={{ fontWeight: 600, marginTop: 2 }}>{formatDate(viewingInvite.hostEvent.startDate)}{viewingInvite.hostEvent.startTime ? ` · ${viewingInvite.hostEvent.startTime}` : ''}</div>
                </div>
                {viewingInvite.hostEvent.endDate && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>End Date &amp; Time</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{formatDate(viewingInvite.hostEvent.endDate)}{viewingInvite.hostEvent.endTime ? ` · ${viewingInvite.hostEvent.endTime}` : ''}</div>
                  </div>
                )}
                {viewingInvite.hostEvent.registrationDeadline && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Registration Deadline</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{formatDate(viewingInvite.hostEvent.registrationDeadline)}</div>
                  </div>
                )}
              </div>
            </div>

            <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#f5f8f7' }}>Venue &amp; Mode</div>
                <span style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: 999, border: '1px solid rgba(255,255,255,0.16)', color: '#b5c9cb' }}>
                  {viewingInvite.hostEvent.venueType ?? 'PHYSICAL'}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, fontSize: '0.85rem' }}>
                {viewingInvite.hostEvent.venue && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Venue Name</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{viewingInvite.hostEvent.venue}</div>
                  </div>
                )}
                {viewingInvite.hostEvent.addressLine1 && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Address</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>
                      {[
                        viewingInvite.hostEvent.addressLine1,
                        viewingInvite.hostEvent.addressLine2,
                        viewingInvite.hostEvent.city,
                        viewingInvite.hostEvent.state,
                        viewingInvite.hostEvent.pinCode,
                        viewingInvite.hostEvent.country,
                      ].filter(Boolean).join(', ')}
                    </div>
                  </div>
                )}
                {viewingInvite.hostEvent.meetingPlatform && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Platform</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{viewingInvite.hostEvent.meetingPlatform}</div>
                  </div>
                )}
                {viewingInvite.hostEvent.onlineLink && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Meeting Link</div>
                    <a href={viewingInvite.hostEvent.onlineLink} target="_blank" rel="noreferrer" style={{ color: '#f28b9c', fontWeight: 600, display: 'inline-block', marginTop: 2, wordBreak: 'break-all' }}>
                      {viewingInvite.hostEvent.onlineLink}
                    </a>
                  </div>
                )}
              </div>
            </div>

            <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 10, color: '#f5f8f7' }}>Eligibility &amp; Registration</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, fontSize: '0.85rem' }}>
                {viewingInvite.hostEvent.eligibleParticipants && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Eligible Participants</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{viewingInvite.hostEvent.eligibleParticipants}</div>
                  </div>
                )}
                {viewingInvite.hostEvent.gradeEligibility && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Eligible Classes / Grades</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{viewingInvite.hostEvent.gradeEligibility}</div>
                  </div>
                )}
                {viewingInvite.hostEvent.maxParticipants != null && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Max Participants</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{viewingInvite.hostEvent.maxParticipants}</div>
                  </div>
                )}
                {viewingInvite.hostEvent.approvalMode && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Approval Mode</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{viewingInvite.hostEvent.approvalMode}</div>
                  </div>
                )}
                {viewingInvite.hostEvent.allowWaitlist != null && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Waitlist</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{viewingInvite.hostEvent.allowWaitlist ? 'Enabled' : 'Disabled'}</div>
                  </div>
                )}
              </div>
            </div>

            {(viewingInvite.hostEvent.contactPerson || viewingInvite.hostEvent.contactEmail || viewingInvite.hostEvent.contactPhone) && (
              <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 10, color: '#f5f8f7' }}>Contact Details</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, fontSize: '0.85rem' }}>
                  {viewingInvite.hostEvent.contactPerson && (
                    <div>
                      <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Contact Person</div>
                      <div style={{ fontWeight: 600, marginTop: 2 }}>
                        {viewingInvite.hostEvent.contactPerson}
                        {viewingInvite.hostEvent.contactDesignation ? ` (${viewingInvite.hostEvent.contactDesignation})` : ''}
                      </div>
                    </div>
                  )}
                  {viewingInvite.hostEvent.contactEmail && (
                    <div>
                      <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Email</div>
                      <div style={{ fontWeight: 600, marginTop: 2 }}>{viewingInvite.hostEvent.contactEmail}</div>
                    </div>
                  )}
                  {viewingInvite.hostEvent.contactPhone && (
                    <div>
                      <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Phone</div>
                      <div style={{ fontWeight: 600, marginTop: 2 }}>{viewingInvite.hostEvent.contactPhone}</div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {viewingInvite.hostEvent.joiningInstructions && (
              <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 6, color: '#f5f8f7' }}>Joining Instructions</div>
                <div style={{ fontSize: '0.86rem', color: '#b5c9cb', lineHeight: 1.5 }}>{viewingInvite.hostEvent.joiningInstructions}</div>
              </div>
            )}

            {viewingInvite.hostEvent.instructions && (
              <div style={{ padding: 14, borderRadius: 12, background: 'rgba(242,139,156,0.08)', border: '1px solid rgba(242,139,156,0.25)', fontSize: '0.86rem' }}>
                <strong style={{ display: 'block', marginBottom: 4 }}>Participation Instructions</strong>
                {viewingInvite.hostEvent.instructions}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
