import { Route, Routes } from 'react-router-dom';
import { ClubManagementView } from '../../../../teacher-portal/modules/ClubManagementView';
import { useTeacherContext } from '../../layout/TeacherLayout';
import { TeacherNotFoundPage } from '../_shared/TeacherNotFoundPage';

function ClubsScreen() {
  const { accessToken, notify } = useTeacherContext();
  return <ClubManagementView accessToken={accessToken} onNotify={notify} />;
}

export function ClubsRoutes() {
  return (
    <Routes>
      <Route index element={<ClubsScreen />} />
      <Route path=":clubId" element={<ClubsScreen />} />
      <Route
        path="*"
        element={
          <TeacherNotFoundPage
            title="Club Page Not Found"
            backTo="/teacher/clubs"
            backLabel="Back to Club Management"
          />
        }
      />
    </Routes>
  );
}

export default ClubsRoutes;
