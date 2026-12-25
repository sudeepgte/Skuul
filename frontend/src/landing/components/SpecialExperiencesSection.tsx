import { useState } from 'react';
import vrStudentImg from '../../assets/landing/vr-student.jpg';
import { SPECIAL_EXPERIENCES, type LandingRegisterRole } from '../data';
import { ArrowRight, CheckMark } from '../LandingIcons';

interface SpecialExperiencesSectionProps {
  onNavigateRegister: (role: LandingRegisterRole) => void;
}

export function SpecialExperiencesSection({
  onNavigateRegister,
}: SpecialExperiencesSectionProps) {
  const [selectedId, setSelectedId] = useState<(typeof SPECIAL_EXPERIENCES)[number]['id']>(
    SPECIAL_EXPERIENCES[0].id,
  );
  const currentIndex = Math.max(
    0,
    SPECIAL_EXPERIENCES.findIndex((e) => e.id === selectedId),
  );
  const current = SPECIAL_EXPERIENCES[currentIndex] ?? SPECIAL_EXPERIENCES[0];

  return (
    <section id="experiences" className="skl-section skl-surface-teal-dark">
      <div className="skl-container">
        <div className="skl-section-head skl-reveal">
          <div className="skl-eyebrow">
            <span className="skl-dot" />
            <span>Special Experiences</span>
          </div>
          <h2 className="skl-h2">
            Experiences <span className="skl-accent">Beyond the Ordinary.</span>
          </h2>
          <p className="skl-lead">
            Four distinct interactive formats built into Skiilskuul to spark teamwork, career
            curiosity, creative problem solving, and reasoned decision making.
          </p>
        </div>

        <div
          className="skl-exp-selector skl-reveal"
          role="tablist"
          aria-label="Special experience formats"
        >
          {SPECIAL_EXPERIENCES.map((exp, idx) => (
            <button
              key={exp.id}
              type="button"
              role="tab"
              data-card={idx}
              aria-selected={current.id === exp.id}
              className={`skl-exp-tile ${current.id === exp.id ? 'is-active' : ''}`}
              onClick={() => setSelectedId(exp.id)}
            >
              <span className="skl-exp-index">EXPERIENCE {exp.index}</span>
              <span style={{ fontSize: '1.02rem', fontWeight: 800, lineHeight: 1.25 }}>
                {exp.title}
              </span>
              <span style={{ fontSize: '0.78rem', opacity: 0.85 }}>{exp.focus}</span>
            </button>
          ))}
        </div>

        <div key={current.id} className="skl-exp-stage skl-panel-animate" role="tabpanel" aria-label={current.title}>
          <div>
            <div className="skl-eyebrow skl-eyebrow-teal" style={{ marginBottom: 14 }}>
              <span className="skl-dot skl-dot-teal" />
              <span>{current.focus}</span>
            </div>
            <h3 className="skl-h2" style={{ fontSize: 'clamp(1.6rem, 2.8vw, 2.25rem)' }}>
              {current.title}
            </h3>
            <p className="skl-lead" style={{ marginTop: 12, fontSize: '0.98rem' }}>
              {current.summary}
            </p>
            <ul className="skl-student-feature-list" style={{ marginTop: 20, marginBottom: 24 }}>
              {current.traits.map((trait) => (
                <li key={trait}>
                  <span style={{ color: '#DA7B93', flexShrink: 0 }}>
                    <CheckMark size={15} />
                  </span>
                  <span>{trait}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="skl-btn skl-btn-primary"
              onClick={() => onNavigateRegister('USER')}
            >
              <span>Join as Student to Participate</span>
              <ArrowRight size={16} />
            </button>
          </div>

          <div className="skl-exp-stage-img">
            <img
              src={vrStudentImg}
              alt="Student engaged in an interactive immersive learning experience"
              loading="lazy"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
