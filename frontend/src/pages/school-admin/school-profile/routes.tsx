import { Route, Routes } from 'react-router-dom';
import { NotFoundPage } from '../_shared/NotFoundPage';
import { SchoolProfilePage } from './SchoolProfilePage';

export function SchoolProfileRoutes() {
  return (
    <Routes>
      <Route index element={<SchoolProfilePage />} />
      <Route path="edit" element={<SchoolProfilePage />} />
      <Route
        path="*"
        element={
          <NotFoundPage
            title="School Profile Page Not Found"
            backTo="/school-admin/school-profile"
            backLabel="Back to School Profile"
          />
        }
      />
    </Routes>
  );
}

export default SchoolProfileRoutes;
