import { Route, Routes } from 'react-router-dom';
import { SettingsView } from '../../../../teacher-portal/modules/SettingsView';
import { useTeacherContext } from '../../layout/TeacherLayout';
import { TeacherNotFoundPage } from '../_shared/TeacherNotFoundPage';

function SettingsScreen() {
  const { accessToken, notify, onSignOut } = useTeacherContext();
  return <SettingsView accessToken={accessToken} onNotify={notify} onSignOut={onSignOut} />;
}

export function SettingsRoutes() {
  return (
    <Routes>
      <Route index element={<SettingsScreen />} />
      <Route path="profile" element={<SettingsScreen />} />
      <Route path="security" element={<SettingsScreen />} />
      <Route
        path="*"
        element={
          <TeacherNotFoundPage
            title="Settings Page Not Found"
            backTo="/teacher/settings"
            backLabel="Back to Settings"
          />
        }
      />
    </Routes>
  );
}

export default SettingsRoutes;
