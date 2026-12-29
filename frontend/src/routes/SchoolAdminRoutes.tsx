import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { SchoolAdminLayout, type SchoolAdminLayoutProps } from '../layouts/SchoolAdminLayout';
import { NotFoundPage } from '../pages/school-admin/_shared/NotFoundPage';

const SchoolAdminDashboard = lazy(
  () => import('../pages/school-admin/dashboard/SchoolAdminDashboard'),
);
const SchoolProfileRoutes = lazy(
  () => import('../pages/school-admin/school-profile/routes'),
);
const TeacherRoutes = lazy(() => import('../pages/school-admin/teachers/routes'));
const StudentRoutes = lazy(() => import('../pages/school-admin/students/routes'));
const ClubsRoutes = lazy(() => import('../pages/school-admin/clubs/routes'));
const EventsRoutes = lazy(() => import('../pages/school-admin/events/routes'));
const CompetitionRoutes = lazy(
  () => import('../pages/school-admin/competitions/routes'),
);
const AnnouncementsRoutes = lazy(
  () => import('../pages/school-admin/announcements/routes'),
);
const LearningActivitiesRoutes = lazy(
  () => import('../pages/school-admin/learning-activities/routes'),
);
const AchievementsRoutes = lazy(
  () => import('../pages/school-admin/achievements/routes'),
);
const SkillfolioRoutes = lazy(
  () => import('../pages/school-admin/skillfolio/routes'),
);
const ReportsRoutes = lazy(() => import('../pages/school-admin/reports/routes'));
const ParentConsentRoutes = lazy(
  () => import('../pages/school-admin/parent-consent/routes'),
);
const SettingsRoutes = lazy(() => import('../pages/school-admin/settings/routes'));

/**
 * Top-level School Admin route registry.
 *
 * Integration lead owns this file. Module developers own their internal
 * route trees inside `src/pages/school-admin/<module>/routes.tsx` and do NOT
 * need to modify this file when adding tabs, detail, create, or edit routes.
 */
export function SchoolAdminRoutes(props: SchoolAdminLayoutProps) {
  return (
    <Routes>
      <Route path="/school-admin" element={<SchoolAdminLayout {...props} />}>
        <Route index element={<Navigate to="/school-admin/dashboard" replace />} />
        <Route path="dashboard" element={<SchoolAdminDashboard />} />
        <Route path="school-profile/*" element={<SchoolProfileRoutes />} />
        <Route path="teachers/*" element={<TeacherRoutes />} />
        <Route path="students/*" element={<StudentRoutes />} />
        <Route path="clubs/*" element={<ClubsRoutes />} />
        <Route path="events/*" element={<EventsRoutes />} />
        <Route path="competitions/*" element={<CompetitionRoutes />} />
        <Route path="announcements/*" element={<AnnouncementsRoutes />} />
        <Route path="learning-activities/*" element={<LearningActivitiesRoutes />} />
        <Route path="achievements/*" element={<AchievementsRoutes />} />
        <Route path="skillfolio/*" element={<SkillfolioRoutes />} />
        <Route path="reports/*" element={<ReportsRoutes />} />
        <Route path="parent-consent/*" element={<ParentConsentRoutes />} />
        <Route path="settings/*" element={<SettingsRoutes />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/school-admin/dashboard" replace />} />
    </Routes>
  );
}
