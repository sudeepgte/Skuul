import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { SchoolProfileView } from '../../../school-admin/modules/SchoolProfileView';

export function SchoolProfilePage() {
  const { accessToken, notify } = useSchoolAdminContext();
  return <SchoolProfileView accessToken={accessToken} onNotify={notify} />;
}

export default SchoolProfilePage;
