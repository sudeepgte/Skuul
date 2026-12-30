import { apiRequest } from '../../../school-admin/api';
import type { NotificationItem } from '../../../school-admin/types';
import { BellIcon } from '../../../teacher-portal/teacher-icons';
import type { TeacherSection } from '../../../teacher-portal/types';
import type { TeacherNavItem } from '../navigation';

export interface TeacherHeaderProps {
  activeMeta: TeacherNavItem;
  todayLabel: string;
  teacherEmail: string;
  accessToken: string;
  notifOpen: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  onToggleDrawer: () => void;
  onToggleNotif: () => void;
  onLoadNotifications: () => Promise<void>;
  onNavigateSection: (section: TeacherSection) => void;
}

export function TeacherHeader({
  activeMeta,
  todayLabel,
  teacherEmail,
  accessToken,
  notifOpen,
  notifications,
  unreadCount,
  onToggleDrawer,
  onToggleNotif,
  onLoadNotifications,
  onNavigateSection,
}: TeacherHeaderProps) {
  const teacherInitials = teacherEmail.slice(0, 2).toUpperCase();

  return (
    <header className="tp-header">
      <div className="tp-header-left">
        <button
          type="button"
          className="tp-hamburger"
          aria-label="Open navigation menu"
          onClick={onToggleDrawer}
        >
          ☰
        </button>
        <div>
          <h1>{activeMeta.label}</h1>
          <p>{activeMeta.subtitle}</p>
        </div>
      </div>

      <div className="tp-header-right">
        <span className="tp-date-pill">{todayLabel}</span>

        <div className="tn-wrap">
          <button
            type="button"
            className="tn-bell-btn"
            aria-expanded={notifOpen}
            aria-label="Toggle notifications"
            onClick={() => {
              onToggleNotif();
              void onLoadNotifications();
            }}
          >
            <BellIcon />
            <span>Notifications</span>
            {unreadCount > 0 && <span className="tn-badge">{unreadCount}</span>}
          </button>

          {notifOpen && (
            <div className="tn-dropdown" role="menu" aria-label="Notifications dropdown">
              <div className="tn-drop-head">
                <strong style={{ fontSize: '0.88rem', color: '#fff' }}>
                  Notifications {unreadCount > 0 ? `(${unreadCount} unread)` : ''}
                </strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="ti-action-btn"
                    onClick={() =>
                      void apiRequest('/notifications/read-all', accessToken, {
                        method: 'PATCH',
                      }).then(() => onLoadNotifications())
                    }
                  >
                    Mark all read
                  </button>
                  <button
                    type="button"
                    className="ti-action-btn"
                    disabled={notifications.length === 0}
                    onClick={() =>
                      void apiRequest('/notifications/clear-all', accessToken, {
                        method: 'DELETE',
                      }).then(() => onLoadNotifications())
                    }
                  >
                    Clear all
                  </button>
                </div>
              </div>
              <div className="tn-drop-list">
                {notifications.length === 0 ? (
                  <div className="ti-empty" style={{ padding: '24px 16px' }}>
                    No notifications yet.
                  </div>
                ) : (
                  notifications.slice(0, 12).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      className={`tn-drop-item ${n.isRead ? '' : 'unread'}`}
                      onClick={() => {
                        if (!n.isRead) {
                          void apiRequest(`/notifications/${n.id}/read`, accessToken, {
                            method: 'PATCH',
                          }).then(() => onLoadNotifications());
                        }
                        onToggleNotif();
                        if (n.type === 'NEW_MESSAGE') onNavigateSection('messages');
                        else if (
                          n.actionUrl?.includes('/teacher/skillfolio') ||
                          ['SKILL', 'PROJECT', 'CERTIFICATE', 'ACHIEVEMENT', 'RECOMMENDATION'].some((k) =>
                            n.type.toUpperCase().includes(k),
                          )
                        ) {
                          onNavigateSection('skillfolio');
                        } else if (n.type.toUpperCase().includes('EVENT') || n.actionUrl?.includes('/teacher/events')) {
                          onNavigateSection('events');
                        } else if (n.type.includes('CLASS')) onNavigateSection('classes');
                        else onNavigateSection('inbox');
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ fontWeight: 700, fontSize: '0.82rem' }}>{n.title}</span>
                        {!n.isRead && <span className="ti-unread-dot" style={{ marginTop: 4 }} />}
                      </div>
                      <span style={{ fontSize: '0.76rem', color: '#b4cace' }}>{n.message}</span>
                      <span style={{ fontSize: '0.68rem', color: '#8faab0', marginTop: 2 }}>
                        {new Date(n.createdAt).toLocaleString()}
                      </span>
                    </button>
                  ))
                )}
              </div>
              <div className="tn-drop-foot">
                <button
                  type="button"
                  className="ti-action-btn primary"
                  style={{ width: '100%' }}
                  onClick={() => {
                    onToggleNotif();
                    onNavigateSection('inbox');
                  }}
                >
                  View all in Inbox
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="tp-avatar" title={teacherEmail}>
          {teacherInitials}
        </div>
      </div>
    </header>
  );
}
