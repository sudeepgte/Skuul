import { useState } from 'react';
import { LandingLogoMark, MenuBars } from '../landing/LandingIcons';
import './auth.css';

export type AuthRegisterRole = 'USER' | 'TEACHER' | 'SCHOOL_ADMIN';

interface AuthHeaderProps {
  activePage: 'signin' | 'register';
  onNavigateHome: () => void;
  onNavigateSignIn: () => void;
  onNavigateRegister: (role: AuthRegisterRole) => void;
}

export function AuthHeader({
  activePage,
  onNavigateHome,
  onNavigateSignIn,
  onNavigateRegister,
}: AuthHeaderProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sk-auth-header">
      <div className="sk-auth-header-inner">
        <button type="button" className="sk-auth-brand-btn" onClick={onNavigateHome}>
          <LandingLogoMark size={36} />
          <span>
            <span className="sk-auth-brand-name">Skiilskuul</span>
            <span className="sk-auth-brand-tag">Learn · Connect · Grow</span>
          </span>
        </button>

        <nav className="sk-auth-nav" aria-label="Authentication navigation">
          <button type="button" className="sk-auth-nav-btn" onClick={onNavigateHome}>
            Home
          </button>
          <div className="sk-dropdown-wrap">
            <button
              type="button"
              className={`sk-auth-nav-btn ${activePage === 'register' ? 'active' : ''}`}
              aria-expanded={dropdownOpen}
              onClick={() => setDropdownOpen((o) => !o)}
            >
              Register ▾
            </button>
            {dropdownOpen && (
              <div className="sk-dropdown-menu" role="menu">
                <button
                  type="button"
                  className="sk-dropdown-item"
                  onClick={() => {
                    setDropdownOpen(false);
                    onNavigateRegister('USER');
                  }}
                >
                  Student
                </button>
                <button
                  type="button"
                  className="sk-dropdown-item"
                  onClick={() => {
                    setDropdownOpen(false);
                    onNavigateRegister('TEACHER');
                  }}
                >
                  Teacher
                </button>
                <button
                  type="button"
                  className="sk-dropdown-item"
                  onClick={() => {
                    setDropdownOpen(false);
                    onNavigateRegister('SCHOOL_ADMIN');
                  }}
                >
                  School Admin
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            className="sk-btn-purple"
            style={{ height: 40, padding: '0 20px', fontSize: '0.86rem' }}
            onClick={onNavigateSignIn}
          >
            Login
          </button>
        </nav>

        <button
          type="button"
          className="sk-auth-hamburger"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((o) => !o)}
        >
          <MenuBars open={mobileOpen} />
        </button>
      </div>

      {mobileOpen && (
        <div className="sk-auth-mobile-drawer">
          <button
            type="button"
            className="sk-auth-nav-btn"
            style={{ textAlign: 'left' }}
            onClick={() => {
              setMobileOpen(false);
              onNavigateHome();
            }}
          >
            Home
          </button>
          <button
            type="button"
            className="sk-auth-nav-btn"
            style={{ textAlign: 'left' }}
            onClick={() => {
              setMobileOpen(false);
              onNavigateRegister('USER');
            }}
          >
            Register as Student
          </button>
          <button
            type="button"
            className="sk-auth-nav-btn"
            style={{ textAlign: 'left' }}
            onClick={() => {
              setMobileOpen(false);
              onNavigateRegister('TEACHER');
            }}
          >
            Register as Teacher
          </button>
          <button
            type="button"
            className="sk-auth-nav-btn"
            style={{ textAlign: 'left' }}
            onClick={() => {
              setMobileOpen(false);
              onNavigateRegister('SCHOOL_ADMIN');
            }}
          >
            Register School
          </button>
          <button
            type="button"
            className="sk-btn-purple"
            onClick={() => {
              setMobileOpen(false);
              onNavigateSignIn();
            }}
          >
            Login
          </button>
        </div>
      )}
    </header>
  );
}
