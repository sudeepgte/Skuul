import heroCampusImg from '../../assets/landing/skl-hero-campus.jpg';
import type { LandingRegisterRole } from '../data';
import { ArrowRight } from '../LandingIcons';

interface HeroSectionProps {
  onNavigateRegister: (role: LandingRegisterRole) => void;
}

const HIGHLIGHT_TILES = [
  { label: 'Learning Hub', val: 'Structured', sub: 'Resources, Tasks & Quizzes', tone: 'skl-tile-pink-soft' },
  { label: 'Competitions', val: 'Arena', sub: 'Individual & Team Entries', tone: 'skl-tile-teal' },
  { label: 'School Events', val: 'Campus', sub: 'School & Inter-School', tone: 'skl-tile-pink' },
  { label: 'Clubs & Groups', val: 'Active', sub: 'Teacher-Led Communities', tone: 'skl-tile-dark-teal' },
  { label: 'Achievements', val: 'Verified', sub: 'Talent Passport Ready', tone: 'skl-tile-mint' },
] as const;

export function HeroSection({ onNavigateRegister }: HeroSectionProps) {
  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section id="home" className="skl-hero">
      <div className="skl-container">
        <div className="skl-hero-banner">
          <div className="skl-hero-grid">
            <div className="skl-reveal is-visible">
              <div className="skl-eyebrow">
                <span className="skl-dot" />
                <span>Learn · Connect · Grow</span>
              </div>

              <h1 className="skl-display">
                One Campus.
                <br />
                Every <span className="skl-accent">Talent.</span>
                <br />
                Endless Possibilities.
              </h1>

              <p className="skl-lead">
                An ecosystem where students learn beyond classrooms, discover their strengths,
                build meaningful connections, and turn their potential into opportunities.
              </p>

              <div className="skl-hero-ctas">
                <button
                  type="button"
                  className="skl-btn skl-btn-primary skl-btn-lg"
                  onClick={() => scrollTo('ecosystem')}
                >
                  <span>Explore Skiilskuul</span>
                  <ArrowRight size={18} />
                </button>
                <button
                  type="button"
                  className="skl-btn skl-btn-ghost skl-btn-lg"
                  onClick={() => onNavigateRegister('USER')}
                >
                  Join the Ecosystem
                </button>
              </div>

              <div className="skl-hero-pills">
                <span className="skl-hero-chip">4 Connected Roles</span>
                <span className="skl-hero-chip">Talent Passport</span>
                <span className="skl-hero-chip">Shared School Records</span>
              </div>
            </div>

            <div className="skl-hero-visual skl-reveal is-visible skl-reveal-delay-1">
              <div className="skl-orb-pink skl-orb-float" aria-hidden="true" />
              <div className="skl-orb-teal" aria-hidden="true" />
              <div className="skl-hero-frame">
                <img
                  src={heroCampusImg}
                  alt="Diverse students collaborating on tablets and notebooks in a modern campus study lounge"
                  loading="eager"
                />
                <div className="skl-hero-scrim" aria-hidden="true" />
                <div className="skl-hero-caption">
                  <div>
                    <div className="skl-hero-caption-title">Unified Campus Ecosystem</div>
                    <div className="skl-hero-caption-sub">
                      Students · Teachers · School Admin · Super Admin
                    </div>
                  </div>
                  <span
                    style={{
                      padding: '5px 11px',
                      borderRadius: 999,
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      background: '#376E6F',
                      color: '#FFFFFF',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Connected
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="skl-tile-strip skl-reveal is-visible">
          {HIGHLIGHT_TILES.map((tile) => (
            <button
              key={tile.label}
              type="button"
              className={`skl-accent-tile ${tile.tone}`}
              style={{ textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit' }}
              onClick={() => scrollTo('ecosystem')}
            >
              <span className="skl-tile-label">{tile.label}</span>
              <span className="skl-tile-val">{tile.val}</span>
              <span className="skl-tile-sub">{tile.sub}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
