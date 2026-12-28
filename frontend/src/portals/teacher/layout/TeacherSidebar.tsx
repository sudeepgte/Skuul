import { NavLink } from 'react-router-dom';
import sidebarOrbs from '../../../assets/student/sidebar-orbs.jpg';
import type { SchoolSummary } from '../../../school-admin/types';
import { BrandCapIcon, SignOutIcon, TeacherNavIcon } from '../../../teacher-portal/teacher-icons';
import { TEACHER_NAV_ITEMS } from '../navigation';

export interface TeacherSidebarProps {
  teacherEmail: string;
  school: SchoolSummary | null;
  drawerOpen: boolean;
  messagesUnread: number;
  inboxUnread: number;
  onCloseDrawer: () => void;
  onSignOut: () => void;
}

export function TeacherSidebar({
  teacherEmail,
  school,
  drawerOpen,
  messagesUnread,
  inboxUnread,
  onCloseDrawer,
  onSignOut,
}: TeacherSidebarProps) {
  const teacherInitials = teacherEmail.slice(0, 2).toUpperCase();

  return (
    <aside
      className={`tp-sidebar ${drawerOpen ? 'open' : ''}`}
      aria-label="Teacher Dashboard Navigation"
    >
      <div className="tp-brand">
        <div className="tp-brand-left">
          <div className="tp-brand-mark">
            <BrandCapIcon />
          </div>
          <div>
            <div className="tp-brand-title">Skiilskuul</div>
            <div className="tp-brand-sub">Teacher Portal</div>
          </div>
        </div>
      </div>

      <nav className="tp-nav" aria-label="Teacher Portal modules">
        {TEACHER_NAV_ITEMS.map((item) => (
          <NavLink
            key={item.key}
            to={item.fullPath}
            className={({ isActive }) => `tp-nav-btn${isActive ? ' active' : ''}`}
            onClick={onCloseDrawer}
          >
            <TeacherNavIcon section={item.key} />
            <span>{item.label}</span>
            {item.key === 'messages' && messagesUnread > 0 && (
              <span className="tp-nav-badge">{messagesUnread}</span>
            )}
            {item.key === 'inbox' && inboxUnread > 0 && (
              <span className="tp-nav-badge">{inboxUnread}</span>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="tp-sidebar-orbs" aria-hidden="true">
        <img src={sidebarOrbs} alt="" />
      </div>

      <div className="tp-profile-footer">
        <div className="tp-profile-left">
          <div className="tp-avatar">{teacherInitials}</div>
          <div style={{ minWidth: 0 }}>
            <div className="tp-profile-name">{school?.name ?? 'Teacher Workspace'}</div>
            <div className="tp-profile-meta">{teacherEmail}</div>
          </div>
        </div>
        <button
          type="button"
          className="tp-signout-btn"
          onClick={onSignOut}
          aria-label="Sign out"
          title="Sign Out"
        >
          <SignOutIcon />
        </button>
      </div>
    </aside>
  );
}
