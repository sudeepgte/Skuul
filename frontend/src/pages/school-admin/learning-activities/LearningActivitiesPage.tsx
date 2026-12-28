import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { LearningActivitiesView } from '../../../school-admin/modules/LearningActivitiesView';

export function LearningActivitiesPage() {
  const { accessToken, notify } = useSchoolAdminContext();
  return <LearningActivitiesView accessToken={accessToken} onNotify={notify} />;
}

export default LearningActivitiesPage;
