import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';

interface CompItem {
  id: string;
  organiserName: string;
  name: string;
  category: string;
  participationType: string;
  registrationDeadline: string;
  competitionDate: string;
  isDeadlinePassed: boolean;
  myTeam: { id: string; name: string } | null;
  status: string;
  venueOrLink?: string | null;
  eligibility?: string | null;
  metadata?: Record<string, unknown> | null;
}

interface ResultItem {
  id: string;
  rankOrAward: string;
  score: number | null;
  publishedAt: string;
  competition: { name: string; organiserName: string };
}

export function StudentCompetitionsView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [competitions, setCompetitions] = useState<CompItem[]>([]);
  const [results, setResults] = useState<ResultItem[]>([]);
  const [regTarget, setRegTarget] = useState<CompItem | null>(null);
  const [teamName, setTeamName] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ competitions: CompItem[]; results: ResultItem[] }>(
        '/student-portal/competitions',
        accessToken,
      );
      setCompetitions(res.competitions);
      setResults(res.results);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load competitions', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function register(e: FormEvent) {
    e.preventDefault();
    if (!regTarget) return;
    try {
      await apiRequest(`/student-portal/competitions/${regTarget.id}/register`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ name: teamName }),
      });
      setRegTarget(null);
      setTeamName('');
      onNotify('Competition registration submitted', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Registration failed', 'error');
    }
  }

  return (
    <>
      <div className="sa-panel">
        <h3 className="sa-panel-title" style={{ marginBottom: 12 }}>Competition Arena ({competitions.length})</h3>
        {competitions.length === 0 ? (
          <EmptyState title="No published competitions" description="Published competitions appear here. Official scores and results are organiser-controlled." />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
            {competitions.map((c) => {
              const meta = c.metadata ?? null;
              const bannerUrl = typeof meta?.bannerUrl === 'string' ? meta.bannerUrl.trim() : '';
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
                      <StatusBadge status={c.myTeam ? 'CONFIRMED' : c.status} />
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
                      {c.myTeam ? (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
                          <span style={{ color: '#6b7280' }}>Registered Team</span>
                          <span style={{ fontWeight: 600, color: '#166534', background: '#dcfce7', padding: '2px 8px', borderRadius: 999 }}>
                            {c.myTeam.name}
                          </span>
                        </div>
                      ) : c.isDeadlinePassed ? (
                        <div style={{ textAlign: 'center', fontSize: '0.82rem', fontWeight: 600, color: '#6b7280', padding: '8px 14px', borderRadius: 8, background: '#f3f4f6' }}>
                          Registration Closed
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setRegTarget(c)}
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
                          Register →
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="sa-panel">
        <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>My Official Results</h3>
        {results.length === 0 ? (
          <EmptyState title="No published results yet" description="Official competition results are strictly read-only." />
        ) : (
          <table className="sa-table">
            <thead><tr><th>Competition</th><th>Award / Rank</th><th>Score</th><th>Published</th></tr></thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.id}>
                  <td>{r.competition.name}</td>
                  <td>{r.rankOrAward}</td>
                  <td>{r.score ?? '-'}</td>
                  <td>{formatDate(r.publishedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {regTarget && (
        <Modal title={`Register: ${regTarget.name}`} onClose={() => setRegTarget(null)}>
          <form onSubmit={(e) => void register(e)}>
            <div className="sa-field">
              <label>Entry / Team Name</label>
              <input className="sa-input" required value={teamName} onChange={(e) => setTeamName(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 12 }}>Confirm Registration</button>
          </form>
        </Modal>
      )}
    </>
  );
}
