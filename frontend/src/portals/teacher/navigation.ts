import type { TeacherSection } from '../../teacher-portal/types';

export interface TeacherNavItem {
  key: TeacherSection;
  path: string;
  fullPath: string;
  label: string;
  subtitle: string;
}

export const TEACHER_BASE_PATH = '/teacher';

export const TEACHER_NAV_ITEMS: readonly TeacherNavItem[] = [
  {
    key: 'dashboard',
    path: 'dashboard',
    fullPath: '/teacher/dashboard',
    label: 'Dashboard',
    subtitle: 'Overview of your assigned classes, submissions, and activities',
  },
  {
    key: 'my-profile',
    path: 'my-profile',
    fullPath: '/teacher/my-profile',
    label: 'My Profile',
    subtitle: 'Your official school identity, qualifications, skills, and teaching responsibilities',
  },
  {
    key: 'classes',
    path: 'classes',
    fullPath: '/teacher/classes',
    label: 'My Classes',
    subtitle: 'Classes, sections, subjects, and students assigned by School Admin',
  },
  {
    key: 'students',
    path: 'students',
    fullPath: '/teacher/students',
    label: 'Student Profiles',
    subtitle: 'Permitted profiles, interests, projects, and guidance notes',
  },
  {
    key: 'announcements',
    path: 'announcements',
    fullPath: '/teacher/announcements',
    label: 'Announcements',
    subtitle: 'Classroom announcements delivered to assigned students',
  },
  {
    key: 'messages',
    path: 'messages',
    fullPath: '/teacher/messages',
    label: 'Messages',
    subtitle: 'Direct and group conversations with students and colleagues',
  },
  {
    key: 'inbox',
    path: 'inbox',
    fullPath: '/teacher/inbox',
    label: 'Inbox',
    subtitle: 'Official emails, registration updates, and school notices',
  },
  {
    key: 'content',
    path: 'learning-content',
    fullPath: '/teacher/learning-content',
    label: 'Learning Content',
    subtitle: 'Upload and share notes, slides, videos, and study guides',
  },
  {
    key: 'assignments',
    path: 'assignments',
    fullPath: '/teacher/assignments',
    label: 'Assignments',
    subtitle: 'Create assignments, review submissions, and release marks',
  },
  {
    key: 'quizzes',
    path: 'quizzes',
    fullPath: '/teacher/quizzes',
    label: 'Quiz Manager',
    subtitle: 'Build quizzes, monitor attempts, and release results',
  },
  {
    key: 'clubs',
    path: 'clubs',
    fullPath: '/teacher/clubs',
    label: 'Club Management',
    subtitle: 'Manage assigned clubs, schedule activities, and track attendance',
  },
  {
    key: 'events',
    path: 'events',
    fullPath: '/teacher/events',
    label: 'Assigned Events',
    subtitle: 'Coordinate assigned school events, attendance, and announcements',
  },
  {
    key: 'competitions',
    path: 'competitions',
    fullPath: '/teacher/competitions',
    label: 'Competition Support',
    subtitle: 'Discover competitions and recommend eligible students',
  },
  {
    key: 'progress',
    path: 'student-progress',
    fullPath: '/teacher/student-progress',
    label: 'Student Progress',
    subtitle: 'Live learning progress computed from real assessments',
  },
  {
    key: 'achievements',
    path: 'achievements',
    fullPath: '/teacher/achievements',
    label: 'Achievement Verification',
    subtitle: 'Review and verify eligible student achievements',
  },
  {
    key: 'skillfolio',
    path: 'skillfolio',
    fullPath: '/teacher/skillfolio',
    label: 'Skillfolio',
    subtitle: 'Student portfolios, project reviews, certificates, recommendations & reports',
  },
  {
    key: 'reports',
    path: 'reports',
    fullPath: '/teacher/reports',
    label: 'Reports',
    subtitle: 'Server-aggregated teacher reports with CSV, XLSX, and PDF exports',
  },
  {
    key: 'settings',
    path: 'settings',
    fullPath: '/teacher/settings',
    label: 'Settings',
    subtitle: 'Profile, notifications, privacy, password, and active sessions',
  },
];

export const TEACHER_SECTION_TO_PATH: Record<TeacherSection, string> = Object.fromEntries(
  TEACHER_NAV_ITEMS.map((item) => [item.key, item.fullPath]),
) as Record<TeacherSection, string>;

export function findTeacherNavItem(pathname: string): TeacherNavItem {
  const normalized = pathname.replace(/\/+$/, '');
  return (
    TEACHER_NAV_ITEMS.find(
      (item) => normalized === item.fullPath || normalized.startsWith(`${item.fullPath}/`),
    ) ?? TEACHER_NAV_ITEMS[0]
  );
}
