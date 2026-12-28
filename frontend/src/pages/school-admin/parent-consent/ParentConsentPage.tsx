import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { ParentConsentView } from '../../../school-admin/modules/ParentConsentView';

export function ParentConsentPage() {
  const { accessToken, notify } = useSchoolAdminContext();
  return <ParentConsentView accessToken={accessToken} onNotify={notify} />;
}

export default ParentConsentPage;
