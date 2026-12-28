import { TeacherRoutes } from '../portals/teacher/routes/teacherRoutes';
import type { SchoolSummary } from '../school-admin/types';

export interface TeacherDashboardProps {
  accessToken: string;
  teacherEmail: string;
  school: SchoolSummary | null;
  onSignOut: () => void;
}

export function TeacherDashboard(props: TeacherDashboardProps) {
  return <TeacherRoutes {...props} />;
}
