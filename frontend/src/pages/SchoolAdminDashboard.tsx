import { SchoolAdminRoutes } from '../routes/SchoolAdminRoutes';
import type { SchoolSummary } from '../school-admin/types';

export interface SchoolAdminDashboardProps {
  accessToken: string;
  adminEmail: string;
  school: SchoolSummary | null;
  onSignOut: () => void;
}

export function SchoolAdminDashboard(props: SchoolAdminDashboardProps) {
  return <SchoolAdminRoutes {...props} />;
}
