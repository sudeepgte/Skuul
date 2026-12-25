import { LEARNING_STEPS } from '../data';

export function LearningGrowthSection() {
  return (
    <section className="skl-section skl-surface-blue">
      <div className="skl-container skl-journey-grid">
        <div className="skl-reveal" style={{ position: 'sticky', top: 108 }}>
          <div className="skl-eyebrow skl-eyebrow-teal">
            <span className="skl-dot skl-dot-teal" />
            <span>Learning &amp; Growth</span>
          </div>
          <h2 className="skl-h2">
            Learning Doesn&apos;t Stop <span className="skl-accent">at the Classroom.</span>
          </h2>
          <p className="skl-lead">
            Follow a transparent, teacher-guided journey from study resources and assignments to
            verified achievement recognition — every step powered by shared school records.
          </p>
          <div
            style={{
              marginTop: 28,
              padding: '18px 20px',
              borderRadius: 18,
              background: 'rgba(28, 51, 52, 0.65)',
              border: '1px solid rgba(165, 213, 208, 0.25)',
              fontSize: '0.88rem',
              color: '#C2D3D6',
            }}
          >
            <strong style={{ color: '#FFF7F8', display: 'block', marginBottom: 4 }}>
              Human Guidance at the Center
            </strong>
            Marks, feedback, and verification decisions are owned by approved teachers and
            authorised school staff — preserving trust and academic integrity.
          </div>
        </div>

        <div className="skl-journey-steps skl-reveal skl-reveal-delay-1">
          {LEARNING_STEPS.map((step) => (
            <div key={step.num} className="skl-journey-step">
              <span className="skl-journey-marker" aria-hidden="true" />
              <span className="skl-journey-num">Step {step.num}</span>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
