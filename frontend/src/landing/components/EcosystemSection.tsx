import { useState } from 'react';
import roleSchoolImg from '../../assets/landing/role-school.jpg';
import roleStudentImg from '../../assets/landing/role-student.jpg';
import roleTeacherImg from '../../assets/landing/role-teacher.jpg';
import { ECOSYSTEM_ROLES, type LandingRegisterRole } from '../data';
import { ArrowRight, CheckMark, ShieldOutline } from '../LandingIcons';

interface EcosystemSectionProps {
  onNavigateRegister: (role: LandingRegisterRole) => void;
  onNavigateSignIn: () => void;
}

const ROLE_IMAGES = {
  student: { src: roleStudentImg, alt: 'Student smiling in school campus environment' },
  teacher: { src: roleTeacherImg, alt: 'Teacher guiding and mentoring students' },
  'school-admin': { src: roleSchoolImg, alt: 'Modern school building campus' },
  'super-admin': { src: roleSchoolImg, alt: 'Institutional platform governance view' },
} as const;

export function EcosystemSection({
  onNavigateRegister,
  onNavigateSignIn,
}: EcosystemSectionProps) {
  const [activeRoleId, setActiveRoleId] = useState<(typeof ECOSYSTEM_ROLES)[number]['id']>('student');
  const activeRole =
    ECOSYSTEM_ROLES.find((r) => r.id === activeRoleId) ?? ECOSYSTEM_ROLES[0];
  const img = ROLE_IMAGES[activeRole.id];

  return (
    <section id="ecosystem" className="skl-section skl-surface-blue">
      <div className="skl-container">
        <div className="skl-section-head skl-reveal">
          <div className="skl-eyebrow">
            <span className="skl-dot" />
            <span>The Skiilskuul Ecosystem</span>
          </div>
          <h2 className="skl-h2">
            One Platform. <span className="skl-accent">Four Connected Experiences.</span>
          </h2>
          <p className="skl-lead">
            Every role operates on shared, permission-scoped school records so academics, clubs,
            events, and achievements stay connected without duplication.
          </p>
        </div>

        <div className="skl-role-tabs skl-reveal" role="tablist" aria-label="Platform roles">
          {ECOSYSTEM_ROLES.map((role) => (
            <button
              key={role.id}
              type="button"
              role="tab"
              aria-selected={activeRole.id === role.id}
              className={`skl-role-tab ${activeRole.id === role.id ? 'is-active' : ''}`}
              onClick={() => setActiveRoleId(role.id)}
            >
              <span className="skl-role-tab-label">{role.label}</span>
              <span className="skl-role-tab-sub">{role.tagline}</span>
            </button>
          ))}
        </div>

        <div
          key={activeRole.id}
          className="skl-role-stage skl-panel-animate"
          data-tone={activeRole.tone}
          role="tabpanel"
          aria-label={`${activeRole.label} experience details`}
        >
          <div>
            <div className="skl-eyebrow skl-eyebrow-teal" style={{ marginBottom: 14 }}>
              <span className="skl-dot skl-dot-teal" />
              <span>{activeRole.label} Space</span>
            </div>
            <h3 className="skl-h2" style={{ fontSize: 'clamp(1.6rem, 2.8vw, 2.25rem)' }}>
              {activeRole.label}: {activeRole.tagline}
            </h3>
            <p className="skl-lead" style={{ marginTop: 12, fontSize: '0.98rem' }}>
              {activeRole.description}
            </p>

            <ul className="skl-role-checklist">
              {activeRole.capabilities.map((cap) => (
                <li key={cap}>
                  <span style={{ color: '#DA7B93', flexShrink: 0 }}>
                    <CheckMark size={15} />
                  </span>
                  <span>{cap}</span>
                </li>
              ))}
            </ul>

            {activeRole.registerRole && activeRole.ctaLabel ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                <button
                  type="button"
                  className="skl-btn skl-btn-primary"
                  onClick={() => onNavigateRegister(activeRole.registerRole!)}
                >
                  <span>{activeRole.ctaLabel}</span>
                  <ArrowRight size={16} />
                </button>
                <button
                  type="button"
                  className="skl-btn skl-btn-ghost"
                  onClick={onNavigateSignIn}
                >
                  Login
                </button>
              </div>
            ) : (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  fontSize: '0.88rem',
                  color: '#C2D3D6',
                  padding: '12px 16px',
                  borderRadius: 14,
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                }}
              >
                <ShieldOutline />
                <span>{activeRole.accessNote}</span>
              </div>
            )}
          </div>

          <div className="skl-role-preview">
            <div className="skl-role-preview-bar">
              <span>{activeRole.previewBar}</span>
              <span>RBAC Protected</span>
            </div>
            <img src={img.src} alt={img.alt} className="skl-role-preview-img" loading="lazy" />
            <div className="skl-role-preview-grid">
              {activeRole.previewStats.map((stat) => (
                <div key={stat.label} className="skl-mini-stat">
                  <div className="skl-mini-stat-label">{stat.label}</div>
                  <div className="skl-mini-stat-val">{stat.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
