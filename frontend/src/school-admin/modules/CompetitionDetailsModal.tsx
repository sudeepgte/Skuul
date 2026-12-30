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

interface TeacherOption {
  id: string;
  user: {
    id: string;
    fullName: string | null;
    email: string;
  };
}

function Field({ label, value, fullWidth }: { label: string; value?: unknown; fullWidth?: boolean }) {
  if (value === undefined || value === null || value === '') return null;
  const raw = String(value);
  const spanFull = fullWidth || raw.length > 100;
  const text = spanFull ? raw.replace(/\s+(?=\d+\.\s)/g, '\n') : raw;
  return (
    <div style={{ minWidth: 0, gridColumn: spanFull ? '1 / -1' : undefined }}>
      <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>{label}</div>
      <div style={{ fontSize: '0.84rem', fontWeight: 600, overflowWrap: 'anywhere', wordBreak: 'break-word', lineHeight: 1.5, whiteSpace: 'pre-line' }}>{text}</div>
    </div>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ padding: 14, borderRadius: 10, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.02)', minWidth: 0, overflow: 'hidden' }}>
      <h4 style={{ margin: '0 0 10px', fontSize: '0.9rem', fontWeight: 700, overflowWrap: 'anywhere' }}>{title}</h4>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, minWidth: 0 }}>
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
  onNotify,
  onClose,
}: {
  competitionId: string;
  accessToken: string;
  confirmingId: string | null;
  asPage?: boolean;
  onConfirm: (competitionId: string) => Promise<void>;
  onDecline: (competitionId: string) => Promise<void>;
  onNotify?: (msg: string, tone: 'success' | 'error') => void;
  onClose: () => void;
}) {
  const [comp, setComp] = useState<CompetitionDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [teachersLoading, setTeachersLoading] = useState(false);
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [allowReassign, setAllowReassign] = useState(false);
  const [assigning, setAssigning] = useState(false);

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

  const openAssignModal = async () => {
    setAssignOpen(true);
    setAllowReassign(false);
    setSelectedTeacherId(comp?.participations[0]?.coordinatorTeacherId ?? '');
    if (teachers.length === 0) {
      setTeachersLoading(true);
      try {
        const res = await apiRequest<{ teachers: TeacherOption[] }>('/teachers?status=APPROVED&limit=100', accessToken);
        setTeachers(res.teachers);
      } catch (err) {
        onNotify?.(err instanceof Error ? err.message : 'Failed to load teachers', 'error');
      } finally {
        setTeachersLoading(false);
      }
    }
  };

  const selectedTeacher = teachers.find((t) => t.id === selectedTeacherId) ?? null;
  const currentCoordinatorId = comp?.participations[0]?.coordinatorTeacherId ?? null;
  const isDuplicateTeacher = Boolean(selectedTeacherId && currentCoordinatorId && selectedTeacherId === currentCoordinatorId);

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comp || !selectedTeacherId) return;
    if (isDuplicateTeacher && !allowReassign) {
      onNotify?.('This teacher is already assigned. Check reassign to update.', 'error');
      return;
    }
    setAssigning(true);
    try {
      await apiRequest(`/school-admin/competitions/${comp.id}/participate`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          coordinatorTeacherId: selectedTeacherId,
          status: comp.participations[0]?.status ?? 'CONFIRMED',
        }),
      });
      onNotify?.('Competition assigned to teacher', 'success');
      setAssignOpen(false);
      await loadDetails();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to assign teacher', 'error');
    } finally {
      setAssigning(false);
    }
  };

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

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap', paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <button
              type="button"
              className="btn btn-secondary sa-btn-sm"
              onClick={() => void openAssignModal()}
            >
              Assign to Teacher
            </button>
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
            {!asPage && (
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={onClose}>
                Close
              </button>
            )}
          </div>
        </div>
      );

  const assignModal = assignOpen && comp && (
    <Modal title="Assign Competition to Teacher" onClose={() => setAssignOpen(false)}>
      <form onSubmit={(e) => void handleAssignSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="sa-field">
          <label>Competition Name</label>
          <input className="sa-input" readOnly value={comp.name} />
        </div>
        <div className="sa-field">
          <label>Teacher Selection</label>
          <select
            className="sa-input"
            required
            disabled={teachersLoading}
            value={selectedTeacherId}
            onChange={(e) => {
              setSelectedTeacherId(e.target.value);
              setAllowReassign(false);
            }}
          >
            <option value="">{teachersLoading ? 'Loading teachers...' : 'Select a teacher'}</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.user.fullName || t.user.email}
              </option>
            ))}
          </select>
        </div>
        <div className="sa-field">
          <label>Teacher Email</label>
          <input className="sa-input" readOnly value={selectedTeacher?.user.email ?? ''} placeholder="Auto-populated after selecting teacher" />
        </div>
        {isDuplicateTeacher && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', color: '#f59e0b' }}>
            <input type="checkbox" checked={allowReassign} onChange={(e) => setAllowReassign(e.target.checked)} />
            This teacher is already assigned. Check to reassign / update details.
          </label>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setAssignOpen(false)} disabled={assigning}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary sa-btn-sm"
            disabled={assigning || !selectedTeacherId || (isDuplicateTeacher && !allowReassign)}
          >
            {assigning ? 'Assigning...' : 'Confirm Assignment'}
          </button>
        </div>
      </form>
    </Modal>
  );

  if (asPage) {
    return (
      <>
        <div className="sa-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 className="sa-panel-title" style={{ margin: 0 }}>{comp?.name ?? 'Competition Details'}</h2>
            <button type="button" className="btn btn-secondary sa-btn-sm" onClick={onClose}>
              ← Back to Discover
            </button>
          </div>
          {body}
        </div>
        {assignModal}
      </>
    );
  }

  return (
    <>
      <Modal title={comp?.name ?? 'Competition Details'} onClose={onClose}>{body}</Modal>
      {assignModal}
    </>
  );
}
