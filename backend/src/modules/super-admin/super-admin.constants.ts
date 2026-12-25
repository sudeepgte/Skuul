import { AdminPermissionAction } from '@prisma/client';

export const SUPER_ADMIN_MODULES = [
  'dashboard',
  'schools',
  'users',
  'students',
  'teachers',
  'parents',
  'school_admins',
  'content',
  'social_feed',
  'communities',
  'clubs',
  'learning_hub',
  'competitions',
  'events',
  'talent_passport',
  'leaderboards',
  'special_experiences',
  'notifications',
  'reports',
  'safety',
  'support',
  'subscriptions',
  'payments',
  'analytics',
  'roles',
  'settings',
] as const;

export type SuperAdminModuleKey = (typeof SUPER_ADMIN_MODULES)[number];

export const ALL_PERMISSION_ACTIONS: AdminPermissionAction[] = [
  AdminPermissionAction.VIEW,
  AdminPermissionAction.CREATE,
  AdminPermissionAction.EDIT,
  AdminPermissionAction.DELETE,
  AdminPermissionAction.APPROVE,
  AdminPermissionAction.REJECT,
  AdminPermissionAction.PUBLISH,
  AdminPermissionAction.SUSPEND,
  AdminPermissionAction.EXPORT,
  AdminPermissionAction.MANAGE_PERMISSIONS,
];

export interface DefaultRoleSpec {
  code: string;
  name: string;
  description: string;
  modules: SuperAdminModuleKey[];
  actions: AdminPermissionAction[];
}

export const DEFAULT_ADMIN_ROLES: DefaultRoleSpec[] = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Admin',
    description: 'Full platform governance, RBAC, security, finance, and operations authority.',
    modules: [...SUPER_ADMIN_MODULES],
    actions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    code: 'PLATFORM_ADMIN',
    name: 'Platform Admin',
    description:
      'Broad platform operations except managing permissions and critical security settings.',
    modules: SUPER_ADMIN_MODULES.filter((m) => m !== 'roles' && m !== 'settings'),
    actions: ALL_PERMISSION_ACTIONS.filter((a) => a !== AdminPermissionAction.MANAGE_PERMISSIONS),
  },
  {
    code: 'SCHOOL_MGMT_ADMIN',
    name: 'School Management Admin',
    description: 'Manages school onboarding, approvals, profiles, and school admin assignments.',
    modules: [
      'dashboard',
      'schools',
      'school_admins',
      'teachers',
      'students',
      'parents',
      'analytics',
    ],
    actions: [
      AdminPermissionAction.VIEW,
      AdminPermissionAction.CREATE,
      AdminPermissionAction.EDIT,
      AdminPermissionAction.APPROVE,
      AdminPermissionAction.REJECT,
      AdminPermissionAction.SUSPEND,
      AdminPermissionAction.EXPORT,
    ],
  },
  {
    code: 'USER_MGMT_ADMIN',
    name: 'User Management Admin',
    description: 'Manages platform users, students, teachers, and parent consent records.',
    modules: ['dashboard', 'users', 'students', 'teachers', 'parents'],
    actions: [
      AdminPermissionAction.VIEW,
      AdminPermissionAction.EDIT,
      AdminPermissionAction.APPROVE,
      AdminPermissionAction.REJECT,
      AdminPermissionAction.SUSPEND,
    ],
  },
  {
    code: 'CONTENT_ADMIN',
    name: 'Content Admin',
    description:
      'Manages editorial content, social feed moderation, communities, and learning hub.',
    modules: [
      'dashboard',
      'content',
      'social_feed',
      'communities',
      'clubs',
      'learning_hub',
      'special_experiences',
    ],
    actions: [
      AdminPermissionAction.VIEW,
      AdminPermissionAction.CREATE,
      AdminPermissionAction.EDIT,
      AdminPermissionAction.DELETE,
      AdminPermissionAction.APPROVE,
      AdminPermissionAction.REJECT,
      AdminPermissionAction.PUBLISH,
    ],
  },
  {
    code: 'COMPETITION_ADMIN',
    name: 'Competition Admin',
    description: 'Manages platform competitions, events, and leaderboards.',
    modules: [
      'dashboard',
      'competitions',
      'events',
      'leaderboards',
      'talent_passport',
      'special_experiences',
    ],
    actions: [
      AdminPermissionAction.VIEW,
      AdminPermissionAction.CREATE,
      AdminPermissionAction.EDIT,
      AdminPermissionAction.APPROVE,
      AdminPermissionAction.REJECT,
      AdminPermissionAction.PUBLISH,
      AdminPermissionAction.EXPORT,
    ],
  },
  {
    code: 'FINANCE_ADMIN',
    name: 'Finance Admin',
    description:
      'Manages subscription plans, school subscriptions, payment review, and financial exports.',
    modules: ['dashboard', 'subscriptions', 'payments', 'analytics'],
    actions: [
      AdminPermissionAction.VIEW,
      AdminPermissionAction.CREATE,
      AdminPermissionAction.EDIT,
      AdminPermissionAction.EXPORT,
    ],
  },
  {
    code: 'SUPPORT_ADMIN',
    name: 'Support Admin',
    description: 'Handles support tickets, user inquiries, and platform announcements.',
    modules: ['dashboard', 'support', 'notifications', 'users'],
    actions: [AdminPermissionAction.VIEW, AdminPermissionAction.CREATE, AdminPermissionAction.EDIT],
  },
  {
    code: 'MODERATOR',
    name: 'Moderator',
    description: 'Reviews user reports, moderates social content, and monitors safety events.',
    modules: ['dashboard', 'reports', 'social_feed', 'communities', 'safety'],
    actions: [
      AdminPermissionAction.VIEW,
      AdminPermissionAction.EDIT,
      AdminPermissionAction.APPROVE,
      AdminPermissionAction.REJECT,
      AdminPermissionAction.SUSPEND,
    ],
  },
  {
    code: 'ANALYTICS_VIEWER',
    name: 'Analytics Viewer',
    description: 'Read-only access to dashboard KPIs, analytics, and permitted exports.',
    modules: ['dashboard', 'analytics', 'schools', 'competitions', 'events'],
    actions: [AdminPermissionAction.VIEW, AdminPermissionAction.EXPORT],
  },
];

export const ROOT_SUPER_ADMIN_EMAIL = 'superadmin@skillskuul.com';
