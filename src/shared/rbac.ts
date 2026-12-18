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

export const BUILTIN_AGENT_ROLES: Array<{
  id: string;
  name: string;
  slug: string;
  description: string;
  isSystem: boolean;
  permissions: PermissionMatrix;
}> = [
  {
    id: 'role-booking-manager',
    name: 'Booking Manager',
    slug: 'booking_manager',
    description: 'Confirms, updates, exports, and cancels customer bookings and dispatches admission vouchers.',
    isSystem: true,
    permissions: buildMatrix({
      dashboard: ['view'],
      bookings: ['view', 'create', 'edit', 'approve', 'export', 'manage'],
      activities: ['view'],
      customers: ['view', 'create', 'edit', 'export'],
      reports: ['view', 'export'],
      support: ['view', 'create', 'edit'],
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
    id: 'role-customer-support',
    name: 'Customer Support Agent',
    slug: 'customer_support_agent',
    description: 'Handles traveler support tickets, reservation lookups, and guest contact updates.',
    isSystem: true,
    permissions: buildMatrix({
      dashboard: ['view'],
      bookings: ['view', 'edit'],
      customers: ['view', 'create', 'edit'],
      support: ['view', 'create', 'edit', 'approve', 'manage'],
      activities: ['view'],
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
    id: 'role-content-manager',
    name: 'Content Manager',
    slug: 'content_manager',
    description: 'Publishes editorial blog stories, manages media storage, and maintains storefront appearance.',
    isSystem: true,
    permissions: buildMatrix({
      dashboard: ['view'],
      content: ['view', 'create', 'edit', 'delete', 'approve', 'manage'],
      appearance: ['view', 'edit'],
      activities: ['view', 'edit'],
      marketing: ['view', 'edit'],
    }),
  },
  {
    id: 'role-finance-manager',
    name: 'Finance Manager',
    slug: 'finance_manager',
    description: 'Oversees payment settlements, PayPal capture refunds, financial exports, and revenue reporting.',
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

export function mapLegacyRoleToDefaultAgentRoleId(legacyRole?: string): string {
  const r = String(legacyRole || '').toLowerCase().trim();
  if (r === 'support') return 'role-customer-support';
  if (r === 'content_editor') return 'role-content-manager';
  if (r === 'operations') return 'role-booking-manager';
  return 'role-booking-manager';
}

export function mapAgentRoleSlugToLegacyAdminRole(
  slug?: string
): 'super_admin' | 'admin' | 'operations' | 'content_editor' | 'support' {
  const s = String(slug || '').toLowerCase().trim();
  if (s === 'super_admin') return 'super_admin';
  if (s === 'customer_support_agent' || s === 'support') return 'support';
  if (s === 'content_manager' || s === 'marketing_manager' || s === 'content_editor') {
    return 'content_editor';
  }
  return 'operations';
}
