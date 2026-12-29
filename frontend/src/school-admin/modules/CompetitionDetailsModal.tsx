import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { Modal, StatusBadge, formatDate } from '../components/ui';

interface CompetitionDetails {
  id: string;
  name: string;
  organiserName: string;
  category: string;
  participationType: string;
  status: string;
  description?: string | null;
  rules?: string | null;
  eligibility?: string | null;
  registrationDeadline: string;
  competitionDate: string;
  venueOrLink?: string | null;
  maxTeamSize?: number | null;
  prizes?: string | null;
  metadata?: Record<string, unknown> | null;
  participations: Array<{ id: string; status: string; coordinatorTeacherId?: string | null }>;
}

function Field({ label, value }: { label: string; value?: unknown }) {
  if (value === undefined || value === null || value === '') return null;
  return (
    <div>
      <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>{label}</div>
      <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>{String(value)}</div>
    </div>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ padding: 14, borderRadius: 10, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.02)' }}>
      <h4 style={{ margin: '0 0 10px', fontSize: '0.9rem', fontWeight: 700 }}>{title}</h4>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
        {children}
      </div>
    </div>
  );
}

export function CompetitionDetailsModal({
  competitionId,
  accessToken,
  confirmingId,
  asPage = false,
  onConfirm,
  onDecline,
  onClose,
}: {
  competitionId: string;
  accessToken: string;
  confirmingId: string | null;
  asPage?: boolean;
  onConfirm: (competitionId: string) => Promise<void>;
  onDecline: (competitionId: string) => Promise<void>;
  onClose: () => void;
}) {
  const [comp, setComp] = useState<CompetitionDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiRequest<{ competition: CompetitionDetails }>(
        `/school-admin/competitions/${competitionId}`,
        accessToken,
      );
      setComp(res.competition);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load competition details');
    } finally {
      setLoading(false);
    }
  }, [competitionId, accessToken]);

  useEffect(() => {
    void loadDetails();
  }, [loadDetails]);

  const meta = (comp?.metadata ?? {}) as Record<string, unknown>;
  const bannerUrl = typeof meta.bannerUrl === 'string' ? meta.bannerUrl.trim() : '';
  const partStatus = comp?.participations?.[0]?.status;
  const isConfirmed = partStatus === 'CONFIRMED' || partStatus === 'APPROVED' || partStatus === 'SUBMITTED';
  const isDeclined = partStatus === 'WITHDRAWN' || partStatus === 'REJECTED';
  const isPending = partStatus === 'INTERESTED';
  const rounds = Array.isArray(meta.rounds) ? (meta.rounds as Array<Record<string, string>>) : [];
  const criteria = Array.isArray(meta.criteria) ? (meta.criteria as Array<Record<string, string>>) : [];
  const boards = Array.isArray(meta.eligibleBoards) ? (meta.eligibleBoards as string[]) : [];
  const specialAwards = Array.isArray(meta.specialAwards) ? (meta.specialAwards as string[]).filter(Boolean) : [];

  const body = loading ? (
        <div style={{ padding: 28, textAlign: 'center', color: 'var(--muted)' }}>Loading competition details...</div>
      ) : error || !comp ? (
        <div style={{ padding: 20, textAlign: 'center' }}>
          <div style={{ color: '#f87171', marginBottom: 12 }}>{error ?? 'Competition not found'}</div>
          <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void loadDetails()}>
            Retry
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, ...(asPage ? {} : { maxHeight: '72vh', overflowY: 'auto', paddingRight: 4 }) }}>
          {bannerUrl && (
            <div style={{ width: '100%', aspectRatio: '16 / 9', borderRadius: 10, background: `url(${bannerUrl}) center/cover no-repeat` }} />
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <StatusBadge status={comp.status} />
            <span className="sa-badge">{comp.category}</span>
            <span className="sa-badge">{comp.participationType}</span>
            <StatusBadge status={partStatus ?? 'NOT_RESPONDED'} />
          </div>

          {comp.description && <p style={{ margin: 0, fontSize: '0.86rem', lineHeight: 1.5 }}>{comp.description}</p>}

          <SectionCard title="1. Basic Competition Information">
            <Field label="Competition Name" value={comp.name} />
            <Field label="Category" value={comp.category} />
            <Field label="Competition Type" value={comp.participationType} />
            <Field label="Status" value={comp.status} />
            <Field label="Rules" value={comp.rules} />
          </SectionCard>

          <SectionCard title="2. Organiser Information">
            <Field label="Organiser / Organisation" value={comp.organiserName} />
            <Field label="Contact Person" value={meta.contactPerson} />
            <Field label="Mobile Number" value={meta.mobileNumber} />
            <Field label="Email Address" value={meta.emailAddress} />
            <Field label="Website" value={meta.organiserWebsite} />
            <Field label="Verification Status" value={meta.verificationStatus} />
            <Field label="Address" value={meta.organisationAddress} />
          </SectionCard>

          <SectionCard title="3. Eligibility Criteria">
            <Field label="Eligible Participants" value={meta.eligibleParticipants} />
            <Field label="Eligible Gender" value={meta.eligibleGender} />
            <Field label="Minimum Class" value={meta.minClass} />
            <Field label="Maximum Class" value={meta.maxClass} />
            <Field label="Minimum Age" value={meta.minAge} />
            <Field label="Maximum Age" value={meta.maxAge} />
            <Field label="Eligible Boards" value={boards.length ? boards.join(', ') : undefined} />
            <Field label="Eligible Schools" value={meta.eligibleSchools} />
            <Field label="Eligibility Instructions" value={meta.eligibilityInstructions ?? comp.eligibility} />
          </SectionCard>

          <SectionCard title="4. Competition Date & Time">
            <Field label="Registration Start Date" value={meta.registrationStartDate ? formatDate(String(meta.registrationStartDate)) : undefined} />
            <Field label="Registration Deadline" value={formatDate(comp.registrationDeadline)} />
            <Field label="Competition Start Date" value={formatDate(comp.competitionDate)} />
            <Field label="Competition End Date" value={meta.competitionEndDate ? formatDate(String(meta.competitionEndDate)) : undefined} />
            <Field label="Reporting Time" value={meta.reportingTime} />
            <Field label="Start Time" value={meta.startTime} />
            <Field label="End Time" value={meta.endTime} />
          </SectionCard>

          <SectionCard title="5. Venue & Event Details">
            <Field label="Venue Name" value={meta.venueName ?? comp.venueOrLink} />
            <Field label="Venue Address" value={meta.venueAddress} />
            <Field label="City" value={meta.city} />
            <Field label="State" value={meta.stateName} />
            <Field label="PIN Code" value={meta.pinCode} />
            <Field label="Google Maps Link" value={meta.mapsLink} />
            <Field label="Venue Instructions" value={meta.venueInstructions} />
          </SectionCard>

          <SectionCard title="6. Registration & Participation">
            <Field label="Participation Type" value={comp.participationType} />
            <Field label="Max Individual Participants" value={meta.maxIndividual} />
            <Field label="Minimum Team Size" value={meta.minTeamSize} />
            <Field label="Maximum Team Size" value={comp.maxTeamSize} />
            <Field label="Max Teams Per School" value={meta.maxTeamsPerSchool} />
            <Field label="Max Participants Per School" value={meta.maxParticipantsPerSchool} />
            <Field label="School Confirmation Required" value={meta.schoolConfirmationRequired} />
            <Field label="Student Approval Required" value={meta.studentApprovalRequired} />
            <Field label="Registration Approval" value={meta.registrationApproval} />
          </SectionCard>

          <SectionCard title="7. Entry Fee & Payment">
            <Field label="Participation Fee" value={meta.feeMode} />
            <Field label="Fee Amount (INR)" value={meta.feeMode === 'Paid' ? meta.feeAmount : undefined} />
            <Field label="Fee Type" value={meta.feeMode === 'Paid' ? meta.feeType : undefined} />
            <Field label="Payment Method" value={meta.feeMode === 'Paid' ? meta.paymentMethod : undefined} />
            <Field label="Payment Instructions" value={meta.paymentInstructions} />
            <Field label="Refund Policy" value={meta.refundPolicy} />
          </SectionCard>

          <SectionCard title="8. Competition Schedule & Rounds">
            {rounds.length > 0 ? (
              <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {rounds.map((r, i) => (
                  <div key={i} style={{ fontSize: '0.82rem', padding: 8, borderRadius: 6, background: 'rgba(255,255,255,0.03)' }}>
                    <strong>{r.name}</strong> {r.date ? `· ${r.date}` : ''} {r.startTime ? `(${r.startTime}${r.endTime ? ` - ${r.endTime}` : ''})` : ''}
                    {r.description ? <div style={{ color: 'var(--muted)' }}>{r.description}</div> : null}
                  </div>
                ))}
              </div>
            ) : null}
            <Field label="Reporting Instructions" value={meta.reportingInstructions} />
          </SectionCard>

          <SectionCard title="9. Judging & Evaluation">
            <Field label="Judge Assignment" value={meta.judgeAssignment} />
            <Field label="Maximum Marks" value={meta.maxMarks} />
            <Field label="Tie-Breaking Rules" value={meta.tieBreakingRules} />
            <Field label="Evaluation Instructions" value={meta.evaluationInstructions} />
            {criteria.length > 0 && (
              <div style={{ gridColumn: '1 / -1' }}>
                <table className="sa-table" style={{ fontSize: '0.8rem' }}>
                  <thead><tr><th>Criteria</th><th>Weightage</th></tr></thead>
                  <tbody>
                    {criteria.map((cr, i) => (
                      <tr key={i}><td>{cr.name}</td><td>{cr.weightage}%</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard title="10. Prizes, Certificates & Publication">
            <Field label="First Prize" value={meta.firstPrize ?? comp.prizes} />
            <Field label="Second Prize" value={meta.secondPrize} />
            <Field label="Third Prize" value={meta.thirdPrize} />
            <Field label="Participation Certificate" value={meta.participationCert} />
            <Field label="Winner Certificate" value={meta.winnerCert} />
            <Field label="Certificate Template" value={meta.certTemplate} />
            <Field label="Special Awards" value={specialAwards.length ? specialAwards.join(', ') : undefined} />
            <Field label="Contact Information" value={meta.contactInfo} />
            <Field label="Terms & Conditions" value={meta.terms} />
          </SectionCard>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            {!isConfirmed && !isPending && (
              <>
                <button
                  type="button"
                  className="btn btn-primary sa-btn-sm"
                  disabled={confirmingId === comp.id}
                  onClick={() => void onConfirm(comp.id).then(onClose)}
                >
                  {confirmingId === comp.id ? 'Confirming...' : 'Confirm Participation'}
                </button>
                {!isDeclined && (
                  <button
                    type="button"
                    className="btn btn-secondary sa-btn-sm"
                    disabled={confirmingId === comp.id}
                    onClick={() => void onDecline(comp.id).then(onClose)}
                  >
                    Decline
                  </button>
                )}
              </>
            )}
            <button type="button" className="btn btn-secondary sa-btn-sm" onClick={onClose}>
              {asPage ? '← Back to Discover' : 'Close'}
            </button>
          </div>
        </div>
      );

  if (asPage) {
    return (
      <div className="sa-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 className="sa-panel-title" style={{ margin: 0 }}>{comp?.name ?? 'Competition Details'}</h2>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={onClose}>
            ← Back to Discover
          </button>
        </div>
        {body}
      </div>
    );
  }

  return <Modal title={comp?.name ?? 'Competition Details'} onClose={onClose}>{body}</Modal>;
}
