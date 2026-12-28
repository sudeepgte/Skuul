import { Route, Routes } from 'react-router-dom';
import { MyClassesView } from '../../../../teacher-portal/modules/MyClassesView';
import { useTeacherContext } from '../../layout/TeacherLayout';
import { TeacherNotFoundPage } from '../_shared/TeacherNotFoundPage';

function ClassesScreen() {
  const { accessToken, navigateToSection, notify } = useTeacherContext();
  return (
    <MyClassesView
      accessToken={accessToken}
      onNavigate={navigateToSection}
      onNotify={notify}
    />
  );
}

export function ClassesRoutes() {
  return (
    <Routes>
      <Route index element={<ClassesScreen />} />
      <Route path=":classId" element={<ClassesScreen />} />
      <Route
        path="*"
        element={
          <TeacherNotFoundPage
            title="Class Page Not Found"
            backTo="/teacher/classes"
            backLabel="Back to My Classes"
          />
        }
      />
    </Routes>
  );
}

export default ClassesRoutes;
