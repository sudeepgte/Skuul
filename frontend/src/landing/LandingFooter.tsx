import { LogoMark } from './icons';

export function LandingFooter() {
  return (
    <footer className="sk-footer">
      <div className="sk-container">
        <div className="sk-footer-top">
          <div>
            <a href="#top" className="sk-logo">
              <LogoMark />
              <span>Skiilskuul</span>
            </a>
            <p className="sk-footer-tagline">Learn. Compete. Grow.</p>
          </div>

          <div className="sk-footer-vsep" aria-hidden="true" />

          <div className="sk-footer-col">
            <h4>Platform</h4>
            <ul>
              <li><a href="#features">Courses</a></li>
              <li><a href="#experiences">Events</a></li>
              <li><a href="#features">Community</a></li>
              <li><a href="#platform">Leaderboard</a></li>
            </ul>
          </div>

          <div className="sk-footer-col">
            <h4>Company</h4>
            <ul>
              <li><a href="#platform">About</a></li>
              <li><a href="#join">Contact</a></li>
              <li><a href="#features">Help Center</a></li>
            </ul>
          </div>

          <div className="sk-footer-col">
            <h4>Follow Us</h4>
            <div className="sk-social-row" aria-label="Social media channels">
              <a href="#join" className="sk-social-icon" aria-label="YouTube" title="YouTube">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8C22 15.2 22 12 22 12s0-3.2-.4-4.8ZM10 15V9l5.2 3L10 15Z" />
                </svg>
              </a>
              <a href="#join" className="sk-social-icon" aria-label="Instagram" title="Instagram">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                </svg>
              </a>
              <a href="#join" className="sk-social-icon" aria-label="LinkedIn" title="LinkedIn">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M6.5 8.5A2 2 0 1 1 6.5 4.5a2 2 0 0 1 0 4ZM4.8 10h3.4v9.5H4.8V10Zm5.4 0h3.2v1.3h.1c.5-.8 1.6-1.6 3.2-1.6 3.4 0 4 2.2 4 5.1v4.7h-3.4v-4.2c0-1 0-2.3-1.4-2.3s-1.6 1.1-1.6 2.2v4.3h-3.4V10Z" />
                </svg>
              </a>
              <a href="#join" className="sk-social-icon" aria-label="Discord" title="Discord">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M19.5 6.3A15 15 0 0 0 15.8 5l-.2.4a13 13 0 0 1 3.3 1.4 13.7 13.7 0 0 0-13.8 0A13 13 0 0 1 8.4 5.4L8.2 5a15 15 0 0 0-3.7 1.3C2.1 10 1.4 13.6 1.8 17.2a15.3 15.3 0 0 0 4.6 2.3l1-1.4a9.8 9.8 0 0 1-1.5-.7l.4-.3a11 11 0 0 0 11.4 0l.4.3c-.5.3-1 .5-1.5.7l1 1.4a15.3 15.3 0 0 0 4.6-2.3c.5-4.2-.8-7.8-2.7-10.9ZM8.7 14.8c-.9 0-1.6-.8-1.6-1.8s.7-1.8 1.6-1.8 1.6.8 1.6 1.8-.7 1.8-1.6 1.8Zm6.6 0c-.9 0-1.6-.8-1.6-1.8s.7-1.8 1.6-1.8 1.6.8 1.6 1.8-.7 1.8-1.6 1.8Z" />
                </svg>
              </a>
            </div>
          </div>
        </div>

        <div className="sk-footer-bottom">
          <span>© 2026 Skiilskuul. All rights reserved.</span>
          <div className="sk-footer-legal">
            <a href="#platform">Privacy Policy</a>
            <a href="#platform">Terms of Service</a>
            <a href="#platform">Cookie Settings</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
