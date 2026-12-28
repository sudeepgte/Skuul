import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import {
  TeacherManagementView,
  type TeacherTab,
} from '../../../school-admin/modules/TeacherManagementView';
import { NotFoundPage } from '../_shared/NotFoundPage';

const TAB_TO_SEGMENT: Record<TeacherTab, string> = {
  ALL: 'all',
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  ASSIGNMENTS: 'assignments',
  INVITATIONS: 'invitations',
  BULK_UPLOAD: 'bulk-upload',
};

function TeachersTabRoute({ tab }: { tab: TeacherTab }) {
  const { accessToken, school, notify } = useSchoolAdminContext();
  const navigate = useNavigate();
  return (
    <TeacherManagementView
      accessToken={accessToken}
      schoolCode={school.code}
      onNotify={notify}
      activeTab={tab}
      onTabChange={(next) => navigate(`/school-admin/teachers/${TAB_TO_SEGMENT[next]}`)}
    />
  );
}

function TeacherDetailRoute({ mode }: { mode: 'detail' | 'edit' }) {
  const { teacherId } = useParams();
  const { accessToken, school, notify } = useSchoolAdminContext();
  const navigate = useNavigate();
  if (!teacherId) {
    return (
      <NotFoundPage
        title="Teacher Not Found"
        message="Missing teacher identifier in URL."
        backTo="/school-admin/teachers/all"
        backLabel="Back to Teachers"
      />
    );
  }
  return (
    <TeacherManagementView
      accessToken={accessToken}
      schoolCode={school.code}
      onNotify={notify}
      activeTab={mode === 'edit' ? 'APPROVED' : 'ALL'}
      onTabChange={(next) => navigate(`/school-admin/teachers/${TAB_TO_SEGMENT[next]}`)}
    />
  );
}

export function TeacherRoutes() {
  return (
    <Routes>
      <Route index element={<Navigate to="/school-admin/teachers/all" replace />} />
      {/* Static routes declared before :teacherId to prevent collisions */}
      <Route path="all" element={<TeachersTabRoute tab="ALL" />} />
      <Route path="pending" element={<TeachersTabRoute tab="PENDING" />} />
      <Route path="approved" element={<TeachersTabRoute tab="APPROVED" />} />
      <Route path="rejected" element={<TeachersTabRoute tab="REJECTED" />} />
      <Route path="assignments" element={<TeachersTabRoute tab="ASSIGNMENTS" />} />
      <Route path="invitations" element={<TeachersTabRoute tab="INVITATIONS" />} />
      <Route path="bulk-upload" element={<TeachersTabRoute tab="BULK_UPLOAD" />} />
      {/* Dynamic detail & edit routes */}
      <Route path=":teacherId" element={<TeacherDetailRoute mode="detail" />} />
      <Route path=":teacherId/edit" element={<TeacherDetailRoute mode="edit" />} />
      <Route
        path="*"
        element={
          <NotFoundPage
            title="Teacher Page Not Found"
            backTo="/school-admin/teachers/all"
            backLabel="Back to Teachers"
          />
        }
      />
    </Routes>
  );
}

export default TeacherRoutes;
