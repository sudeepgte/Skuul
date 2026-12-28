import { Route, Routes } from 'react-router-dom';
import { NotFoundPage } from '../_shared/NotFoundPage';
import { AnnouncementsPage } from './AnnouncementsPage';

export function AnnouncementsRoutes() {
  return (
    <Routes>
      <Route index element={<AnnouncementsPage />} />
      {/* Static route declared before :announcementId */}
      <Route path="create" element={<AnnouncementsPage />} />
      <Route path=":announcementId" element={<AnnouncementsPage />} />
      <Route path=":announcementId/edit" element={<AnnouncementsPage />} />
      <Route
        path="*"
        element={
          <NotFoundPage
            title="Announcement Page Not Found"
            backTo="/school-admin/announcements"
            backLabel="Back to Announcements"
          />
        }
      />
    </Routes>
  );
}

export default AnnouncementsRoutes;
