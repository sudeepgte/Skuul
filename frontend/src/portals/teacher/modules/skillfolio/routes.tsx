import { Route, Routes } from 'react-router-dom';
import { TeacherSkillfolioView } from '../../../../teacher-portal/modules/TeacherSkillfolioView';
import { useTeacherContext } from '../../layout/TeacherLayout';
import { TeacherNotFoundPage } from '../_shared/TeacherNotFoundPage';

function TeacherSkillfolioScreen() {
  const { accessToken, notify } = useTeacherContext();
  return <TeacherSkillfolioView accessToken={accessToken} onNotify={notify} />;
}

export function TeacherSkillfolioRoutes() {
  return (
    <Routes>
      <Route index element={<TeacherSkillfolioScreen />} />
      <Route
        path="*"
        element={
          <TeacherNotFoundPage
            title="Skillfolio Page Not Found"
            backTo="/teacher/skillfolio"
            backLabel="Back to Skillfolio"
          />
        }
      />
    </Routes>
  );
}

export default TeacherSkillfolioRoutes;
