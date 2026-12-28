import { Route, Routes } from 'react-router-dom';
import { NotFoundPage } from '../_shared/NotFoundPage';
import { LearningActivitiesPage } from './LearningActivitiesPage';

export function LearningActivitiesRoutes() {
  return (
    <Routes>
      <Route index element={<LearningActivitiesPage />} />
      {/* Static routes declared before :activityId (monitoring-only for School Admin) */}
      <Route path="assignments" element={<LearningActivitiesPage />} />
      <Route path="quizzes" element={<LearningActivitiesPage />} />
      <Route path=":activityId" element={<LearningActivitiesPage />} />
      <Route
        path="*"
        element={
          <NotFoundPage
            title="Learning Activity Not Found"
            backTo="/school-admin/learning-activities"
            backLabel="Back to Learning Activities"
          />
        }
      />
    </Routes>
  );
}

export default LearningActivitiesRoutes;
