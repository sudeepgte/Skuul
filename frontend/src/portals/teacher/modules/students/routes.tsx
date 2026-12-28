import { Route, Routes } from 'react-router-dom';
import { StudentProfilesView } from '../../../../teacher-portal/modules/StudentProfilesView';
import { useTeacherContext } from '../../layout/TeacherLayout';
import { TeacherNotFoundPage } from '../_shared/TeacherNotFoundPage';

function StudentsScreen() {
  const { accessToken, notify } = useTeacherContext();
  return <StudentProfilesView accessToken={accessToken} onNotify={notify} />;
}

export function StudentsRoutes() {
  return (
    <Routes>
      <Route index element={<StudentsScreen />} />
      <Route path=":studentId" element={<StudentsScreen />} />
      <Route
        path="*"
        element={
          <TeacherNotFoundPage
            title="Student Page Not Found"
            backTo="/teacher/students"
            backLabel="Back to Student Profiles"
          />
        }
      />
    </Routes>
  );
}

export default StudentsRoutes;
