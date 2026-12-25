import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../components/ui';

interface LearningItem {
  id: string;
  title: string;
  activityType: string;
  subject: string;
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

export function LearningActivitiesView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [items, setItems] = useState<LearningItem[]>([]);
  const [subject, setSubject] = useState('');
  const [targetClass, setTargetClass] = useState('');
  const [contactTarget, setContactTarget] = useState<LearningItem | null>(null);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (subject.trim()) params.set('subject', subject.trim());
      if (targetClass.trim()) params.set('targetClass', targetClass.trim());
      const res = await apiRequest<{ activities: LearningItem[] }>(
        `/school-admin/learning-activities?${params.toString()}`,
        accessToken,
      );
      setItems(res.activities);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load learning activities', 'error');
    }
  }, [accessToken, onNotify, subject, targetClass]);

  useEffect(() => {
    void load();
  }, [load]);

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
    <div className="sa-panel">
      <div className="sa-panel-head">
        <div>
          <h3 className="sa-panel-title">Learning Activities (Monitoring Only)</h3>
          <p className="sa-page-sub">
            Read-only overview of teacher-created assignments and quizzes. Questions, answer keys, and grading remain owned by teachers.
          </p>
        </div>
      </div>

      <div className="sa-toolbar">
        <input className="sa-input" placeholder="Filter by subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
        <input className="sa-input" placeholder="Filter by class" value={targetClass} onChange={(e) => setTargetClass(e.target.value)} />
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No teacher learning activities recorded"
          description="This module shares live data contracts with the future Teacher Dashboard. No fabricated activities are displayed."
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
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{a.title}</strong>
                    <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{a.activityType}</div>
                  </td>
                  <td>
                    {a.subject} · {a.targetClass}
                    {a.targetSection ? `-${a.targetSection}` : ''}
                  </td>
                  <td>{a.teacherName}</td>
                  <td>{formatDate(a.deadline)}</td>
                  <td style={{ minWidth: 130 }}>
                    <div style={{ fontSize: '0.78rem', marginBottom: 4 }}>
                      {a.submissionsCount} / {a.totalEligible} ({a.participationRate}%)
                    </div>
                    <div className="sa-progress">
                      <div style={{ width: `${a.participationRate}%` }} />
                    </div>
                  </td>
                  <td>
                    <StatusBadge status={a.isLowParticipation ? 'PENDING' : a.status} />
                  </td>
                  <td>
                    <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setContactTarget(a)}>
                      Contact Teacher
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {contactTarget && (
        <Modal title={`Contact Teacher: ${contactTarget.teacherName}`} onClose={() => setContactTarget(null)}>
          <form onSubmit={(e) => void sendFollowUp(e)}>
            <div className="sa-field">
              <label>Follow-up Message</label>
              <textarea className="sa-textarea" required value={message} onChange={(e) => setMessage(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 12 }}>
              Send Notification
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
