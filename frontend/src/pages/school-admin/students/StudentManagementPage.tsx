import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { StudentManagementView } from '../../../school-admin/modules/StudentManagementView';

export function StudentManagementPage() {
  const { accessToken, school, notify } = useSchoolAdminContext();
  return (
    <StudentManagementView
      accessToken={accessToken}
      schoolCode={school.code}
      onNotify={notify}
    />
  );
}

export default StudentManagementPage;
