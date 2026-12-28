# Skiilskuul Learning Hub — Defects Log

Discovered during real QA execution on `2026-12-28` against `http://localhost:5173` and `http://localhost:4001`.
**Source code was NOT modified during this QA pass.**

---

## DEF-LH-001 — Mobile Sidebar Drawer Overlaps Header & Content When Closed
- **Severity:** **P2** (Important UI/Responsive issue)
- **Status:** Open
- **Affected Role:** Super Admin
- **Affected Component:** `frontend/src/super-admin/super-admin.css` / `SuperAdminDashboard.tsx` (`aside.sap-sidebar`)
- **Viewport:** Mobile `390x844`
- **Evidence:** [super_admin_learning_hub_mobile_390x844.png](file:///d:/Downloads/skiilskuul/skiilskuul/QA/LEARNING_HUB_SCREENSHOTS/super_admin_learning_hub_mobile_390x844.png)
- **Reproduction Steps:**
  1. Sign in as Super Admin on `http://localhost:5173/login`.
  2. Navigate to `/super-admin/learning_hub`.
  3. Resize viewport to `390x844` with mobile drawer closed.
- **Actual Result:** The closed sidebar (`width: 274px`) sits partially on-screen (`x: -212.83px`), leaving a vertical strip overlapping the left side of the hamburger button, header card, tab bar, and table card.
- **Expected Result:** Closed mobile drawer must be completely off-screen (`transform: translateX(-100%)` or `visibility: hidden` when not `.open`).
- **Root Cause:** Off-canvas mobile translation does not move the full `width + padding/border` past `0` (or `collapsed` / fixed width conflicts with mobile media query).
- **Suggested Fix:** In `super-admin.css` under `@media (max-width: ...)`, ensure `.sap-sidebar:not(.open)` uses `transform: translateX(-105%); visibility: hidden; pointer-events: none;` and `.sap-sidebar.open` sets `transform: translateX(0); visibility: visible;`.

---

## DEF-LH-002 — Outdated Breadcrumb Description on Super Admin Learning Hub
- **Severity:** **P3** (Minor UI copy)
- **Status:** Open
- **Affected Role:** Super Admin
- **Affected Component:** `frontend/src/super-admin/types.ts` (`learning_hub` nav item description)
- **Reproduction Steps:** Open `/super-admin/learning_hub` and inspect the subtitle under `Learning Hub Mgmt`.
- **Actual Result:** Displays `"Super Admin / Platform-wide assignments, quizzes, and materials"`.
- **Expected Result:** Should accurately summarize the upgraded module (e.g., `"Platform resources, courses, practice quizzes, pathways, careers, and review queue"`).
- **Suggested Fix:** Update the `description` string in `SUPER_ADMIN_NAV_GROUPS` for key `'learning_hub'`.

---

## DEF-LH-003 — Light OS Chrome on Native File Input & Horizontal Table Scrollbar
- **Severity:** **P3** (Minor dark-theme polish)
- **Status:** Open
- **Affected Role:** Super Admin (and potentially dark-theme modals across portals)
- **Affected Component:** `LearningHubMgmtView.tsx` / `super-admin.css`
- **Evidence:** White horizontal scrollbar visible at bottom of table in [super_admin_learning_hub_mobile_390x844.png](file:///d:/Downloads/skiilskuul/skiilskuul/QA/LEARNING_HUB_SCREENSHOTS/super_admin_learning_hub_mobile_390x844.png) and light-styled native `"Choose File"` button in the Create Learning Resource modal.
- **Suggested Fix:** Add `color-scheme: dark;` on `.sa-plat` and dark custom scrollbar styling for `.sap-table-wrap`.

---

## Non-Learning-Hub Pre-Existing Issues Noted (Outside Scope)
- **Pre-existing TS errors:** `frontend/src/school-admin/components/StudentProfileModal.tsx` has 5 pre-existing `tsc -b` errors (duplicate function implementation + unused identifiers).
- **Historical Prisma migration checksum drift:** `20261224190000_add_student_dashboard_modules` and `20261225170000_extend_talent_passport` had pre-existing drift in the local DB before the additive Learning Hub migration.
