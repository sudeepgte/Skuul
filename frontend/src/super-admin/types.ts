export type SuperAdminSection =
  | 'dashboard'
  | 'schools'
  | 'users'
  | 'students'
  | 'teachers'
  | 'parents'
  | 'school_admins'
  | 'content'
  | 'social_feed'
  | 'communities'
  | 'clubs'
  | 'learning_hub'
  | 'competitions'
  | 'events'
  | 'talent_passport'
  | 'leaderboards'
  | 'special_experiences'
  | 'notifications'
  | 'reports'
  | 'safety'
  | 'support'
  | 'subscriptions'
  | 'payments'
  | 'analytics'
  | 'roles'
  | 'settings';

export interface NavGroup {
  id: string;
  label: string;
  items: { key: SuperAdminSection; label: string; short: string; description: string }[];
}

export const SUPER_ADMIN_NAV_GROUPS: NavGroup[] = [
  {
    id: 'command',
    label: 'Command',
    items: [
      { key: 'dashboard', label: 'Dashboard', short: 'DB', description: 'Platform-wide overview, trends, approvals, and safety' },
    ],
  },
  {
    id: 'directory',
    label: 'Schools & Users',
    items: [
      { key: 'schools', label: 'School Management', short: 'SC', description: 'Onboard, verify, inspect, and govern schools' },
      { key: 'users', label: 'User Management', short: 'US', description: 'All registered platform user accounts' },
      { key: 'students', label: 'Student Management', short: 'ST', description: 'Student directory across all schools' },
      { key: 'teachers', label: 'Teacher Management', short: 'TC', description: 'Teacher profiles, assignments, and verifications' },
      { key: 'parents', label: 'Parent Management', short: 'PR', description: 'Guardian consent records and linked students' },
      { key: 'school_admins', label: 'School Admin Mgmt', short: 'SA', description: 'Create and manage school-scoped administrators' },
    ],
  },
  {
    id: 'ecosystem',
    label: 'Education Ecosystem',
    items: [
      { key: 'content', label: 'Content Management', short: 'CN', description: 'Platform-wide learning articles and resources' },
      { key: 'social_feed', label: 'Social Feed Mgmt', short: 'SF', description: 'Review and moderate social feed posts' },
      { key: 'communities', label: 'Community Mgmt', short: 'CM', description: 'Oversee campus communities and memberships' },
      { key: 'clubs', label: 'Club Management', short: 'CL', description: 'School clubs, coordinators, and activity status' },
      { key: 'learning_hub', label: 'Learning Hub Mgmt', short: 'LH', description: 'Resources, courses, practice quizzes, pathways, careers, and review queue' },
      { key: 'competitions', label: 'Competition Mgmt', short: 'CP', description: 'Create, publish, and oversee competitions' },
      { key: 'events', label: 'Event Management', short: 'EV', description: 'School and inter-school events' },
    ],
  },
  {
    id: 'growth',
    label: 'Growth & Comms',
    items: [
      { key: 'talent_passport', label: 'Talent Passport', short: 'TP', description: 'Achievements and verification history audit' },
      { key: 'leaderboards', label: 'Leaderboard Mgmt', short: 'LB', description: 'Rankings and auditable point adjustments' },
      { key: 'special_experiences', label: 'Special Experiences', short: 'SE', description: 'Manage the 4 interactive challenge formats' },
      { key: 'notifications', label: 'Notifications', short: 'NT', description: 'Broadcast and manage notification campaigns' },
    ],
  },
  {
    id: 'safety',
    label: 'Safety & Support',
    items: [
      { key: 'reports', label: 'Reports & Moderation', short: 'RM', description: 'Investigate content reports with internal notes' },
      { key: 'safety', label: 'Safety & Security', short: 'SS', description: 'Security events, active sessions, and audit logs' },
      { key: 'support', label: 'Support Management', short: 'SP', description: 'Track and resolve school and user tickets' },
    ],
  },
  {
    id: 'business',
    label: 'Business & Governance',
    items: [
      { key: 'subscriptions', label: 'Subscriptions', short: 'SB', description: 'Plans, school assignments, and renewals' },
      { key: 'payments', label: 'Payment Management', short: 'PM', description: 'Verified transactions and finance notes' },
      { key: 'analytics', label: 'Analytics & Reports', short: 'AN', description: 'Platform breakdowns with CSV and PDF exports' },
      { key: 'roles', label: 'Roles & Permissions', short: 'RB', description: 'Configurable RBAC matrix and delegated admins' },
      { key: 'settings', label: 'Platform Settings', short: 'ST', description: 'Categorized global configuration values' },
    ],
  },
];

export const ALL_NAV_ITEMS = SUPER_ADMIN_NAV_GROUPS.flatMap((g) => g.items);

export interface SuperAdminMe {
  userId: string;
  email: string;
  roleCode: string;
  roleName: string;
  isRoot: boolean;
  allowedModules: string[];
  permissions: { moduleKey: string; action: string }[];
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface NotifyFn {
  (msg: string, tone: 'success' | 'error'): void;
}
