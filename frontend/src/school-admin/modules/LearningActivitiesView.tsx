import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../components/ui';

interface LearningItem {
  id: string;
  title: string;
  activityType: string;
  subject: string;
  topic?: string | null;
  teacherId: string;
  teacherName: string;
  targetClass: string;
  targetSection: string | null;
  deadline: string;
  totalEligible: number;
  submissionsCount: number;
  participationRate: number;
  isLowParticipation: boolean;
  status: string;
}

interface ActivityDetail {
  id: string;
  title: string;
  activityType: string;
  subject: string;
  topic: string | null;
  description: string | null;
  targetClass: string;
  targetSection: string | null;
  teacherName: string;
  totalEligible: number;
  deadline: string;
  status: string;
  counts: { submissions: number; quizAttempts: number; quizQuestions: number };
  statusBreakdown: { status: string; count: number }[];
  readOnlyNotice: string;
}

interface Summary {
  total: number;
  active: number;
  completed: number;
  lowParticipation: number;
  avgParticipationRate: number;
}

export function LearningActivitiesView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [items, setItems] = useState<LearningItem[]>([]);
  const [teachers, setTeachers] = useState<{ id: string; name: string }[]>([]);
  const [summary, setSummary] = useState<Summary>({
    total: 0, active: 0, completed: 0, lowParticipation: 0, avgParticipationRate: 0,
  });
  const [search, setSearch] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [subject, setSubject] = useState('');
  const [targetClass, setTargetClass] = useState('');
  const [targetSection, setTargetSection] = useState('');
  const [activityType, setActivityType] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [detail, setDetail] = useState<ActivityDetail | null>(null);
  const [contactTarget, setContactTarget] = useState<LearningItem | null>(null);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (teacherId) params.set('teacherId', teacherId);
      if (subject.trim()) params.set('subject', subject.trim());
      if (targetClass.trim()) params.set('targetClass', targetClass.trim());
      if (targetSection.trim()) params.set('targetSection', targetSection.trim());
      if (activityType) params.set('activityType', activityType);
      if (statusFilter) params.set('status', statusFilter);

      const res = await apiRequest<{
        activities: LearningItem[];
        teachers?: { id: string; name: string }[];
        summary?: Summary;
      }>(`/school-admin/learning-activities?${params.toString()}`, accessToken);
      setItems(res.activities);
      if (res.teachers) setTeachers(res.teachers);
      if (res.summary) setSummary(res.summary);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load learning activities', 'error');
    }
  }, [accessToken, activityType, onNotify, search, statusFilter, subject, targetClass, targetSection, teacherId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openDetail(id: string) {
    try {
      const res = await apiRequest<ActivityDetail>(`/school-admin/learning-activities/${id}`, accessToken);
      setDetail(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load activity details', 'error');
    }
  }

  async function sendFollowUp(e: FormEvent) {
    e.preventDefault();
    if (!contactTarget) return;
    try {
      await apiRequest(`/school-admin/learning-activities/${contactTarget.id}/contact-teacher`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ message }),
      });
      setContactTarget(null);
      setMessage('');
      onNotify('Follow-up notification sent to teacher', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send message', 'error');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
        <div className="sa-panel" style={{ padding: 14 }}><div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{summary.total}</div><div className="sa-page-sub">Total Activities</div></div>
        <div className="sa-panel" style={{ padding: 14 }}><div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{summary.active}</div><div className="sa-page-sub">Active / Published</div></div>
        <div className="sa-panel" style={{ padding: 14 }}><div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{summary.completed}</div><div className="sa-page-sub">Completed / Closed</div></div>
        <div className="sa-panel" style={{ padding: 14 }}><div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{summary.avgParticipationRate}%</div><div className="sa-page-sub">Avg Participation</div></div>
        <div className="sa-panel" style={{ padding: 14 }}><div style={{ fontSize: '1.35rem', fontWeight: 800, color: summary.lowParticipation > 0 ? '#f4b65d' : undefined }}>{summary.lowParticipation}</div><div className="sa-page-sub">Low Participation</div></div>
      </div>

      <div className="sa-panel">
        <div className="sa-panel-head">
          <div>
            <h3 className="sa-panel-title">Learning Activities (Monitoring Only)</h3>
            <p className="sa-page-sub">
              Read-only overview of teacher-created materials, assignments, and quizzes scoped to your school.
            </p>
          </div>
        </div>

        <div className="sa-toolbar" style={{ flexWrap: 'wrap' }}>
          <input className="sa-input" placeholder="Search title or subject" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="sa-select" value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
            <option value="">All Teachers</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <select className="sa-select" value={activityType} onChange={(e) => setActivityType(e.target.value)}>
            <option value="">All Types</option>
            <option value="ASSIGNMENT">Assignment</option>
            <option value="QUIZ">Quiz</option>
            <option value="MATERIAL">Material</option>
            <option value="PROJECT">Project</option>
            <option value="WORKSHEET">Worksheet</option>
          </select>
          <select className="sa-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="ACTIVE">Active</option>
            <option value="CLOSED">Closed</option>
            <option value="EVALUATED">Evaluated</option>
            <option value="RESULTS_RELEASED">Results Released</option>
          </select>
          <input className="sa-input" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
          <input className="sa-input" style={{ maxWidth: 110 }} placeholder="Class" value={targetClass} onChange={(e) => setTargetClass(e.target.value)} />
          <input className="sa-input" style={{ maxWidth: 110 }} placeholder="Section" value={targetSection} onChange={(e) => setTargetSection(e.target.value)} />
        </div>

        {items.length === 0 ? (
          <EmptyState
            title="No teacher learning activities matched"
            description="Activities created by your school's approved teachers appear here automatically."
          />
        ) : (
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Subject / Class</th>
                  <th>Teacher</th>
                  <th>Deadline</th>
                  <th>Participation</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.title}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{a.activityType}</div>
                    </td>
                    <td>{a.subject} · {a.targetClass}{a.targetSection ? `-${a.targetSection}` : ''}</td>
                    <td>{a.teacherName}</td>
                    <td>{formatDate(a.deadline)}</td>
                    <td style={{ minWidth: 130 }}>
                      <div style={{ fontSize: '0.78rem', marginBottom: 4 }}>
                        {a.activityType === 'MATERIAL' ? 'Resource' : `${a.submissionsCount} / ${a.totalEligible} (${a.participationRate}%)`}
                      </div>
                      {a.activityType !== 'MATERIAL' && (
                        <div className="sa-progress"><div style={{ width: `${a.participationRate}%` }} /></div>
                      )}
                    </td>
                    <td><StatusBadge status={a.isLowParticipation ? 'PENDING' : a.status} /></td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void openDetail(a.id)}>Details</button>
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setContactTarget(a)}>Contact Teacher</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detail && (
        <Modal title={`Activity Details: ${detail.title}`} onClose={() => setDetail(null)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.86rem' }}>
            <div style={{ color: 'var(--muted)' }}>
              {detail.activityType} · {detail.subject} · Class {detail.targetClass}{detail.targetSection ? `-${detail.targetSection}` : ''} · Teacher: {detail.teacherName}
            </div>
            {detail.description && <p style={{ margin: 0 }}>{detail.description}</p>}
            <div>Eligible students: <strong>{detail.totalEligible}</strong> · Deadline: <strong>{formatDate(detail.deadline)}</strong></div>
            <div>
              Status Breakdown:{' '}
              {detail.statusBreakdown.length === 0
                ? 'No responses recorded yet'
                : detail.statusBreakdown.map((b) => `${b.status}: ${b.count}`).join(' · ')}
            </div>
            <div style={{ padding: 10, borderRadius: 10, background: 'rgba(218,123,147,0.12)', fontSize: '0.78rem', color: '#f4a5b9' }}>
              {detail.readOnlyNotice}
            </div>
          </div>
        </Modal>
      )}

      {contactTarget && (
        <Modal title={`Contact Teacher: ${contactTarget.teacherName}`} onClose={() => setContactTarget(null)}>
          <form onSubmit={(e) => void sendFollowUp(e)}>
            <div className="sa-field">
              <label>Follow-up Message</label>
              <textarea className="sa-textarea" required value={message} onChange={(e) => setMessage(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 12 }}>Send Notification</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
