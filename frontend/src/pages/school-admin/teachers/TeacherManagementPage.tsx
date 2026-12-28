import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { TeacherManagementView } from '../../../school-admin/modules/TeacherManagementView';

export function TeacherManagementPage() {
  const { accessToken, school, notify } = useSchoolAdminContext();
  return (
    <TeacherManagementView
      accessToken={accessToken}
      schoolCode={school.code}
      onNotify={notify}
    />
  );
}

export default TeacherManagementPage;
