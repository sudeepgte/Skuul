import { StudentProgressView } from '../../../../teacher-portal/modules/StudentProgressView';
import { useTeacherContext } from '../../layout/TeacherLayout';

export function StudentProgressPage() {
  const { accessToken, notify } = useTeacherContext();
  return <StudentProgressView accessToken={accessToken} onNotify={notify} />;
}

export default StudentProgressPage;
