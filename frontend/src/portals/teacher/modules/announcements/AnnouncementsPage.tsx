import { AnnouncementsView } from '../../../../teacher-portal/modules/AnnouncementsView';
import { useTeacherContext } from '../../layout/TeacherLayout';

export function AnnouncementsPage() {
  const { accessToken, notify } = useTeacherContext();
  return <AnnouncementsView accessToken={accessToken} onNotify={notify} />;
}

export default AnnouncementsPage;
