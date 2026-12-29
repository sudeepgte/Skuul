import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, StatusBadge, formatDate } from '../../school-admin/components/ui';
import { StudentEventDetailView, type StudentEventItem } from './StudentEventDetailView';

function getEventIdFromUrl(): string | null {
  const match = window.location.pathname.match(/^\/student\/events\/([0-9a-f-]+)$/i);
  return match ? match[1] : null;
}

export function StudentEventsView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [events, setEvents] = useState<StudentEventItem[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [tab, setTab] = useState<'UPCOMING' | 'MY_EVENTS' | 'HISTORY'>('UPCOMING');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(() => getEventIdFromUrl());
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ events: StudentEventItem[] }>('/student-portal/events', accessToken);
      setEvents(res.events);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load events', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onPopState = () => {
      setSelectedEventId(getEventIdFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function openDetail(ev: StudentEventItem) {
    setSelectedEventId(ev.id);
    const target = `/student/events/${ev.id}`;
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function closeDetail() {
    setSelectedEventId(null);
    if (window.location.pathname !== '/student/events') {
      window.history.pushState({}, '', '/student/events');
    }
  }

  async function handleRegister(eventId: string) {
    if (busy) return;
    try {
      setBusy(true);
      await apiRequest(`/student-portal/events/${eventId}/register`, accessToken, {
        method: 'POST',
      });
      onNotify('Event registration submitted', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Registration failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleWithdraw(eventId: string) {
    if (busy) return;
    try {
      setBusy(true);
      await apiRequest(`/student-portal/events/${eventId}/withdraw`, accessToken, {
        method: 'POST',
      });
      onNotify('Registration withdrawn', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Withdraw failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  const selectedEvent = selectedEventId
    ? events.find((e) => e.id === selectedEventId) ?? null
    : null;

  if (selectedEvent) {
    return (
      <StudentEventDetailView
        event={selectedEvent}
        accessToken={accessToken}
        busy={busy}
        onBack={closeDetail}
        onRegister={handleRegister}
        onWithdraw={handleWithdraw}
        onNotify={onNotify}
      />
    );
  }

  const categories = Array.from(new Set(events.map((e) => e.category)));
  const isHistoryEvent = (ev: StudentEventItem) => ev.status === 'COMPLETED';
  const filtered = events.filter((ev) => {
    if (tab === 'UPCOMING' && isHistoryEvent(ev)) return false;
    if (tab === 'HISTORY' && !isHistoryEvent(ev)) return false;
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
          <button type="button" className={`sa-tab ${tab === 'UPCOMING' ? 'active' : ''}`} onClick={() => setTab('UPCOMING')}>
            Upcoming Events ({events.filter((e) => !isHistoryEvent(e)).length})
          </button>
          <button type="button" className={`sa-tab ${tab === 'MY_EVENTS' ? 'active' : ''}`} onClick={() => setTab('MY_EVENTS')}>
            My Registered ({events.filter((e) => e.myRegistration && e.myRegistration.status !== 'CANCELLED').length})
          </button>
          <button type="button" className={`sa-tab ${tab === 'HISTORY' ? 'active' : ''}`} onClick={() => setTab('HISTORY')}>
            Event History ({events.filter(isHistoryEvent).length})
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
                <td>
                  <button
                    type="button"
                    onClick={() => openDetail(ev)}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: 'inherit',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    {ev.name}
                  </button>
                  <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                    {ev.category} · {ev.venue ?? (ev.venueType === 'ONLINE' ? 'Online' : 'Venue TBA')}
                  </div>
                </td>
                <td>{ev.organisingSchool}</td>
                <td>{formatDate(ev.startDate)} – {formatDate(ev.endDate)}</td>
                <td>{ev.participantCount}{ev.maxParticipants ? ` / ${ev.maxParticipants}` : ''}</td>
                <td><StatusBadge status={ev.myRegistration?.status ?? ev.visibility} /></td>
                <td style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => openDetail(ev)}>
                    Details
                  </button>
                  {!ev.myRegistration || ev.myRegistration.status === 'CANCELLED' ? (
                    <button
                      type="button"
                      className="btn btn-primary sa-btn-sm"
                      disabled={
                        busy ||
                        ev.isEligible === false ||
                        ev.registrationRequired === false ||
                        ev.status === 'COMPLETED' ||
                        ev.status === 'CANCELLED' ||
                        (ev.maxParticipants !== null && !ev.allowWaitlist && ev.participantCount >= ev.maxParticipants)
                      }
                      title={ev.eligibilityReason ?? undefined}
                      onClick={() => void handleRegister(ev.id)}
                    >
                      {ev.registrationRequired === false ? 'Open Entry' : ev.isEligible === false ? 'Ineligible' : 'Register'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary sa-btn-sm"
                      disabled={busy}
                      onClick={() => void handleWithdraw(ev.id)}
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
