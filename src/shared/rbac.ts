export const RBAC_MODULES = [
  { id: 'dashboard', label: 'Dashboard', description: 'Overview metrics, live activity, and quick links' },
  { id: 'bookings', label: 'Bookings', description: 'Reservations, PNR confirmation, rejection, and vouchers' },
  { id: 'activities', label: 'Activities', description: 'Attraction catalog, pricing tiers, and availability' },
  { id: 'customers', label: 'Customers', description: 'Traveler directory, contact info, and booking history' },
  { id: 'agents', label: 'Agents', description: 'Employee profiles, job roles, permissions, and audit logs' },
  { id: 'marketing', label: 'Marketing', description: 'Promotional banners, announcement bar, and coupons' },
  { id: 'content', label: 'Content', description: 'Editorial blog articles and media storage library' },
  { id: 'appearance', label: 'Appearance', description: 'Website settings, logo/favicon, theme, and navigation menus' },
  { id: 'payments', label: 'Payments', description: 'Payment transactions, PayPal captures, and refunds' },
  { id: 'reports', label: 'Reports', description: 'Business reports, revenue summaries, and analytics' },
  { id: 'support', label: 'Support', description: 'Customer support tickets and internal escalations' },
  { id: 'settings', label: 'Settings', description: 'Platform settings, security policy, and integrations' },
] as const;

export type RbacModuleId = (typeof RBAC_MODULES)[number]['id'];

export const RBAC_ACTIONS = [
  { id: 'view', label: 'View' },
  { id: 'create', label: 'Create' },
  { id: 'edit', label: 'Edit' },
  { id: 'delete', label: 'Delete' },
  { id: 'approve', label: 'Approve' },
  { id: 'export', label: 'Export' },
  { id: 'manage', label: 'Manage' },
] as const;

export type RbacActionId = (typeof RBAC_ACTIONS)[number]['id'];

export type ModulePermissions = Record<RbacActionId, boolean>;
export type PermissionMatrix = Record<RbacModuleId, ModulePermissions>;

export type OverrideSetting = 'inherit' | 'allow' | 'deny';
export type PermissionOverrides = Partial<Record<RbacModuleId, Partial<Record<RbacActionId, OverrideSetting>>>>;

export type AgentStatus = 'active' | 'inactive' | 'suspended' | 'pending';

export interface AgentRoleRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  isSystem: boolean;
  permissions: PermissionMatrix;
  agentCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AgentProfileRecord {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  photoUrl: string;
  jobTitle: string;
  department: string;
  roleId: string;
  roleName?: string;
  roleSlug?: string;
  status: AgentStatus;
  permissionOverrides: PermissionOverrides;
  effectivePermissions?: PermissionMatrix;
  hasPassword?: boolean;
  invitePending?: boolean;
  inviteExpiresAt?: string | null;
  dateJoined: string;
  lastLoginAt: string | null;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentActivityLogRecord {
  id: string;
  agentId: string;
  agentName: string;
  agentEmail: string;
  module: string;
  action: string;
  recordId: string;
  summary: string;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string;
  createdAt: string;
}

export const SUPER_ADMIN_EMAILS = new Set([
  'admin@tiqsey.com',
  'superadmin@tiqsey.com',
  'bigbakket@gmail.com',
]);

export function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return SUPER_ADMIN_EMAILS.has(email.trim().toLowerCase());
}

export function createEmptyModulePermissions(fill = false): ModulePermissions {
  return {
    view: fill,
    create: fill,
    edit: fill,
    delete: fill,
    approve: fill,
    export: fill,
    manage: fill,
  };
}

export function createEmptyPermissionMatrix(fill = false): PermissionMatrix {
  return {
    dashboard: createEmptyModulePermissions(fill),
    bookings: createEmptyModulePermissions(fill),
    activities: createEmptyModulePermissions(fill),
    customers: createEmptyModulePermissions(fill),
    agents: createEmptyModulePermissions(fill),
    marketing: createEmptyModulePermissions(fill),
    content: createEmptyModulePermissions(fill),
    appearance: createEmptyModulePermissions(fill),
    payments: createEmptyModulePermissions(fill),
    reports: createEmptyModulePermissions(fill),
    support: createEmptyModulePermissions(fill),
    settings: createEmptyModulePermissions(fill),
  };
}

function buildMatrix(
  grants: Partial<Record<RbacModuleId, Partial<ModulePermissions> | RbacActionId[]>>
): PermissionMatrix {
  const matrix = createEmptyPermissionMatrix(false);
  for (const mod of RBAC_MODULES) {
    const spec = grants[mod.id];
    if (!spec) continue;
    if (Array.isArray(spec)) {
      for (const action of spec) {
        if (action in matrix[mod.id]) {
          matrix[mod.id][action] = true;
        }
      }
    } else {
      for (const action of RBAC_ACTIONS) {
        if (typeof spec[action.id] === 'boolean') {
          matrix[mod.id][action.id] = Boolean(spec[action.id]);
        }
      }
    }
  }
  return matrix;
}

export function normalizePermissionMatrix(raw: unknown, fallbackFill = false): PermissionMatrix {
  const matrix = createEmptyPermissionMatrix(fallbackFill);
  if (!raw || typeof raw !== 'object') return matrix;
  const source = raw as Record<string, unknown>;
  for (const mod of RBAC_MODULES) {
    const modRaw = source[mod.id];
    if (!modRaw || typeof modRaw !== 'object') continue;
    const modObj = modRaw as Record<string, unknown>;
    for (const act of RBAC_ACTIONS) {
      if (typeof modObj[act.id] === 'boolean') {
        matrix[mod.id][act.id] = Boolean(modObj[act.id]);
      }
    }
  }
  return matrix;
}

export function normalizePermissionOverrides(raw: unknown): PermissionOverrides {
  const clean: PermissionOverrides = {};
  if (!raw || typeof raw !== 'object') return clean;
  const source = raw as Record<string, unknown>;
  for (const mod of RBAC_MODULES) {
    const modRaw = source[mod.id];
    if (!modRaw || typeof modRaw !== 'object') continue;
    const modObj = modRaw as Record<string, unknown>;
    const nextMod: Partial<Record<RbacActionId, OverrideSetting>> = {};
    for (const act of RBAC_ACTIONS) {
      const val = modObj[act.id];
      if (val === 'allow' || val === 'deny') {
        nextMod[act.id] = val;
      }
    }
    if (Object.keys(nextMod).length > 0) {
      clean[mod.id] = nextMod;
    }
  }
  return clean;
}

export function computeEffectivePermissions(
  rolePermissions: PermissionMatrix | null | undefined,
  overrides?: PermissionOverrides | null,
  isSuperAdmin = false
): PermissionMatrix {
  if (isSuperAdmin) {
    return createEmptyPermissionMatrix(true);
  }
  const base = normalizePermissionMatrix(rolePermissions, false);
  if (!overrides) return base;
  for (const mod of RBAC_MODULES) {
    const modOverride = overrides[mod.id];
    if (!modOverride) continue;
    for (const act of RBAC_ACTIONS) {
      const setting = modOverride[act.id];
      if (setting === 'allow') base[mod.id][act.id] = true;
      if (setting === 'deny') base[mod.id][act.id] = false;
    }
  }
  return base;
}

export function hasModulePermission(
  matrix: PermissionMatrix | null | undefined,
  moduleId: RbacModuleId,
  actionId: RbacActionId = 'view',
  isSuperAdmin = false
): boolean {
  if (isSuperAdmin) return true;
  if (!matrix) return false;
  const modPerms = matrix[moduleId];
  if (!modPerms) return false;
  if (actionId !== 'view' && modPerms.manage && moduleId !== 'agents' && moduleId !== 'settings') {
    // Allow explicit manage only where granted, while still honoring explicit boolean flags
    return Boolean(modPerms[actionId]);
  }
  return Boolean(modPerms[actionId]);
}

export function countEnabledPermissions(matrix: PermissionMatrix | null | undefined): number {
  if (!matrix) return 0;
  let total = 0;
  for (const mod of RBAC_MODULES) {
    const m = matrix[mod.id];
    if (!m) continue;
    for (const act of RBAC_ACTIONS) {
      if (m[act.id]) total += 1;
    }
  }
  return total;
}

export function mapAdminConfigSectionToModule(section: string): RbacModuleId {
  const s = section.trim().toLowerCase();
  if (
    s === 'announcement_bar' ||
    s === 'promotional_banners' ||
    s === 'large_hero_banner' ||
    s === 'coupons' ||
    s === 'marketing_coupons'
  ) {
    return 'marketing';
  }
  if (s === 'website_settings' || s === 'theme_settings' || s === 'navigation_menus') {
    return 'appearance';
  }
  if (s === 'blog' || s === 'blog_posts' || s === 'storage') {
    return 'content';
  }
  return 'settings';
}

export const SUPER_ADMIN_ROLE_INFO = {
  id: 'role-super-admin',
  name: 'Super Admin',
  slug: 'super_admin',
  description: 'Full system access across all modules, settings, financial controls, and security policies.',
  accessSummary: 'Full system access',
  isSystem: true,
  isRoot: true,
} as const;

export const CORE_ROLE_ACCESS_STRUCTURE: Array<{
  id: string;
  role: string;
  slug: string;
  access: string;
}> = [
  { id: 'role-super-admin', role: 'Super Admin', slug: 'super_admin', access: 'Full system access' },
  { id: 'role-admin-manager', role: 'Admin Manager', slug: 'admin_manager', access: 'Manage employees and assigned permissions' },
  { id: 'role-booking-manager', role: 'Booking Manager', slug: 'booking_manager', access: 'Manage bookings and agents' },
  { id: 'role-booking-agent', role: 'Booking Agent', slug: 'booking_agent', access: 'View and process assigned bookings' },
  { id: 'role-customer-support', role: 'Customer Support', slug: 'customer_support', access: 'Manage customer queries' },
  { id: 'role-content-manager', role: 'Content Manager', slug: 'content_manager', access: 'Manage destinations and activities' },
  { id: 'role-finance-manager', role: 'Finance Manager', slug: 'finance_manager', access: 'Manage payments and refunds' },
];

export const BUILTIN_AGENT_ROLES: Array<{
  id: string;
  name: string;
  slug: string;
  description: string;
  isSystem: boolean;
  permissions: PermissionMatrix;
}> = [
  {
    id: 'role-admin-manager',
    name: 'Admin Manager',
    slug: 'admin_manager',
    description: 'Manage employees and assigned permissions across departments, custom roles, and audit logs.',
    isSystem: true,
    permissions: buildMatrix({
      dashboard: ['view'],
      agents: ['view', 'create', 'edit', 'delete', 'approve', 'export', 'manage'],
      settings: ['view'],
      reports: ['view'],
    }),
  },
  {
    id: 'role-booking-manager',
    name: 'Booking Manager',
    slug: 'booking_manager',
    description: 'Manage bookings and agents: confirm, reject, cancel, assign bookings, and oversee booking agents.',
    isSystem: true,
    permissions: buildMatrix({
      dashboard: ['view'],
      bookings: ['view', 'create', 'edit', 'delete', 'approve', 'export', 'manage'],
      agents: ['view', 'create', 'edit', 'approve', 'export', 'manage'],
      activities: ['view'],
      customers: ['view', 'create', 'edit', 'export'],
      reports: ['view', 'export'],
      support: ['view', 'create', 'edit'],
    }),
  },
  {
    id: 'role-booking-agent',
    name: 'Booking Agent',
    slug: 'booking_agent',
    description: 'View and process assigned bookings, update traveler details, confirm vouchers, and track assigned orders.',
    isSystem: true,
    permissions: buildMatrix({
      dashboard: ['view'],
      bookings: ['view', 'edit', 'approve', 'export'],
      customers: ['view'],
      activities: ['view'],
      support: ['view'],
    }),
  },
  {
    id: 'role-customer-support',
    name: 'Customer Support',
    slug: 'customer_support',
    description: 'Manage customer queries, resolve support tickets, look up bookings, and assist travelers.',
    isSystem: true,
    permissions: buildMatrix({
      dashboard: ['view'],
      support: ['view', 'create', 'edit', 'delete', 'approve', 'export', 'manage'],
      customers: ['view', 'create', 'edit'],
      bookings: ['view', 'edit'],
      activities: ['view'],
    }),
  },
  {
    id: 'role-content-manager',
    name: 'Content Manager',
    slug: 'content_manager',
    description: 'Manage destinations and activities, pricing, schedules, editorial blogs, and storefront appearance.',
    isSystem: true,
    permissions: buildMatrix({
      dashboard: ['view'],
      activities: ['view', 'create', 'edit', 'delete', 'approve', 'export', 'manage'],
      content: ['view', 'create', 'edit', 'delete', 'approve', 'export', 'manage'],
      appearance: ['view', 'create', 'edit', 'manage'],
      marketing: ['view', 'edit'],
    }),
  },
  {
    id: 'role-finance-manager',
    name: 'Finance Manager',
    slug: 'finance_manager',
    description: 'Manage payments and refunds, PayPal capture settlements, financial exports, and revenue reporting.',
    isSystem: true,
    permissions: buildMatrix({
      dashboard: ['view', 'export'],
      payments: ['view', 'create', 'edit', 'approve', 'export', 'manage'],
      bookings: ['view', 'approve', 'export'],
      reports: ['view', 'export', 'manage'],
      customers: ['view', 'export'],
    }),
  },
  {
    id: 'role-activity-manager',
    name: 'Activity Manager',
    slug: 'activity_manager',
    description: 'Manages attraction listings, pricing tiers, availability slots, and catalog media.',
    isSystem: true,
    permissions: buildMatrix({
      dashboard: ['view'],
      activities: ['view', 'create', 'edit', 'delete', 'approve', 'export', 'manage'],
      content: ['view', 'create', 'edit'],
      bookings: ['view'],
    }),
  },
  {
    id: 'role-marketing-manager',
    name: 'Marketing Manager',
    slug: 'marketing_manager',
    description: 'Controls promotional banners, announcement bars, coupon campaigns, and campaign performance.',
    isSystem: true,
    permissions: buildMatrix({
      dashboard: ['view'],
      marketing: ['view', 'create', 'edit', 'delete', 'approve', 'export', 'manage'],
      content: ['view', 'create', 'edit'],
      appearance: ['view', 'edit'],
      reports: ['view', 'export'],
      activities: ['view'],
    }),
  },
  {
    id: 'role-report-analyst',
    name: 'Report Analyst',
    slug: 'report_analyst',
    description: 'Read and export access across dashboards, business reports, bookings, and payment summaries.',
    isSystem: true,
    permissions: buildMatrix({
      dashboard: ['view', 'export'],
      reports: ['view', 'export', 'manage'],
      bookings: ['view', 'export'],
      activities: ['view', 'export'],
      payments: ['view', 'export'],
      customers: ['view'],
    }),
  },
];

export function canManageEmployeePermissionsRole(options: {
  isSuperAdmin?: boolean;
  roleSlug?: string | null;
  permissions?: PermissionMatrix | null;
}): boolean {
  if (options.isSuperAdmin) return true;
  const slug = String(options.roleSlug || '').trim().toLowerCase();
  if (slug === 'admin_manager' || slug === 'super_admin') return true;
  // Also allow custom roles explicitly granted full agents management + deletion
  return Boolean(
    options.permissions?.agents?.manage &&
      options.permissions?.agents?.delete &&
      options.permissions?.agents?.edit
  );
}

export function isBookingAgentRoleSlug(slug?: string | null): boolean {
  return String(slug || '').trim().toLowerCase() === 'booking_agent';
}

export function mapLegacyRoleToDefaultAgentRoleId(legacyRole?: string): string {
  const r = String(legacyRole || '').toLowerCase().trim();
  if (r === 'admin_manager') return 'role-admin-manager';
  if (r === 'booking_agent') return 'role-booking-agent';
  if (r === 'finance_manager') return 'role-finance-manager';
  if (r === 'support' || r === 'customer_support' || r === 'customer_support_agent') {
    return 'role-customer-support';
  }
  if (r === 'content_editor' || r === 'content_manager') return 'role-content-manager';
  if (r === 'operations' || r === 'booking_manager') return 'role-booking-manager';
  return 'role-booking-manager';
}

export function mapAgentRoleSlugToLegacyAdminRole(
  slug?: string
):
  | 'super_admin'
  | 'admin_manager'
  | 'booking_manager'
  | 'booking_agent'
  | 'customer_support'
  | 'content_manager'
  | 'finance_manager'
  | 'operations'
  | 'content_editor'
  | 'support' {
  const s = String(slug || '').toLowerCase().trim();
  if (s === 'super_admin') return 'super_admin';
  if (s === 'admin_manager' || s === 'admin') return 'admin_manager';
  if (s === 'booking_agent') return 'booking_agent';
  if (s === 'booking_manager' || s === 'operations') return 'booking_manager';
  if (s === 'customer_support' || s === 'customer_support_agent' || s === 'support') return 'customer_support';
  if (s === 'content_manager' || s === 'marketing_manager' || s === 'activity_manager' || s === 'content_editor') {
    return 'content_manager';
  }
  if (s === 'finance_manager') return 'finance_manager';
  return 'booking_manager';
}
