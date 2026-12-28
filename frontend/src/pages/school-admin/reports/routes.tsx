import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { ReportsView, type ReportType } from '../../../school-admin/modules/ReportsView';
import { NotFoundPage } from '../_shared/NotFoundPage';

function ReportTypeRoute({ type }: { type: ReportType }) {
  const { accessToken, notify } = useSchoolAdminContext();
  const navigate = useNavigate();
  return (
    <ReportsView
      accessToken={accessToken}
      onNotify={notify}
      activeReport={type}
      onReportChange={(next) => navigate(`/school-admin/reports/${next}`)}
    />
  );
}

export function ReportsRoutes() {
  return (
    <Routes>
      <Route index element={<Navigate to="/school-admin/reports/students" replace />} />
      <Route path="students" element={<ReportTypeRoute type="students" />} />
      <Route path="teachers" element={<ReportTypeRoute type="teachers" />} />
      <Route path="clubs" element={<ReportTypeRoute type="clubs" />} />
      <Route path="events" element={<ReportTypeRoute type="events" />} />
      <Route path="competitions" element={<ReportTypeRoute type="competitions" />} />
      <Route path="learning" element={<ReportTypeRoute type="learning" />} />
      <Route path="achievements" element={<ReportTypeRoute type="achievements" />} />
      <Route path="engagement" element={<ReportTypeRoute type="engagement" />} />
      <Route
        path="*"
        element={
          <NotFoundPage
            title="Report Not Found"
            backTo="/school-admin/reports/students"
            backLabel="Back to Reports"
          />
        }
      />
    </Routes>
  );
}

export default ReportsRoutes;
