import { useState } from 'react';
import { PASSPORT_SECTIONS } from '../data';
import { ShieldOutline } from '../LandingIcons';

type PassportKey = keyof typeof PASSPORT_SECTIONS;

export function TalentPassportSection() {
  const [tab, setTab] = useState<PassportKey>('skills');
  const active = PASSPORT_SECTIONS[tab];

  return (
    <section className="skl-section skl-surface-soft-panel">
      <div className="skl-container skl-passport-grid">
        <div className="skl-reveal">
          <div className="skl-eyebrow">
            <span className="skl-dot" />
            <span>Talent Passport</span>
          </div>
          <h2 className="skl-h2">
            Every Talent <span className="skl-accent">Deserves to Be Seen.</span>
          </h2>
          <p className="skl-lead">
            Give every learner a structured, evolving portfolio that brings together skills,
            projects, club participation, competition history, and verified achievements beyond
            report cards.
          </p>
          <p
            style={{
              marginTop: 18,
              fontSize: '0.84rem',
              color: '#A5D5D0',
              fontStyle: 'italic',
            }}
          >
            Illustrative structure preview — real Talent Passports populate strictly from each
            student&apos;s verified school and platform records.
          </p>
        </div>

        <div className="skl-passport-book skl-reveal skl-reveal-delay-1">
          <div className="skl-passport-top">
            <div>
              <div className="skl-passport-label">Skiilskuul Talent Passport</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: 4 }}>
                Student Portfolio Preview
              </div>
              <div style={{ fontSize: '0.8rem', color: '#C2D3D6', marginTop: 2 }}>
                Verified School Identity · Privacy Controls Enabled
              </div>
            </div>
            <span
              className="skl-passport-seal"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <ShieldOutline />
              Verified Model
            </span>
          </div>

          <div className="skl-passport-tabs" role="tablist" aria-label="Talent Passport sections">
            {(Object.keys(PASSPORT_SECTIONS) as PassportKey[]).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`skl-passport-tab ${tab === key ? 'is-active' : ''}`}
                onClick={() => setTab(key)}
              >
                {PASSPORT_SECTIONS[key].label}
              </button>
            ))}
          </div>

          <div key={tab} className="skl-passport-panel skl-panel-animate" role="tabpanel" aria-label={active.label}>
            {active.rows.map((row) => (
              <div key={row.title} className="skl-passport-row">
                <div>
                  <div style={{ fontWeight: 700, color: '#F4F8F8' }}>{row.title}</div>
                  <div style={{ fontSize: '0.76rem', color: '#C2D3D6' }}>{row.meta}</div>
                </div>
                <span
                  style={{
                    padding: '4px 10px',
                    borderRadius: 999,
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    background: 'rgba(218, 123, 147, 0.22)',
                    color: '#F3C7D3',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {row.badge}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
