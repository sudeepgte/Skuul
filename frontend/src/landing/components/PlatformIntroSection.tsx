import { OLD_VS_NEW } from '../data';
import { CheckMark, MinusMark } from '../LandingIcons';

export function PlatformIntroSection() {
  return (
    <section id="about" className="skl-section skl-surface-teal-dark">
      <div className="skl-container">
        <div className="skl-section-head skl-reveal">
          <div className="skl-eyebrow skl-eyebrow-teal">
            <span className="skl-dot skl-dot-teal" />
            <span>Why a Unified Campus</span>
          </div>
          <h2 className="skl-h2">
            A New Way to <span className="skl-accent">Experience Education.</span>
          </h2>
          <p className="skl-lead">
            Education is more than classrooms, marks, and examinations. Every student carries
            talent, creativity, interests, and potential. Skiilskuul replaces fragmented school
            workflows with one connected digital ecosystem.
          </p>
        </div>

        <div className="skl-intro-grid">
          <article className="skl-compare-panel skl-compare-old skl-reveal skl-reveal-delay-1">
            <span
              className="skl-compare-tag"
              style={{ background: 'rgba(255, 255, 255, 0.1)', color: '#C2D3D6' }}
            >
              Disconnected Reality
            </span>
            <h3 className="skl-h3">Fragmented Tools &amp; Missed Potential</h3>
            <ul className="skl-compare-list">
              {OLD_VS_NEW.traditional.map((item) => (
                <li key={item}>
                  <span style={{ color: '#9BB3B7', marginTop: 2, flexShrink: 0 }}>
                    <MinusMark size={16} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>

          <article className="skl-compare-panel skl-compare-new skl-reveal skl-reveal-delay-2">
            <span
              className="skl-compare-tag"
              style={{ background: '#DA7B93', color: '#1F1216' }}
            >
              The Skiilskuul Ecosystem
            </span>
            <h3 className="skl-h3">Learning, Talent &amp; Recognition Together</h3>
            <ul className="skl-compare-list">
              {OLD_VS_NEW.skiilskuul.map((item) => (
                <li key={item}>
                  <span style={{ color: '#DA7B93', marginTop: 2, flexShrink: 0 }}>
                    <CheckMark size={16} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>
      </div>
    </section>
  );
}
