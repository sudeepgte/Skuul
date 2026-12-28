import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { ReportsView } from '../../../school-admin/modules/ReportsView';

export function ReportsPage() {
  const { accessToken, notify } = useSchoolAdminContext();
  return <ReportsView accessToken={accessToken} onNotify={notify} />;
}

export default ReportsPage;
