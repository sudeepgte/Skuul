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
          <table className="sa-table">
            <thead><tr><th>Competition</th><th>Deadline</th><th>Date</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {competitions.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong><div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>{c.organiserName} · {c.category}</div></td>
                  <td>{formatDate(c.registrationDeadline)}</td>
                  <td>{formatDate(c.competitionDate)}</td>
                  <td><StatusBadge status={c.myTeam ? 'CONFIRMED' : c.status} /></td>
                  <td>
                    {c.myTeam ? (
                      <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>Team: {c.myTeam.name}</span>
                    ) : c.isDeadlinePassed ? (
                      <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>Closed</span>
                    ) : (
                      <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setRegTarget(c)}>Register</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
