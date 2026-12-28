import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../api';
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
  const [internalTab, setInternalTab] = useState<CompetitionTab>(activeTab ?? 'DISCOVER');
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
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Competition</th>
                  <th>Organiser</th>
                  <th>Deadline</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {competitions.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.name}</strong>
                      <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                        {c.category} · {c.participationType}
                      </div>
                    </td>
                    <td>{c.organiserName}</td>
                    <td>{formatDate(c.registrationDeadline)}</td>
                    <td>{formatDate(c.competitionDate)}</td>
                    <td>
                      <StatusBadge status={c.participations[0]?.status ?? c.status} />
                    </td>
                    <td>
                      {c.participations.length === 0 ? (
                        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void confirmParticipation(c.id)}>
                          Confirm Entry
                        </button>
                      ) : (
                        <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>Joined</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {tab === 'PARTICIPATIONS' &&
        (participations.length === 0 ? (
          <EmptyState title="No school participations" description="Confirm participation from the Discover tab to nominate teams." />
        ) : (
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Competition</th>
                  <th>Coordinator</th>
                  <th>Teams</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {participations.map((p) => (
                  <tr key={p.id}>
                    <td>{p.competition.name}</td>
                    <td>{p.coordinator?.user.fullName || p.coordinator?.user.email || 'Unassigned'}</td>
                    <td>{p.teams.length}</td>
                    <td>
                      <StatusBadge status={p.status} />
                    </td>
                    <td>
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setTeamModal(p)}>
                        + Create Team
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
    </div>
  );
}
