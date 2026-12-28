import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { ClubsManagementView } from '../../../school-admin/modules/ClubsManagementView';

export function ClubsManagementPage() {
  const { accessToken, notify } = useSchoolAdminContext();
  return <ClubsManagementView accessToken={accessToken} onNotify={notify} />;
}

export default ClubsManagementPage;
