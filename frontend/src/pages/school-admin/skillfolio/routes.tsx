import { Route, Routes } from 'react-router-dom';
import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { SchoolSkillfolioView } from '../../../school-admin/modules/SchoolSkillfolioView';
import { NotFoundPage } from '../_shared/NotFoundPage';

function SchoolSkillfolioScreen() {
  const { accessToken, notify } = useSchoolAdminContext();
  return <SchoolSkillfolioView accessToken={accessToken} onNotify={notify} />;
}

export function SchoolSkillfolioRoutes() {
  return (
    <Routes>
      <Route index element={<SchoolSkillfolioScreen />} />
      <Route
        path="*"
        element={
          <NotFoundPage
            title="Skillfolio Page Not Found"
            backTo="/school-admin/skillfolio"
            backLabel="Back to Skillfolio"
          />
        }
      />
    </Routes>
  );
}

export default SchoolSkillfolioRoutes;
