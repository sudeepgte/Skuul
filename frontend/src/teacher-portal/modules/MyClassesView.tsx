import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, StatusBadge, formatDate } from '../../school-admin/components/ui';
import type { TeacherClassSummary, TeacherSection } from '../types';

interface ClassDetails {
  assignment: TeacherClassSummary;
  students: {
    id: string;
    fullName: string;
    studentId: string | null;
    admissionNumber: string | null;
    studentClass: string | null;
    section: string | null;
    status: string;
    learningSummary: {
      submissionsCount: number;
      quizAttemptsCount: number;
      verifiedAchievements: number;
    };
  }[];
  activities: {
    id: string;
    title: string;
    activityType: string;
    subject: string;
    deadline: string;
    status: string;
    submissionsCount: number;
    quizAttemptsCount: number;
  }[];
}

export function MyClassesView({
  accessToken,
  onNavigate,
  onNotify,
}: {
  accessToken: string;
  onNavigate: (section: TeacherSection) => void;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [classes, setClasses] = useState<TeacherClassSummary[]>([]);
  const [historicalCount, setHistoricalCount] = useState(0);
  const [selected, setSelected] = useState<ClassDetails | null>(null);
  const [filterSubject, setFilterSubject] = useState('');
  const [searchStudent, setSearchStudent] = useState('');
  const [loading, setLoading] = useState(true);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    try {
      const qs = filterSubject.trim() ? `?subject=${encodeURIComponent(filterSubject.trim())}` : '';
      const res = await apiRequest<{ classes: TeacherClassSummary[]; historicalAssignmentsCount: number }>(
        `/teacher-portal/classes${qs}`,
        accessToken,
      );
      setClasses(res.classes);
      setHistoricalCount(res.historicalAssignmentsCount);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load classes', 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, filterSubject, onNotify]);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  async function openClass(id: string) {
    try {
      const details = await apiRequest<ClassDetails>(`/teacher-portal/classes/${id}`, accessToken);
      setSelected(details);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load class details', 'error');
    }
  }

  const visibleStudents = (selected?.students ?? []).filter((s) =>
    !searchStudent.trim()
      ? true
      : s.fullName.toLowerCase().includes(searchStudent.trim().toLowerCase()) ||
        (s.admissionNumber ?? '').toLowerCase().includes(searchStudent.trim().toLowerCase()) ||
        (s.studentId ?? '').toLowerCase().includes(searchStudent.trim().toLowerCase()),
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sa-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h3 className="sa-panel-title">Assigned Classes ({classes.length})</h3>
            <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
              Managed by School Admin · {historicalCount} historical assignment(s) preserved
            </div>
          </div>
          <input
            className="sa-input"
            style={{ maxWidth: 240 }}
            placeholder="Filter by subject..."
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
          />
        </div>

        {loading ? (
          <div>Loading assigned classes...</div>
        ) : classes.length === 0 ? (
          <EmptyState
            title="No classes assigned yet"
            description="Only School Admin can assign classes, sections, and subjects to your account."
          />
        ) : (
          <div style={{ overflowX: 'auto' }}>
          <table className="sa-table">
            <thead>
              <tr>
                <th>Class & Section</th>
                <th>Subject</th>
                <th>Academic Year</th>
                <th>Role</th>
                <th>Students</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {classes.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.className}{c.section ? `-${c.section}` : ''}</strong></td>
                  <td>{c.subject}</td>
                  <td>{c.academicYear ?? '—'}</td>
                  <td>{c.roleLabel}</td>
                  <td>{c.studentCount}</td>
                  <td><StatusBadge status={c.status ?? 'ACTIVE'} /></td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-primary sa-btn-sm"
                      onClick={() => c.id && void openClass(c.id)}
                    >
                      Open Class
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>

      {selected && (
        <div className="sa-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h3 className="sa-panel-title">
                Class {selected.assignment.className}
                {selected.assignment.section ? `-${selected.assignment.section}` : ''} · {selected.assignment.subject}
              </h3>
              <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                {selected.students.length} students · {selected.activities.length} activities
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => onNavigate('assignments')}>New Assignment</button>
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => onNavigate('quizzes')}>New Quiz</button>
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => onNavigate('content')}>Upload Material</button>
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => onNavigate('announcements')}>Announce</button>
            </div>
          </div>

          <input
            className="sa-input"
            style={{ maxWidth: 280, marginBottom: 12 }}
            placeholder="Search student name or admission no..."
            value={searchStudent}
            onChange={(e) => setSearchStudent(e.target.value)}
          />

          {visibleStudents.length === 0 ? (
            <EmptyState
              title="No matching students"
              description="No approved active students match this class/section or search query."
            />
          ) : (
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Admission / ID</th>
                  <th>Class</th>
                  <th>Status</th>
                  <th>Submissions</th>
                  <th>Quiz Attempts</th>
                  <th>Verified Ach.</th>
                </tr>
              </thead>
              <tbody>
                {visibleStudents.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.fullName}</strong></td>
                    <td>{s.admissionNumber ?? s.studentId ?? '—'}</td>
                    <td>{s.studentClass}{s.section ? `-${s.section}` : ''}</td>
                    <td><StatusBadge status={s.status} /></td>
                    <td>{s.learningSummary.submissionsCount}</td>
                    <td>{s.learningSummary.quizAttemptsCount}</td>
                    <td>{s.learningSummary.verifiedAchievements}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {selected.activities.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <h4 style={{ marginBottom: 8 }}>Recent Class Activities</h4>
              <table className="sa-table">
                <thead>
                  <tr><th>Title</th><th>Type</th><th>Deadline</th><th>Status</th><th>Submissions / Attempts</th></tr>
                </thead>
                <tbody>
                  {selected.activities.map((a) => (
                    <tr key={a.id}>
                      <td>{a.title}</td>
                      <td>{a.activityType}</td>
                      <td>{formatDate(a.deadline)}</td>
                      <td><StatusBadge status={a.status} /></td>
                      <td>{a.submissionsCount} / {a.quizAttemptsCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
