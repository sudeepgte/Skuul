import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';

interface AssignedEvent {
  id: string;
  name: string;
  category: string;
  startDate: string;
  endDate: string;
  venue: string | null;
  status: string;
  school: { id: string; name: string; code: string };
  _count: { registrations: number };
  permissions: {
    canRecordAttendance: boolean;
    canPublishAnnouncements: boolean;
    canUpdateInstructions: boolean;
  };
}

interface EventRegistration {
  id: string;
  participantName: string;
  status: string;
  attendanceStatus: string;
  school: { id: string; name: string };
}

interface EventAnnouncement {
  id: string;
  title: string;
  body: string;
  createdAt: string;
}

export function TeacherEventsView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [events, setEvents] = useState<AssignedEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<AssignedEvent | null>(null);
  const [registrations, setRegistrations] = useState<EventRegistration[]>([]);
  const [announcements, setAnnouncements] = useState<EventAnnouncement[]>([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest<{ events: AssignedEvent[] }>('/teacher-portal/events', accessToken);
      setEvents(res.events);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load assigned events', 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openEvent(ev: AssignedEvent) {
    try {
      const res = await apiRequest<{
        event: AssignedEvent & {
          registrations: EventRegistration[];
          announcements: EventAnnouncement[];
        };
      }>(`/teacher-portal/events/${ev.id}`, accessToken);
      setSelected(ev);
      setRegistrations(res.event.registrations ?? []);
      setAnnouncements(res.event.announcements ?? []);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load event details', 'error');
    }
  }

  async function markAttendance(regId: string, attendanceStatus: 'PRESENT' | 'ABSENT' | 'LATE') {
    if (!selected) return;
    try {
      await apiRequest(`/teacher-portal/events/${selected.id}/attendance/bulk`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ records: [{ registrationId: regId, attendanceStatus }] }),
      });
      onNotify('Attendance updated', 'success');
      await openEvent(selected);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update attendance', 'error');
    }
  }

  async function postAnnouncement() {
    if (!selected || !annTitle.trim() || !annBody.trim()) return;
    try {
      await apiRequest(`/teacher-portal/events/${selected.id}/announcements`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ title: annTitle, body: annBody }),
      });
      onNotify('Announcement published', 'success');
      setAnnTitle('');
      setAnnBody('');
      await openEvent(selected);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to publish announcement', 'error');
    }
  }

  if (loading) return <div className="sa-panel">Loading assigned events...</div>;

  return (
    <div className="sa-panel">
      <div className="sa-panel-head">
        <h3>My Assigned Events ({events.length})</h3>
      </div>

      {events.length === 0 ? (
        <EmptyState
          title="No assigned events"
          description="Events you are assigned to coordinate will appear here."
        />
      ) : (
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Event</th>
                <th>School</th>
                <th>Dates</th>
                <th>Venue</th>
                <th>Participants</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td>
                    <strong>{ev.name}</strong>
                    <div className="sa-muted">{ev.category}</div>
                  </td>
                  <td>{ev.school.name}</td>
                  <td>
                    {formatDate(ev.startDate)} – {formatDate(ev.endDate)}
                  </td>
                  <td>{ev.venue ?? 'TBD'}</td>
                  <td>{ev._count.registrations}</td>
                  <td>
                    <StatusBadge status={ev.status} />
                  </td>
                  <td>
                    <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void openEvent(ev)}>
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <Modal title={selected.name} onClose={() => setSelected(null)}>
          <div style={{ display: 'grid', gap: '1rem' }}>
            <div>
              <strong>Approved Participants ({registrations.length})</strong>
              {registrations.length === 0 ? (
                <p className="sa-muted">No participants registered yet.</p>
              ) : (
                <div className="sa-table-wrap" style={{ marginTop: '0.5rem' }}>
                  <table className="sa-table">
                    <thead>
                      <tr>
                        <th>Participant</th>
                        <th>Status</th>
                        <th>Attendance</th>
                        {selected.permissions.canRecordAttendance && <th>Mark</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {registrations.map((r) => (
                        <tr key={r.id}>
                          <td>{r.participantName}</td>
                          <td><StatusBadge status={r.status} /></td>
                          <td><StatusBadge status={r.attendanceStatus} /></td>
                          {selected.permissions.canRecordAttendance && (
                            <td style={{ display: 'flex', gap: '0.25rem' }}>
                              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void markAttendance(r.id, 'PRESENT')}>P</button>
                              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void markAttendance(r.id, 'ABSENT')}>A</button>
                              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void markAttendance(r.id, 'LATE')}>L</button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {selected.permissions.canPublishAnnouncements && (
              <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '0.75rem' }}>
                <strong>Publish Announcement</strong>
                <div style={{ display: 'grid', gap: '0.5rem', marginTop: '0.5rem' }}>
                  <input
                    className="sa-input"
                    placeholder="Announcement title"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                  />
                  <textarea
                    className="sa-input"
                    placeholder="Announcement message..."
                    rows={3}
                    value={annBody}
                    onChange={(e) => setAnnBody(e.target.value)}
                  />
                  <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void postAnnouncement()}>
                    Publish
                  </button>
                </div>
              </div>
            )}

            {announcements.length > 0 && (
              <div>
                <strong>Recent Announcements</strong>
                <ul style={{ marginTop: '0.4rem', paddingLeft: '1rem' }}>
                  {announcements.map((a) => (
                    <li key={a.id}>
                      <strong>{a.title}:</strong> {a.body}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
