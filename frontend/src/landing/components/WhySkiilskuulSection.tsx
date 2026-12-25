import { WHY_ITEMS } from '../data';

export function WhySkiilskuulSection() {
  return (
    <section className="skl-section skl-surface-soft-panel">
      <div className="skl-container">
        <div className="skl-section-head skl-reveal">
          <div className="skl-eyebrow skl-eyebrow-teal">
            <span className="skl-dot skl-dot-teal" />
            <span>Why Skiilskuul</span>
          </div>
          <h2 className="skl-h2">
            Built Around the <span className="skl-accent">Potential of Every Student.</span>
          </h2>
          <p className="skl-lead">
            Designed for schools that want learning, student growth, participation, and credible
            recognition to reinforce one another.
          </p>
        </div>

        <div className="skl-why-grid skl-reveal">
          {WHY_ITEMS.map((item) => (
            <article key={item.num} className="skl-why-item">
              <span className="skl-why-num">{item.num}</span>
              <h3 className="skl-h3" style={{ fontSize: '1.18rem' }}>
                {item.title}
              </h3>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.91rem',
                  color: '#C2D3D6',
                  lineHeight: 1.6,
                }}
              >
                {item.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
