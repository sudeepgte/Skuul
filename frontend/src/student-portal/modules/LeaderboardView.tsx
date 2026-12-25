import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, formatDate } from '../../school-admin/components/ui';

interface LeaderboardData {
  scope: string;
  myRank: number | null;
  rankings: { rank: number; studentId: string; displayName: string; schoolName: string | null; points: number; verifiedAchievements: number; isMe: boolean }[];
  myTransactions: { id: string; reason: string; points: number; awardedAt: string }[];
}

export function LeaderboardView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [scope, setScope] = useState<'SCHOOL' | 'OVERALL' | 'MONTHLY'>('SCHOOL');
  const [data, setData] = useState<LeaderboardData | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await apiRequest<LeaderboardData>(`/student-portal/leaderboard?scope=${scope}`, accessToken));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load leaderboard', 'error');
    }
  }, [accessToken, onNotify, scope]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="sa-panel">
      <div className="sa-tabs">
        {(['SCHOOL', 'OVERALL', 'MONTHLY'] as const).map((s) => (
          <button key={s} type="button" className={`sa-tab ${scope === s ? 'active' : ''}`} onClick={() => setScope(s)}>
            {s}
          </button>
        ))}
      </div>

      {!data || data.rankings.length === 0 ? (
        <EmptyState
          title="No leaderboard points awarded yet"
          description="Points are calculated exclusively from verified, server-validated system events (zero manual edits)."
        />
      ) : (
        <>
          <p style={{ fontSize: '0.86rem', color: 'var(--muted)' }}>
            Your current rank: <strong>{data.myRank ?? 'Unranked'}</strong>
          </p>
          <table className="sa-table">
            <thead><tr><th>Rank</th><th>Student</th><th>School</th><th>Verified Awards</th><th>Points</th></tr></thead>
            <tbody>
              {data.rankings.map((r) => (
                <tr key={r.studentId} style={{ background: r.isMe ? 'var(--primary-soft)' : undefined }}>
                  <td><strong>#{r.rank}</strong></td>
                  <td>{r.displayName} {r.isMe ? '(You)' : ''}</td>
                  <td>{r.schoolName ?? '-'}</td>
                  <td>{r.verifiedAchievements}</td>
                  <td><strong>{r.points}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.myTransactions.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <h4 style={{ marginBottom: 8 }}>My Point History</h4>
              <table className="sa-table">
                <thead><tr><th>Reason</th><th>Points</th><th>Date</th></tr></thead>
                <tbody>
                  {data.myTransactions.map((t) => (
                    <tr key={t.id}><td>{t.reason}</td><td>+{t.points}</td><td>{formatDate(t.awardedAt)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
