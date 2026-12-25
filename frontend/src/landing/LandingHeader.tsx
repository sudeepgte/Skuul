import { useState } from 'react';
import { ArrowRightIcon, LogoMark, MenuIcon, SearchIcon } from './icons';

export interface LandingHeaderProps {
  onNavigateSignIn: () => void;
  onNavigateRegister: (role: 'USER' | 'TEACHER' | 'SCHOOL_ADMIN') => void;
  onOpenSearch: () => void;
}

const NAV_ITEMS = [
  { label: 'Home', href: '#top', active: true },
  { label: 'Courses', href: '#features', active: false },
  { label: 'Events', href: '#experiences', active: false },
  { label: 'Community', href: '#features', active: false },
  { label: 'Leaderboard', href: '#platform', active: false },
  { label: 'About', href: '#join', active: false },
];

export function LandingHeader({
  onNavigateSignIn,
  onNavigateRegister,
  onOpenSearch,
}: LandingHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sk-header">
      <div className="sk-container sk-header-inner">
        <a href="#top" className="sk-logo">
          <LogoMark />
          <span>Skiilskuul</span>
        </a>

        <nav className="sk-nav-center" aria-label="Primary landing navigation">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className={`sk-nav-link ${item.active ? 'active' : ''}`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="sk-header-actions">
          <button
            type="button"
            className="sk-icon-btn"
            aria-label="Search Skiilskuul"
            onClick={onOpenSearch}
          >
            <SearchIcon />
          </button>
          <button type="button" className="sk-btn-outline" onClick={onNavigateSignIn}>
            Sign In
          </button>
          <button
            type="button"
            className="sk-btn-dark"
            onClick={() => onNavigateRegister('USER')}
          >
            <span>Get Started</span>
            <ArrowRightIcon size={16} />
          </button>
        </div>

        <button
          type="button"
          className="sk-icon-btn sk-hamburger"
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
        >
          <MenuIcon />
        </button>
      </div>

      <div className={`sk-mobile-drawer ${menuOpen ? 'open' : ''}`}>
        {NAV_ITEMS.map((item) => (
          <a
            key={item.label}
            href={item.href}
            className={`sk-nav-link ${item.active ? 'active' : ''}`}
            onClick={() => setMenuOpen(false)}
          >
            {item.label}
          </a>
        ))}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
          <button
            type="button"
            className="sk-btn-outline"
            onClick={() => {
              setMenuOpen(false);
              onOpenSearch();
            }}
          >
            Search Skiilskuul
          </button>
          <button
            type="button"
            className="sk-btn-outline"
            onClick={() => {
              setMenuOpen(false);
              onNavigateSignIn();
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className="sk-btn-dark"
            style={{ justifyContent: 'center' }}
            onClick={() => {
              setMenuOpen(false);
              onNavigateRegister('USER');
            }}
          >
            <span>Get Started</span>
            <ArrowRightIcon size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}
