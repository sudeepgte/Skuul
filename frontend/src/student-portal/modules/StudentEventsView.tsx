import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, StatusBadge, formatDate } from '../../school-admin/components/ui';

interface EventItem {
  id: string;
  name: string;
  category: string;
  organisingSchool: string;
  startDate: string;
  endDate: string;
  venue: string | null;
  visibility: string;
  participantCount: number;
  maxParticipants: number | null;
  myRegistration: { id: string; status: string } | null;
}

export function StudentEventsView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [events, setEvents] = useState<EventItem[]>([]);
  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ events: EventItem[] }>('/student-portal/events', accessToken);
      setEvents(res.events);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load events', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="sa-panel">
      <h3 className="sa-panel-title" style={{ marginBottom: 12 }}>School &amp; Inter-School Events ({events.length})</h3>
      {events.length === 0 ? (
        <EmptyState title="No upcoming events" description="Published school and inter-school events appear here." />
      ) : (
        <table className="sa-table">
          <thead><tr><th>Event</th><th>Organiser</th><th>Dates</th><th>Capacity</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {events.map((ev) => (
              <tr key={ev.id}>
                <td><strong>{ev.name}</strong><div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{ev.category} · {ev.venue ?? 'Venue TBA'}</div></td>
                <td>{ev.organisingSchool}</td>
                <td>{formatDate(ev.startDate)} – {formatDate(ev.endDate)}</td>
                <td>{ev.participantCount}{ev.maxParticipants ? ` / ${ev.maxParticipants}` : ''}</td>
                <td><StatusBadge status={ev.myRegistration?.status ?? ev.visibility} /></td>
                <td>
                  {!ev.myRegistration || ev.myRegistration.status === 'CANCELLED' ? (
                    <button
                      type="button"
                      className="btn btn-primary sa-btn-sm"
                      onClick={() =>
                        void apiRequest(`/student-portal/events/${ev.id}/register`, accessToken, { method: 'POST' })
                          .then(() => {
                            onNotify('Event registration submitted', 'success');
                            return load();
                          })
                          .catch((err: Error) => onNotify(err.message, 'error'))
                      }
                    >
                      Register
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary sa-btn-sm"
                      onClick={() =>
                        void apiRequest(`/student-portal/events/${ev.id}/withdraw`, accessToken, { method: 'POST' })
                          .then(() => load())
                      }
                    >
                      Withdraw
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
