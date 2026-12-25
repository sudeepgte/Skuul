import { useCallback, useEffect, useState, type FormEvent } from 'react';
import vrStudentImg from '../../assets/landing/vr-student.jpg';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';

const EXPERIENCE_TYPES = [
  { key: 'CLASSMATE_MYSTERY', label: 'Classmate Mystery Challenge', bg: 'linear-gradient(145deg, #4B2932 0%, #2E151B 100%)', color: '#FFFFFF', desc: 'Teamwork, observation, logical thinking, and clue solving.' },
  { key: 'FUTURE_ME_SIMULATOR', label: 'Future Me Simulator', bg: 'linear-gradient(145deg, #E896AA 0%, #DA7B93 100%)', color: '#1E1417', desc: 'Explore career scenarios, skills, and recommended pathways.' },
  { key: 'IMPOSSIBLE_CLASSROOM', label: 'The Impossible Classroom', bg: 'linear-gradient(145deg, #438182 0%, #316263 100%)', color: '#FFFFFF', desc: 'Solve open-ended real-world problems with creativity.' },
  { key: 'WHAT_IF_ARENA', label: 'What If? Global Decision Arena', bg: 'linear-gradient(145deg, #27484A 0%, #1C3334 100%)', color: '#FFFFFF', desc: 'Critical thinking, reasoning, and decision-making scenarios.' },
] as const;

interface ExperienceItem {
  id: string;
  experienceType: string;
  title: string;
  category: string;
  summary: string;
  submissionDeadline: string | null;
  status: string;
  myParticipation: { status: string; feedback: string | null; resultReleased: boolean } | null;
}

export function SpecialExperiencesView({
  accessToken,
  initialType = 'CLASSMATE_MYSTERY',
  onNotify,
}: {
  accessToken: string;
  initialType?: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [selectedType, setSelectedType] = useState<string>(initialType);
  const [items, setItems] = useState<ExperienceItem[]>([]);
  const [active, setActive] = useState<ExperienceItem | null>(null);
  const [responseText, setResponseText] = useState('');
  const [teamName, setTeamName] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ experiences: ExperienceItem[] }>(
        `/student-portal/experiences?type=${selectedType}`,
        accessToken,
      );
      setItems(res.experiences);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load experiences', 'error');
    }
  }, [accessToken, onNotify, selectedType]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitResponse(e: FormEvent) {
    e.preventDefault();
    if (!active) return;
    try {
      await apiRequest(`/student-portal/experiences/${active.id}/participate`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ teamName: teamName || undefined, responseText, submit: true }),
      });
      setActive(null);
      setResponseText('');
      setTeamName('');
      onNotify('Experience submission saved', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Submission failed', 'error');
    }
  }

  return (
    <>
      <div className="sp-exp-hero">
        <div>
          <h2 className="sp-hero-greeting" style={{ fontSize: 'clamp(1.6rem, 2.4vw, 2.1rem)' }}>
            Learn Beyond the Classroom
          </h2>
          <p className="sp-hero-sub" style={{ marginBottom: 0 }}>
            Four unique interactive formats built for reasoning, creativity, collaboration, and career discovery.
          </p>
        </div>
        <img src={vrStudentImg} alt="Student exploring immersive experiences" className="sp-exp-hero-thumb" />
      </div>

      <div className="sa-panel">
        <div className="st-exp-grid" style={{ marginBottom: 18 }}>
          {EXPERIENCE_TYPES.map((exp) => (
            <button
              key={exp.key}
              type="button"
              className="st-exp-card"
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                background: exp.bg,
                color: exp.color,
                borderColor: selectedType === exp.key ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.14)',
                boxShadow: selectedType === exp.key ? '0 0 0 2px rgba(218, 123, 147, 0.55)' : 'none',
              }}
              onClick={() => setSelectedType(exp.key)}
            >
              <strong style={{ color: 'inherit' }}>{exp.label}</strong>
              <span style={{ fontSize: '0.82rem', color: 'inherit', opacity: 0.86 }}>{exp.desc}</span>
            </button>
          ))}
        </div>

        {items.length === 0 ? (
          <EmptyState
            title="No published experiences in this category yet"
            description="Experiences published by the platform will appear here automatically. Zero sample scenarios are fabricated."
          />
        ) : (
          <div className="sa-grid-2">
            {items.map((e) => (
              <div key={e.id} className="st-post-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{e.title}</strong>
                  <StatusBadge status={e.myParticipation?.status ?? e.status} />
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>{e.summary}</p>
                <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginBottom: 10 }}>
                  Deadline: {formatDate(e.submissionDeadline)}
                </div>
                <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setActive(e)}>
                  {e.myParticipation ? 'Update Submission' : 'Open Experience'}
                </button>
              </div>
            ))}
          </div>
        )}

        {active && (
          <Modal title={active.title} onClose={() => setActive(null)}>
            <form onSubmit={(e) => void submitResponse(e)}>
              <div className="sa-field">
                <label>Team Name (optional)</label>
                <input className="sa-input" value={teamName} onChange={(e) => setTeamName(e.target.value)} />
              </div>
              <div className="sa-field" style={{ marginTop: 10 }}>
                <label>Your Solution / Reasoning</label>
                <textarea className="sa-textarea" required value={responseText} onChange={(e) => setResponseText(e.target.value)} />
              </div>
              <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 12 }}>Submit Solution</button>
            </form>
          </Modal>
        )}
      </div>
    </>
  );
}
