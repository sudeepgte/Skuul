import { NAV_ITEMS, type LandingRegisterRole } from '../data';
import { LandingLogoMark } from '../LandingIcons';

interface FooterProps {
  onNavigateSignIn: () => void;
  onNavigateRegister: (role: LandingRegisterRole) => void;
}

export function Footer({ onNavigateSignIn, onNavigateRegister }: FooterProps) {
  const scrollTo = (href: string) => {
    const id = href.replace('#', '');
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <footer className="skl-footer">
      <div className="skl-container">
        <div className="skl-footer-grid">
          <div>
            <a
              href="#home"
              className="skl-brand"
              onClick={(e) => {
                e.preventDefault();
                scrollTo('#home');
              }}
            >
              <LandingLogoMark size={36} />
              <span className="skl-brand-text">
                <span className="skl-brand-name">Skiilskuul</span>
                <span className="skl-brand-tag">Learn · Connect · Grow</span>
              </span>
            </a>
            <p
              style={{
                margin: '16px 0 0',
                fontSize: '0.9rem',
                color: '#C2D3D6',
                maxWidth: '38ch',
                lineHeight: 1.6,
              }}
            >
              A unified digital ecosystem connecting students, teachers, and schools for learning,
              talent discovery, participation, and verified recognition.
            </p>
          </div>

          <div>
            <h4>Navigation</h4>
            <ul>
              {NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <a
                    href={item.href}
                    onClick={(e) => {
                      e.preventDefault();
                      scrollTo(item.href);
                    }}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4>Get Started</h4>
            <ul>
              <li>
                <button
                  type="button"
                  className="skl-footer-link-btn"
                  onClick={() => onNavigateRegister('USER')}
                >
                  Student Registration
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className="skl-footer-link-btn"
                  onClick={() => onNavigateRegister('TEACHER')}
                >
                  Teacher Registration
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className="skl-footer-link-btn"
                  onClick={() => onNavigateRegister('SCHOOL_ADMIN')}
                >
                  School Registration
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4>Account</h4>
            <ul>
              <li>
                <button type="button" className="skl-footer-link-btn" onClick={onNavigateSignIn}>
                  Login
                </button>
              </li>
              <li>
                <a
                  href="#ecosystem"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollTo('#ecosystem');
                  }}
                >
                  Role Overview
                </a>
              </li>
              <li>
                <a
                  href="#experiences"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollTo('#experiences');
                  }}
                >
                  Special Experiences
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="skl-footer-bottom">
          <span>© 2026 Skiilskuul. All rights reserved.</span>
          <span>Education · Talent Discovery · Connected School Ecosystem</span>
        </div>
      </div>
    </footer>
  );
}
