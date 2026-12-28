# School Admin Module Integration & Nested Routing Contract

This document defines the ownership boundaries, nested route registration contract, and Git workflow for parallel development of the Skiilskuul School Admin Dashboard.

## 1. Parent & Nested Route Registry

`src/routes/SchoolAdminRoutes.tsx` mounts each module's own `routes.tsx` under `<Route path="/school-admin" element={<SchoolAdminLayout />}>`.

| Parent Route | Module Route Owner | Internal Routes |
| --- | --- | --- |
| `/school-admin` | _(redirect)_ | Redirects to `/school-admin/dashboard` |
| `/school-admin/dashboard` | `dashboard/SchoolAdminDashboard.tsx` | Dashboard overview |
| `/school-admin/school-profile/*` | `school-profile/routes.tsx` | `/`, `/edit` |
| `/school-admin/teachers/*` | `teachers/routes.tsx` | `/all`, `/pending`, `/approved`, `/rejected`, `/assignments`, `/invitations`, `/bulk-upload`, `/:teacherId`, `/:teacherId/edit` |
| `/school-admin/students/*` | `students/routes.tsx` | `/all`, `/pending`, `/approved`, `/rejected`, `/invitations`, `/bulk-upload`, `/:studentId`, `/:studentId/edit` |
| `/school-admin/clubs/*` | `clubs/routes.tsx` | `/`, `/create`, `/:clubId`, `/:clubId/overview`, `/:clubId/members`, `/:clubId/requests`, `/:clubId/activities`, `/:clubId/announcements`, `/:clubId/discussions`, `/:clubId/achievements`, `/:clubId/edit` |
| `/school-admin/events/*` | `events/routes.tsx` | `/`, `/invitations`, `/create`, `/:eventId`, `/:eventId/participants`, `/:eventId/registrations`, `/:eventId/attendance`, `/:eventId/edit` |
| `/school-admin/competitions/*` | `competitions/routes.tsx` | `/discover`, `/participation`, `/results`, `/:competitionId`, `/:competitionId/teams`, `/:competitionId/participants`, `/:competitionId/results` |
| `/school-admin/announcements/*` | `announcements/routes.tsx` | `/`, `/create`, `/:announcementId`, `/:announcementId/edit` |
| `/school-admin/learning-activities/*` | `learning-activities/routes.tsx` | `/`, `/assignments`, `/quizzes`, `/:activityId` _(monitoring-only)_ |
| `/school-admin/achievements/*` | `achievements/routes.tsx` | `/`, `/pending`, `/verified`, `/:achievementId` |
| `/school-admin/reports/*` | `reports/routes.tsx` | `/students`, `/teachers`, `/clubs`, `/events`, `/competitions`, `/learning`, `/achievements`, `/engagement` |
| `/school-admin/parent-consent/*` | `parent-consent/routes.tsx` | `/`, `/pending`, `/approved`, `/:consentId` |
| `/school-admin/settings/*` | `settings/routes.tsx` | `/general`, `/academic`, `/notifications`, `/account`, `/security`, `/audit-logs` |
| `/school-admin/*` | `_shared/NotFoundPage.tsx` | 404 screen inside `SchoolAdminLayout` |

## 2. File Ownership

### Shared Files (Integration Lead Only)
- `src/main.tsx`
- `src/App.tsx`
- `src/routes/SchoolAdminRoutes.tsx`
- `src/layouts/SchoolAdminLayout.tsx`
- `src/school-admin/navigation.ts`
- `src/school-admin/api.ts`
- `src/school-admin/types.ts`
- `src/school-admin/school-admin.css`
- `src/school-admin/school-admin-theme.css`
- `src/school-admin/components/ui.tsx`
- `src/pages/school-admin/_shared/NotFoundPage.tsx`
- `src/pages/school-admin/_shared/UnauthorizedPage.tsx`
- `src/auth/*`

### Module Folders (Module Developers)
| Developer | Folder Owned |
| --- | --- |
| Developer 1 | `src/pages/school-admin/clubs/` |
| Developer 2 | `src/pages/school-admin/competitions/` |
| Developer 3 | `src/pages/school-admin/events/` |
| Developer 4 | `src/pages/school-admin/teachers/` |
| Developer 5 | `src/pages/school-admin/students/` |
| Developer 6 | `src/pages/school-admin/reports/` |

## 3. Module Route Registration Contract

1. Each module exports a **default** `<ModuleName>Routes` component from `src/pages/school-admin/<module>/routes.tsx`.
2. Always declare **static routes** (e.g., `create`, `invitations`, `pending`, `all`, `discover`) **before** dynamic parameter routes (`:id`) to prevent collisions.
3. Always include a catch-all `<Route path="*" element={<NotFoundPage ... />} />` at the end of each module's `<Routes>`.
4. Use URL **query parameters** (`useSearchParams`) for search, filters, sorting, and pagination (e.g., `/school-admin/clubs?category=technology&status=active`). Do not create separate routes for filter combinations.
5. Read shared layout state from `useSchoolAdminContext()` (`accessToken`, `adminEmail`, `school`, `notify`, `navigateToSection`, `onSignOut`). Do not duplicate the sidebar, header, or toast inside modules.

## 4. API, Permissions & Git Workflow

- **API client:** Use `apiRequest` / `apiDownload` from `src/school-admin/api.ts` (uses the existing NestJS backend and PostgreSQL database with school-level isolation).
- **Permissions:** `SCHOOL_ADMIN` role and `APPROVED` school status are enforced by `App.tsx` and `SchoolAdminLayout.tsx`.
- **Git branching:** Branch `feat/sa-<module>` off `main` (or integration branch `feat/school-admin-routing`). Never push unfinished work directly to `main`. Merge via reviewed PRs after running `npx vite build` and `npm run lint`.
