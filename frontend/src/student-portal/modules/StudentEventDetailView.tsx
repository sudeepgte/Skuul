import { useEffect, useState } from 'react';
import { apiDownload, apiFetchBlobUrl } from '../../school-admin/api';
import { StatusBadge, formatDate } from '../../school-admin/components/ui';
import './student-events.css';

export interface StudentEventItem {
  id: string;
  name: string;
  category: string;
  description?: string | null;
  bannerFileId?: string | null;
  attachmentFileId?: string | null;
  organisingSchool: string;
  startDate: string;
  endDate: string;
  startTime?: string | null;
  endTime?: string | null;
  venue: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  pinCode?: string | null;
  country?: string | null;
  venueType?: string | null;
  meetingPlatform?: string | null;
  onlineLink?: string | null;
  joiningInstructions?: string | null;
  eligibleParticipants?: string | null;
  gradeEligibility?: string | null;
  isEligible?: boolean;
  eligibilityReason?: string | null;
  registrationRequired?: boolean;
  approvalMode?: string | null;
  allowWaitlist?: boolean;
  instructions?: string | null;
  contactPerson?: string | null;
  contactDesignation?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  registrationDeadline?: string | null;
  visibility: string;
  status?: string;
  participantCount: number;
  maxParticipants: number | null;
  myRegistration: { id: string; status: string } | null;
}

function formatVisibilityLabel(v: string): string {
  if (v === 'SCHOOL_ONLY') return 'School Only';
  if (v === 'INTER_SCHOOL') return 'Invited Schools';
  if (v === 'WIDER_AUDIENCE') return 'Approved Wider Audience';
  return v.replace(/_/g, ' ');
}

function computeCountdownLabel(dateStr: string | null | undefined, prefix: string): string | null {
  if (!dateStr) return null;
  const target = new Date(dateStr).getTime();
  if (Number.isNaN(target)) return null;
  const diffDays = Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return null;
  if (diffDays === 0) return `${prefix} today`;
  if (diffDays === 1) return `${prefix} tomorrow`;
  return `${prefix} in ${diffDays} days`;
}

export function StudentEventDetailView({
  event,
  accessToken,
  busy,
  onBack,
  onRegister,
  onWithdraw,
  onNotify,
}: {
  event: StudentEventItem;
  accessToken: string;
  busy: boolean;
  onBack: () => void;
  onRegister: (eventId: string) => Promise<void>;
  onWithdraw: (eventId: string) => Promise<void>;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);

  useEffect(() => {
    let objUrl: string | null = null;
    let cancelled = false;
    if (!event.bannerFileId) {
      setBannerUrl(null);
      return;
    }
    apiFetchBlobUrl(`/files/${event.bannerFileId}/view`, accessToken)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        objUrl = url;
        setBannerUrl(url);
      })
      .catch(() => {
        if (!cancelled) setBannerUrl(null);
      });
    return () => {
      cancelled = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [accessToken, event.bannerFileId]);

  const addressParts = [
    event.addressLine1,
    event.addressLine2,
    event.city,
    event.state,
    event.pinCode,
    event.country,
  ].filter(Boolean);
  const fullAddress = addressParts.join(', ');
  const mapsQuery = encodeURIComponent([event.venue, fullAddress].filter(Boolean).join(', '));

  const regStatus = event.myRegistration?.status ?? null;
  const isActiveReg =
    regStatus === 'APPROVED' || regStatus === 'PENDING' || regStatus === 'WAITLISTED';
  const deadlinePassed = Boolean(
    event.registrationDeadline && new Date(event.registrationDeadline).getTime() < Date.now(),
  );
  const isClosed =
    event.status === 'COMPLETED' || event.status === 'CANCELLED' || deadlinePassed;
  const isFull =
    event.maxParticipants !== null && event.participantCount >= event.maxParticipants;
  const availableSeats =
    event.maxParticipants !== null
      ? Math.max(0, event.maxParticipants - event.participantCount)
      : null;

  const startCountdown = computeCountdownLabel(event.startDate, 'Starts');
  const deadlineCountdown = computeCountdownLabel(event.registrationDeadline, 'Closes');

  const hasVenueData =
    Boolean(event.venue) ||
    Boolean(fullAddress) ||
    Boolean(event.onlineLink) ||
    Boolean(event.meetingPlatform) ||
    Boolean(event.joiningInstructions);

  const hasContactData =
    Boolean(event.contactPerson) ||
    Boolean(event.contactDesignation) ||
    Boolean(event.contactEmail) ||
    Boolean(event.contactPhone);

  return (
    <div className="sev-detail-page">
      <div className="sev-topbar">
        <button type="button" className="sev-back-btn" onClick={onBack}>
          ← Back to Events
        </button>
        <div className="sev-breadcrumb">
          Events / {event.category} / {event.name}
        </div>
      </div>

      {/* Hero Section */}
      <section className="sev-hero">
        <div className="sev-hero-media">
          {bannerUrl ? (
            <img src={bannerUrl} alt={`${event.name} banner`} className="sev-hero-img" />
          ) : (
            <div className="sev-hero-fallback">
              <span className="sev-hero-fallback-badge">{event.category}</span>
              <div style={{ fontSize: '1.15rem', fontWeight: 700, color: '#F5F9F9' }}>
                {event.organisingSchool}
              </div>
              <div style={{ fontSize: '0.82rem', color: '#BFD1D4' }}>
                {formatDate(event.startDate)}
                {event.endDate && event.endDate !== event.startDate
                  ? ` – ${formatDate(event.endDate)}`
                  : ''}
              </div>
            </div>
          )}
        </div>

        <div className="sev-hero-body">
          <div className="sev-badges-row">
            <span className="sev-chip sev-chip-pink">{event.category}</span>
            <span className="sev-chip sev-chip-teal">{formatVisibilityLabel(event.visibility)}</span>
            {event.status && <StatusBadge status={event.status} />}
            {regStatus && regStatus !== 'CANCELLED' && <StatusBadge status={regStatus} />}
          </div>

          <h1 className="sev-hero-title">{event.name}</h1>

          <div className="sev-hero-meta">
            <span>
              Organised by <strong>{event.organisingSchool}</strong>
            </span>
            <span>
              {formatDate(event.startDate)}
              {event.startTime ? ` at ${event.startTime}` : ''}
              {event.endDate && event.endDate !== event.startDate
                ? ` – ${formatDate(event.endDate)}`
                : ''}
              {event.endTime ? ` (${event.endTime})` : ''}
            </span>
          </div>
        </div>
      </section>

      {/* Two-Column Body */}
      <div className="sev-content-grid">
        <div className="sev-info-col">
          {/* A. Event Overview */}
          <section className="sev-section-card">
            <h2 className="sev-section-title">Event Overview</h2>
            {event.description ? (
              <p style={{ margin: 0, lineHeight: 1.65, fontSize: '0.94rem', color: '#E2ECEE', whiteSpace: 'pre-wrap' }}>
                {event.description}
              </p>
            ) : (
              <p style={{ margin: 0, fontSize: '0.88rem', color: '#BFD1D4' }}>
                Organised by {event.organisingSchool}.
              </p>
            )}
          </section>

          {/* B. Date & Schedule */}
          <section className="sev-section-card">
            <h2 className="sev-section-title">
              <span>Date &amp; Schedule</span>
              {startCountdown && <span className="sev-chip sev-chip-teal">{startCountdown}</span>}
            </h2>
            <div className="sev-kv-grid">
              <div className="sev-kv">
                <span className="sev-kv-label">Start Date &amp; Time</span>
                <span className="sev-kv-val">
                  {formatDate(event.startDate)}
                  {event.startTime ? ` · ${event.startTime}` : ''}
                </span>
              </div>
              <div className="sev-kv">
                <span className="sev-kv-label">End Date &amp; Time</span>
                <span className="sev-kv-val">
                  {formatDate(event.endDate)}
                  {event.endTime ? ` · ${event.endTime}` : ''}
                </span>
              </div>
              {event.registrationDeadline && (
                <div className="sev-kv">
                  <span className="sev-kv-label">Registration Deadline</span>
                  <span className="sev-kv-val">
                    {formatDate(event.registrationDeadline)}
                    {deadlineCountdown ? ` (${deadlineCountdown})` : ''}
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* C. Venue & Mode */}
          {hasVenueData && (
            <section className="sev-section-card">
              <h2 className="sev-section-title">
                <span>Venue &amp; Mode</span>
                <span className="sev-chip sev-chip-slate">{event.venueType ?? 'PHYSICAL'}</span>
              </h2>
              <div className="sev-kv-grid">
                {event.venue && (
                  <div className="sev-kv">
                    <span className="sev-kv-label">Venue Name</span>
                    <span className="sev-kv-val">{event.venue}</span>
                  </div>
                )}
                {fullAddress && (
                  <div className="sev-kv">
                    <span className="sev-kv-label">Address</span>
                    <span className="sev-kv-val">
                      {fullAddress}{' '}
                      {mapsQuery && (
                        <a
                          className="sev-link"
                          href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          View Map
                        </a>
                      )}
                    </span>
                  </div>
                )}
                {event.meetingPlatform && (
                  <div className="sev-kv">
                    <span className="sev-kv-label">Meeting Platform</span>
                    <span className="sev-kv-val">{event.meetingPlatform}</span>
                  </div>
                )}
                {event.onlineLink && (
                  <div className="sev-kv">
                    <span className="sev-kv-label">Online Meeting Link</span>
                    <span className="sev-kv-val">
                      <a className="sev-link" href={event.onlineLink} target="_blank" rel="noreferrer">
                        Join Online Session
                      </a>
                    </span>
                  </div>
                )}
              </div>
              {event.joiningInstructions && (
                <div className="sev-instructions-box">
                  <strong style={{ display: 'block', marginBottom: 4 }}>Joining Instructions</strong>
                  {event.joiningInstructions}
                </div>
              )}
            </section>
          )}

          {/* D. Eligibility */}
          {(event.eligibleParticipants || event.gradeEligibility || event.isEligible === false) && (
            <section className="sev-section-card">
              <h2 className="sev-section-title">Eligibility</h2>
              <div className="sev-kv-grid">
                {event.eligibleParticipants && (
                  <div className="sev-kv">
                    <span className="sev-kv-label">Eligible Participants</span>
                    <span className="sev-kv-val">{event.eligibleParticipants}</span>
                  </div>
                )}
                {event.gradeEligibility && (
                  <div className="sev-kv">
                    <span className="sev-kv-label">Eligible Classes / Grades</span>
                    <span className="sev-kv-val">{event.gradeEligibility}</span>
                  </div>
                )}
                <div className="sev-kv">
                  <span className="sev-kv-label">School Eligibility</span>
                  <span className="sev-kv-val">{formatVisibilityLabel(event.visibility)}</span>
                </div>
              </div>
              {event.isEligible === false && (
                <div className="sev-reg-status-box closed">
                  {event.eligibilityReason || 'You do not meet the eligibility criteria for this event.'}
                </div>
              )}
            </section>
          )}

          {/* F. Participation Instructions */}
          {event.instructions && (
            <section className="sev-section-card">
              <h2 className="sev-section-title">Participation Instructions</h2>
              <div className="sev-instructions-box">{event.instructions}</div>
            </section>
          )}

          {/* G. Contact Information */}
          {hasContactData && (
            <section className="sev-section-card">
              <h2 className="sev-section-title">Contact Information</h2>
              <div className="sev-kv-grid">
                {event.contactPerson && (
                  <div className="sev-kv">
                    <span className="sev-kv-label">Coordinator</span>
                    <span className="sev-kv-val">
                      {event.contactPerson}
                      {event.contactDesignation ? ` (${event.contactDesignation})` : ''}
                    </span>
                  </div>
                )}
                {event.contactEmail && (
                  <div className="sev-kv">
                    <span className="sev-kv-label">Email</span>
                    <span className="sev-kv-val">
                      <a className="sev-link" href={`mailto:${event.contactEmail}`}>
                        {event.contactEmail}
                      </a>
                    </span>
                  </div>
                )}
                {event.contactPhone && (
                  <div className="sev-kv">
                    <span className="sev-kv-label">Phone</span>
                    <span className="sev-kv-val">
                      <a className="sev-link" href={`tel:${event.contactPhone}`}>
                        {event.contactPhone}
                      </a>
                    </span>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* H. Attachments */}
          {event.attachmentFileId && (
            <section className="sev-section-card">
              <h2 className="sev-section-title">Event Attachments</h2>
              <div>
                <button
                  type="button"
                  className="sev-back-btn"
                  onClick={() =>
                    void apiDownload(
                      `/files/${event.attachmentFileId}/download`,
                      accessToken,
                      `${event.name.slice(0, 30)}-attachment`,
                    ).catch((err) =>
                      onNotify(err instanceof Error ? err.message : 'Download failed', 'error'),
                    )
                  }
                >
                  Download Supporting Document
                </button>
              </div>
            </section>
          )}
        </div>

        {/* Sticky Right Registration Card */}
        <aside className="sev-reg-card" aria-label="Event Registration">
          <h2 className="sev-section-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
            Registration
          </h2>

          <div className="sev-reg-stats">
            <div className="sev-reg-row">
              <span>Registered</span>
              <strong>
                {event.participantCount}
                {event.maxParticipants !== null ? ` / ${event.maxParticipants}` : ''}
              </strong>
            </div>
            {availableSeats !== null && (
              <div className="sev-reg-row">
                <span>Available Seats</span>
                <strong>{availableSeats}</strong>
              </div>
            )}
            <div className="sev-reg-row">
              <span>Approval Mode</span>
              <strong>{event.approvalMode === 'AUTOMATIC' ? 'Automatic' : 'Manual Review'}</strong>
            </div>
            <div className="sev-reg-row">
              <span>Waitlist</span>
              <strong>{event.allowWaitlist ? 'Enabled' : 'Disabled'}</strong>
            </div>
            {event.registrationDeadline && (
              <div className="sev-reg-row">
                <span>Deadline</span>
                <strong>{formatDate(event.registrationDeadline)}</strong>
              </div>
            )}
          </div>

          {regStatus === 'APPROVED' && (
            <div className="sev-reg-status-box approved">
              Registration Approved — Your participation is confirmed.
            </div>
          )}
          {regStatus === 'PENDING' && (
            <div className="sev-reg-status-box pending">
              Registration Pending — Waiting for School Admin approval.
            </div>
          )}
          {regStatus === 'WAITLISTED' && (
            <div className="sev-reg-status-box pending">
              Waitlisted — You will be notified if a seat opens up.
            </div>
          )}
          {regStatus === 'REJECTED' && (
            <div className="sev-reg-status-box closed">
              Registration Rejected — Contact the event coordinator for details.
            </div>
          )}

          {isActiveReg ? (
            <button
              type="button"
              className="sev-cta-secondary"
              disabled={busy || event.status === 'COMPLETED' || event.status === 'CANCELLED'}
              onClick={() => void onWithdraw(event.id)}
            >
              {busy ? 'Processing...' : 'Withdraw Registration'}
            </button>
          ) : event.registrationRequired === false ? (
            <div className="sev-reg-status-box approved">
              Open Entry — No prior registration required.
            </div>
          ) : event.isEligible === false ? (
            <button type="button" className="sev-cta-primary" disabled>
              Not Eligible
            </button>
          ) : isClosed ? (
            <button type="button" className="sev-cta-primary" disabled>
              Registration Closed
            </button>
          ) : isFull && !event.allowWaitlist ? (
            <button type="button" className="sev-cta-primary" disabled>
              Event Full
            </button>
          ) : (
            <button
              type="button"
              className="sev-cta-primary"
              disabled={busy || regStatus === 'REJECTED'}
              onClick={() => void onRegister(event.id)}
            >
              {busy
                ? 'Submitting...'
                : isFull && event.allowWaitlist
                  ? 'Join Waitlist'
                  : 'Register Now'}
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
