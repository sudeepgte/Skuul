import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState } from '../../school-admin/components/ui';

interface ProgressRow {
  studentId: string;
  fullName: string;
  studentClass: string | null;
  section: string | null;
  assignmentsTotal: number;
  assignmentsCompleted: number;
  assignmentCompletionRate: number | null;
  averageAssignmentScore: number | null;
  quizAttemptsCount: number;
  averageQuizPercentage: number | null;
  projectsCount: number;
  clubAttendancePresent: number;
  clubAttendanceTotal: number;
  latestFeedback: string | null;
}

export function StudentProgressView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [rows, setRows] = useState<ProgressRow[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [studentClass, setStudentClass] = useState('');
  const [subject, setSubject] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (studentClass.trim()) qs.set('studentClass', studentClass.trim());
      if (subject.trim()) qs.set('subject', subject.trim());
      const res = await apiRequest<{ calculationNotes: Record<string, string>; students: ProgressRow[] }>(
        `/teacher-portal/progress?${qs.toString()}`,
        accessToken,
      );
      setRows(res.students);
      setNotes(res.calculationNotes);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load student progress', 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, onNotify, studentClass, subject]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="sa-panel">
      <div style={{ display: 'flex', gap: 10, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="sa-input" style={{ maxWidth: 160 }} placeholder="Class (e.g. 10)" value={studentClass} onChange={(e) => setStudentClass(e.target.value)} />
        <input className="sa-input" style={{ maxWidth: 200 }} placeholder="Subject..." value={subject} onChange={(e) => setSubject(e.target.value)} />
        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void load()}>Refresh</button>
      </div>

      {Object.keys(notes).length > 0 && (
        <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginBottom: 12 }}>
          <strong>Calculation methodology:</strong> Assignment Completion = <code>{notes.assignmentCompletionRate}</code> · Quiz % = <code>{notes.averageQuizPercentage}</code>
        </div>
      )}

      {loading ? (
        <div>Computing progress from live records...</div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="No progress data available"
          description="Progress is calculated from real assignments, submissions, quizzes, and club attendance for assigned students."
        />
      ) : (
        <table className="sa-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Class</th>
              <th>Assignments</th>
              <th>Avg Score</th>
              <th>Quiz Attempts</th>
              <th>Avg Quiz %</th>
              <th>Projects</th>
              <th>Club Attendance</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.studentId}>
                <td><strong>{r.fullName}</strong></td>
                <td>{r.studentClass}{r.section ? `-${r.section}` : ''}</td>
                <td>
                  {r.assignmentsCompleted}/{r.assignmentsTotal}{' '}
                  {r.assignmentCompletionRate !== null ? `(${r.assignmentCompletionRate}%)` : ''}
                </td>
                <td>{r.averageAssignmentScore ?? '—'}</td>
                <td>{r.quizAttemptsCount}</td>
                <td>{r.averageQuizPercentage !== null ? `${r.averageQuizPercentage}%` : '—'}</td>
                <td>{r.projectsCount}</td>
                <td>{r.clubAttendancePresent}/{r.clubAttendanceTotal}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
