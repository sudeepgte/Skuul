import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, formatDate } from '../../school-admin/components/ui';

type AssignmentStatus = 'Assigned' | 'In Progress' | 'Completed' | 'Pending Approval';

interface CompItem {
  id: string;
  name: string;
  organiserName: string;
  category: string;
  description?: string | null;
  rules?: string | null;
  eligibility: string | null;
  participationType?: string;
  registrationDeadline: string;
  competitionDate: string;
  venueOrLink?: string | null;
  maxTeamSize?: number | null;
  prizes?: string | null;
  metadata?: Record<string, unknown> | null;
  status: string;
  isAssignedToMe?: boolean;
  schoolParticipation?: {
    id: string;
    coordinatorTeacherId?: string | null;
    status: string;
    notes?: string | null;
    createdAt?: string;
    updatedAt?: string;
  } | null;
}

interface RecItem {
  id: string;
  reason: string;
  status: string;
  createdAt: string;
  competition: { name: string; category: string };
  student: { studentClass: string | null; section: string | null; user: { fullName: string | null } };
}

interface StudentOption {
  id: string;
  fullName: string;
  studentClass: string | null;
  section: string | null;
}

function parseAssignmentInfo(comp: CompItem) {
  const rawNotes = comp.schoolParticipation?.notes ?? '';
  const statusMatch = rawNotes.match(/\[AssignmentStatus:([^\]]+)\]/);
  const assignmentStatus = (statusMatch?.[1] as AssignmentStatus | undefined) ?? 'Assigned';
  const cleaned = rawNotes.replace(/\[AssignmentStatus:[^\]]+\]\s*/g, '').trim();

  const assignedDateMatch = cleaned.match(/Assigned Date:\s*([^|]+)/i);
  const dueDateMatch = cleaned.match(/Due Date:\s*([^|]+)/i);
  const instructionsMatch = cleaned.match(/Instructions:\s*(.+)$/i);

  const assignedDate =
    assignedDateMatch?.[1]?.trim() ||
    (comp.schoolParticipation?.updatedAt ? formatDate(comp.schoolParticipation.updatedAt) : undefined) ||
    (comp.schoolParticipation?.createdAt ? formatDate(comp.schoolParticipation.createdAt) : undefined);

  return {
    assignmentStatus,
    assignedDate,
    dueDate: dueDateMatch?.[1]?.trim() || undefined,
    instructions: instructionsMatch?.[1]?.trim() || (!assignedDateMatch && !dueDateMatch && cleaned ? cleaned : undefined),
  };
}

function statusBadgeStyle(status: AssignmentStatus) {
  switch (status) {
    case 'Completed':
      return { background: '#dcfce7', color: '#166534' };
    case 'In Progress':
      return { background: '#dbeafe', color: '#1d4ed8' };
    case 'Pending Approval':
      return { background: '#fef3c7', color: '#92400e' };
    default:
      return { background: '#ede9fe', color: '#5b21b6' };
  }
}

function DetailField({ label, value, fullWidth }: { label: string; value?: unknown; fullWidth?: boolean }) {
  if (value === undefined || value === null || value === '') return null;
  const raw = String(value);
  const spanFull = fullWidth || raw.length > 100;
  const text = spanFull ? raw.replace(/\s+(?=\d+\.\s)/g, '\n') : raw;
  return (
    <div style={{ minWidth: 0, gridColumn: spanFull ? '1 / -1' : undefined }}>
      <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>{label}</div>
      <div style={{ fontSize: '0.84rem', fontWeight: 600, overflowWrap: 'anywhere', wordBreak: 'break-word', lineHeight: 1.45, whiteSpace: 'pre-line' }}>
        {text}
      </div>
    </div>
  );
}

function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ padding: 14, borderRadius: 10, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.02)', minWidth: 0, overflow: 'hidden' }}>
      <h4 style={{ margin: '0 0 10px', fontSize: '0.9rem', fontWeight: 700 }}>{title}</h4>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, minWidth: 0 }}>
        {children}
      </div>
    </div>
  );
}

export function CompetitionSupportView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [competitions, setCompetitions] = useState<CompItem[]>([]);
  const [recommendations, setRecommendations] = useState<RecItem[]>([]);
  const [results, setResults] = useState<{ id: string; rankOrAward: string; score: number | null; competition: { name: string }; student: { user: { fullName: string | null } } | null; team: { name: string } | null }[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('ASC');

  const [detailsTarget, setDetailsTarget] = useState<CompItem | null>(null);
  const [assignmentTarget, setAssignmentTarget] = useState<CompItem | null>(null);
  const [statusTarget, setStatusTarget] = useState<CompItem | null>(null);
  const [nextStatus, setNextStatus] = useState<AssignmentStatus>('Assigned');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [recTarget, setRecTarget] = useState<CompItem | null>(null);
  const [studentId, setStudentId] = useState('');
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [compRes, stuRes] = await Promise.all([
        apiRequest<{ competitions: CompItem[]; recommendations: RecItem[]; officialResults: typeof results }>('/teacher-portal/competitions', accessToken),
        apiRequest<{ students: StudentOption[] }>('/teacher-portal/students', accessToken),
      ]);
      setCompetitions(compRes.competitions);
      setRecommendations(compRes.recommendations);
      setResults(compRes.officialResults);
      setStudents(stuRes.students);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load competitions';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const assignedCompetitions = useMemo(
    () => competitions.filter((c) => c.isAssignedToMe),
    [competitions],
  );

  const categories = useMemo(
    () => Array.from(new Set(assignedCompetitions.map((c) => c.category).filter(Boolean))),
    [assignedCompetitions],
  );

  const filteredAssigned = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignedCompetitions
      .filter((c) => {
        if (q && !c.name.toLowerCase().includes(q)) return false;
        if (categoryFilter !== 'ALL' && c.category !== categoryFilter) return false;
        if (statusFilter !== 'ALL' && parseAssignmentInfo(c).assignmentStatus !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const diff = new Date(a.competitionDate).getTime() - new Date(b.competitionDate).getTime();
        return sortOrder === 'ASC' ? diff : -diff;
      });
  }, [assignedCompetitions, search, categoryFilter, statusFilter, sortOrder]);

  async function submitRec(e: FormEvent) {
    e.preventDefault();
    if (!recTarget) return;
    try {
      await apiRequest(`/teacher-portal/competitions/${recTarget.id}/recommend`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ studentId, reason }),
      });
      setRecTarget(null);
      setStudentId('');
      setReason('');
      onNotify('Student recommendation submitted', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to recommend student', 'error');
    }
  }

  async function handleStatusUpdate(e: FormEvent) {
    e.preventDefault();
    if (!statusTarget) return;
    setUpdatingStatus(true);
    try {
      await apiRequest(`/teacher-portal/competitions/${statusTarget.id}/assignment-status`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ assignmentStatus: nextStatus }),
      });
      onNotify(`Assignment status updated to ${nextStatus}`, 'success');
      setStatusTarget(null);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update assignment status', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  }

  return (
    <>
      <div className="sa-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
          <div>
            <h3 className="sa-panel-title" style={{ margin: 0 }}>Assigned Competitions ({filteredAssigned.length})</h3>
            <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 2 }}>
              Competitions assigned to you by your School Admin
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginBottom: 16 }}>
          <input
            className="sa-input"
            placeholder="Search by competition name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select className="sa-input" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="ALL">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
          <select className="sa-input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All Assignment Statuses</option>
            <option value="Assigned">Assigned</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Pending Approval">Pending Approval</option>
          </select>
          <select className="sa-input" value={sortOrder} onChange={(e) => setSortOrder(e.target.value as 'ASC' | 'DESC')}>
            <option value="ASC">Sort: Upcoming Date First</option>
            <option value="DESC">Sort: Latest Date First</option>
          </select>
        </div>

        {loading ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)' }}>Loading assigned competitions...</div>
        ) : error ? (
          <EmptyState title="Unable to load competitions" description={error} />
        ) : filteredAssigned.length === 0 ? (
          <EmptyState
            title="No assigned competitions"
            description="Competitions assigned to you by your School Admin will appear here."
          />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
            {filteredAssigned.map((c) => {
              const meta = c.metadata ?? {};
              const bannerUrl = typeof meta.bannerUrl === 'string' ? meta.bannerUrl.trim() : '';
              const assignInfo = parseAssignmentInfo(c);
              const badgeStyle = statusBadgeStyle(assignInfo.assignmentStatus);
              const eligibilityVal =
                meta.minClass || meta.maxClass
                  ? `${String(meta.minClass ?? 'Any')} – ${String(meta.maxClass ?? 'Any')}`
                  : c.eligibility || 'All';
              const entryFeeVal =
                meta.feeMode === 'Paid' && meta.feeAmount
                  ? `₹${String(meta.feeAmount)} / ${String(meta.feeType ?? 'Student')}`
                  : meta.feeMode === 'Free'
                    ? 'Free'
                    : '-';

              return (
                <div
                  key={c.id}
                  style={{
                    borderRadius: 14,
                    overflow: 'hidden',
                    border: '1px solid #e5e7eb',
                    background: '#ffffff',
                    color: '#111827',
                    boxShadow: '0 4px 16px rgba(0,0,0,0.06)',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      aspectRatio: '16 / 9',
                      background: bannerUrl
                        ? `url(${bannerUrl}) center/cover no-repeat`
                        : 'linear-gradient(135deg, #1e293b, #334155)',
                      position: 'relative',
                    }}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        top: 10,
                        right: 10,
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        padding: '3px 10px',
                        borderRadius: 999,
                        ...badgeStyle,
                      }}
                    >
                      {assignInfo.assignmentStatus}
                    </span>
                  </div>

                  <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
                    <h4 style={{ margin: 0, fontSize: '1.04rem', fontWeight: 700, lineHeight: 1.3 }}>{c.name}</h4>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: '#dbeafe', color: '#1d4ed8' }}>
                        {c.category}
                      </span>
                      {c.participationType && (
                        <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: '#f3f4f6', color: '#374151' }}>
                          {c.participationType}
                        </span>
                      )}
                      {typeof meta.mode === 'string' && meta.mode && (
                        <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: '#f3f4f6', color: '#374151' }}>
                          {meta.mode}
                        </span>
                      )}
                    </div>

                    {c.description && (
                      <p style={{ margin: 0, fontSize: '0.82rem', color: '#4b5563', lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {c.description}
                      </p>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 12px', paddingTop: 8, borderTop: '1px solid #f3f4f6', fontSize: '0.8rem' }}>
                      <div><span style={{ color: '#6b7280', fontSize: '0.7rem', display: 'block' }}>Organizer</span><strong>{c.organiserName}</strong></div>
                      <div><span style={{ color: '#6b7280', fontSize: '0.7rem', display: 'block' }}>Competition Start</span><strong>{formatDate(c.competitionDate)}</strong></div>
                      {typeof meta.competitionEndDate === 'string' && meta.competitionEndDate && (
                        <div><span style={{ color: '#6b7280', fontSize: '0.7rem', display: 'block' }}>Competition End</span><strong>{formatDate(meta.competitionEndDate)}</strong></div>
                      )}
                      {typeof meta.registrationStartDate === 'string' && meta.registrationStartDate && (
                        <div><span style={{ color: '#6b7280', fontSize: '0.7rem', display: 'block' }}>Reg. Start</span><strong>{formatDate(meta.registrationStartDate)}</strong></div>
                      )}
                      <div><span style={{ color: '#6b7280', fontSize: '0.7rem', display: 'block' }}>Reg. Deadline</span><strong>{formatDate(c.registrationDeadline)}</strong></div>
                      <div><span style={{ color: '#6b7280', fontSize: '0.7rem', display: 'block' }}>Venue / Link</span><strong style={{ overflowWrap: 'anywhere' }}>{(typeof meta.city === 'string' && meta.city) || c.venueOrLink || '-'}</strong></div>
                      <div><span style={{ color: '#6b7280', fontSize: '0.7rem', display: 'block' }}>Eligible Classes</span><strong>{eligibilityVal}</strong></div>
                      <div><span style={{ color: '#6b7280', fontSize: '0.7rem', display: 'block' }}>Max Team Size</span><strong>{c.maxTeamSize ?? '-'}</strong></div>
                      <div><span style={{ color: '#6b7280', fontSize: '0.7rem', display: 'block' }}>Entry Fee</span><strong>{entryFeeVal}</strong></div>
                      <div><span style={{ color: '#6b7280', fontSize: '0.7rem', display: 'block' }}>Max Marks / Rounds</span><strong>{String(meta.maxMarks ?? '-')} / {String(meta.totalRounds ?? '-')}</strong></div>
                      {assignInfo.assignedDate && (
                        <div><span style={{ color: '#6b7280', fontSize: '0.7rem', display: 'block' }}>Assigned Date</span><strong>{assignInfo.assignedDate}</strong></div>
                      )}
                      {assignInfo.dueDate && (
                        <div><span style={{ color: '#6b7280', fontSize: '0.7rem', display: 'block' }}>Due Date</span><strong>{assignInfo.dueDate}</strong></div>
                      )}
                    </div>

                    {assignInfo.instructions && (
                      <div style={{ fontSize: '0.78rem', background: '#f9fafb', padding: 8, borderRadius: 8, color: '#374151' }}>
                        <strong>Instructions:</strong> {assignInfo.instructions}
                      </div>
                    )}

                    <div style={{ marginTop: 'auto', paddingTop: 10, borderTop: '1px solid #f3f4f6', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setDetailsTarget(c)}>
                        View Details
                      </button>
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setAssignmentTarget(c)}>
                        View Assignment
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary sa-btn-sm"
                        onClick={() => {
                          setStatusTarget(c);
                          setNextStatus(assignInfo.assignmentStatus);
                        }}
                      >
                        Update Status
                      </button>
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setRecTarget(c)}>
                        Recommend Student
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="sa-panel">
        <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>My Student Recommendations ({recommendations.length})</h3>
        {recommendations.length === 0 ? (
          <EmptyState title="No recommendations yet" description="Recommend assigned students for suitable competitions above." />
        ) : (
          <table className="sa-table">
            <thead><tr><th>Student</th><th>Competition</th><th>Reason</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              {recommendations.map((r) => (
                <tr key={r.id}>
                  <td>{r.student.user.fullName ?? 'Student'} ({r.student.studentClass ?? '-'}-{r.student.section ?? '-'})</td>
                  <td>{r.competition.name}</td>
                  <td>{r.reason}</td>
                  <td>{r.status}</td>
                  <td>{formatDate(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="sa-panel">
        <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Official Competition Results ({results.length})</h3>
        {results.length === 0 ? (
          <EmptyState title="No published results" description="Results appear only after organiser publication." />
        ) : (
          <table className="sa-table">
            <thead><tr><th>Competition</th><th>Participant</th><th>Award / Rank</th><th>Score</th></tr></thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.id}>
                  <td>{r.competition.name}</td>
                  <td>{r.team?.name ?? r.student?.user.fullName ?? '-'}</td>
                  <td>{r.rankOrAward}</td>
                  <td>{r.score ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {detailsTarget && (() => {
        const meta = detailsTarget.metadata ?? {};
        const boards = Array.isArray(meta.eligibleBoards) ? meta.eligibleBoards.map(String) : [];
        const docList = Array.isArray(meta.requiredDocuments) ? meta.requiredDocuments.map(String) : [];
        const specialAwards = Array.isArray(meta.specialAwards) ? meta.specialAwards.map(String) : [];
        return (
          <Modal title={detailsTarget.name} onClose={() => setDetailsTarget(null)}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '72vh', overflowY: 'auto', paddingRight: 4 }}>
              <DetailSection title="1. Basic Competition Information">
                <DetailField label="Competition Name" value={detailsTarget.name} />
                <DetailField label="Category" value={detailsTarget.category} />
                <DetailField label="Competition Type" value={detailsTarget.participationType} />
                <DetailField label="Status" value={detailsTarget.status} />
                <DetailField label="Description" value={detailsTarget.description} />
                <DetailField label="Rules" value={detailsTarget.rules} />
              </DetailSection>
              <DetailSection title="2. Organiser Information">
                <DetailField label="Organiser" value={detailsTarget.organiserName} />
                <DetailField label="Contact Person" value={meta.contactPerson} />
                <DetailField label="Mobile Number" value={meta.mobileNumber} />
                <DetailField label="Email Address" value={meta.emailAddress} />
                <DetailField label="Website" value={meta.organiserWebsite} />
                <DetailField label="Address" value={meta.organisationAddress} />
              </DetailSection>
              <DetailSection title="3. Eligibility Criteria">
                <DetailField label="Eligible Participants" value={meta.eligibleParticipants} />
                <DetailField label="Eligible Gender" value={meta.eligibleGender} />
                <DetailField label="Minimum Class" value={meta.minClass} />
                <DetailField label="Maximum Class" value={meta.maxClass} />
                <DetailField label="Eligible Boards" value={boards.length ? boards.join(', ') : undefined} />
                <DetailField label="Eligibility Instructions" value={meta.eligibilityInstructions ?? detailsTarget.eligibility} />
              </DetailSection>
              <DetailSection title="4. Competition Date & Time">
                <DetailField label="Registration Start" value={meta.registrationStartDate ? formatDate(String(meta.registrationStartDate)) : undefined} />
                <DetailField label="Registration Deadline" value={formatDate(detailsTarget.registrationDeadline)} />
                <DetailField label="Competition Start" value={formatDate(detailsTarget.competitionDate)} />
                <DetailField label="Competition End" value={meta.competitionEndDate ? formatDate(String(meta.competitionEndDate)) : undefined} />
                <DetailField label="Reporting Time" value={meta.reportingTime} />
              </DetailSection>
              <DetailSection title="5. Venue & Event Details">
                <DetailField label="Mode" value={meta.mode} />
                <DetailField label="Venue / Link" value={meta.venueName ?? detailsTarget.venueOrLink} />
                <DetailField label="City" value={meta.city} />
                <DetailField label="State" value={meta.stateName} />
                <DetailField label="Venue Instructions" value={meta.venueInstructions} />
              </DetailSection>
              <DetailSection title="6. Participation & Team Rules">
                <DetailField label="Participation Type" value={detailsTarget.participationType} />
                <DetailField label="Min Team Size" value={meta.minTeamSize} />
                <DetailField label="Max Team Size" value={detailsTarget.maxTeamSize} />
              </DetailSection>
              <DetailSection title="7. Registration & Entry Fee">
                <DetailField label="Fee Mode" value={meta.feeMode} />
                <DetailField label="Entry Fee" value={meta.feeAmount ? `₹${String(meta.feeAmount)}` : undefined} />
                <DetailField label="Fee Type" value={meta.feeType} />
              </DetailSection>
              <DetailSection title="8. Required Documents">
                <DetailField label="Documents" value={docList.length ? docList.join(', ') : undefined} />
              </DetailSection>
              <DetailSection title="9. Competition Format & Judging">
                <DetailField label="Total Rounds" value={meta.totalRounds} />
                <DetailField label="Maximum Marks" value={meta.maxMarks} />
                <DetailField label="Judging Criteria" value={meta.judgingCriteria} />
              </DetailSection>
              <DetailSection title="10. Prizes & Recognition">
                <DetailField label="Prizes" value={detailsTarget.prizes} />
                <DetailField label="Special Awards" value={specialAwards.length ? specialAwards.join(', ') : undefined} />
              </DetailSection>
            </div>
          </Modal>
        );
      })()}

      {assignmentTarget && (() => {
        const info = parseAssignmentInfo(assignmentTarget);
        return (
          <Modal title={`Assignment Details: ${assignmentTarget.name}`} onClose={() => setAssignmentTarget(null)}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <DetailField label="Assignment Status" value={info.assignmentStatus} />
              <DetailField label="Assigned Date" value={info.assignedDate ?? '-'} />
              <DetailField label="Assignment Due Date" value={info.dueDate ?? '-'} />
              <DetailField label="School Admin Instructions" value={info.instructions ?? 'No additional instructions provided.'} fullWidth />
            </div>
          </Modal>
        );
      })()}

      {statusTarget && (
        <Modal title={`Update Status: ${statusTarget.name}`} onClose={() => setStatusTarget(null)}>
          <form onSubmit={(e) => void handleStatusUpdate(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="sa-field">
              <label>Assignment Status</label>
              <select className="sa-input" value={nextStatus} onChange={(e) => setNextStatus(e.target.value as AssignmentStatus)}>
                <option value="Assigned">Assigned</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Pending Approval">Pending Approval</option>
              </select>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setStatusTarget(null)} disabled={updatingStatus}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary sa-btn-sm" disabled={updatingStatus}>
                {updatingStatus ? 'Saving...' : 'Save Status'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {recTarget && (
        <Modal title={`Recommend Student: ${recTarget.name}`} onClose={() => setRecTarget(null)}>
          <form onSubmit={(e) => void submitRec(e)}>
            <div className="sa-field">
              <label>Student</label>
              <select className="sa-input" required value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                <option value="">Select assigned student</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.studentClass ?? '-'}-{s.section ?? '-'})
                  </option>
                ))}
              </select>
            </div>
            <div className="sa-field" style={{ marginTop: 10 }}>
              <label>Recommendation Reason</label>
              <textarea className="sa-input" rows={3} required value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 12 }}>Submit Recommendation</button>
          </form>
        </Modal>
      )}
    </>
  );
}
