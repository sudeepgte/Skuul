import { Route, Routes } from 'react-router-dom';
import { ReportsView } from '../../../../teacher-portal/modules/ReportsView';
import { useTeacherContext } from '../../layout/TeacherLayout';
import { TeacherNotFoundPage } from '../_shared/TeacherNotFoundPage';

function ReportsScreen() {
  const { accessToken, notify } = useTeacherContext();
  return <ReportsView accessToken={accessToken} onNotify={notify} />;
}

export function ReportsRoutes() {
  return (
    <Routes>
      <Route index element={<ReportsScreen />} />
      <Route path="student-progress" element={<ReportsScreen />} />
      <Route path="assignments" element={<ReportsScreen />} />
      <Route
        path="*"
        element={
          <TeacherNotFoundPage
            title="Report Page Not Found"
            backTo="/teacher/reports"
            backLabel="Back to Reports"
          />
        }
      />
    </Routes>
  );
}

export default ReportsRoutes;
