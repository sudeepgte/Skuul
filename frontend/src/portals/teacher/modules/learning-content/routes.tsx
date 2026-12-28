import { Route, Routes } from 'react-router-dom';
import { LearningContentView } from '../../../../teacher-portal/modules/LearningContentView';
import { useTeacherContext } from '../../layout/TeacherLayout';
import { TeacherNotFoundPage } from '../_shared/TeacherNotFoundPage';

function LearningContentScreen() {
  const { accessToken, notify } = useTeacherContext();
  return <LearningContentView accessToken={accessToken} onNotify={notify} />;
}

export function LearningContentRoutes() {
  return (
    <Routes>
      <Route index element={<LearningContentScreen />} />
      {/* Static route declared before :contentId */}
      <Route path="create" element={<LearningContentScreen />} />
      <Route path=":contentId" element={<LearningContentScreen />} />
      <Route
        path="*"
        element={
          <TeacherNotFoundPage
            title="Learning Content Page Not Found"
            backTo="/teacher/learning-content"
            backLabel="Back to Learning Content"
          />
        }
      />
    </Routes>
  );
}

export default LearningContentRoutes;
