import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { DashboardView } from '../../../school-admin/modules/DashboardView';

export function SchoolAdminDashboard() {
  const { accessToken, navigateToSection, notify } = useSchoolAdminContext();
  return (
    <DashboardView
      accessToken={accessToken}
      onNavigate={navigateToSection}
      onNotify={notify}
    />
  );
}

export default SchoolAdminDashboard;
