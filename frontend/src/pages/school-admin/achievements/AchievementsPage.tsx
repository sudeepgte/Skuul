import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { AchievementsView } from '../../../school-admin/modules/AchievementsView';

export function AchievementsPage() {
  const { accessToken, notify } = useSchoolAdminContext();
  return <AchievementsView accessToken={accessToken} onNotify={notify} />;
}

export default AchievementsPage;
