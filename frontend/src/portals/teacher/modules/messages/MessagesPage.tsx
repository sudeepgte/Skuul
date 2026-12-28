import { TeacherMessagesView } from '../../../../teacher-portal/modules/TeacherMessagesView';
import { useTeacherContext } from '../../layout/TeacherLayout';

export function MessagesPage() {
  const { accessToken, notify, setMessagesUnread } = useTeacherContext();
  return (
    <TeacherMessagesView
      accessToken={accessToken}
      onNotify={notify}
      onUnreadChange={setMessagesUnread}
    />
  );
}

export default MessagesPage;
