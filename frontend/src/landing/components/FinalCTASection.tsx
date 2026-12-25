import type { LandingRegisterRole } from '../data';
import { ArrowRight } from '../LandingIcons';

interface FinalCTASectionProps {
  onNavigateRegister: (role: LandingRegisterRole) => void;
}

export function FinalCTASection({ onNavigateRegister }: FinalCTASectionProps) {
  const scrollTop = () => {
    const el = document.getElementById('ecosystem');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section className="skl-section skl-surface-blue" style={{ paddingTop: 64, paddingBottom: 80 }}>
      <div className="skl-container">
        <div className="skl-final-cta skl-reveal">
          <div className="skl-eyebrow">
            <span className="skl-dot" />
            <span>Start Your Journey</span>
          </div>
          <h2 className="skl-display" style={{ fontSize: 'clamp(2.1rem, 4.4vw, 3.55rem)' }}>
            Your Potential Has No <span className="skl-accent">Classroom Boundaries.</span>
          </h2>
          <p className="skl-lead" style={{ marginInline: 'auto' }}>
            Whether you are a student discovering your strengths, a teacher mentoring your classes,
            or a school building a connected campus community — Skiilskuul brings every opportunity
            together.
          </p>

          <div className="skl-final-cta-actions">
            <button
              type="button"
              className="skl-btn skl-btn-primary skl-btn-lg"
              onClick={() => onNavigateRegister('USER')}
            >
              <span>Get Started</span>
              <ArrowRight size={18} />
            </button>
            <button
              type="button"
              className="skl-btn skl-btn-ghost skl-btn-lg"
              onClick={scrollTop}
            >
              Explore the Platform
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
