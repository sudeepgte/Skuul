import { Route, Routes } from 'react-router-dom';
import { AchievementVerificationView } from '../../../../teacher-portal/modules/AchievementVerificationView';
import { useTeacherContext } from '../../layout/TeacherLayout';
import { TeacherNotFoundPage } from '../_shared/TeacherNotFoundPage';

function AchievementsScreen() {
  const { accessToken, notify } = useTeacherContext();
  return <AchievementVerificationView accessToken={accessToken} onNotify={notify} />;
}

export function AchievementsRoutes() {
  return (
    <Routes>
      <Route index element={<AchievementsScreen />} />
      <Route path="pending" element={<AchievementsScreen />} />
      <Route path="verified" element={<AchievementsScreen />} />
      <Route
        path="*"
        element={
          <TeacherNotFoundPage
            title="Achievement Page Not Found"
            backTo="/teacher/achievements"
            backLabel="Back to Achievement Verification"
          />
        }
      />
    </Routes>
  );
}

export default AchievementsRoutes;
