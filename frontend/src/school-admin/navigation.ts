import type { SchoolAdminSection } from './types';

export interface SchoolAdminNavItem {
  key: SchoolAdminSection;
  path: string;
  fullPath: string;
  label: string;
  pageTitle: string;
  subtitle: string;
  code: string;
}

export const SCHOOL_ADMIN_BASE_PATH = '/school-admin';

export const SCHOOL_ADMIN_NAV_ITEMS: readonly SchoolAdminNavItem[] = [
  {
    key: 'dashboard',
    path: 'dashboard',
    fullPath: '/school-admin/dashboard',
    label: 'Dashboard',
    pageTitle: 'School Dashboard',
    subtitle: 'Real-time overview of your school operations',
    code: 'DB',
  },
  {
    key: 'profile',
    path: 'school-profile',
    fullPath: '/school-admin/school-profile',
    label: 'School Profile',
    pageTitle: 'School Profile',
    subtitle: 'School identity, leadership, documents, and change requests',
    code: 'SP',
  },
  {
    key: 'teachers',
    path: 'teachers',
    fullPath: '/school-admin/teachers',
    label: 'Teacher Management',
    pageTitle: 'Teacher Management',
    subtitle: 'Registrations, assignments, invitations, and bulk onboarding',
    code: 'TM',
  },
  {
    key: 'students',
    path: 'students',
    fullPath: '/school-admin/students',
    label: 'Student Management',
    pageTitle: 'Student Management',
    subtitle: 'Registrations, academic grouping, invitations, and bulk import',
    code: 'SM',
  },
  {
    key: 'clubs',
    path: 'clubs',
    fullPath: '/school-admin/clubs',
    label: 'Clubs Management',
    pageTitle: 'Clubs Management',
    subtitle: 'Clubs, coordinators, memberships, activities, and reports',
    code: 'CM',
  },
  {
    key: 'events',
    path: 'events',
    fullPath: '/school-admin/events',
    label: 'Events Management',
    pageTitle: 'Events Management',
    subtitle: 'School & inter-school events, invitations, and participants',
    code: 'EM',
  },
  {
    key: 'competitions',
    path: 'competitions',
    fullPath: '/school-admin/competitions',
    label: 'Competition Management',
    pageTitle: 'Competition Management',
    subtitle: 'Discover competitions, manage teams, and view official results',
    code: 'CP',
  },
  {
    key: 'announcements',
    path: 'announcements',
    fullPath: '/school-admin/announcements',
    label: 'Announcements',
    pageTitle: 'Announcements',
    subtitle: 'Targeted school-wide communications and delivery tracking',
    code: 'AN',
  },
  {
    key: 'learning',
    path: 'learning-activities',
    fullPath: '/school-admin/learning-activities',
    label: 'Learning Activities',
    pageTitle: 'Learning Activities',
    subtitle: 'Read-only monitoring of teacher assignments and quizzes',
    code: 'LA',
  },
  {
    key: 'achievements',
    path: 'achievements',
    fullPath: '/school-admin/achievements',
    label: 'Achievements',
    pageTitle: 'Achievements',
    subtitle: 'Student achievement evidence and verification workflows',
    code: 'AC',
  },
  {
    key: 'skillfolio',
    path: 'skillfolio',
    fullPath: '/school-admin/skillfolio',
    label: 'Skillfolio',
    pageTitle: 'School Skillfolio Oversight',
    subtitle: 'Student portfolios, school verifications, certificates, and reports',
    code: 'SF',
  },
  {
    key: 'reports',
    path: 'reports',
    fullPath: '/school-admin/reports',
    label: 'Reports',
    pageTitle: 'Reports',
    subtitle: 'Live PostgreSQL reports with CSV, Excel, and PDF exports',
    code: 'RP',
  },
  {
    key: 'consents',
    path: 'parent-consent',
    fullPath: '/school-admin/parent-consent',
    label: 'Parent & Consent Management',
    pageTitle: 'Parent & Consent Management',
    subtitle: 'Privacy-protected consent tracking, reminders, and history',
    code: 'PC',
  },
  {
    key: 'settings',
    path: 'settings',
    fullPath: '/school-admin/settings',
    label: 'Settings',
    pageTitle: 'Settings',
    subtitle: 'School preferences, academic years, account, sessions, and audit logs',
    code: 'ST',
  },
];

export const SECTION_TO_PATH: Record<SchoolAdminSection, string> = Object.fromEntries(
  SCHOOL_ADMIN_NAV_ITEMS.map((item) => [item.key, item.fullPath]),
) as Record<SchoolAdminSection, string>;

export function findNavItemByPath(pathname: string): SchoolAdminNavItem {
  const normalized = pathname.replace(/\/+$/, '');
  return (
    SCHOOL_ADMIN_NAV_ITEMS.find(
      (item) => normalized === item.fullPath || normalized.startsWith(`${item.fullPath}/`),
    ) ?? SCHOOL_ADMIN_NAV_ITEMS[0]
  );
}
