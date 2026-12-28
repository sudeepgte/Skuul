import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { SettingsView, type SettingsTab } from '../../../school-admin/modules/SettingsView';
import { NotFoundPage } from '../_shared/NotFoundPage';

const TAB_TO_SEGMENT: Record<SettingsTab, string> = {
  PREFERENCES: 'general',
  ACADEMIC_YEARS: 'academic',
  ACCOUNT: 'account',
  SESSIONS: 'security',
  AUDIT_LOGS: 'audit-logs',
};

function SettingsTabRoute({ tab }: { tab: SettingsTab }) {
  const { accessToken, notify, onSignOut } = useSchoolAdminContext();
  const navigate = useNavigate();
  return (
    <SettingsView
      accessToken={accessToken}
      onNotify={notify}
      onSignOut={onSignOut}
      activeTab={tab}
      onTabChange={(next) => navigate(`/school-admin/settings/${TAB_TO_SEGMENT[next]}`)}
    />
  );
}

export function SettingsRoutes() {
  return (
    <Routes>
      <Route index element={<Navigate to="/school-admin/settings/general" replace />} />
      <Route path="general" element={<SettingsTabRoute tab="PREFERENCES" />} />
      <Route path="academic" element={<SettingsTabRoute tab="ACADEMIC_YEARS" />} />
      <Route path="notifications" element={<SettingsTabRoute tab="PREFERENCES" />} />
      <Route path="account" element={<SettingsTabRoute tab="ACCOUNT" />} />
      <Route path="security" element={<SettingsTabRoute tab="SESSIONS" />} />
      <Route path="audit-logs" element={<SettingsTabRoute tab="AUDIT_LOGS" />} />
      <Route
        path="*"
        element={
          <NotFoundPage
            title="Settings Page Not Found"
            backTo="/school-admin/settings/general"
            backLabel="Back to Settings"
          />
        }
      />
    </Routes>
  );
}

export default SettingsRoutes;
