import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, StatusBadge } from '../../school-admin/components/ui';

interface JudgeRecord {
  id: string;
  competitionId: string;
  userId: string;
  isActive: boolean;
  createdAt: string;
}

interface CriteriaRecord {
  id: string;
  name: string;
  description: string | null;
  maxMarks: number;
  weightage: number | null;
  orderIndex: number;
}

interface EvaluationProgress {
  total: number;
  submitted: number;
  inProgress: number;
  averageScore: number | null;
}

export function CompetitionJudgingPanel({
  competitionId,
  accessToken,
  onNotify,
}: {
  competitionId: string;
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<'JUDGES' | 'CRITERIA' | 'PROGRESS'>('JUDGES');
  const [judges, setJudges] = useState<JudgeRecord[]>([]);
  const [criteria, setCriteria] = useState<CriteriaRecord[]>([]);
  const [progress, setProgress] = useState<EvaluationProgress | null>(null);
  const [loading, setLoading] = useState(true);

  const [judgeUserId, setJudgeUserId] = useState('');
  const [critForm, setCritForm] = useState({
    name: '',
    description: '',
    maxMarks: '25',
    weightage: '',
    orderIndex: '0',
  });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [jRes, cRes, pRes] = await Promise.all([
        apiRequest<{ judges: JudgeRecord[] }>(`/super-admin/ecosystem/competitions/${competitionId}/judges`, accessToken),
        apiRequest<{ criteria: CriteriaRecord[] }>(`/super-admin/ecosystem/competitions/${competitionId}/criteria`, accessToken),
        apiRequest<EvaluationProgress>(`/super-admin/ecosystem/competitions/${competitionId}/evaluations/progress`, accessToken),
      ]);
      setJudges(jRes.judges);
      setCriteria(cRes.criteria);
      setProgress(pRes);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load judging data', 'error');
    } finally {
      setLoading(false);
    }
  }, [competitionId, accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function assignJudge(e: FormEvent) {
    e.preventDefault();
    const uid = judgeUserId.trim();
    if (!uid) return;
    if (judges.some((j) => j.userId === uid && j.isActive)) {
      onNotify('This judge is already assigned to this competition.', 'error');
      return;
    }
    try {
      await apiRequest(`/super-admin/ecosystem/competitions/${competitionId}/judges`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ userId: uid }),
      });
      onNotify('Judge assigned successfully', 'success');
      setJudgeUserId('');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to assign judge', 'error');
    }
  }

  async function addCriteria(e: FormEvent) {
    e.preventDefault();
    const maxMarks = Number(critForm.maxMarks);
    if (!critForm.name.trim() || !Number.isFinite(maxMarks) || maxMarks <= 0) {
      onNotify('Criterion name and maxMarks (> 0) are required.', 'error');
      return;
    }
    try {
      await apiRequest(`/super-admin/ecosystem/competitions/${competitionId}/criteria`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          name: critForm.name.trim(),
          description: critForm.description.trim() || undefined,
          maxMarks,
          weightage: critForm.weightage ? Number(critForm.weightage) : undefined,
          orderIndex: Number(critForm.orderIndex) || 0,
        }),
      });
      onNotify('Scoring criterion added', 'success');
      setCritForm({ name: '', description: '', maxMarks: '25', weightage: '', orderIndex: String(criteria.length + 1) });
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add criterion', 'error');
    }
  }

  const totalWeightage = criteria.reduce((sum, c) => sum + (c.weightage ?? 0), 0);

  if (loading) return <div className="sa-panel">Loading judging &amp; criteria...</div>;

  return (
    <div className="sa-panel" style={{ display: 'grid', gap: '1rem' }}>
      <div className="sa-tabs">
        <button type="button" className={`sa-tab ${tab === 'JUDGES' ? 'active' : ''}`} onClick={() => setTab('JUDGES')}>
          Judge Management ({judges.length})
        </button>
        <button type="button" className={`sa-tab ${tab === 'CRITERIA' ? 'active' : ''}`} onClick={() => setTab('CRITERIA')}>
          Scoring Criteria ({criteria.length})
        </button>
        <button type="button" className={`sa-tab ${tab === 'PROGRESS' ? 'active' : ''}`} onClick={() => setTab('PROGRESS')}>
          Evaluation Progress
        </button>
      </div>

      {tab === 'JUDGES' && (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <form onSubmit={(e) => void assignJudge(e)} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <input
              className="sa-input"
              required
              placeholder="Judge User UUID"
              value={judgeUserId}
              onChange={(e) => setJudgeUserId(e.target.value)}
              style={{ flex: '1 1 240px' }}
            />
            <button type="submit" className="btn btn-primary sa-btn-sm">
              Assign Judge
            </button>
          </form>

          {judges.length === 0 ? (
            <EmptyState title="No judges assigned" description="Assign eligible platform users to evaluate this competition." />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Judge User ID</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {judges.map((j) => (
                    <tr key={j.id}>
                      <td className="mono">{j.userId}</td>
                      <td><StatusBadge status={j.isActive ? 'ACTIVE' : 'INACTIVE'} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'CRITERIA' && (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <form onSubmit={(e) => void addCriteria(e)} className="sa-form-grid">
            <div className="sa-field">
              <label>Criterion Name *</label>
              <input className="sa-input" required value={critForm.name} onChange={(e) => setCritForm((f) => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Max Marks *</label>
              <input className="sa-input" type="number" min={1} required value={critForm.maxMarks} onChange={(e) => setCritForm((f) => ({ ...f, maxMarks: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Weightage (%)</label>
              <input className="sa-input" type="number" min={0} max={100} value={critForm.weightage} onChange={(e) => setCritForm((f) => ({ ...f, weightage: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Order</label>
              <input className="sa-input" type="number" min={0} value={critForm.orderIndex} onChange={(e) => setCritForm((f) => ({ ...f, orderIndex: e.target.value }))} />
            </div>
            <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
              <label>Description</label>
              <input className="sa-input" value={critForm.description} onChange={(e) => setCritForm((f) => ({ ...f, description: e.target.value }))} />
            </div>
            <div>
              <button type="submit" className="btn btn-primary sa-btn-sm">
                Add Criterion
              </button>
            </div>
          </form>

          <div style={{ fontSize: '0.84rem', opacity: 0.8 }}>
            Total Configured Weightage: <strong>{totalWeightage}%</strong>
          </div>

          {criteria.length === 0 ? (
            <EmptyState title="No scoring criteria" description="Add criteria to define how judges score submissions." />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Criterion</th>
                    <th>Max Marks</th>
                    <th>Weightage</th>
                  </tr>
                </thead>
                <tbody>
                  {criteria.map((c) => (
                    <tr key={c.id}>
                      <td>{c.orderIndex}</td>
                      <td>
                        <strong>{c.name}</strong>
                        {c.description && <div className="sa-cell-sub">{c.description}</div>}
                      </td>
                      <td>{c.maxMarks}</td>
                      <td>{c.weightage != null ? `${c.weightage}%` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'PROGRESS' && (
        <div className="sa-kpi-grid">
          <div className="sa-kpi-card"><span className="sa-kpi-label">Total Evaluations</span><strong className="sa-kpi-val">{progress?.total ?? 0}</strong></div>
          <div className="sa-kpi-card"><span className="sa-kpi-label">Submitted</span><strong className="sa-kpi-val">{progress?.submitted ?? 0}</strong></div>
          <div className="sa-kpi-card"><span className="sa-kpi-label">In Progress</span><strong className="sa-kpi-val">{progress?.inProgress ?? 0}</strong></div>
          <div className="sa-kpi-card"><span className="sa-kpi-label">Average Score</span><strong className="sa-kpi-val">{progress?.averageScore ?? '—'}</strong></div>
        </div>
      )}
    </div>
  );
}
