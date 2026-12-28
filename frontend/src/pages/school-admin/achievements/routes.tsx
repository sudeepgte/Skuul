import { Route, Routes } from 'react-router-dom';
import { NotFoundPage } from '../_shared/NotFoundPage';
import { AchievementsPage } from './AchievementsPage';

export function AchievementsRoutes() {
  return (
    <Routes>
      <Route index element={<AchievementsPage />} />
      {/* Static routes declared before :achievementId */}
      <Route path="pending" element={<AchievementsPage />} />
      <Route path="verified" element={<AchievementsPage />} />
      <Route path=":achievementId" element={<AchievementsPage />} />
      <Route
        path="*"
        element={
          <NotFoundPage
            title="Achievement Page Not Found"
            backTo="/school-admin/achievements"
            backLabel="Back to Achievements"
          />
        }
      />
    </Routes>
  );
}

export default AchievementsRoutes;
