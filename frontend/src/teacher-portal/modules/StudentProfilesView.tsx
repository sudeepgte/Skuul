import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';

interface StudentRow {
  id: string;
  fullName: string;
  studentId: string | null;
  admissionNumber: string | null;
  studentClass: string | null;
  section: string | null;
  status: string;
  interests: string[];
  skills: { name: string; isVerified: boolean }[];
  summary: { projectsCount: number; verifiedAchievements: number; submissionsCount: number };
}

interface StudentDetail {
  basicInfo: {
    id: string;
    fullName: string;
    studentId: string | null;
    admissionNumber: string | null;
    studentClass: string | null;
    section: string | null;
    academicYear: string | null;
    bio: string | null;
    city: string | null;
  };
  interests: string[];
  skills: { id: string; name: string; isVerified: boolean }[];
  projects: { id: string; title: string; category: string; description: string | null }[];
  achievements: { id: string; title: string; category: string; status: string; achievementDate: string }[];
  certificates: { id: string; rankOrAward: string; competition: { name: string; organiserName: string } }[];
  learningActivities: {
    submissions: { id: string; status: string; score: number | null; activity: { title: string; subject: string; maxMarks: number | null } }[];
    quizAttempts: { id: string; score: number | null; maxPossibleScore: number | null; activity: { title: string; subject: string } }[];
  };
  observations: { id: string; subject: string | null; observation: string; createdAt: string }[];
}

export function StudentProfilesView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [selected, setSelected] = useState<StudentDetail | null>(null);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (filterClass.trim()) qs.set('studentClass', filterClass.trim());
      const res = await apiRequest<{ students: StudentRow[] }>(
        `/teacher-portal/students?${qs.toString()}`,
        accessToken,
      );
      setStudents(res.students);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load students', 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, filterClass, onNotify, search]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openProfile(id: string) {
    try {
      const res = await apiRequest<StudentDetail>(`/teacher-portal/students/${id}`, accessToken);
      setSelected(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to open profile', 'error');
    }
  }

  async function saveObservation(e: FormEvent) {
    e.preventDefault();
    if (!selected || !note.trim()) return;
    try {
      await apiRequest(`/teacher-portal/students/${selected.basicInfo.id}/observations`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ observation: note }),
      });
      setNote('');
      onNotify('Guidance observation saved', 'success');
      await openProfile(selected.basicInfo.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save observation', 'error');
    }
  }

  return (
    <div className="sa-panel">
      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <input
          className="sa-input"
          style={{ maxWidth: 260 }}
          placeholder="Search name / admission no..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <input
          className="sa-input"
          style={{ maxWidth: 160 }}
          placeholder="Class (e.g. 10)"
          value={filterClass}
          onChange={(e) => setFilterClass(e.target.value)}
        />
      </div>

      {loading ? (
        <div>Loading assigned students...</div>
      ) : students.length === 0 ? (
        <EmptyState
          title="No assigned students found"
          description="Only approved students inside your School Admin assigned classes are visible here. Private parent contact details are never exposed."
        />
      ) : (
        <table className="sa-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Class</th>
              <th>Interests / Skills</th>
              <th>Projects</th>
              <th>Verified Ach.</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.id}>
                <td>
                  <strong>{s.fullName}</strong>
                  <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                    Adm: {s.admissionNumber ?? '—'}
                  </div>
                </td>
                <td>{s.studentClass}{s.section ? `-${s.section}` : ''}</td>
                <td>{[...s.interests.slice(0, 2), ...s.skills.slice(0, 2).map((k) => k.name)].join(', ') || '—'}</td>
                <td>{s.summary.projectsCount}</td>
                <td>{s.summary.verifiedAchievements}</td>
                <td>
                  <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void openProfile(s.id)}>
                    View Profile
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {selected && (
        <Modal title={`Student Profile: ${selected.basicInfo.fullName}`} onClose={() => setSelected(null)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontSize: '0.88rem' }}>
              <strong>Class:</strong> {selected.basicInfo.studentClass}{selected.basicInfo.section ? `-${selected.basicInfo.section}` : ''} ·{' '}
              <strong>Admission:</strong> {selected.basicInfo.admissionNumber ?? '—'} ·{' '}
              <strong>Year:</strong> {selected.basicInfo.academicYear ?? '—'}
              {selected.basicInfo.bio && <p style={{ marginTop: 6 }}>{selected.basicInfo.bio}</p>}
            </div>

            <div>
              <strong>Interests:</strong> {selected.interests.join(', ') || 'None listed'}
            </div>
            <div>
              <strong>Skills:</strong>{' '}
              {selected.skills.length === 0
                ? 'None listed'
                : selected.skills.map((sk) => `${sk.name}${sk.isVerified ? ' (Verified)' : ''}`).join(', ')}
            </div>

            <div>
              <strong>Projects ({selected.projects.length})</strong>
              {selected.projects.length === 0 ? (
                <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>No shared projects yet.</div>
              ) : (
                <ul style={{ margin: '6px 0 0 18px' }}>
                  {selected.projects.map((p) => (
                    <li key={p.id}><strong>{p.title}</strong> ({p.category})</li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <strong>Achievements ({selected.achievements.length})</strong>
              {selected.achievements.length === 0 ? (
                <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>No achievements yet.</div>
              ) : (
                <ul style={{ margin: '6px 0 0 18px' }}>
                  {selected.achievements.map((a) => (
                    <li key={a.id}>
                      {a.title} ({formatDate(a.achievementDate)}) <StatusBadge status={a.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <form onSubmit={(e) => void saveObservation(e)} style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 12 }}>
              <div className="sa-field">
                <label>Add Guidance / Progress Observation</label>
                <textarea
                  className="sa-textarea"
                  required
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Provide constructive guidance for this student..."
                />
              </div>
              <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 8 }}>Save Observation</button>
            </form>

            {selected.observations.length > 0 && (
              <div>
                <strong>Saved Observations</strong>
                {selected.observations.map((o) => (
                  <div key={o.id} style={{ fontSize: '0.82rem', marginTop: 6, padding: 8, borderRadius: 6, border: '1px solid rgba(255,255,255,0.08)' }}>
                    <div>{o.observation}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>{formatDate(o.createdAt)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
