import { Route, Routes } from 'react-router-dom';
import { NotFoundPage } from '../_shared/NotFoundPage';
import { ParentConsentPage } from './ParentConsentPage';

export function ParentConsentRoutes() {
  return (
    <Routes>
      <Route index element={<ParentConsentPage />} />
      {/* Static routes declared before :consentId */}
      <Route path="pending" element={<ParentConsentPage />} />
      <Route path="approved" element={<ParentConsentPage />} />
      <Route path=":consentId" element={<ParentConsentPage />} />
      <Route
        path="*"
        element={
          <NotFoundPage
            title="Consent Record Not Found"
            backTo="/school-admin/parent-consent"
            backLabel="Back to Parent & Consent"
          />
        }
      />
    </Routes>
  );
}

export default ParentConsentRoutes;
