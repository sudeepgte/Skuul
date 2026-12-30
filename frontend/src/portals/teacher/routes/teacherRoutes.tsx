import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { TeacherLayout, type TeacherLayoutProps } from '../layout/TeacherLayout';
import { TeacherNotFoundPage } from '../modules/_shared/TeacherNotFoundPage';

const DashboardPage = lazy(() => import('../modules/dashboard/DashboardPage'));
const MyProfilePage = lazy(() => import('../modules/my-profile/MyProfilePage'));
const ClassesRoutes = lazy(() => import('../modules/classes/routes'));
const StudentsRoutes = lazy(() => import('../modules/students/routes'));
const AnnouncementsPage = lazy(() => import('../modules/announcements/AnnouncementsPage'));
const MessagesPage = lazy(() => import('../modules/messages/MessagesPage'));
const RequestsPage = lazy(() => import('../modules/requests/RequestsPage'));
const InboxPage = lazy(() => import('../modules/inbox/InboxPage'));
const LearningContentRoutes = lazy(() => import('../modules/learning-content/routes'));
const AssignmentsRoutes = lazy(() => import('../modules/assignments/routes'));
const QuizzesRoutes = lazy(() => import('../modules/quizzes/routes'));
const ClubsRoutes = lazy(() => import('../modules/clubs/routes'));
const EventsPage = lazy(() => import('../modules/events/EventsPage'));
const CompetitionsRoutes = lazy(() => import('../modules/competitions/routes'));
const StudentProgressPage = lazy(() => import('../modules/student-progress/StudentProgressPage'));
const AchievementsRoutes = lazy(() => import('../modules/achievements/routes'));
const SkillfolioRoutes = lazy(() => import('../modules/skillfolio/routes'));
const ReportsRoutes = lazy(() => import('../modules/reports/routes'));
const SettingsRoutes = lazy(() => import('../modules/settings/routes'));

/**
 * Top-level Teacher Portal route registry.
 *
 * Integration owner maintains this file. Module developers own their internal
 * route trees inside `src/portals/teacher/modules/<module>/routes.tsx`.
 */
export function TeacherRoutes(props: TeacherLayoutProps) {
  return (
    <Routes>
      <Route path="/teacher" element={<TeacherLayout {...props} />}>
        <Route index element={<Navigate to="/teacher/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="my-profile" element={<MyProfilePage />} />
        <Route path="classes/*" element={<ClassesRoutes />} />
        <Route path="students/*" element={<StudentsRoutes />} />
        <Route path="announcements" element={<AnnouncementsPage />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="requests" element={<RequestsPage />} />
        <Route path="inbox" element={<InboxPage />} />
        <Route path="learning-content/*" element={<LearningContentRoutes />} />
        <Route path="assignments/*" element={<AssignmentsRoutes />} />
        <Route path="quizzes/*" element={<QuizzesRoutes />} />
        <Route path="clubs/*" element={<ClubsRoutes />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="competitions/*" element={<CompetitionsRoutes />} />
        <Route path="student-progress" element={<StudentProgressPage />} />
        <Route path="achievements/*" element={<AchievementsRoutes />} />
        <Route path="skillfolio/*" element={<SkillfolioRoutes />} />
        <Route path="reports/*" element={<ReportsRoutes />} />
        <Route path="settings/*" element={<SettingsRoutes />} />
        <Route path="*" element={<TeacherNotFoundPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/teacher/dashboard" replace />} />
    </Routes>
  );
}
