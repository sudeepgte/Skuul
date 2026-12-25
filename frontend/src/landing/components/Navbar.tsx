import { useState } from 'react';
import { NAV_ITEMS, type LandingRegisterRole } from '../data';
import { useActiveSection, useScrolled } from '../hooks/useScrollReveal';
import { ArrowRight, LandingLogoMark, MenuBars } from '../LandingIcons';

interface NavbarProps {
  onNavigateSignIn: () => void;
  onNavigateRegister: (role: LandingRegisterRole) => void;
}

const SECTION_IDS = NAV_ITEMS.map((item) => item.id);

export function Navbar({ onNavigateSignIn, onNavigateRegister }: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const scrolled = useScrolled(24);
  const activeId = useActiveSection(SECTION_IDS);

  const handleAnchor = (href: string) => {
    setMenuOpen(false);
    const id = href.replace('#', '');
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <header className={`skl-header ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="skl-container skl-nav-inner">
        <a
          href="#home"
          className="skl-brand"
          onClick={(e) => {
            e.preventDefault();
            handleAnchor('#home');
          }}
        >
          <LandingLogoMark size={36} />
          <span className="skl-brand-text">
            <span className="skl-brand-name">Skiilskuul</span>
            <span className="skl-brand-tag">Learn · Connect · Grow</span>
          </span>
        </a>

        <nav className="skl-nav-links" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.id}
              href={item.href}
              className={`skl-nav-link ${activeId === item.id ? 'is-active' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                handleAnchor(item.href);
              }}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="skl-nav-actions">
          <button
            type="button"
            className="skl-btn skl-btn-ghost skl-btn-sm"
            onClick={onNavigateSignIn}
          >
            Login
          </button>
          <button
            type="button"
            className="skl-btn skl-btn-primary skl-btn-sm"
            onClick={() => onNavigateRegister('USER')}
          >
            <span>Get Started</span>
            <ArrowRight size={15} />
          </button>
        </div>

        <button
          type="button"
          className="skl-hamburger"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
        >
          <MenuBars open={menuOpen} />
        </button>
      </div>

      <div className={`skl-mobile-menu ${menuOpen ? 'is-open' : ''}`} aria-label="Mobile navigation">
        {NAV_ITEMS.map((item) => (
          <a
            key={item.id}
            href={item.href}
            className={`skl-nav-link ${activeId === item.id ? 'is-active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              handleAnchor(item.href);
            }}
          >
            {item.label}
          </a>
        ))}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
          <button
            type="button"
            className="skl-btn skl-btn-ghost"
            onClick={() => {
              setMenuOpen(false);
              onNavigateSignIn();
            }}
          >
            Login
          </button>
          <button
            type="button"
            className="skl-btn skl-btn-primary"
            onClick={() => {
              setMenuOpen(false);
              onNavigateRegister('USER');
            }}
          >
            <span>Get Started</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}
