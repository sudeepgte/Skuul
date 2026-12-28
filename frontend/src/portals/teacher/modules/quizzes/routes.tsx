import { Route, Routes } from 'react-router-dom';
import { QuizManagerView } from '../../../../teacher-portal/modules/QuizManagerView';
import { useTeacherContext } from '../../layout/TeacherLayout';
import { TeacherNotFoundPage } from '../_shared/TeacherNotFoundPage';

function QuizzesScreen() {
  const { accessToken, notify } = useTeacherContext();
  return <QuizManagerView accessToken={accessToken} onNotify={notify} />;
}

export function QuizzesRoutes() {
  return (
    <Routes>
      <Route index element={<QuizzesScreen />} />
      {/* Static route declared before :quizId */}
      <Route path="create" element={<QuizzesScreen />} />
      <Route path=":quizId" element={<QuizzesScreen />} />
      <Route
        path="*"
        element={
          <TeacherNotFoundPage
            title="Quiz Page Not Found"
            backTo="/teacher/quizzes"
            backLabel="Back to Quiz Manager"
          />
        }
      />
    </Routes>
  );
}

export default QuizzesRoutes;
