import { TeacherInboxView } from '../../../../teacher-portal/modules/TeacherInboxView';
import { useTeacherContext } from '../../layout/TeacherLayout';

export function InboxPage() {
  const { accessToken, navigateToSection, notify, setInboxUnread } = useTeacherContext();
  return (
    <TeacherInboxView
      accessToken={accessToken}
      onNavigate={navigateToSection}
      onNotify={notify}
      onUnreadChange={setInboxUnread}
    />
  );
}

export default InboxPage;
