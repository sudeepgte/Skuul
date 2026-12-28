import { Route, Routes } from 'react-router-dom';
import { AssignmentsView } from '../../../../teacher-portal/modules/AssignmentsView';
import { useTeacherContext } from '../../layout/TeacherLayout';
import { TeacherNotFoundPage } from '../_shared/TeacherNotFoundPage';

function AssignmentsScreen() {
  const { accessToken, notify } = useTeacherContext();
  return <AssignmentsView accessToken={accessToken} onNotify={notify} />;
}

export function AssignmentsRoutes() {
  return (
    <Routes>
      <Route index element={<AssignmentsScreen />} />
      {/* Static route declared before :assignmentId */}
      <Route path="create" element={<AssignmentsScreen />} />
      <Route path=":assignmentId" element={<AssignmentsScreen />} />
      <Route path=":assignmentId/submissions" element={<AssignmentsScreen />} />
      <Route
        path="*"
        element={
          <TeacherNotFoundPage
            title="Assignment Page Not Found"
            backTo="/teacher/assignments"
            backLabel="Back to Assignments"
          />
        }
      />
    </Routes>
  );
}

export default AssignmentsRoutes;
