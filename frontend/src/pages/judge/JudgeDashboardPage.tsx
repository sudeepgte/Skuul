import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';

interface JudgeDashboardStats {
  assignedCompetitions: number;
  totalSubmissions: number;
  pendingEvaluations: number;
  completedEvaluations: number;
}

interface JudgeCompetition {
  id: string;
  name: string;
  category: string;
  competitionDate: string;
  registrationDeadline: string;
  assignmentStatus: string;
  totalSubmissions: number;
  completedEvaluations: number;
  pendingEvaluations: number;
}

interface JudgeSubmission {
  id: string;
  competitionId: string;
  schoolName: string;
  status: string;
  createdAt: string;
  evaluationStatus: string;
  totalScore: number | null;
}

export function JudgeDashboardPage({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [stats, setStats] = useState<JudgeDashboardStats | null>(null);
  const [competitions, setCompetitions] = useState<JudgeCompetition[]>([]);
  const [selectedComp, setSelectedComp] = useState<JudgeCompetition | null>(null);
  const [submissions, setSubmissions] = useState<JudgeSubmission[]>([]);
  const [selectedSub, setSelectedSub] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [sRes, cRes] = await Promise.all([
        apiRequest<JudgeDashboardStats>('/judge/dashboard', accessToken),
        apiRequest<{ competitions: JudgeCompetition[] }>('/judge/competitions', accessToken),
      ]);
      setStats(sRes);
      setCompetitions(cRes.competitions);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load judge dashboard', 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openSubmissions(comp: JudgeCompetition) {
    try {
      const res = await apiRequest<{ submissions: JudgeSubmission[] }>(
        `/judge/competitions/${comp.id}/submissions`,
        accessToken,
      );
      setSelectedComp(comp);
      setSubmissions(res.submissions);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load submissions', 'error');
    }
  }

  async function openSubmissionDetails(subId: string) {
    try {
      const res = await apiRequest<Record<string, unknown>>(`/judge/submissions/${subId}`, accessToken);
      setSelectedSub(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load submission details', 'error');
    }
  }

  if (loading) return <div className="sa-panel">Loading judge dashboard...</div>;

  return (
    <div className="sa-panel" style={{ display: 'grid', gap: '1.25rem' }}>
      <div className="sa-kpi-grid">
        <div className="sa-kpi-card"><span className="sa-kpi-label">Assigned Competitions</span><strong className="sa-kpi-val">{stats?.assignedCompetitions ?? 0}</strong></div>
        <div className="sa-kpi-card"><span className="sa-kpi-label">Assigned Submissions</span><strong className="sa-kpi-val">{stats?.totalSubmissions ?? 0}</strong></div>
        <div className="sa-kpi-card"><span className="sa-kpi-label">Pending Evaluations</span><strong className="sa-kpi-val">{stats?.pendingEvaluations ?? 0}</strong></div>
        <div className="sa-kpi-card"><span className="sa-kpi-label">Completed Evaluations</span><strong className="sa-kpi-val">{stats?.completedEvaluations ?? 0}</strong></div>
      </div>

      {competitions.length === 0 ? (
        <EmptyState title="No assigned competitions" description="Competitions you are assigned to judge will appear here." />
      ) : (
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Competition</th>
                <th>Date</th>
                <th>Submissions</th>
                <th>Pending</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {competitions.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.name}</strong>
                    <div className="sa-cell-sub">{c.category}</div>
                  </td>
                  <td>{formatDate(c.competitionDate)}</td>
                  <td>{c.totalSubmissions}</td>
                  <td>{c.pendingEvaluations}</td>
                  <td><StatusBadge status={c.assignmentStatus} /></td>
                  <td>
                    <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void openSubmissions(c)}>
                      View Submissions
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedComp && (
        <Modal title={`Submissions: ${selectedComp.name}`} onClose={() => setSelectedComp(null)}>
          {submissions.length === 0 ? (
            <EmptyState title="No submissions yet" description="Eligible submissions for this competition will appear here." />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>School</th>
                    <th>Submitted</th>
                    <th>Evaluation</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {submissions.map((s) => (
                    <tr key={s.id}>
                      <td>{s.schoolName}</td>
                      <td>{formatDate(s.createdAt)}</td>
                      <td><StatusBadge status={s.evaluationStatus} /></td>
                      <td>
                        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void openSubmissionDetails(s.id)}>
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}

      {selectedSub && (
        <Modal title="Submission Details" onClose={() => setSelectedSub(null)}>
          <pre style={{ fontSize: '0.8rem', whiteSpace: 'pre-wrap', maxHeight: '60vh', overflowY: 'auto' }}>
            {JSON.stringify(selectedSub, null, 2)}
          </pre>
        </Modal>
      )}
    </div>
  );
}
