import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';

interface EventItem {
  id: string;
  name: string;
  category: string;
  description?: string | null;
  organisingSchool: string;
  startDate: string;
  endDate: string;
  startTime?: string | null;
  endTime?: string | null;
  venue: string | null;
  venueType?: string | null;
  onlineLink?: string | null;
  eligibleParticipants?: string | null;
  gradeEligibility?: string | null;
  registrationRequired?: boolean;
  approvalMode?: string | null;
  allowWaitlist?: boolean;
  instructions?: string | null;
  contactPerson?: string | null;
  registrationDeadline?: string | null;
  visibility: string;
  status?: string;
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
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [tab, setTab] = useState<'DISCOVER' | 'MY_EVENTS'>('DISCOVER');
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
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

  const categories = Array.from(new Set(events.map((e) => e.category)));
  const filtered = events.filter((ev) => {
    if (tab === 'MY_EVENTS' && (!ev.myRegistration || ev.myRegistration.status === 'CANCELLED')) {
      return false;
    }
    if (categoryFilter !== 'ALL' && ev.category !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      if (!ev.name.toLowerCase().includes(q) && !ev.organisingSchool.toLowerCase().includes(q)) {
        return false;
      }
    }
    return true;
  });

  return (
    <div className="sa-panel">
      <div className="sa-panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="sa-tabs" style={{ marginBottom: 0, borderBottom: 'none', paddingBottom: 0 }}>
          <button type="button" className={`sa-tab ${tab === 'DISCOVER' ? 'active' : ''}`} onClick={() => setTab('DISCOVER')}>
            Discover Events ({events.length})
          </button>
          <button type="button" className={`sa-tab ${tab === 'MY_EVENTS' ? 'active' : ''}`} onClick={() => setTab('MY_EVENTS')}>
            My Events ({events.filter((e) => e.myRegistration && e.myRegistration.status !== 'CANCELLED').length})
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            className="sa-input"
            placeholder="Search events or schools..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ minWidth: 180 }}
          />
          <select className="sa-select" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No matching events" description="Published school and inter-school events appear here." />
      ) : (
        <table className="sa-table">
          <thead><tr><th>Event</th><th>Organiser</th><th>Dates</th><th>Capacity</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {filtered.map((ev) => (
              <tr key={ev.id}>
                <td><strong>{ev.name}</strong><div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{ev.category} · {ev.venue ?? 'Venue TBA'}</div></td>
                <td>{ev.organisingSchool}</td>
                <td>{formatDate(ev.startDate)} – {formatDate(ev.endDate)}</td>
                <td>{ev.participantCount}{ev.maxParticipants ? ` / ${ev.maxParticipants}` : ''}</td>
                <td><StatusBadge status={ev.myRegistration?.status ?? ev.visibility} /></td>
                <td style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setSelectedEvent(ev)}>
                    Details
                  </button>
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

      {selectedEvent && (
        <Modal title={selectedEvent.name} onClose={() => setSelectedEvent(null)}>
          <div style={{ display: 'grid', gap: '1rem', maxHeight: '72vh', overflowY: 'auto', paddingRight: '4px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
              <StatusBadge status={selectedEvent.myRegistration?.status ?? selectedEvent.visibility} />
              <span style={{ fontSize: '0.82rem', opacity: 0.75 }}>{selectedEvent.category}</span>
              <span style={{ fontSize: '0.82rem', opacity: 0.75 }}>· {selectedEvent.organisingSchool}</span>
            </div>

            {selectedEvent.description && (
              <div style={{ padding: '0.75rem', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', lineHeight: 1.55, fontSize: '0.9rem' }}>
                {selectedEvent.description}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', fontSize: '0.88rem' }}>
              <div><strong>Start Date:</strong> {formatDate(selectedEvent.startDate)}{selectedEvent.startTime ? ` at ${selectedEvent.startTime}` : ''}</div>
              <div><strong>End Date:</strong> {formatDate(selectedEvent.endDate)}{selectedEvent.endTime ? ` at ${selectedEvent.endTime}` : ''}</div>
              {selectedEvent.registrationDeadline && (
                <div><strong>Registration Deadline:</strong> {formatDate(selectedEvent.registrationDeadline)}</div>
              )}
              <div><strong>Mode:</strong> {selectedEvent.venueType ?? 'PHYSICAL'}</div>
              {selectedEvent.venue && <div><strong>Venue:</strong> {selectedEvent.venue}</div>}
              {selectedEvent.onlineLink && (
                <div>
                  <strong>Meeting Link:</strong>{' '}
                  <a href={selectedEvent.onlineLink} target="_blank" rel="noreferrer" style={{ color: '#f28b9c' }}>
                    Join Online
                  </a>
                </div>
              )}
              <div><strong>Capacity:</strong> {selectedEvent.participantCount}{selectedEvent.maxParticipants ? ` / ${selectedEvent.maxParticipants}` : ' (Unlimited)'}</div>
              {selectedEvent.eligibleParticipants && <div><strong>Eligible:</strong> {selectedEvent.eligibleParticipants}</div>}
              {selectedEvent.gradeEligibility && <div><strong>Grades / Classes:</strong> {selectedEvent.gradeEligibility}</div>}
              {selectedEvent.approvalMode && <div><strong>Approval:</strong> {selectedEvent.approvalMode}</div>}
              {selectedEvent.allowWaitlist !== undefined && (
                <div><strong>Waitlist:</strong> {selectedEvent.allowWaitlist ? 'Enabled' : 'Disabled'}</div>
              )}
              {selectedEvent.contactPerson && <div><strong>Contact Person:</strong> {selectedEvent.contactPerson}</div>}
            </div>

            {selectedEvent.instructions && (
              <div style={{ padding: '0.75rem', borderRadius: 10, background: 'rgba(242,139,156,0.08)', border: '1px solid rgba(242,139,156,0.25)', fontSize: '0.86rem' }}>
                <strong style={{ display: 'block', marginBottom: 4 }}>Participation Instructions</strong>
                {selectedEvent.instructions}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setSelectedEvent(null)}>
                Close
              </button>
              {!selectedEvent.myRegistration || selectedEvent.myRegistration.status === 'CANCELLED' ? (
                <button
                  type="button"
                  className="btn btn-primary sa-btn-sm"
                  disabled={
                    selectedEvent.status === 'COMPLETED' ||
                    selectedEvent.status === 'CANCELLED' ||
                    (selectedEvent.maxParticipants !== null && selectedEvent.participantCount >= selectedEvent.maxParticipants)
                  }
                  onClick={() => {
                    void apiRequest(`/student-portal/events/${selectedEvent.id}/register`, accessToken, { method: 'POST' })
                      .then(() => {
                        onNotify('Registered for event', 'success');
                        setSelectedEvent(null);
                        return load();
                      })
                      .catch((err) => onNotify(err instanceof Error ? err.message : 'Failed', 'error'));
                  }}
                >
                  Register
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary sa-btn-sm"
                  onClick={() => {
                    void apiRequest(`/student-portal/events/${selectedEvent.id}/withdraw`, accessToken, { method: 'POST' })
                      .then(() => {
                        onNotify('Registration withdrawn', 'success');
                        setSelectedEvent(null);
                        return load();
                      })
                      .catch((err) => onNotify(err instanceof Error ? err.message : 'Failed', 'error'));
                  }}
                >
                  Withdraw
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
