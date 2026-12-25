import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';

interface CompItem {
  id: string;
  name: string;
  organiserName: string;
  category: string;
  eligibility: string | null;
  registrationDeadline: string;
  competitionDate: string;
  status: string;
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

export function CompetitionSupportView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [competitions, setCompetitions] = useState<CompItem[]>([]);
  const [recs, setRecs] = useState<RecItem[]>([]);
  const [results, setResults] = useState<{ id: string; rankOrAward: string; competition: { name: string }; student: { user: { fullName: string | null } } | null }[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [recTarget, setRecTarget] = useState<CompItem | null>(null);
  const [form, setForm] = useState({ studentId: '', reason: '', supportingNotes: '', relevantSkills: '' });

  const load = useCallback(async () => {
    try {
      const [compRes, stuRes] = await Promise.all([
        apiRequest<{ competitions: CompItem[]; recommendations: RecItem[]; officialResults: typeof results }>('/teacher-portal/competitions', accessToken),
        apiRequest<{ students: StudentOption[] }>('/teacher-portal/students?limit=100', accessToken),
      ]);
      setCompetitions(compRes.competitions);
      setRecs(compRes.recommendations);
      setResults(compRes.officialResults);
      setStudents(stuRes.students);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load competitions', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function recommend(e: FormEvent) {
    e.preventDefault();
    if (!recTarget) return;
    try {
      await apiRequest(`/teacher-portal/competitions/${recTarget.id}/recommend`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          studentId: form.studentId,
          reason: form.reason,
          supportingNotes: form.supportingNotes || undefined,
          relevantSkills: form.relevantSkills.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      });
      setRecTarget(null);
      setForm({ studentId: '', reason: '', supportingNotes: '', relevantSkills: '' });
      onNotify('Student recommended for competition', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Recommendation failed', 'error');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sa-panel">
        <h3 className="sa-panel-title" style={{ marginBottom: 12 }}>Published Competitions ({competitions.length})</h3>
        {competitions.length === 0 ? (
          <EmptyState
            title="No competitions published"
            description="No organiser-published competitions are currently open. Official results cannot be edited by teachers."
          />
        ) : (
          <table className="sa-table">
            <thead><tr><th>Competition</th><th>Organiser</th><th>Category</th><th>Deadline</th><th>Date</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {competitions.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong></td>
                  <td>{c.organiserName}</td>
                  <td>{c.category}</td>
                  <td>{formatDate(c.registrationDeadline)}</td>
                  <td>{formatDate(c.competitionDate)}</td>
                  <td><StatusBadge status={c.status} /></td>
                  <td>
                    {c.status === 'PUBLISHED' && (
                      <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setRecTarget(c)}>
                        Recommend Student
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="sa-panel">
        <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>My Recommendations ({recs.length})</h3>
        {recs.length === 0 ? (
          <EmptyState title="No recommendations yet" description="Recommend assigned students for suitable competitions above." />
        ) : (
          <table className="sa-table">
            <thead><tr><th>Competition</th><th>Student</th><th>Reason</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              {recs.map((r) => (
                <tr key={r.id}>
                  <td>{r.competition.name}</td>
                  <td>{r.student.user.fullName || 'Student'}</td>
                  <td>{r.reason}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td>{formatDate(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {results.length > 0 && (
        <div className="sa-panel">
          <h3 className="sa-panel-title" style={{ marginBottom: 10 }}>Official Published Results (Read-only)</h3>
          <table className="sa-table">
            <thead><tr><th>Competition</th><th>Student</th><th>Rank / Award</th></tr></thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.id}>
                  <td>{r.competition.name}</td>
                  <td>{r.student?.user.fullName ?? 'School Team'}</td>
                  <td>{r.rankOrAward}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {recTarget && (
        <Modal title={`Recommend Student: ${recTarget.name}`} onClose={() => setRecTarget(null)}>
          <form onSubmit={(e) => void recommend(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sa-field">
              <label>Assigned Student</label>
              <select className="sa-input" required value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })}>
                <option value="">Select student...</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.studentClass}{s.section ? `-${s.section}` : ''})
                  </option>
                ))}
              </select>
            </div>
            <div className="sa-field"><label>Recommendation Reason</label><textarea className="sa-textarea" required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
            <div className="sa-field"><label>Supporting Notes</label><textarea className="sa-textarea" value={form.supportingNotes} onChange={(e) => setForm({ ...form, supportingNotes: e.target.value })} /></div>
            <div className="sa-field"><label>Relevant Skills (comma-separated)</label><input className="sa-input" value={form.relevantSkills} onChange={(e) => setForm({ ...form, relevantSkills: e.target.value })} /></div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Submit Recommendation</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
