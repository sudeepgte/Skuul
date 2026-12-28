import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { SettingsView } from '../../../school-admin/modules/SettingsView';

export function SchoolAdminSettingsPage() {
  const { accessToken, notify, onSignOut } = useSchoolAdminContext();
  return (
    <SettingsView
      accessToken={accessToken}
      onNotify={notify}
      onSignOut={onSignOut}
    />
  );
}

export default SchoolAdminSettingsPage;
