import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import {
  StudentManagementView,
  type StudentTab,
} from '../../../school-admin/modules/StudentManagementView';
import { NotFoundPage } from '../_shared/NotFoundPage';

const TAB_TO_SEGMENT: Record<StudentTab, string> = {
  ALL: 'all',
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  INVITATIONS: 'invitations',
  BULK_UPLOAD: 'bulk-upload',
};

function StudentsTabRoute({ tab }: { tab: StudentTab }) {
  const { accessToken, school, notify } = useSchoolAdminContext();
  const navigate = useNavigate();
  return (
    <StudentManagementView
      accessToken={accessToken}
      schoolCode={school.code}
      onNotify={notify}
      activeTab={tab}
      onTabChange={(next) => navigate(`/school-admin/students/${TAB_TO_SEGMENT[next]}`)}
    />
  );
}

function StudentDetailRoute({ mode }: { mode: 'detail' | 'edit' }) {
  const { studentId } = useParams();
  const { accessToken, school, notify } = useSchoolAdminContext();
  const navigate = useNavigate();
  if (!studentId) {
    return (
      <NotFoundPage
        title="Student Not Found"
        message="Missing student identifier in URL."
        backTo="/school-admin/students/all"
        backLabel="Back to Students"
      />
    );
  }
  return (
    <StudentManagementView
      accessToken={accessToken}
      schoolCode={school.code}
      onNotify={notify}
      activeTab={mode === 'edit' ? 'APPROVED' : 'ALL'}
      onTabChange={(next) => navigate(`/school-admin/students/${TAB_TO_SEGMENT[next]}`)}
    />
  );
}

export function StudentRoutes() {
  return (
    <Routes>
      <Route index element={<Navigate to="/school-admin/students/all" replace />} />
      {/* Static routes declared before :studentId to prevent collisions */}
      <Route path="all" element={<StudentsTabRoute tab="ALL" />} />
      <Route path="pending" element={<StudentsTabRoute tab="PENDING" />} />
      <Route path="approved" element={<StudentsTabRoute tab="APPROVED" />} />
      <Route path="rejected" element={<StudentsTabRoute tab="REJECTED" />} />
      <Route path="invitations" element={<StudentsTabRoute tab="INVITATIONS" />} />
      <Route path="bulk-upload" element={<StudentsTabRoute tab="BULK_UPLOAD" />} />
      {/* Dynamic detail & edit routes */}
      <Route path=":studentId" element={<StudentDetailRoute mode="detail" />} />
      <Route path=":studentId/edit" element={<StudentDetailRoute mode="edit" />} />
      <Route
        path="*"
        element={
          <NotFoundPage
            title="Student Page Not Found"
            backTo="/school-admin/students/all"
            backLabel="Back to Students"
          />
        }
      />
    </Routes>
  );
}

export default StudentRoutes;
