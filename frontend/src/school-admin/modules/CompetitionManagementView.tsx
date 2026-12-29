import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { CompetitionDetailsModal } from './CompetitionDetailsModal';
import { EmptyState, Modal, StatusBadge, formatDate } from '../components/ui';
import type { StudentRecord, TeacherRecord } from '../types';

interface CompetitionItem {
  id: string;
  organiserName: string;
  name: string;
  category: string;
  description?: string | null;
  rules?: string | null;
  eligibility?: string | null;
  venueOrLink?: string | null;
  submissionRequirements?: string | null;
  judgingCriteria?: string | null;
  prizes?: string | null;
  certificatesInfo?: string | null;
  registrationDeadline: string;
  competitionDate: string;
  participationType: string;
  maxTeamSize: number | null;
  status: string;
  participations: { id: string; status: string }[];
}

interface ParticipationItem {
  id: string;
  status: string;
  competition: { name: string; category: string; competitionDate: string };
  coordinator: { user: { fullName: string | null; email: string } } | null;
  teams: {
    id: string;
    name: string;
    members: { student: { user: { fullName: string | null; email: string } } }[];
  }[];
}

interface ResultItem {
  id: string;
  rankOrAward: string;
  score: number | null;
  publishedAt: string;
  competition: { name: string; organiserName: string };
  student: { user: { fullName: string | null; email: string } } | null;
  team: { name: string } | null;
}

export type CompetitionTab = 'DISCOVER' | 'PARTICIPATIONS' | 'RESULTS';

export function CompetitionManagementView({
  accessToken,
  onNotify,
  activeTab,
  onTabChange,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  activeTab?: CompetitionTab;
  onTabChange?: (tab: CompetitionTab) => void;
}) {
  const navigate = useNavigate();
  const [internalTab, setInternalTab] = useState<CompetitionTab>(activeTab ?? 'DISCOVER');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const tab = activeTab ?? internalTab;
  const setTab = useCallback(
    (next: CompetitionTab) => {
      if (onTabChange) onTabChange(next);
      else setInternalTab(next);
    },
    [onTabChange],
  );
  const [competitions, setCompetitions] = useState<CompetitionItem[]>([]);
  const [viewingComp, setViewingComp] = useState<CompetitionItem | null>(null);
  const [participations, setParticipations] = useState<ParticipationItem[]>([]);
  const [results, setResults] = useState<ResultItem[]>([]);
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [teamModal, setTeamModal] = useState<ParticipationItem | null>(null);
  const [detailComp, setDetailComp] = useState<CompetitionItem | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [teamName, setTeamName] = useState('');
  const [teamStudents, setTeamStudents] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      const [cRes, pRes, rRes, tRes, sRes] = await Promise.all([
        apiRequest<{ competitions: CompetitionItem[] }>('/school-admin/competitions', accessToken),
        apiRequest<{ participations: ParticipationItem[] }>('/school-admin/competitions/participations/mine', accessToken),
        apiRequest<{ results: ResultItem[] }>('/school-admin/competitions/results/mine', accessToken),
        apiRequest<{ teachers: TeacherRecord[] }>('/teachers?status=APPROVED&limit=100', accessToken),
        apiRequest<{ students: StudentRecord[] }>('/students?status=APPROVED&limit=100', accessToken),
      ]);
      setCompetitions(cRes.competitions);
      setParticipations(pRes.participations);
      setResults(rRes.results);
      setTeachers(tRes.teachers);
      setStudents(sRes.students);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load competitions', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function confirmParticipation(competitionId: string) {
    if (confirmingId) return;
    setConfirmingId(competitionId);
    try {
      await apiRequest(`/school-admin/competitions/${competitionId}/participate`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          status: 'CONFIRMED',
          coordinatorTeacherId: teachers[0]?.id,
        }),
      });
      onNotify('School participation confirmed', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to confirm participation', 'error');
    } finally {
      setConfirmingId(null);
    }
  }

  async function createTeam(e: FormEvent) {
    e.preventDefault();
    if (!teamModal || teamStudents.length === 0) return;
    try {
      await apiRequest(
        `/school-admin/competitions/participations/${teamModal.id}/teams`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({ name: teamName, studentIds: teamStudents }),
        },
      );
      setTeamModal(null);
      setTeamName('');
      setTeamStudents([]);
      onNotify('Competition team created', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create team', 'error');
    }
  }

  return (
    <div className="sa-panel">
      <div className="sa-tabs">
        <button type="button" className={`sa-tab ${tab === 'DISCOVER' ? 'active' : ''}`} onClick={() => setTab('DISCOVER')}>
          Discover ({competitions.length})
        </button>
        <button type="button" className={`sa-tab ${tab === 'PARTICIPATIONS' ? 'active' : ''}`} onClick={() => setTab('PARTICIPATIONS')}>
          School Participation ({participations.length})
        </button>
        <button type="button" className={`sa-tab ${tab === 'RESULTS' ? 'active' : ''}`} onClick={() => setTab('RESULTS')}>
          Official Results ({results.length})
        </button>
      </div>

      {tab === 'DISCOVER' &&
        (competitions.length === 0 ? (
          <EmptyState
            title="No published competitions yet"
            description="When platform organisers publish competitions, they will appear here for school nomination. Official rules and results are organiser-controlled."
          />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 20 }}>
            {competitions.map((c) => {
              const meta = (c as { metadata?: Record<string, unknown> | null }).metadata;
              const bannerUrl = typeof meta?.bannerUrl === 'string' ? meta.bannerUrl.trim() : '';
              const partStatus = c.participations[0]?.status;
              const partLabel =
                partStatus === 'CONFIRMED' || partStatus === 'APPROVED' || partStatus === 'SUBMITTED'
                  ? 'Participation Confirmed'
                  : partStatus === 'WITHDRAWN' || partStatus === 'REJECTED'
                    ? 'Declined'
                    : partStatus === 'INTERESTED'
                      ? 'Pending Approval'
                      : 'Not Responded';
              const locationVal = (typeof meta?.city === 'string' && meta.city.trim()) || c.venueOrLink || '';
              const entryFeeVal =
                meta?.feeMode === 'Paid' && meta?.feeAmount
                  ? `₹${String(meta.feeAmount)} / ${String(meta.feeType ?? 'Student')}`
                  : meta?.feeMode === 'Free'
                    ? 'Free'
                    : '';
              const eligibilityVal =
                meta?.minClass || meta?.maxClass
                  ? `${String(meta.minClass ?? 'Any')} – ${String(meta.maxClass ?? 'Any')}`
                  : (typeof meta?.eligibilityInstructions === 'string' && meta.eligibilityInstructions.trim()) ||
                    c.eligibility ||
                    '';
              const isExpanded = Boolean(expandedIds[c.id]);
              const desc = c.description ?? '';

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
                    <div style={{ position: 'absolute', top: 10, right: 10 }}>
                      <StatusBadge status={c.status} />
                    </div>
                  </div>

                  <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, lineHeight: 1.3, color: '#111827' }}>
                        {c.name}
                      </h3>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: '#dbeafe', color: '#1d4ed8' }}>
                        {c.category}
                      </span>
                      <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: '#f3f4f6', color: '#374151' }}>
                        {c.participationType}
                      </span>
                    </div>

                    {desc && (
                      <div style={{ fontSize: '0.84rem', color: '#4b5563', lineHeight: 1.45 }}>
                        <div
                          style={
                            isExpanded
                              ? undefined
                              : {
                                  display: '-webkit-box',
                                  WebkitLineClamp: 3,
                                  WebkitBoxOrient: 'vertical',
                                  overflow: 'hidden',
                                }
                          }
                        >
                          {desc}
                        </div>
                        {desc.length > 130 && (
                          <button
                            type="button"
                            onClick={() => setExpandedIds((prev) => ({ ...prev, [c.id]: !isExpanded }))}
                            style={{ background: 'none', border: 'none', padding: 0, color: '#2563eb', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', marginTop: 2 }}
                          >
                            {isExpanded ? 'Show less' : 'Read more'}
                          </button>
                        )}
                      </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 14px', paddingTop: 6, borderTop: '1px solid #f3f4f6' }}>
                      <div>
                        <div style={{ fontSize: '0.7rem', color: '#6b7280' }}>Organiser</div>
                        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#111827' }}>{c.organiserName}</div>
                      </div>
                      {locationVal && (
                        <div>
                          <div style={{ fontSize: '0.7rem', color: '#6b7280' }}>Location</div>
                          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#111827' }}>{locationVal}</div>
                        </div>
                      )}
                      <div>
                        <div style={{ fontSize: '0.7rem', color: '#6b7280' }}>Competition Date</div>
                        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#111827' }}>{formatDate(c.competitionDate)}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.7rem', color: '#6b7280' }}>Registration Deadline</div>
                        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#111827' }}>{formatDate(c.registrationDeadline)}</div>
                      </div>
                      {eligibilityVal && (
                        <div>
                          <div style={{ fontSize: '0.7rem', color: '#6b7280' }}>Eligibility</div>
                          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#111827' }}>{eligibilityVal}</div>
                        </div>
                      )}
                      {entryFeeVal && (
                        <div>
                          <div style={{ fontSize: '0.7rem', color: '#6b7280' }}>Entry Fee</div>
                          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#111827' }}>{entryFeeVal}</div>
                        </div>
                      )}
                    </div>

                    <div style={{ marginTop: 'auto', paddingTop: 10, borderTop: '1px solid #f3f4f6', display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem' }}>
                        <span style={{ color: '#6b7280' }}>School participation</span>
                        <span
                          style={{
                            fontWeight: 600,
                            padding: '2px 8px',
                            borderRadius: 999,
                            background: partLabel === 'Participation Confirmed' ? '#dcfce7' : partLabel === 'Declined' ? '#fee2e2' : '#fef3c7',
                            color: partLabel === 'Participation Confirmed' ? '#166534' : partLabel === 'Declined' ? '#991b1b' : '#92400e',
                          }}
                        >
                          {partLabel}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate(`/school-admin/competitions/discover/view-details?id=${c.id}`)}
                        style={{
                          width: '100%',
                          padding: '10px 14px',
                          borderRadius: 8,
                          border: 'none',
                          background: '#111827',
                          color: '#ffffff',
                          fontWeight: 600,
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                        }}
                      >
                        View Competition Details →
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}

      {tab === 'PARTICIPATIONS' &&
        (participations.length === 0 ? (
          <EmptyState title="No school participations" description="Confirm participation from the Discover tab to nominate teams." />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
            {participations.map((p) => {
              const meta = (p.competition as { metadata?: Record<string, unknown> | null }).metadata;
              const bannerUrl = typeof meta?.bannerUrl === 'string' ? meta.bannerUrl.trim() : '';
              return (
                <div
                  key={p.id}
                  style={{
                    borderRadius: 12,
                    overflow: 'hidden',
                    border: '1px solid rgba(255,255,255,0.08)',
                    background: 'rgba(255,255,255,0.02)',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <div
                    style={{
                      height: 120,
                      background: bannerUrl
                        ? `linear-gradient(to top, rgba(12,18,22,0.75), rgba(12,18,22,0.2)), url(${bannerUrl}) center/cover no-repeat`
                        : 'linear-gradient(135deg, rgba(236,106,142,0.28), rgba(56,189,248,0.22))',
                      position: 'relative',
                      display: 'flex',
                      alignItems: 'flex-end',
                      padding: 12,
                    }}
                  >
                    <span className="sa-badge" style={{ fontSize: '0.7rem' }}>
                      Teams: {p.teams.length}
                    </span>
                    <div style={{ position: 'absolute', top: 10, right: 10 }}>
                      <StatusBadge status={p.status} />
                    </div>
                  </div>
                  <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>{p.competition.name}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                      Coordinator: {p.coordinator?.user.fullName || p.coordinator?.user.email || 'Unassigned'}
                    </div>
                    <div style={{ marginTop: 'auto', paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                      <button type="button" className="btn btn-secondary sa-btn-sm" style={{ width: '100%' }} onClick={() => setTeamModal(p)}>
                        + Create Team
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}

      {tab === 'RESULTS' &&
        (results.length === 0 ? (
          <EmptyState
            title="No official results published"
            description="Official competition results are strictly read-only for School Admin and published by organisers."
          />
        ) : (
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Competition</th>
                  <th>Participant / Team</th>
                  <th>Award / Rank</th>
                  <th>Score</th>
                  <th>Published</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.competition.name}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{r.competition.organiserName}</div>
                    </td>
                    <td>{r.team?.name || r.student?.user.fullName || '-'}</td>
                    <td>{r.rankOrAward}</td>
                    <td>{r.score ?? '-'}</td>
                    <td>{formatDate(r.publishedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {teamModal && (
        <Modal title={`Create Team for ${teamModal.competition.name}`} onClose={() => setTeamModal(null)}>
          <form onSubmit={(e) => void createTeam(e)}>
            <div className="sa-field">
              <label>Team Name</label>
              <input className="sa-input" required value={teamName} onChange={(e) => setTeamName(e.target.value)} />
            </div>
            <div style={{ marginTop: 12 }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Select Approved Students</label>
              {students.length === 0 ? (
                <p style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>No approved students available.</p>
              ) : (
                students.map((s) => (
                  <label key={s.id} style={{ display: 'flex', gap: 8, padding: '4px 0' }}>
                    <input
                      type="checkbox"
                      checked={teamStudents.includes(s.id)}
                      onChange={(e) =>
                        setTeamStudents((prev) =>
                          e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id),
                        )
                      }
                    />
                    <span>{s.user.fullName || s.user.email}</span>
                  </label>
                ))
              )}
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 12 }}>
              Save Team
            </button>
          </form>
        </Modal>
      )}
      {viewingComp && (
        <Modal title={viewingComp.name} onClose={() => setViewingComp(null)}>
          <div style={{ display: 'grid', gap: '0.85rem', maxHeight: '72vh', overflowY: 'auto', paddingRight: 4 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
              <StatusBadge status={viewingComp.status} />
              <span style={{ fontSize: '0.84rem', opacity: 0.75 }}>{viewingComp.category}</span>
              <span style={{ fontSize: '0.84rem', opacity: 0.75 }}>· Organised by {viewingComp.organiserName}</span>
            </div>
            {viewingComp.description && (
              <div style={{ padding: '0.75rem', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', fontSize: '0.9rem', lineHeight: 1.5 }}>
                {viewingComp.description}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.65rem', fontSize: '0.88rem' }}>
              <div><strong>Format:</strong> {viewingComp.participationType}</div>
              {viewingComp.maxTeamSize && <div><strong>Max Team Size:</strong> {viewingComp.maxTeamSize}</div>}
              <div><strong>Registration Deadline:</strong> {formatDate(viewingComp.registrationDeadline)}</div>
              <div><strong>Competition Date:</strong> {formatDate(viewingComp.competitionDate)}</div>
              {viewingComp.venueOrLink && <div><strong>Venue / Link:</strong> {viewingComp.venueOrLink}</div>}
              {viewingComp.eligibility && <div><strong>Eligibility:</strong> {viewingComp.eligibility}</div>}
              {viewingComp.prizes && <div><strong>Prizes:</strong> {viewingComp.prizes}</div>}
              {viewingComp.certificatesInfo && <div><strong>Certificates:</strong> {viewingComp.certificatesInfo}</div>}
            </div>
            {viewingComp.rules && (
              <div style={{ fontSize: '0.86rem' }}>
                <strong>Rules &amp; Guidelines:</strong>
                <p style={{ marginTop: 4, opacity: 0.85 }}>{viewingComp.rules}</p>
              </div>
            )}
            {viewingComp.submissionRequirements && (
              <div style={{ fontSize: '0.86rem' }}>
                <strong>Submission Requirements:</strong>
                <p style={{ marginTop: 4, opacity: 0.85 }}>{viewingComp.submissionRequirements}</p>
              </div>
            )}
            {viewingComp.judgingCriteria && (
              <div style={{ fontSize: '0.86rem' }}>
                <strong>Judging Criteria:</strong>
                <p style={{ marginTop: 4, opacity: 0.85 }}>{viewingComp.judgingCriteria}</p>
              </div>
            )}
          </div>
        </Modal>
      )}
      {detailComp && (
        <CompetitionDetailsModal
          competitionId={detailComp.id}
          accessToken={accessToken}
          confirmingId={confirmingId}
          onConfirm={confirmParticipation}
          onDecline={async (competitionId) => {
            await apiRequest(`/school-admin/competitions/${competitionId}/participate`, accessToken, {
              method: 'POST',
              body: JSON.stringify({ status: 'WITHDRAWN' }),
            });
            onNotify('Competition declined', 'success');
            await load();
          }}
          onClose={() => setDetailComp(null)}
        />
      )}
    </div>
  );
}
