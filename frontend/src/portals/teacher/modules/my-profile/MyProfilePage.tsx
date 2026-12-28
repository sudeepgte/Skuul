import { TeacherMyProfileView } from '../../../../teacher-portal/modules/TeacherMyProfileView';
import { useTeacherContext } from '../../layout/TeacherLayout';

export function MyProfilePage() {
  const { accessToken, notify } = useTeacherContext();
  return <TeacherMyProfileView accessToken={accessToken} onNotify={notify} />;
}

export default MyProfilePage;
