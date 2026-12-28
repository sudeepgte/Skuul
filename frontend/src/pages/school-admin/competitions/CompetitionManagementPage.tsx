import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { CompetitionManagementView } from '../../../school-admin/modules/CompetitionManagementView';

export function CompetitionManagementPage() {
  const { accessToken, notify } = useSchoolAdminContext();
  return <CompetitionManagementView accessToken={accessToken} onNotify={notify} />;
}

export default CompetitionManagementPage;
