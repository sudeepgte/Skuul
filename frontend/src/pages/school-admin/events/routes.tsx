import { Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import {
  EventsManagementView,
  type EventsTab,
} from '../../../school-admin/modules/EventsManagementView';
import { NotFoundPage } from '../_shared/NotFoundPage';

function EventsTabRoute({ tab, openCreate = false }: { tab: EventsTab; openCreate?: boolean }) {
  const { accessToken, notify } = useSchoolAdminContext();
  const navigate = useNavigate();
  return (
    <EventsManagementView
      accessToken={accessToken}
      onNotify={notify}
      activeTab={tab}
      onTabChange={(next) =>
        navigate(next === 'INVITATIONS' ? '/school-admin/events/invitations' : '/school-admin/events')
      }
      openCreate={openCreate}
      onCloseCreate={() => navigate('/school-admin/events')}
    />
  );
}

function EventDetailRoute() {
  const { eventId } = useParams();
  const { accessToken, notify } = useSchoolAdminContext();
  const navigate = useNavigate();
  if (!eventId) {
    return (
      <NotFoundPage
        title="Event Not Found"
        message="Missing event identifier in URL."
        backTo="/school-admin/events"
        backLabel="Back to Events"
      />
    );
  }
  return (
    <EventsManagementView
      accessToken={accessToken}
      onNotify={notify}
      activeTab="EVENTS"
      onTabChange={(next) =>
        navigate(next === 'INVITATIONS' ? '/school-admin/events/invitations' : '/school-admin/events')
      }
    />
  );
}

export function EventsRoutes() {
  return (
    <Routes>
      <Route index element={<EventsTabRoute tab="EVENTS" />} />
      {/* Static routes declared before :eventId */}
      <Route path="invitations" element={<EventsTabRoute tab="INVITATIONS" />} />
      <Route path="create" element={<EventsTabRoute tab="EVENTS" openCreate />} />
      {/* Dynamic event detail routes */}
      <Route path=":eventId" element={<EventDetailRoute />} />
      <Route path=":eventId/participants" element={<EventDetailRoute />} />
      <Route path=":eventId/registrations" element={<EventDetailRoute />} />
      <Route path=":eventId/attendance" element={<EventDetailRoute />} />
      <Route path=":eventId/edit" element={<EventDetailRoute />} />
      <Route
        path="*"
        element={
          <NotFoundPage
            title="Event Page Not Found"
            backTo="/school-admin/events"
            backLabel="Back to Events"
          />
        }
      />
    </Routes>
  );
}

export default EventsRoutes;
