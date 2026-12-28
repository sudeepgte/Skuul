import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../components/ui';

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
  hostEvent: { id: string; name: string; category: string; startDate: string; venue: string | null };
}

interface SchoolDirectoryItem {
  id: string;
  name: string;
  code: string;
  city: string | null;
}

export type EventsTab = 'EVENTS' | 'INVITATIONS';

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
  const [incoming, setIncoming] = useState<IncomingInvite[]>([]);
  const [schoolsDir, setSchoolsDir] = useState<SchoolDirectoryItem[]>([]);
  const [internalShowCreate, setInternalShowCreate] = useState(Boolean(openCreate));
  const showCreate = openCreate !== undefined ? openCreate : internalShowCreate;
  const setShowCreate = useCallback(
    (next: boolean) => {
      if (!next && onCloseCreate) onCloseCreate();
      setInternalShowCreate(next);
    },
    [onCloseCreate],
  );
  const [inviteEvent, setInviteEvent] = useState<EventItem | null>(null);
  const [selectedSchoolIds, setSelectedSchoolIds] = useState<string[]>([]);
  const [regEvent, setRegEvent] = useState<EventItem | null>(null);
  const [participantName, setParticipantName] = useState('');
  const [form, setForm] = useState({
    name: '',
    category: 'Cultural',
    description: '',
    startDate: '',
    endDate: '',
    venue: '',
    maxParticipants: '',
    visibility: 'SCHOOL_ONLY',
    contactPerson: '',
    status: 'DRAFT',
  });

  const load = useCallback(async () => {
    try {
      const [eRes, iRes, sRes] = await Promise.all([
        apiRequest<{ events: EventItem[] }>('/school-admin/events', accessToken),
        apiRequest<{ invitations: IncomingInvite[] }>('/school-admin/events/invitations/incoming', accessToken),
        apiRequest<{ schools: SchoolDirectoryItem[] }>('/school-admin/events/schools-directory', accessToken),
      ]);
      setEvents(eRes.events);
      setIncoming(iRes.invitations);
      setSchoolsDir(sRes.schools);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load events', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createEvent(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/school-admin/events', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          maxParticipants: form.maxParticipants ? Number(form.maxParticipants) : undefined,
        }),
      });
      setShowCreate(false);
      onNotify('Event created', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create event', 'error');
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
    <div className="sa-panel">
      <div className="sa-panel-head">
        <div className="sa-tabs" style={{ marginBottom: 0, borderBottom: 'none', paddingBottom: 0 }}>
          <button type="button" className={`sa-tab ${tab === 'EVENTS' ? 'active' : ''}`} onClick={() => setTab('EVENTS')}>
            Events ({events.length})
          </button>
          <button type="button" className={`sa-tab ${tab === 'INVITATIONS' ? 'active' : ''}`} onClick={() => setTab('INVITATIONS')}>
            Incoming Invitations ({incoming.length})
          </button>
        </div>
        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setShowCreate(true)}>
          + Create Event
        </button>
      </div>

      {tab === 'EVENTS' &&
        (events.length === 0 ? (
          <EmptyState title="No events yet" description="Create school-only or inter-school events to manage registrations and attendance." />
        ) : (
          <div className="sa-table-wrap">
            <table className="sa-table">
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
                        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setRegEvent(ev)}>
                          + Participant
                        </button>
                        {ev.visibility === 'INTER_SCHOOL' && (
                          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setInviteEvent(ev)}>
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
          <div className="sa-table-wrap">
            <table className="sa-table">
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
                      {inv.status === 'PENDING' && (
                        <div className="sa-actions">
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
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {showCreate && (
        <Modal title="Create Event" onClose={() => setShowCreate(false)}>
          <form onSubmit={(e) => void createEvent(e)} className="sa-form-grid">
            <div className="sa-field">
              <label>Event Name</label>
              <input className="sa-input" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Category</label>
              <input className="sa-input" required value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Start Date</label>
              <input className="sa-input" type="date" required value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>End Date</label>
              <input className="sa-input" type="date" required value={form.endDate} onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Venue</label>
              <input className="sa-input" value={form.venue} onChange={(e) => setForm((f) => ({ ...f, venue: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Visibility</label>
              <select className="sa-select" value={form.visibility} onChange={(e) => setForm((f) => ({ ...f, visibility: e.target.value }))}>
                <option value="SCHOOL_ONLY">School Only</option>
                <option value="INTER_SCHOOL">Inter-School</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Max Participants</label>
              <input className="sa-input" type="number" min={1} value={form.maxParticipants} onChange={(e) => setForm((f) => ({ ...f, maxParticipants: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Status</label>
              <select className="sa-select" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
                <option value="DRAFT">Draft</option>
                <option value="PUBLISHED">Publish Now</option>
              </select>
            </div>
            <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
              <label>Description</label>
              <textarea className="sa-textarea" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className="btn btn-primary sa-btn-sm">
                Save Event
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
              {schoolsDir.map((s) => (
                <label key={s.id} style={{ display: 'flex', gap: 8, padding: '6px 0' }}>
                  <input
                    type="checkbox"
                    checked={selectedSchoolIds.includes(s.id)}
                    onChange={(e) =>
                      setSelectedSchoolIds((prev) =>
                        e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id),
                      )
                    }
                  />
                  <span>
                    {s.name} ({s.code})
                  </span>
                </label>
              ))}
              <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 12 }}>
                Send Invitations
              </button>
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}
