import { Route, Routes } from 'react-router-dom';
import { CompetitionSupportView } from '../../../../teacher-portal/modules/CompetitionSupportView';
import { useTeacherContext } from '../../layout/TeacherLayout';
import { TeacherNotFoundPage } from '../_shared/TeacherNotFoundPage';

function CompetitionsScreen() {
  const { accessToken, notify } = useTeacherContext();
  return <CompetitionSupportView accessToken={accessToken} onNotify={notify} />;
}

export function CompetitionsRoutes() {
  return (
    <Routes>
      <Route index element={<CompetitionsScreen />} />
      <Route path=":competitionId" element={<CompetitionsScreen />} />
      <Route
        path="*"
        element={
          <TeacherNotFoundPage
            title="Competition Page Not Found"
            backTo="/teacher/competitions"
            backLabel="Back to Competition Support"
          />
        }
      />
    </Routes>
  );
}

export default CompetitionsRoutes;
