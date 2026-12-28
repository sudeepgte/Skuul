import { DashboardView } from '../../../../teacher-portal/modules/DashboardView';
import { useTeacherContext } from '../../layout/TeacherLayout';

export function DashboardPage() {
  const { accessToken, navigateToSection, notify } = useTeacherContext();
  return (
    <DashboardView
      accessToken={accessToken}
      onNavigate={navigateToSection}
      onNotify={notify}
    />
  );
}

export default DashboardPage;
