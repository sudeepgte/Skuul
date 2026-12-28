import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { AnnouncementsView } from '../../../school-admin/modules/AnnouncementsView';

export function AnnouncementsPage() {
  const { accessToken, notify } = useSchoolAdminContext();
  return <AnnouncementsView accessToken={accessToken} onNotify={notify} />;
}

export default AnnouncementsPage;
