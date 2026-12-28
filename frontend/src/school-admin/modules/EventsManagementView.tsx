import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiDownload, apiRequest } from '../api';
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
  openCreate,
  onCloseCreate,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  activeTab?: EventsTab;
  onTabChange?: (tab: EventsTab) => void;
  openCreate?: boolean;
  onCloseCreate?: () => void;
}) {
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
  const [internalShowCreate, setInternalShowCreate] = useState(false);
  const showCreate = Boolean(openCreate) || internalShowCreate;
  const setShowCreate = useCallback(
    (next: boolean) => {
      if (!next && onCloseCreate) onCloseCreate();
      setInternalShowCreate(next);
    },
    [onCloseCreate],
  );
  const [inviteEvent, setInviteEvent] = useState<EventItem | null>(null);
  const [invitedSchoolsMap, setInvitedSchoolsMap] = useState<Record<string, string>>({});
  const [viewingInvite, setViewingInvite] = useState<IncomingInvite | null>(null);
  const [selectedSchoolIds, setSelectedSchoolIds] = useState<string[]>([]);
  const [regEvent, setRegEvent] = useState<EventItem | null>(null);
  const [participantName, setParticipantName] = useState('');
  const [form, setForm] = useState({
    name: '',
    category: 'School Events',
    description: '',
    startDate: '',
    endDate: '',
    startTime: '',
    endTime: '',
    registrationDeadline: '',
    venueType: 'PHYSICAL' as 'PHYSICAL' | 'ONLINE' | 'HYBRID',
    venue: '',
    onlineLink: '',
    maxParticipants: '',
    eligibleParticipants: 'Students',
    gradeEligibility: '',
    registrationRequired: true,
    approvalMode: 'MANUAL' as 'AUTOMATIC' | 'MANUAL',
    allowWaitlist: false,
    instructions: '',
    visibility: 'SCHOOL_ONLY',
    contactPerson: '',
    status: 'DRAFT',
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);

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

  async function createEvent(e: FormEvent, targetStatus: 'DRAFT' | 'PUBLISHED' = 'DRAFT') {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    if (!form.name.trim() || !form.category.trim() || !form.startDate || !form.endDate) {
      setFormError('Please fill in all required fields (Name, Category, Start Date, End Date).');
      return;
    }
    if (new Date(form.endDate) < new Date(form.startDate)) {
      setFormError('End Date cannot be before Start Date.');
      return;
    }
    if (form.registrationDeadline && new Date(form.registrationDeadline) > new Date(form.startDate)) {
      setFormError('Registration Deadline must be on or before the Start Date.');
      return;
    }
    if ((form.venueType === 'ONLINE' || form.venueType === 'HYBRID') && form.onlineLink.trim()) {
      try {
        new URL(form.onlineLink.trim());
      } catch {
        setFormError('Please enter a valid Online Meeting URL (e.g., https://meet.google.com/...).');
        return;
      }
    }

    try {
      setSubmitting(true);
      const endpoint = editingEventId ? `/school-admin/events/${editingEventId}` : '/school-admin/events';
      const method = editingEventId ? 'PATCH' : 'POST';
      await apiRequest(endpoint, accessToken, {
        method,
        body: JSON.stringify({
          name: form.name.trim(),
          category: form.category.trim(),
          description: form.description.trim() || undefined,
          startDate: form.startDate,
          endDate: form.endDate,
          startTime: form.startTime || undefined,
          endTime: form.endTime || undefined,
          registrationDeadline: form.registrationDeadline || undefined,
          venueType: form.venueType,
          venue: form.venue.trim() || undefined,
          onlineLink: form.venueType !== 'PHYSICAL' ? form.onlineLink.trim() || undefined : undefined,
          maxParticipants: form.maxParticipants ? Number(form.maxParticipants) : undefined,
          eligibleParticipants: form.eligibleParticipants || undefined,
          gradeEligibility: form.gradeEligibility.trim() || undefined,
          registrationRequired: form.registrationRequired,
          approvalMode: form.approvalMode,
          allowWaitlist: form.allowWaitlist,
          instructions: form.instructions.trim() || undefined,
          visibility: form.visibility,
          contactPerson: form.contactPerson.trim() || undefined,
          status: targetStatus,
        }),
      });
      setShowCreate(false);
      setEditingEventId(null);
      onNotify(
        editingEventId
          ? 'Event updated'
          : targetStatus === 'PUBLISHED'
            ? 'Event published'
            : 'Event saved as draft',
        'success',
      );
      await load();
    } catch (err) {
      const msg =
        err instanceof ApiError && err.details?.length
          ? `${err.message}: ${err.details.join(', ')}`
          : err instanceof Error
            ? err.message
            : 'Failed to create event';
      setFormError(msg);
      onNotify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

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
          onClick={() => {
            setEditingEventId(null);
            setFormError(null);
            setShowCreate(true);
          }}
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
                        {ev.status !== 'COMPLETED' && ev.status !== 'CANCELLED' && (
                          <button
                            type="button"
                            className="btn btn-secondary sa-btn-sm"
                            onClick={async () => {
                              try {
                                setFormError(null);
                                const full = await apiRequest<{
                                  id: string;
                                  name: string;
                                  category: string;
                                  description?: string | null;
                                  startDate: string;
                                  endDate: string;
                                  startTime?: string | null;
                                  endTime?: string | null;
                                  registrationDeadline?: string | null;
                                  venueType?: 'PHYSICAL' | 'ONLINE' | 'HYBRID';
                                  venue?: string | null;
                                  onlineLink?: string | null;
                                  maxParticipants?: number | null;
                                  eligibleParticipants?: string | null;
                                  gradeEligibility?: string | null;
                                  registrationRequired?: boolean;
                                  approvalMode?: 'AUTOMATIC' | 'MANUAL';
                                  allowWaitlist?: boolean;
                                  instructions?: string | null;
                                  visibility: string;
                                  contactPerson?: string | null;
                                  status: string;
                                }>(`/school-admin/events/${ev.id}`, accessToken);
                                setEditingEventId(ev.id);
                                setForm({
                                  name: full.name,
                                  category: full.category,
                                  description: full.description ?? '',
                                  startDate: full.startDate.slice(0, 10),
                                  endDate: full.endDate.slice(0, 10),
                                  startTime: full.startTime ?? '',
                                  endTime: full.endTime ?? '',
                                  registrationDeadline: full.registrationDeadline ? full.registrationDeadline.slice(0, 10) : '',
                                  venueType: full.venueType ?? 'PHYSICAL',
                                  venue: full.venue ?? '',
                                  onlineLink: full.onlineLink ?? '',
                                  maxParticipants: full.maxParticipants != null ? String(full.maxParticipants) : '',
                                  eligibleParticipants: full.eligibleParticipants ?? 'Students',
                                  gradeEligibility: full.gradeEligibility ?? '',
                                  registrationRequired: full.registrationRequired ?? true,
                                  approvalMode: full.approvalMode ?? 'MANUAL',
                                  allowWaitlist: full.allowWaitlist ?? false,
                                  instructions: full.instructions ?? '',
                                  visibility: full.visibility,
                                  contactPerson: full.contactPerson ?? '',
                                  status: full.status,
                                });
                                setShowCreate(true);
                              } catch (err) {
                                onNotify(err instanceof Error ? err.message : 'Failed to load event details', 'error');
                              }
                            }}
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


      {showCreate && (
        <Modal
          title={editingEventId ? 'Edit Event' : 'Create New Event'}
          onClose={() => {
            if (!submitting) {
              setShowCreate(false);
              setEditingEventId(null);
            }
          }}
        >
          <form onSubmit={(e) => void createEvent(e, 'DRAFT')} style={{ display: 'grid', gap: '1rem', maxHeight: '72vh', overflowY: 'auto', paddingRight: '4px' }}>
            {formError && (
              <div style={{ padding: '0.6rem 0.85rem', borderRadius: 8, background: 'rgba(239,68,68,0.14)', color: '#fca5a5', fontSize: '0.85rem' }}>
                {formError}
                
    </div>
            )}

            <div style={{ fontWeight: 700, fontSize: '0.85rem', opacity: 0.85, borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: 4 }}>
              1. Basic Event Information
              
    </div>
            <div className="sa-form-grid">
              <div className="sa-field">
                <label>Event Name *</label>
                <input className="sa-input" required placeholder="e.g., Annual Science Exhibition 2027" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
                
    </div>
              <div className="sa-field">
                <label>Event Category *</label>
                <select className="sa-select" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
                  <option value="School Events">School Events</option>
                  <option value="Inter-School Events">Inter-School Events</option>
                  <option value="Cultural Events">Cultural Events</option>
                  <option value="Academic Events">Academic Events</option>
                  <option value="Sports Events">Sports Events</option>
                  <option value="Workshops & Seminars">Workshops &amp; Seminars</option>
                </select>
                
    </div>
              <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
                <label>Description</label>
                <textarea className="sa-textarea" rows={3} placeholder="Describe the event programme, highlights, and objectives..." value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
                
    </div>
              
    </div>

            <div style={{ fontWeight: 700, fontSize: '0.85rem', opacity: 0.85, borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: 4 }}>
              2. Date &amp; Time
              
    </div>
            <div className="sa-form-grid">
              <div className="sa-field">
                <label>Start Date *</label>
                <input className="sa-input" type="date" required value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} />
                
    </div>
              <div className="sa-field">
                <label>Start Time</label>
                <input className="sa-input" type="time" value={form.startTime} onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))} />
                
    </div>
              <div className="sa-field">
                <label>End Date *</label>
                <input className="sa-input" type="date" required value={form.endDate} onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))} />
                
    </div>
              <div className="sa-field">
                <label>End Time</label>
                <input className="sa-input" type="time" value={form.endTime} onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))} />
                
    </div>
              <div className="sa-field">
                <label>Registration Deadline</label>
                <input className="sa-input" type="date" value={form.registrationDeadline} onChange={(e) => setForm((f) => ({ ...f, registrationDeadline: e.target.value }))} />
                
    </div>
              
    </div>

            <div style={{ fontWeight: 700, fontSize: '0.85rem', opacity: 0.85, borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: 4 }}>
              3. Venue &amp; Event Mode
              
    </div>
            <div className="sa-form-grid">
              <div className="sa-field">
                <label>Event Mode</label>
                <select className="sa-select" value={form.venueType} onChange={(e) => setForm((f) => ({ ...f, venueType: e.target.value as 'PHYSICAL' | 'ONLINE' | 'HYBRID' }))}>
                  <option value="PHYSICAL">Physical</option>
                  <option value="ONLINE">Online</option>
                  <option value="HYBRID">Hybrid</option>
                </select>
                
    </div>
              {form.venueType !== 'ONLINE' && (
                <div className="sa-field">
                  <label>Venue Name</label>
                  <input className="sa-input" placeholder="e.g., Main Auditorium" value={form.venue} onChange={(e) => setForm((f) => ({ ...f, venue: e.target.value }))} />
                  
    </div>
              )}
              {form.venueType !== 'PHYSICAL' && (
                <div className="sa-field">
                  <label>Online Meeting URL</label>
                  <input className="sa-input" type="url" placeholder="https://meet.google.com/..." value={form.onlineLink} onChange={(e) => setForm((f) => ({ ...f, onlineLink: e.target.value }))} />
                  
    </div>
              )}
              
    </div>

            <div style={{ fontWeight: 700, fontSize: '0.85rem', opacity: 0.85, borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: 4 }}>
              4. Participants, Registration &amp; Visibility
              
    </div>
            <div className="sa-form-grid">
              <div className="sa-field">
                <label>Max Participants</label>
                <input className="sa-input" type="number" min={1} placeholder="Unlimited if empty" value={form.maxParticipants} onChange={(e) => setForm((f) => ({ ...f, maxParticipants: e.target.value }))} />
                
    </div>
              <div className="sa-field">
                <label>Eligible Participants</label>
                <select className="sa-select" value={form.eligibleParticipants} onChange={(e) => setForm((f) => ({ ...f, eligibleParticipants: e.target.value }))}>
                  <option value="Students">Students</option>
                  <option value="Teachers">Teachers</option>
                  <option value="Both">Both Students &amp; Teachers</option>
                </select>
                
    </div>
              <div className="sa-field">
                <label>Eligible Classes / Grades</label>
                <input className="sa-input" placeholder="e.g., Grades 8–12" value={form.gradeEligibility} onChange={(e) => setForm((f) => ({ ...f, gradeEligibility: e.target.value }))} />
                
    </div>
              <div className="sa-field">
                <label>Visibility</label>
                <select className="sa-select" value={form.visibility} onChange={(e) => setForm((f) => ({ ...f, visibility: e.target.value }))}>
                  <option value="SCHOOL_ONLY">School Only</option>
                  <option value="INTER_SCHOOL">Invited Schools (Inter-School)</option>
                  <option value="WIDER_AUDIENCE">Public / Wider Audience</option>
                </select>
                
    </div>
              <div className="sa-field">
                <label>Registration Approval</label>
                <select className="sa-select" value={form.approvalMode} onChange={(e) => setForm((f) => ({ ...f, approvalMode: e.target.value as 'AUTOMATIC' | 'MANUAL' }))}>
                  <option value="MANUAL">Manual Approval</option>
                  <option value="AUTOMATIC">Automatic Approval</option>
                </select>
                
    </div>
              <div className="sa-field">
                <label>Contact Person</label>
                <input className="sa-input" placeholder="Coordinator name" value={form.contactPerson} onChange={(e) => setForm((f) => ({ ...f, contactPerson: e.target.value }))} />
                
    </div>
              <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
                <label>Participation Instructions</label>
                <textarea className="sa-textarea" rows={2} placeholder="Dress code, reporting time, or required materials..." value={form.instructions} onChange={(e) => setForm((f) => ({ ...f, instructions: e.target.value }))} />
                
    </div>
              
    </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
              <button type="button" className="btn btn-secondary sa-btn-sm" disabled={submitting} onClick={() => setShowCreate(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-secondary sa-btn-sm" disabled={submitting}>
                {submitting ? 'Saving...' : 'Save as Draft'}
              </button>
              <button
                type="button"
                className="btn btn-primary sa-btn-sm"
                disabled={submitting}
                onClick={(e) => void createEvent(e, 'PUBLISHED')}
              >
                {submitting ? 'Publishing...' : 'Publish Event'}
              </button>
              
    </div>
          </form>
        </Modal>
      )}

      {regEvent && (
        <Modal title={`Register Participant: ${regEvent.name}`} onClose={() => setRegEvent(null)}>
          <form onSubmit={(e) => void addReg(e)} className="sa-toolbar">
            <input className="sa-input" required placeholder="Participant / Student Name" value={participantName} onChange={(e) => setParticipantName(e.target.value)} />
            <button type="submit" className="btn btn-primary sa-btn-sm">
              Register
            </button>
          </form>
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
