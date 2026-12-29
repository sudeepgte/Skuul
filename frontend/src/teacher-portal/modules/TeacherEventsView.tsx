import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import { ClubCoverImage } from '../../school-admin/components/ClubCoverImage';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';

interface AssignedEvent {
  id: string;
  name: string;
  category: string;
  description?: string | null;
  bannerFileId?: string | null;
  startDate: string;
  endDate: string;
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
  const [detailEvent, setDetailEvent] = useState<AssignedEvent | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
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

  if (loading) return <div className="sa-panel">Loading events...</div>;

  const categories = Array.from(new Set(events.map((e) => e.category))).filter(Boolean);
  const filteredEvents = events.filter((ev) => {
    if (categoryFilter !== 'ALL' && ev.category !== categoryFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      ev.name.toLowerCase().includes(q) ||
      ev.category.toLowerCase().includes(q) ||
      ev.school.name.toLowerCase().includes(q) ||
      (ev.venue ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="sa-panel">
      <div className="sa-panel-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h3 style={{ margin: 0 }}>Events ({filteredEvents.length})</h3>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input
            className="sa-input"
            style={{ width: 220 }}
            placeholder="Search events or school..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="sa-select"
            style={{ width: 170 }}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="ALL">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>
      </div>

      {filteredEvents.length === 0 ? (
        <EmptyState
          title="No events found"
          description="School events published for your school will appear here."
        />
      ) : (
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Organiser</th>
                <th>Dates</th>
                <th>Capacity</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredEvents.map((ev) => (
                <tr key={ev.id}>
                  <td>
                    <strong>{ev.name}</strong>
                    <div className="sa-muted">{ev.category}{ev.venue ? ` · ${ev.venue}` : ''}</div>
                  </td>
                  <td>{ev.school.name}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {formatDate(ev.startDate)} – {formatDate(ev.endDate)}
                  </td>
                  <td>
                    {ev._count.registrations}
                    {ev.maxParticipants ? ` / ${ev.maxParticipants}` : ''}
                  </td>
                  <td>
                    <StatusBadge status={ev.visibility === 'INTER_SCHOOL' ? 'INTER SCHOOL' : ev.status} />
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setDetailEvent(ev)}>
                        Details
                      </button>
                      {(ev.permissions.canRecordAttendance || ev.permissions.canPublishAnnouncements || ev.permissions.canUpdateInstructions) && (
                        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void openEvent(ev)}>
                          Manage
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {detailEvent && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setDetailEvent(null)}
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
              maxWidth: 1200,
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
              <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#f5f8f7' }}>{detailEvent.name}</h2>
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setDetailEvent(null)}>Close</button>
            </div>
            {detailEvent.bannerFileId && (
              <ClubCoverImage
                fileId={detailEvent.bannerFileId}
                accessToken={accessToken}
                alt={detailEvent.name}
                style={{ width: '100%', maxHeight: 280, objectFit: 'cover', borderRadius: 12, border: '1px solid rgba(255,255,255,0.1)' }}
              />
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: '0.78rem', padding: '3px 10px', borderRadius: 999, background: 'rgba(242,139,156,0.14)', color: '#f28b9c', border: '1px solid rgba(242,139,156,0.3)' }}>
                {detailEvent.category}
              </span>
              <StatusBadge status={detailEvent.status} />
              <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                Organised by <strong style={{ color: '#f5f8f7' }}>{detailEvent.school.name}</strong>
              </span>
            </div>

            {detailEvent.description && (
              <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 6, color: '#f5f8f7' }}>Event Overview</div>
                <div style={{ fontSize: '0.88rem', lineHeight: 1.55, color: '#b5c9cb' }}>{detailEvent.description}</div>
              </div>
            )}

            <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 10, color: '#f5f8f7' }}>Date &amp; Schedule</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, fontSize: '0.85rem' }}>
                <div>
                  <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Start Date &amp; Time</div>
                  <div style={{ fontWeight: 600, marginTop: 2 }}>{formatDate(detailEvent.startDate)}{detailEvent.startTime ? ` · ${detailEvent.startTime}` : ''}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>End Date &amp; Time</div>
                  <div style={{ fontWeight: 600, marginTop: 2 }}>{formatDate(detailEvent.endDate)}{detailEvent.endTime ? ` · ${detailEvent.endTime}` : ''}</div>
                </div>
                {detailEvent.registrationDeadline && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Registration Deadline</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{formatDate(detailEvent.registrationDeadline)}</div>
                  </div>
                )}
              </div>
            </div>

            <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#f5f8f7' }}>Venue &amp; Mode</div>
                <span style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: 999, border: '1px solid rgba(255,255,255,0.16)', color: '#b5c9cb' }}>
                  {detailEvent.venueType ?? 'PHYSICAL'}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, fontSize: '0.85rem' }}>
                {detailEvent.venue && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Venue Name</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{detailEvent.venue}</div>
                  </div>
                )}
                {detailEvent.addressLine1 && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Address</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>
                      {[detailEvent.addressLine1, detailEvent.addressLine2, detailEvent.city, detailEvent.state, detailEvent.pinCode, detailEvent.country].filter(Boolean).join(', ')}
                    </div>
                  </div>
                )}
                {detailEvent.meetingPlatform && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Platform</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{detailEvent.meetingPlatform}</div>
                  </div>
                )}
                {detailEvent.onlineLink && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Meeting Link</div>
                    <a href={detailEvent.onlineLink} target="_blank" rel="noreferrer" style={{ color: '#f28b9c', fontWeight: 600, wordBreak: 'break-all' }}>{detailEvent.onlineLink}</a>
                  </div>
                )}
              </div>
            </div>

            <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 10, color: '#f5f8f7' }}>Eligibility &amp; Registration</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, fontSize: '0.85rem' }}>
                {detailEvent.eligibleParticipants && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Eligible Participants</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{detailEvent.eligibleParticipants}</div>
                  </div>
                )}
                {detailEvent.gradeEligibility && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Grades / Classes</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{detailEvent.gradeEligibility}</div>
                  </div>
                )}
                <div>
                  <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Registered / Capacity</div>
                  <div style={{ fontWeight: 600, marginTop: 2 }}>{detailEvent._count.registrations}{detailEvent.maxParticipants ? ` / ${detailEvent.maxParticipants}` : ''}</div>
                </div>
                {detailEvent.approvalMode && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Approval Mode</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{detailEvent.approvalMode}</div>
                  </div>
                )}
                {detailEvent.allowWaitlist != null && (
                  <div>
                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Waitlist</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{detailEvent.allowWaitlist ? 'Enabled' : 'Disabled'}</div>
                  </div>
                )}
              </div>
            </div>

            {(detailEvent.contactPerson || detailEvent.contactEmail || detailEvent.contactPhone) && (
              <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 10, color: '#f5f8f7' }}>Contact Details</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, fontSize: '0.85rem' }}>
                  {detailEvent.contactPerson && (
                    <div>
                      <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Contact Person</div>
                      <div style={{ fontWeight: 600, marginTop: 2 }}>{detailEvent.contactPerson}{detailEvent.contactDesignation ? ` (${detailEvent.contactDesignation})` : ''}</div>
                    </div>
                  )}
                  {detailEvent.contactEmail && (
                    <div>
                      <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Email</div>
                      <div style={{ fontWeight: 600, marginTop: 2 }}>{detailEvent.contactEmail}</div>
                    </div>
                  )}
                  {detailEvent.contactPhone && (
                    <div>
                      <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>Phone</div>
                      <div style={{ fontWeight: 600, marginTop: 2 }}>{detailEvent.contactPhone}</div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {detailEvent.joiningInstructions && (
              <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 6, color: '#f5f8f7' }}>Joining Instructions</div>
                <div style={{ fontSize: '0.86rem', color: '#b5c9cb', lineHeight: 1.5 }}>{detailEvent.joiningInstructions}</div>
              </div>
            )}

            {detailEvent.instructions && (
              <div style={{ padding: 14, borderRadius: 12, background: 'rgba(242,139,156,0.08)', border: '1px solid rgba(242,139,156,0.25)', fontSize: '0.86rem' }}>
                <strong style={{ display: 'block', marginBottom: 4 }}>Participation Instructions</strong>
                {detailEvent.instructions}
              </div>
            )}
          </div>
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
