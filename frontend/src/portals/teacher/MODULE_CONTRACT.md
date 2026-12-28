# Teacher Portal Module Ownership & Routing Contract

This document defines the module ownership boundaries, nested route contract, and parallel development workflow for the Skiilskuul Teacher Portal.

## 1. Developer Ownership

| Developer | Assigned Modules | Folders Owned |
| --- | --- | --- |
| Developer 1 | My Classes & Student Profiles | `src/portals/teacher/modules/classes/`, `src/portals/teacher/modules/students/` |
| Developer 2 | Learning Content & Assignments | `src/portals/teacher/modules/learning-content/`, `src/portals/teacher/modules/assignments/` |
| Developer 3 | Quiz Manager & Student Progress | `src/portals/teacher/modules/quizzes/`, `src/portals/teacher/modules/student-progress/` |
| Developer 4 | Club Management & Competition Support | `src/portals/teacher/modules/clubs/`, `src/portals/teacher/modules/competitions/` |
| Developer 5 | Announcements, Messages & Inbox | `src/portals/teacher/modules/announcements/`, `src/portals/teacher/modules/messages/`, `src/portals/teacher/modules/inbox/` |
| Developer 6 | Achievements, Reports & Settings | `src/portals/teacher/modules/achievements/`, `src/portals/teacher/modules/reports/`, `src/portals/teacher/modules/settings/` |

## 2. Shared Files (Integration Owner Only)

Module developers must **not** modify these independently:
- `src/main.tsx`
- `src/App.tsx`
- `src/portals/teacher/routes/teacherRoutes.tsx`
- `src/portals/teacher/layout/TeacherLayout.tsx`
- `src/portals/teacher/layout/TeacherSidebar.tsx`
- `src/portals/teacher/layout/TeacherHeader.tsx`
- `src/portals/teacher/navigation.ts`
- `src/portals/teacher/modules/_shared/TeacherNotFoundPage.tsx`
- `src/teacher-portal/teacher-theme.css`
- `src/auth/*`

## 3. Route Structure

All routes render inside `<Route path="/teacher" element={<TeacherLayout />}>` via `<Outlet />`:
- `/teacher` → redirects to `/teacher/dashboard`
- `/teacher/dashboard`
- `/teacher/classes`, `/teacher/classes/:classId`
- `/teacher/students`, `/teacher/students/:studentId`
- `/teacher/announcements`
- `/teacher/messages`
- `/teacher/inbox`
- `/teacher/learning-content`, `/teacher/learning-content/create`, `/teacher/learning-content/:contentId`
- `/teacher/assignments`, `/teacher/assignments/create`, `/teacher/assignments/:assignmentId`, `/teacher/assignments/:assignmentId/submissions`
- `/teacher/quizzes`, `/teacher/quizzes/create`, `/teacher/quizzes/:quizId`
- `/teacher/clubs`, `/teacher/clubs/:clubId`
- `/teacher/competitions`, `/teacher/competitions/:competitionId`
- `/teacher/student-progress`
- `/teacher/achievements`, `/teacher/achievements/pending`, `/teacher/achievements/verified`
- `/teacher/reports`, `/teacher/reports/student-progress`, `/teacher/reports/assignments`
- `/teacher/settings`, `/teacher/settings/profile`, `/teacher/settings/security`
- `/teacher/*` → `TeacherNotFoundPage` (404)

## 4. Integration Rules

1. Reuse `useTeacherContext()` from `src/portals/teacher/layout/TeacherLayout.tsx` (`accessToken`, `teacherEmail`, `school`, `notify`, `navigateToSection`, `setMessagesUnread`, `setInboxUnread`, `onSignOut`).
2. Never duplicate the sidebar, header, notifications dropdown, or toast banner inside individual modules.
3. Always declare static routes (`create`, `pending`, `verified`, etc.) before dynamic `:id` routes inside each module's `routes.tsx`.
4. Preserve all existing API endpoints via `src/school-admin/api.ts` and never replace live backend data with mock data.
5. Branch `feat/tp-<module>` from `main` (or the active integration branch) and merge via reviewed PRs after running `npx vite build` and `npm run lint`.
