import { TeacherEventsView } from '../../../../teacher-portal/modules/TeacherEventsView';
import { useTeacherContext } from '../../layout/TeacherLayout';

export function EventsPage() {
  const { accessToken, notify } = useTeacherContext();
  return <TeacherEventsView accessToken={accessToken} onNotify={notify} />;
}

export default EventsPage;
