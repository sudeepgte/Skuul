import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { EventsManagementView } from '../../../school-admin/modules/EventsManagementView';

export function EventsManagementPage() {
  const { accessToken, notify } = useSchoolAdminContext();
  return <EventsManagementView accessToken={accessToken} onNotify={notify} />;
}

export default EventsManagementPage;
