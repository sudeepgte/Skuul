import { useState } from 'react';
import heroStudentsImg from '../../assets/landing/hero-students.jpg';
import { STUDENT_DIMENSIONS } from '../data';
import { CheckMark } from '../LandingIcons';

export function StudentExperienceSection() {
  const [activeId, setActiveId] = useState(STUDENT_DIMENSIONS[0].id);
  const current =
    STUDENT_DIMENSIONS.find((d) => d.id === activeId) ?? STUDENT_DIMENSIONS[0];

  return (
    <section className="skl-section skl-surface-teal-dark">
      <div className="skl-container">
        <div className="skl-section-head skl-reveal">
          <div className="skl-eyebrow">
            <span className="skl-dot" />
            <span>Student Experience</span>
          </div>
          <h2 className="skl-h2">
            More Than a Student.{' '}
            <span className="skl-accent">A World of Possibilities.</span>
          </h2>
          <p className="skl-lead">
            Explore the ten connected dimensions inside the Student Portal — from daily learning
            and club communities to competitions, achievements, and special interactive formats.
          </p>
        </div>

        <div className="skl-student-layout">
          <div className="skl-reveal skl-reveal-delay-1">
            <div
              style={{
                fontSize: '0.76rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.09em',
                color: '#A5D5D0',
                marginBottom: 14,
              }}
            >
              Select a student space to preview
            </div>
            <div className="skl-student-nav" role="tablist" aria-label="Student portal dimensions">
              {STUDENT_DIMENSIONS.map((dim) => (
                <button
                  key={dim.id}
                  type="button"
                  role="tab"
                  aria-selected={current.id === dim.id}
                  className={`skl-chip-btn ${current.id === dim.id ? 'is-active' : ''}`}
                  onClick={() => setActiveId(dim.id)}
                >
                  {dim.label}
                </button>
              ))}
            </div>
          </div>

          <div
            key={current.id}
            className="skl-student-canvas skl-panel-animate"
            role="tabpanel"
            aria-label={current.label}
          >
            <div className="skl-window-chrome">
              <div className="skl-window-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#E896AA' }}>
                Student Portal · {current.label}
              </div>
              <span
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: 999,
                  background: 'rgba(55, 110, 111, 0.45)',
                  color: '#CBEAE9',
                }}
              >
                {current.category}
              </span>
            </div>

            <div className="skl-student-highlight">
              <div>
                <h3 className="skl-h3">{current.title}</h3>
                <p
                  style={{
                    margin: '10px 0 0',
                    fontSize: '0.92rem',
                    lineHeight: 1.6,
                    color: '#C2D3D6',
                  }}
                >
                  {current.description}
                </p>
                <ul className="skl-student-feature-list">
                  {current.highlights.map((h) => (
                    <li key={h}>
                      <span style={{ color: '#DA7B93', flexShrink: 0 }}>
                        <CheckMark size={15} />
                      </span>
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="skl-student-photo-card">
                <img
                  src={heroStudentsImg}
                  alt="Students collaborating on digital projects and learning"
                  loading="lazy"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
