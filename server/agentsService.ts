import crypto from 'crypto';
import type express from 'express';
import type Database from 'better-sqlite3';
import {
  BUILTIN_AGENT_ROLES,
  RBAC_ACTIONS,
  RBAC_MODULES,
  canManageEmployeePermissionsRole,
  computeEffectivePermissions,
  createEmptyPermissionMatrix,
  hasModulePermission,
  isSuperAdminEmail,
  mapAgentRoleSlugToLegacyAdminRole,
  mapLegacyRoleToDefaultAgentRoleId,
  normalizePermissionMatrix,
  normalizePermissionOverrides,
  type AgentActivityLogRecord,
  type AgentProfileRecord,
  type AgentRoleRecord,
  type AgentStatus,
  type PermissionMatrix,
  type PermissionOverrides,
  type RbacActionId,
  type RbacModuleId,
} from '../src/shared/rbac';
import type { ApiIntegrationsRuntimeService } from './apiIntegrations';
import { sendTransactionalEmail } from './emailService';

const INVITE_TTL_MS = 72 * 60 * 60 * 1000; // 72 hours
const VALID_STATUSES = new Set<AgentStatus>(['active', 'inactive', 'suspended', 'pending']);

export interface ResolvedStaffContext {
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  reason?: string;
  email: string;
  name: string;
  userId: string;
  agentId: string | null;
  roleId: string | null;
  roleName: string;
  roleSlug: string;
  status: string;
  photoUrl: string;
  permissions: PermissionMatrix;
  agent: AgentProfileRecord | null;
}

export interface AgentsServiceDeps {
  app: express.Express;
  db: Database.Database;
  getSignedSessionUser: (req: express.Request) => Record<string, any> | null;
  isValidCsrfRequest: (req: express.Request) => boolean;
  getSupabaseClient: () => any;
  syncSiteSettingToSupabase: (key: string, value: string, updatedAt: string) => Promise<boolean>;
  getApiIntegrationsRuntime: () => ApiIntegrationsRuntimeService | null;
  signAndSetSessionCookie?: (
    req: express.Request,
    res: express.Response,
    user: {
      id: string;
      name: string;
      email: string;
      role: string;
      isSuperAdmin: boolean;
      agentId?: string | null;
      roleId?: string | null;
    }
  ) => void;
}

export function hashAgentPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyAgentPassword(password: string, storedHash?: string | null, storedSalt?: string | null): boolean {
  if (!password || !storedHash || !storedSalt) return false;
  try {
    const calc = crypto.scryptSync(password, String(storedSalt), 64).toString('hex');
    const a = Buffer.from(calc, 'utf8');
    const b = Buffer.from(String(storedHash), 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function hashInviteToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function slugifyRoleName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || `custom_role_${Date.now()}`;
}

function generateEmployeeId(db: Database.Database): string {
  const rows = db.prepare('SELECT employee_id FROM agent_profiles').all() as Array<{ employee_id?: string }>;
  let maxNum = 1000;
  for (const r of rows) {
    const m = String(r.employee_id || '').match(/TQ-EMP-(\d+)/i);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `TQ-EMP-${maxNum + 1}`;
}

export const SUPABASE_RBAC_SQL_SCRIPT = `-- ============================================================================
-- Tiqsey Agents Management, Granular RBAC & Activity Audit Log Schema + RLS
-- Run inside Supabase SQL Editor (idempotent, preserves existing tables)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.agent_roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  permissions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.agent_profiles (
  id TEXT PRIMARY KEY,
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  employee_id TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  job_title TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  role_id TEXT NOT NULL REFERENCES public.agent_roles(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('active', 'inactive', 'suspended', 'pending')),
  permission_overrides_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  date_joined DATE NOT NULL DEFAULT CURRENT_DATE,
  last_login_at TIMESTAMPTZ NULL,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.agent_permissions (
  id TEXT PRIMARY KEY,
  role_id TEXT NOT NULL REFERENCES public.agent_roles(id) ON DELETE CASCADE,
  module_id TEXT NOT NULL,
  can_view BOOLEAN NOT NULL DEFAULT FALSE,
  can_create BOOLEAN NOT NULL DEFAULT FALSE,
  can_edit BOOLEAN NOT NULL DEFAULT FALSE,
  can_delete BOOLEAN NOT NULL DEFAULT FALSE,
  can_approve BOOLEAN NOT NULL DEFAULT FALSE,
  can_export BOOLEAN NOT NULL DEFAULT FALSE,
  can_manage BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (role_id, module_id)
);

CREATE TABLE IF NOT EXISTS public.agent_activity_logs (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL DEFAULT '',
  agent_name TEXT NOT NULL,
  agent_email TEXT NOT NULL DEFAULT '',
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  record_id TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  metadata_json JSONB NULL,
  ip_address TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_profiles_email ON public.agent_profiles (lower(email));
CREATE INDEX IF NOT EXISTS idx_agent_profiles_role ON public.agent_profiles (role_id);
CREATE INDEX IF NOT EXISTS idx_agent_profiles_status ON public.agent_profiles (status);
CREATE INDEX IF NOT EXISTS idx_agent_logs_agent ON public.agent_activity_logs (agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_logs_module ON public.agent_activity_logs (module, created_at DESC);

-- Helper functions for Row Level Security
CREATE OR REPLACE FUNCTION public.is_tiqsey_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT COALESCE(
    lower(auth.jwt() ->> 'email') IN ('admin@tiqsey.com', 'superadmin@tiqsey.com', 'bigbakket@gmail.com'),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.tiqsey_has_permission(target_module TEXT, target_action TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
AS $$
DECLARE
  caller_email TEXT := lower(COALESCE(auth.jwt() ->> 'email', ''));
  agent_row public.agent_profiles%ROWTYPE;
  role_row public.agent_roles%ROWTYPE;
  override_val TEXT;
  role_val BOOLEAN;
BEGIN
  IF caller_email = '' THEN
    RETURN FALSE;
  END IF;
  IF public.is_tiqsey_super_admin() THEN
    RETURN TRUE;
  END IF;
  SELECT * INTO agent_row
  FROM public.agent_profiles
  WHERE lower(email) = caller_email AND status = 'active'
  LIMIT 1;
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;
  override_val := agent_row.permission_overrides_json -> target_module ->> target_action;
  IF override_val = 'allow' THEN
    RETURN TRUE;
  ELSIF override_val = 'deny' THEN
    RETURN FALSE;
  END IF;
  SELECT * INTO role_row FROM public.agent_roles WHERE id = agent_row.role_id LIMIT 1;
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;
  role_val := COALESCE((role_row.permissions_json -> target_module ->> target_action)::BOOLEAN, FALSE);
  RETURN role_val;
END;
$$;

-- Enable Row Level Security across all RBAC & audit tables
ALTER TABLE public.agent_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_activity_logs ENABLE ROW LEVEL SECURITY;

-- Roles policies: Super Admin / Agents Managers can write; active staff can read
DROP POLICY IF EXISTS "Super admin manages agent_roles" ON public.agent_roles;
CREATE POLICY "Super admin manages agent_roles"
  ON public.agent_roles FOR ALL
  USING (public.is_tiqsey_super_admin())
  WITH CHECK (public.is_tiqsey_super_admin());

DROP POLICY IF EXISTS "Active staff can read agent_roles" ON public.agent_roles;
CREATE POLICY "Active staff can read agent_roles"
  ON public.agent_roles FOR SELECT
  USING (
    public.is_tiqsey_super_admin() OR
    EXISTS (
      SELECT 1 FROM public.agent_profiles ap
      WHERE lower(ap.email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
        AND ap.status = 'active'
    )
  );

-- Granular permissions policies
DROP POLICY IF EXISTS "Super admin manages agent_permissions" ON public.agent_permissions;
CREATE POLICY "Super admin manages agent_permissions"
  ON public.agent_permissions FOR ALL
  USING (public.is_tiqsey_super_admin())
  WITH CHECK (public.is_tiqsey_super_admin());

DROP POLICY IF EXISTS "Active staff can read agent_permissions" ON public.agent_permissions;
CREATE POLICY "Active staff can read agent_permissions"
  ON public.agent_permissions FOR SELECT
  USING (
    public.is_tiqsey_super_admin() OR
    EXISTS (
      SELECT 1 FROM public.agent_profiles ap
      WHERE lower(ap.email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
        AND ap.status = 'active'
    )
  );

-- Agent profiles policies: Super Admin full control; active agents can view own profile & permitted directory
DROP POLICY IF EXISTS "Super admin manages agent_profiles" ON public.agent_profiles;
CREATE POLICY "Super admin manages agent_profiles"
  ON public.agent_profiles FOR ALL
  USING (public.is_tiqsey_super_admin())
  WITH CHECK (public.is_tiqsey_super_admin());

DROP POLICY IF EXISTS "Agents can read own or permitted profiles" ON public.agent_profiles;
CREATE POLICY "Agents can read own or permitted profiles"
  ON public.agent_profiles FOR SELECT
  USING (
    public.is_tiqsey_super_admin()
    OR lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.tiqsey_has_permission('agents', 'view')
  );

-- Activity logs policies: immutable append for active staff, read for Super Admin or agents.view
DROP POLICY IF EXISTS "Authorized staff can view agent_activity_logs" ON public.agent_activity_logs;
CREATE POLICY "Authorized staff can view agent_activity_logs"
  ON public.agent_activity_logs FOR SELECT
  USING (
    public.is_tiqsey_super_admin()
    OR public.tiqsey_has_permission('agents', 'view')
    OR lower(agent_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "Active staff can append agent_activity_logs" ON public.agent_activity_logs;
CREATE POLICY "Active staff can append agent_activity_logs"
  ON public.agent_activity_logs FOR INSERT
  WITH CHECK (
    public.is_tiqsey_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.agent_profiles ap
      WHERE lower(ap.email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
        AND ap.status = 'active'
    )
  );
`;

export function ensureAgentsRbacSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agent_roles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      is_system INTEGER NOT NULL DEFAULT 0,
      permissions_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_profiles (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      photo_url TEXT NOT NULL DEFAULT '',
      job_title TEXT NOT NULL DEFAULT '',
      department TEXT NOT NULL DEFAULT '',
      role_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      permission_overrides_json TEXT NOT NULL DEFAULT '{}',
      password_hash TEXT NOT NULL DEFAULT '',
      password_salt TEXT NOT NULL DEFAULT '',
      invite_token_hash TEXT NOT NULL DEFAULT '',
      invite_expires_at TEXT NOT NULL DEFAULT '',
      date_joined TEXT NOT NULL,
      last_login_at TEXT,
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_agent_profiles_email ON agent_profiles(lower(email));
    CREATE INDEX IF NOT EXISTS idx_agent_profiles_role ON agent_profiles(role_id);
    CREATE INDEX IF NOT EXISTS idx_agent_profiles_status ON agent_profiles(status);

    CREATE TABLE IF NOT EXISTS agent_activity_logs (
      id TEXT PRIMARY KEY,
      agent_id TEXT NOT NULL DEFAULT '',
      agent_name TEXT NOT NULL,
      agent_email TEXT NOT NULL DEFAULT '',
      module TEXT NOT NULL,
      action TEXT NOT NULL,
      record_id TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_agent_logs_created ON agent_activity_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_agent_logs_agent ON agent_activity_logs(agent_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_agent_logs_module ON agent_activity_logs(module, created_at DESC);
  `);

  // Seed / upgrade built-in roles idempotently
  const now = new Date().toISOString();
  const RBAC_BUILTIN_VERSION = '2026-12-18-v2';
  let currentBuiltinVersion = '';
  try {
    const vRow = db
      .prepare("SELECT value FROM site_settings WHERE key = 'tiqsey_rbac_builtin_version'")
      .get() as { value?: string } | undefined;
    currentBuiltinVersion = String(vRow?.value || '');
  } catch {
    currentBuiltinVersion = '';
  }
  const shouldRefreshBuiltinPerms = currentBuiltinVersion !== RBAC_BUILTIN_VERSION;

  const upsertRole = db.prepare(
    shouldRefreshBuiltinPerms
      ? `
    INSERT INTO agent_roles (id, name, slug, description, is_system, permissions_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, 1, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      slug = excluded.slug,
      description = excluded.description,
      permissions_json = excluded.permissions_json,
      is_system = 1,
      updated_at = excluded.updated_at
  `
      : `
    INSERT INTO agent_roles (id, name, slug, description, is_system, permissions_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, 1, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      slug = excluded.slug,
      description = excluded.description,
      is_system = 1
  `
  );
  for (const role of BUILTIN_AGENT_ROLES) {
    upsertRole.run(
      role.id,
      role.name,
      role.slug,
      role.description,
      JSON.stringify(role.permissions),
      now,
      now
    );
  }
  if (shouldRefreshBuiltinPerms) {
    try {
      db.prepare(
        "INSERT INTO site_settings (key, value, updated_at) VALUES ('tiqsey_rbac_builtin_version', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
      ).run(RBAC_BUILTIN_VERSION, now);
    } catch {
      // Ignore if site_settings isn't ready yet
    }
  }

  // Sync any existing non-super-admin entries from Settings -> Admin Directory if not yet in agent_profiles
  try {
    const settingsRow = db
      .prepare("SELECT value FROM site_settings WHERE key = 'admin_platform_settings'")
      .get() as { value?: string } | undefined;
    if (settingsRow?.value) {
      const parsed = JSON.parse(settingsRow.value);
      const directory = Array.isArray(parsed?.adminDirectory) ? parsed.adminDirectory : [];
      for (const entry of directory) {
        const email = String(entry?.email || '').trim().toLowerCase();
        if (!email || isSuperAdminEmail(email)) continue;
        const existingAgent = db
          .prepare('SELECT id FROM agent_profiles WHERE lower(email) = ?')
          .get(email);
        if (existingAgent) continue;

        const roleId = mapLegacyRoleToDefaultAgentRoleId(entry.role);
        const mappedStatus: AgentStatus =
          entry.status === 'active'
            ? 'active'
            : entry.status === 'suspended'
            ? 'suspended'
            : 'pending';
        const empId = generateEmployeeId(db);
        const id = String(entry.id || `agt-${crypto.randomBytes(6).toString('hex')}`);
        const fullName = String(entry.name || email.split('@')[0]).trim();
        db.prepare(`
          INSERT INTO agent_profiles (
            id, employee_id, full_name, email, phone, photo_url, job_title, department,
            role_id, status, permission_overrides_json, password_hash, password_salt,
            invite_token_hash, invite_expires_at, date_joined, last_login_at, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, '', '', 'Operations Specialist', 'Operations', ?, ?, '{}', '', '', '', '', ?, NULL, 'system', ?, ?)
        `).run(id, empId, fullName, email, roleId, mappedStatus, now.slice(0, 10), now, now);
      }
    }
  } catch (err) {
    console.warn('[Agents RBAC] Initial Settings directory import skipped:', err);
  }
}

export function initAgentsService(deps: AgentsServiceDeps) {
  const {
    app,
    db,
    getSignedSessionUser,
    isValidCsrfRequest,
    getSupabaseClient,
    syncSiteSettingToSupabase,
    getApiIntegrationsRuntime,
  } = deps;

  ensureAgentsRbacSchema(db);

  const mapRoleRow = (row: any): AgentRoleRecord => {
    let parsedPerms: PermissionMatrix = createEmptyPermissionMatrix(false);
    try {
      parsedPerms = normalizePermissionMatrix(JSON.parse(row.permissions_json || '{}'), false);
    } catch {
      parsedPerms = createEmptyPermissionMatrix(false);
    }
    const countRow = db
      .prepare('SELECT COUNT(*) as cnt FROM agent_profiles WHERE role_id = ?')
      .get(row.id) as { cnt?: number } | undefined;

    return {
      id: String(row.id),
      name: String(row.name),
      slug: String(row.slug),
      description: String(row.description || ''),
      isSystem: Boolean(row.is_system),
      permissions: parsedPerms,
      agentCount: Number(countRow?.cnt || 0),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  };

  const getRoleById = (roleId: string): AgentRoleRecord | null => {
    if (!roleId) return null;
    const row = db.prepare('SELECT * FROM agent_roles WHERE id = ?').get(roleId) as any;
    return row ? mapRoleRow(row) : null;
  };

  const mapAgentRow = (row: any): AgentProfileRecord => {
    const role = getRoleById(String(row.role_id || '')) || getRoleById('role-booking-manager');
    let overrides: PermissionOverrides = {};
    try {
      overrides = normalizePermissionOverrides(JSON.parse(row.permission_overrides_json || '{}'));
    } catch {
      overrides = {};
    }
    const effective = computeEffectivePermissions(role?.permissions, overrides, false);

    return {
      id: String(row.id),
      employeeId: String(row.employee_id),
      fullName: String(row.full_name),
      email: String(row.email).toLowerCase(),
      phone: String(row.phone || ''),
      photoUrl: String(row.photo_url || ''),
      jobTitle: String(row.job_title || ''),
      department: String(row.department || ''),
      roleId: role ? role.id : String(row.role_id || 'role-booking-manager'),
      roleName: role?.name || 'Custom Role',
      roleSlug: role?.slug || 'custom_role',
      status: VALID_STATUSES.has(row.status) ? (row.status as AgentStatus) : 'pending',
      permissionOverrides: overrides,
      effectivePermissions: effective,
      hasPassword: Boolean(row.password_hash && row.password_salt),
      invitePending: Boolean(row.invite_token_hash && row.status === 'pending'),
      inviteExpiresAt: row.invite_expires_at || null,
      dateJoined: String(row.date_joined || String(row.created_at || '').slice(0, 10)),
      lastLoginAt: row.last_login_at ? String(row.last_login_at) : null,
      createdBy: String(row.created_by || ''),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  };

  const mapActivityLogRow = (row: any): AgentActivityLogRecord => {
    let metadata: Record<string, unknown> | null = null;
    try {
      if (row.metadata_json) {
        metadata = JSON.parse(row.metadata_json);
      }
    } catch {
      metadata = null;
    }
    return {
      id: String(row.id),
      agentId: String(row.agent_id || ''),
      agentName: String(row.agent_name || 'System'),
      agentEmail: String(row.agent_email || ''),
      module: String(row.module || 'system'),
      action: String(row.action || ''),
      recordId: String(row.record_id || ''),
      summary: String(row.summary || ''),
      metadata,
      ipAddress: String(row.ip_address || ''),
      createdAt: String(row.created_at),
    };
  };

  const extractClientIp = (req?: express.Request): string => {
    if (!req) return '';
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    return fwd || req.ip || '';
  };

  const syncAgentSnapshotToSupabase = async () => {
    try {
      const roles = (db.prepare('SELECT * FROM agent_roles ORDER BY is_system DESC, name ASC').all() as any[]).map(mapRoleRow);
      const agents = (db.prepare('SELECT * FROM agent_profiles ORDER BY datetime(created_at) DESC').all() as any[]).map(mapAgentRow);
      const now = new Date().toISOString();

      // Store resilient snapshot inside site_settings so stateless deployments retain RBAC even before SQL tables exist
      void syncSiteSettingToSupabase(
        'tiqsey_rbac_snapshot',
        JSON.stringify({ roles, agents, updatedAt: now }),
        now
      );

      const supabase = getSupabaseClient();
      if (!supabase) return;

      for (const r of roles) {
        await supabase.from('agent_roles').upsert(
          {
            id: r.id,
            name: r.name,
            slug: r.slug,
            description: r.description,
            is_system: r.isSystem,
            permissions_json: r.permissions,
            created_at: r.createdAt,
            updated_at: r.updatedAt,
          },
          { onConflict: 'id' }
        );
      }

      for (const a of agents) {
        await supabase.from('agent_profiles').upsert(
          {
            id: a.id,
            employee_id: a.employeeId,
            full_name: a.fullName,
            email: a.email,
            phone: a.phone,
            photo_url: a.photoUrl,
            job_title: a.jobTitle,
            department: a.department,
            role_id: a.roleId,
            status: a.status,
            permission_overrides_json: a.permissionOverrides,
            date_joined: a.dateJoined,
            last_login_at: a.lastLoginAt,
            created_by: a.createdBy || '',
            created_at: a.createdAt,
            updated_at: a.updatedAt,
          },
          { onConflict: 'id' }
        );
      }
    } catch {
      // Best-effort sync; SQLite remains authoritative offline fallback
    }
  };

  const syncAgentsToPlatformSettingsDirectory = async () => {
    try {
      const row = db
        .prepare("SELECT value FROM site_settings WHERE key = 'admin_platform_settings'")
        .get() as { value?: string } | undefined;
      if (!row?.value) return;
      const parsed = JSON.parse(row.value);
      const existingDir = Array.isArray(parsed?.adminDirectory) ? parsed.adminDirectory : [];

      const superEntries = existingDir.filter((e: any) =>
        isSuperAdminEmail(String(e?.email || ''))
      );
      const ensurePrimarySuper =
        superEntries.length > 0
          ? superEntries
          : [
              {
                id: 'adm-super',
                name: 'Tiqsey Super Admin',
                email: 'admin@tiqsey.com',
                role: 'super_admin',
                status: 'active',
                lastActive: 'Online',
              },
            ];

      const agentRows = db.prepare('SELECT * FROM agent_profiles ORDER BY datetime(created_at) ASC').all() as any[];
      const mappedAgents = agentRows.map((raw) => {
        const mapped = mapAgentRow(raw);
        return {
          id: mapped.id,
          name: mapped.fullName,
          email: mapped.email,
          role: mapAgentRoleSlugToLegacyAdminRole(mapped.roleSlug),
          status:
            mapped.status === 'active'
              ? 'active'
              : mapped.status === 'pending'
              ? 'invited'
              : 'suspended',
          lastActive: mapped.lastLoginAt ? mapped.lastLoginAt.slice(0, 10) : 'Pending first login',
        };
      });

      const mergedDir = [...ensurePrimarySuper, ...mappedAgents];
      const nextPayload = JSON.stringify({ ...parsed, adminDirectory: mergedDir });
      const now = new Date().toISOString();
      db.prepare(
        "INSERT INTO site_settings (key, value, updated_at) VALUES ('admin_platform_settings', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
      ).run(nextPayload, now);
      void syncSiteSettingToSupabase('admin_platform_settings', nextPayload, now);
    } catch (err) {
      console.warn('[Agents RBAC] Could not sync agents to adminDirectory:', err);
    }
  };

  const syncPlatformSettingsDirectoryToAgents = (
    adminDirectory: any[],
    actorEmail: string,
    actorIsSuperAdmin = true
  ) => {
    if (!Array.isArray(adminDirectory)) return;
    const now = new Date().toISOString();
    const keepEmails = new Set<string>();

    for (const entry of adminDirectory) {
      const email = String(entry?.email || '').trim().toLowerCase();
      if (!email || isSuperAdminEmail(email)) continue;
      keepEmails.add(email);

      const existing = db
        .prepare('SELECT * FROM agent_profiles WHERE lower(email) = ?')
        .get(email) as any;

      const mappedStatus: AgentStatus =
        entry?.status === 'active'
          ? 'active'
          : entry?.status === 'suspended'
          ? 'suspended'
          : 'pending';
      const mappedRoleId = mapLegacyRoleToDefaultAgentRoleId(entry?.role);
      const requestedRoleObj = getRoleById(mappedRoleId);

      if (existing) {
        const existingRoleObj = getRoleById(String(existing.role_id || ''));
        // Non-Super-Admin callers cannot modify or promote Admin Manager accounts via Settings sync
        if (!actorIsSuperAdmin && (existingRoleObj?.slug === 'admin_manager' || requestedRoleObj?.slug === 'admin_manager')) {
          continue;
        }
        const nextName = String(entry?.name || existing.full_name).trim();
        const currentLegacy = mapAgentRoleSlugToLegacyAdminRole(existingRoleObj?.slug);
        const nextRoleId = entry?.role && entry.role !== currentLegacy ? mappedRoleId : existing.role_id;
        db.prepare(`
          UPDATE agent_profiles
          SET full_name = ?, status = ?, role_id = ?, updated_at = ?
          WHERE id = ?
        `).run(nextName, mappedStatus, nextRoleId, now, existing.id);
      } else {
        if (!actorIsSuperAdmin && requestedRoleObj?.slug === 'admin_manager') {
          continue;
        }
        const id = String(entry?.id || `agt-${crypto.randomBytes(6).toString('hex')}`);
        const employeeId = generateEmployeeId(db);
        const fullName = String(entry?.name || email.split('@')[0]).trim();
        db.prepare(`
          INSERT INTO agent_profiles (
            id, employee_id, full_name, email, phone, photo_url, job_title, department,
            role_id, status, permission_overrides_json, password_hash, password_salt,
            invite_token_hash, invite_expires_at, date_joined, last_login_at, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, '', '', 'Staff Member', 'Operations', ?, ?, '{}', '', '', '', '', ?, NULL, ?, ?, ?)
        `).run(id, employeeId, fullName, email, mappedRoleId, mappedStatus, now.slice(0, 10), actorEmail, now, now);
      }
    }

    // Also remove any non-protected agent that was explicitly deleted in Settings -> Users
    const currentAgents = db.prepare('SELECT id, email, role_id FROM agent_profiles').all() as Array<{
      id: string;
      email: string;
      role_id: string;
    }>;
    for (const ag of currentAgents) {
      if (!keepEmails.has(ag.email.toLowerCase())) {
        const agRole = getRoleById(String(ag.role_id || ''));
        if (!actorIsSuperAdmin && agRole?.slug === 'admin_manager') {
          continue;
        }
        db.prepare('DELETE FROM agent_profiles WHERE id = ?').run(ag.id);
      }
    }

    void syncAgentSnapshotToSupabase();
  };

  const recordAgentActivity = (entry: {
    agentId?: string;
    agentName: string;
    agentEmail?: string;
    module: string;
    action: string;
    recordId?: string;
    summary: string;
    metadata?: Record<string, unknown>;
    req?: express.Request;
  }): AgentActivityLogRecord => {
    const id = `alog-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const createdAt = new Date().toISOString();
    const ipAddress = extractClientIp(entry.req);
    const metaJson = entry.metadata ? JSON.stringify(entry.metadata) : '{}';

    db.prepare(`
      INSERT INTO agent_activity_logs (
        id, agent_id, agent_name, agent_email, module, action, record_id, summary, metadata_json, ip_address, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      entry.agentId || '',
      entry.agentName || 'System',
      (entry.agentEmail || '').toLowerCase(),
      entry.module,
      entry.action,
      entry.recordId || '',
      entry.summary,
      metaJson,
      ipAddress,
      createdAt
    );

    const supabase = getSupabaseClient();
    if (supabase) {
      void supabase
        .from('agent_activity_logs')
        .insert({
          id,
          agent_id: entry.agentId || '',
          agent_name: entry.agentName || 'System',
          agent_email: (entry.agentEmail || '').toLowerCase(),
          module: entry.module,
          action: entry.action,
          record_id: entry.recordId || '',
          summary: entry.summary,
          metadata_json: entry.metadata || {},
          ip_address: ipAddress,
          created_at: createdAt,
        })
        .then(() => {})
        .catch(() => {});
    }

    return {
      id,
      agentId: entry.agentId || '',
      agentName: entry.agentName || 'System',
      agentEmail: (entry.agentEmail || '').toLowerCase(),
      module: entry.module,
      action: entry.action,
      recordId: entry.recordId || '',
      summary: entry.summary,
      metadata: entry.metadata || null,
      ipAddress,
      createdAt,
    };
  };

  const resolveStaffContext = (req: express.Request): ResolvedStaffContext => {
    const empty: ResolvedStaffContext = {
      isAuthenticated: false,
      isSuperAdmin: false,
      email: '',
      name: '',
      userId: '',
      agentId: null,
      roleId: null,
      roleName: '',
      roleSlug: '',
      status: 'unauthenticated',
      photoUrl: '',
      permissions: createEmptyPermissionMatrix(false),
      agent: null,
    };

    const signedUser = getSignedSessionUser(req);
    if (signedUser && typeof signedUser.email === 'string') {
      const normalizedEmail = signedUser.email.trim().toLowerCase();

      // 1. Primary Super Admin accounts always retain full system access
      if (isSuperAdminEmail(normalizedEmail)) {
        return {
          isAuthenticated: true,
          isSuperAdmin: true,
          email: normalizedEmail,
          name: String(signedUser.name || 'Super Admin'),
          userId: String(signedUser.id || 'admin-user-456'),
          agentId: null,
          roleId: 'super_admin',
          roleName: 'Super Admin',
          roleSlug: 'super_admin',
          status: 'active',
          photoUrl: '',
          permissions: createEmptyPermissionMatrix(true),
          agent: null,
        };
      }

      // 2. Employee Agent accounts: always resolve LIVE row from agent_profiles + agent_roles
      const agentRow = db
        .prepare('SELECT * FROM agent_profiles WHERE lower(email) = ? OR id = ? LIMIT 1')
        .get(normalizedEmail, String(signedUser.agentId || '')) as any;

      if (agentRow) {
        const mappedAgent = mapAgentRow(agentRow);
        if (mappedAgent.status !== 'active') {
          return {
            ...empty,
            email: mappedAgent.email,
            agentId: mappedAgent.id,
            status: mappedAgent.status,
            reason: `Agent account is currently ${mappedAgent.status}.`,
          };
        }

        return {
          isAuthenticated: true,
          isSuperAdmin: false,
          email: mappedAgent.email,
          name: mappedAgent.fullName,
          userId: mappedAgent.id,
          agentId: mappedAgent.id,
          roleId: mappedAgent.roleId,
          roleName: mappedAgent.roleName || 'Staff',
          roleSlug: mappedAgent.roleSlug || 'staff',
          status: mappedAgent.status,
          photoUrl: mappedAgent.photoUrl,
          permissions: mappedAgent.effectivePermissions || createEmptyPermissionMatrix(false),
          agent: mappedAgent,
        };
      }

      // Legacy fallback ONLY if cookie explicitly marked admin without being in agent_profiles
      if (signedUser.role === 'admin' && signedUser.isSuperAdmin === true) {
        return {
          isAuthenticated: true,
          isSuperAdmin: true,
          email: normalizedEmail,
          name: String(signedUser.name || 'Administrator'),
          userId: String(signedUser.id || 'admin-user'),
          agentId: null,
          roleId: 'super_admin',
          roleName: 'Super Admin',
          roleSlug: 'super_admin',
          status: 'active',
          photoUrl: '',
          permissions: createEmptyPermissionMatrix(true),
          agent: null,
        };
      }
    }

    // 3. Bearer backend_sessions token (for BackendAdminModal & automated tests)
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7).trim();
      if (token) {
        const session = db.prepare('SELECT * FROM backend_sessions WHERE id = ?').get(token) as any;
        if (session) {
          if (session.expires_at && new Date() > new Date(session.expires_at)) {
            db.prepare('DELETE FROM backend_sessions WHERE id = ?').run(token);
            return empty;
          }
          const beUser = db
            .prepare('SELECT id, full_name, username, email, role, status FROM backend_users WHERE id = ?')
            .get(session.user_id) as any;
          if (beUser && beUser.status === 'Active') {
            const beEmail = String(beUser.email || '').trim().toLowerCase();
            const roleLower = String(beUser.role || '').toLowerCase();
            if (isSuperAdminEmail(beEmail) || roleLower === 'superadmin' || roleLower === 'super_admin') {
              return {
                isAuthenticated: true,
                isSuperAdmin: true,
                email: beEmail || `${beUser.username}@tiqsey.com`,
                name: String(beUser.full_name || beUser.username || 'Super Admin'),
                userId: String(beUser.id),
                agentId: null,
                roleId: 'super_admin',
                roleName: 'Super Admin',
                roleSlug: 'super_admin',
                status: 'active',
                photoUrl: '',
                permissions: createEmptyPermissionMatrix(true),
                agent: null,
              };
            }
            const agentRow = beEmail
              ? (db.prepare('SELECT * FROM agent_profiles WHERE lower(email) = ? LIMIT 1').get(beEmail) as any)
              : null;
            if (agentRow) {
              const mapped = mapAgentRow(agentRow);
              if (mapped.status !== 'active') return empty;
              return {
                isAuthenticated: true,
                isSuperAdmin: false,
                email: mapped.email,
                name: mapped.fullName,
                userId: mapped.id,
                agentId: mapped.id,
                roleId: mapped.roleId,
                roleName: mapped.roleName || 'Staff',
                roleSlug: mapped.roleSlug || 'staff',
                status: mapped.status,
                photoUrl: mapped.photoUrl,
                permissions: mapped.effectivePermissions || createEmptyPermissionMatrix(false),
                agent: mapped,
              };
            }
            if (roleLower.includes('admin')) {
              return {
                isAuthenticated: true,
                isSuperAdmin: true,
                email: beEmail || `${beUser.username}@tiqsey.com`,
                name: String(beUser.full_name || beUser.username || 'Administrator'),
                userId: String(beUser.id),
                agentId: null,
                roleId: 'super_admin',
                roleName: 'Super Admin',
                roleSlug: 'super_admin',
                status: 'active',
                photoUrl: '',
                permissions: createEmptyPermissionMatrix(true),
                agent: null,
              };
            }
          }
        }
      }
    }

    return empty;
  };

  const canAccessModule = (
    ctx: ResolvedStaffContext,
    moduleId: RbacModuleId,
    actionId: RbacActionId = 'view'
  ): boolean => {
    if (!ctx.isAuthenticated) return false;
    if (ctx.isSuperAdmin) return true;
    return hasModulePermission(ctx.permissions, moduleId, actionId, false);
  };

  const buildInviteBaseUrl = (req: express.Request): string => {
    const envUrl = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (envUrl) return envUrl;
    const origin = String(req.headers.origin || '').trim().replace(/\/+$/, '');
    if (origin && /^https?:\/\//i.test(origin)) return origin;
    const host = String(req.headers.host || 'localhost:3000');
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    return `${proto}://${host}`;
  };

  const buildInviteUrl = (req: express.Request, rawToken: string, mode: 'invite' | 'reset' = 'invite'): string => {
    const base = buildInviteBaseUrl(req);
    const param = mode === 'reset' ? 'reset' : 'invite';
    // Works for both admin subdomain (/login) and dual-host path-based routing (/secure-panel/login vs /login)
    const isAdminSubdomain = String(req.headers.host || '').toLowerCase().startsWith('admin.');
    const prefix = isAdminSubdomain ? '' : '/secure-panel';
    return `${base}${prefix}/login?${param}=${encodeURIComponent(rawToken)}`;
  };

  const dispatchAgentInviteEmail = async (opts: {
    email: string;
    fullName: string;
    roleName: string;
    inviteUrl: string;
    tempPassword?: string;
    mode: 'invite' | 'reset';
  }) => {
    const subject =
      opts.mode === 'reset'
        ? 'Reset your Tiqsey Admin Panel password'
        : `You are invited to Tiqsey Admin (${opts.roleName})`;
    const textLines = [
      `Hello ${opts.fullName},`,
      '',
      opts.mode === 'reset'
        ? 'A Super Administrator initiated a password reset for your Tiqsey Admin Panel employee account.'
        : `You have been added as an employee on the Tiqsey Admin Panel with the "${opts.roleName}" role.`,
      '',
      `Activate / Set your personal password using this secure link (valid for 72 hours):`,
      opts.inviteUrl,
      ...(opts.tempPassword
        ? ['', `Temporary Password: ${opts.tempPassword}`, 'Please update this password once you sign in.']
        : []),
      '',
      'For security, never share your credentials with anyone.',
      '— Tiqsey Security & Operations',
    ];

    try {
      return await sendTransactionalEmail(
        db,
        {
          to: opts.email,
          recipientName: opts.fullName,
          templateType: opts.mode === 'reset' ? 'password_reset' : 'account_verification',
          subject,
          text: textLines.join('\n'),
        },
        getApiIntegrationsRuntime()
      );
    } catch (err) {
      console.warn('[Agents RBAC] Email dispatch skipped:', err);
      return null;
    }
  };

  // =========================================================================
  // AUTH: Employee Invite / Password Setup Verification & Completion
  // =========================================================================

  app.get('/api/auth/agent-invite/:token', (req, res) => {
    const rawToken = String(req.params.token || '').trim();
    if (!rawToken || rawToken.length < 16) {
      return res.status(400).json({ error: 'Invalid or missing invitation token.' });
    }
    const tokenHash = hashInviteToken(rawToken);
    const row = db
      .prepare('SELECT * FROM agent_profiles WHERE invite_token_hash = ? LIMIT 1')
      .get(tokenHash) as any;

    if (!row) {
      return res.status(404).json({ error: 'Invitation link is invalid or has already been used.' });
    }
    if (row.status === 'suspended' || row.status === 'inactive') {
      return res.status(403).json({ error: 'This employee account has been disabled by an administrator.' });
    }
    if (row.invite_expires_at && Date.now() > new Date(row.invite_expires_at).getTime()) {
      return res.status(410).json({ error: 'This invitation link has expired. Ask a Super Admin to resend it.' });
    }

    const role = getRoleById(row.role_id);
    return res.json({
      success: true,
      agent: {
        id: row.id,
        fullName: row.full_name,
        email: row.email,
        jobTitle: row.job_title,
        department: row.department,
        roleName: role?.name || 'Employee',
        status: row.status,
      },
    });
  });

  app.post('/api/auth/agent-invite/complete', (req, res) => {
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin' });
    }
    const rawToken = String(req.body?.token || '').trim();
    const password = String(req.body?.password || '');

    if (!rawToken) {
      return res.status(400).json({ error: 'Invitation token is required.' });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Choose a strong password between 8 and 128 characters.' });
    }

    const tokenHash = hashInviteToken(rawToken);
    const row = db
      .prepare('SELECT * FROM agent_profiles WHERE invite_token_hash = ? LIMIT 1')
      .get(tokenHash) as any;

    if (!row) {
      return res.status(404).json({ error: 'Invitation link is invalid or has already been used.' });
    }
    if (row.status === 'suspended' || row.status === 'inactive') {
      return res.status(403).json({ error: 'This employee account is disabled and cannot be activated.' });
    }
    if (row.invite_expires_at && Date.now() > new Date(row.invite_expires_at).getTime()) {
      return res.status(410).json({ error: 'This invitation link has expired.' });
    }

    const { hash, salt } = hashAgentPassword(password);
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE agent_profiles
      SET password_hash = ?,
          password_salt = ?,
          invite_token_hash = '',
          invite_expires_at = '',
          status = 'active',
          last_login_at = ?,
          updated_at = ?
      WHERE id = ?
    `).run(hash, salt, now, now, row.id);

    const updated = mapAgentRow(db.prepare('SELECT * FROM agent_profiles WHERE id = ?').get(row.id));

    recordAgentActivity({
      agentId: updated.id,
      agentName: updated.fullName,
      agentEmail: updated.email,
      module: 'agents',
      action: 'login',
      recordId: updated.employeeId,
      summary: `${updated.fullName} activated their employee account and signed in.`,
      req,
    });

    void syncAgentsToPlatformSettingsDirectory();
    void syncAgentSnapshotToSupabase();

    if (deps.signAndSetSessionCookie) {
      deps.signAndSetSessionCookie(req, res, {
        id: updated.id,
        name: updated.fullName,
        email: updated.email,
        role: 'admin',
        isSuperAdmin: false,
        agentId: updated.id,
        roleId: updated.roleId,
      });
    }

    return res.json({
      success: true,
      user: {
        id: updated.id,
        name: updated.fullName,
        email: updated.email,
        role: 'admin',
        isSuperAdmin: false,
        agentId: updated.id,
        agentRoleId: updated.roleId,
        agentRoleSlug: updated.roleSlug,
        agentRoleName: updated.roleName,
        agentStatus: updated.status,
        avatarUrl: updated.photoUrl || '',
        permissions: updated.effectivePermissions,
      },
    });
  });

  // =========================================================================
  // ADMIN AGENTS MANAGEMENT ROUTES (Guarded by global /api/admin middleware + RBAC)
  // =========================================================================

  // 1. Dashboard summary + Agent directory
  app.get('/api/admin/agents', (req, res) => {
    const ctx = resolveStaffContext(req);
    if (!canAccessModule(ctx, 'agents', 'view')) {
      return res.status(403).json({ error: 'Permission denied: you cannot view the Agents directory.' });
    }

    const search = String(req.query.search || '').trim().toLowerCase();
    const statusFilter = String(req.query.status || 'all').trim().toLowerCase();
    const roleFilter = String(req.query.roleId || 'all').trim();

    const rows = db.prepare('SELECT * FROM agent_profiles ORDER BY datetime(created_at) DESC').all() as any[];
    const allAgents = rows.map(mapAgentRow);

    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const summary = {
      totalAgents: allAgents.length,
      activeAgents: allAgents.filter((a) => a.status === 'active').length,
      inactiveAgents: allAgents.filter((a) => a.status === 'inactive' || a.status === 'suspended').length,
      pendingInvitations: allAgents.filter((a) => a.status === 'pending').length,
      recentlyActiveAgents: allAgents.filter(
        (a) => a.lastLoginAt && new Date(a.lastLoginAt).getTime() >= sevenDaysAgo
      ).length,
    };

    const filtered = allAgents.filter((agent) => {
      if (statusFilter !== 'all' && agent.status !== statusFilter) return false;
      if (roleFilter !== 'all' && agent.roleId !== roleFilter) return false;
      if (search) {
        const hay = `${agent.fullName} ${agent.email} ${agent.employeeId} ${agent.jobTitle} ${agent.department} ${agent.roleName || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const roles = (db.prepare('SELECT * FROM agent_roles ORDER BY is_system DESC, name ASC').all() as any[]).map(mapRoleRow);

    return res.json({
      success: true,
      summary,
      agents: filtered,
      roles,
    });
  });

  // 1b. Assignable Staff List (used by Booking Managers & Bookings assignment dropdown)
  app.get('/api/admin/agents/assignable', (req, res) => {
    const ctx = resolveStaffContext(req);
    const allowed =
      ctx.isAuthenticated &&
      (ctx.isSuperAdmin ||
        canAccessModule(ctx, 'agents', 'view') ||
        canAccessModule(ctx, 'bookings', 'edit') ||
        canAccessModule(ctx, 'bookings', 'manage') ||
        canAccessModule(ctx, 'bookings', 'approve') ||
        canAccessModule(ctx, 'support', 'edit'));
    if (!allowed) {
      return res.status(403).json({ error: 'Permission denied.' });
    }

    const rows = db
      .prepare("SELECT * FROM agent_profiles WHERE status IN ('active', 'pending') ORDER BY full_name ASC")
      .all() as any[];

    const assignable = rows.map((row) => {
      const mapped = mapAgentRow(row);
      return {
        id: mapped.id,
        employeeId: mapped.employeeId,
        fullName: mapped.fullName,
        email: mapped.email,
        photoUrl: mapped.photoUrl,
        jobTitle: mapped.jobTitle,
        department: mapped.department,
        roleId: mapped.roleId,
        roleName: mapped.roleName || 'Agent',
        roleSlug: mapped.roleSlug || '',
        status: mapped.status,
      };
    });

    return res.json({ success: true, agents: assignable });
  });

  // 2. Get SQLite + Supabase SQL & RLS setup script
  app.get('/api/admin/agents/supabase-schema', (req, res) => {
    const ctx = resolveStaffContext(req);
    if (!canAccessModule(ctx, 'agents', 'view') && !ctx.isSuperAdmin) {
      return res.status(403).json({ error: 'Permission denied.' });
    }
    return res.json({
      success: true,
      sql: SUPABASE_RBAC_SQL_SCRIPT,
      supabaseConfigured: Boolean(getSupabaseClient()),
    });
  });

  // 3. Single Agent Profile Detail
  app.get('/api/admin/agents/:id', (req, res) => {
    const ctx = resolveStaffContext(req);
    const targetId = String(req.params.id || '').trim();
    const isSelf = ctx.agentId === targetId;
    if (!isSelf && !canAccessModule(ctx, 'agents', 'view')) {
      return res.status(403).json({ error: 'Permission denied.' });
    }

    const row = db.prepare('SELECT * FROM agent_profiles WHERE id = ? OR employee_id = ?').get(targetId, targetId) as any;
    if (!row) {
      return res.status(404).json({ error: 'Agent profile not found.' });
    }

    const recentLogs = (
      db
        .prepare('SELECT * FROM agent_activity_logs WHERE agent_id = ? ORDER BY created_at DESC LIMIT 40')
        .all(row.id) as any[]
    ).map(mapActivityLogRow);

    return res.json({
      success: true,
      agent: mapAgentRow(row),
      recentLogs,
    });
  });

  // 4. Create New Agent (Super Admin only for role assignment & employee onboarding)
  app.post('/api/admin/agents', async (req, res) => {
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin' });
    }
    const ctx = resolveStaffContext(req);
    if (!ctx.isSuperAdmin && !canAccessModule(ctx, 'agents', 'create')) {
      return res.status(403).json({ error: 'Permission denied: you cannot create employee accounts.' });
    }

    const fullName = String(req.body?.fullName || '').trim().slice(0, 120);
    const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 180);
    const phone = String(req.body?.phone || '').trim().slice(0, 40);
    const photoUrl = String(req.body?.photoUrl || '').trim().slice(0, 1000);
    const jobTitle = String(req.body?.jobTitle || '').trim().slice(0, 100);
    const department = String(req.body?.department || '').trim().slice(0, 80);
    const requestedEmployeeId = String(req.body?.employeeId || '').trim().slice(0, 40);
    const roleId = String(req.body?.roleId || 'role-booking-manager').trim();
    const tempPassword = String(req.body?.tempPassword || '');
    const sendInviteEmail = req.body?.sendInviteEmail !== false;
    const requestedOverrides = normalizePermissionOverrides(req.body?.permissionOverrides);

    if (!fullName) {
      return res.status(400).json({ error: 'Full name is required.' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'A valid work email address is required.' });
    }
    if (isSuperAdminEmail(email)) {
      return res.status(409).json({
        error: 'Super Admin accounts cannot be created or overwritten via the employee agent directory.',
      });
    }
    const existing = db.prepare('SELECT id FROM agent_profiles WHERE lower(email) = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'An employee account with this email address already exists.' });
    }
    const role = getRoleById(roleId);
    if (!role) {
      return res.status(400).json({ error: 'Selected employee role does not exist.' });
    }
    const canManagePerms = canManageEmployeePermissionsRole(ctx);
    if (!canManagePerms && Object.keys(requestedOverrides).length > 0) {
      return res.status(403).json({ error: 'Only a Super Admin or Admin Manager can assign custom permission overrides.' });
    }
    if (!ctx.isSuperAdmin && role.slug === 'admin_manager' && !canManagePerms) {
      return res.status(403).json({ error: 'Only a Super Admin or Admin Manager can create Admin Manager accounts.' });
    }

    if (tempPassword && tempPassword.length < 8) {
      return res.status(400).json({ error: 'Temporary password must be at least 8 characters.' });
    }

    const id = `agt-${crypto.randomBytes(8).toString('hex')}`;
    let employeeId = requestedEmployeeId || generateEmployeeId(db);
    if (db.prepare('SELECT id FROM agent_profiles WHERE employee_id = ?').get(employeeId)) {
      employeeId = generateEmployeeId(db);
    }

    const now = new Date().toISOString();
    const dateJoined = String(req.body?.dateJoined || now.slice(0, 10)).slice(0, 20);
    const { hash: passwordHash, salt: passwordSalt } = tempPassword
      ? hashAgentPassword(tempPassword)
      : { hash: '', salt: '' };

    const rawToken = crypto.randomBytes(24).toString('base64url');
    const inviteTokenHash = hashInviteToken(rawToken);
    const inviteExpiresAt = new Date(Date.now() + INVITE_TTL_MS).toISOString();
    const initialStatus: AgentStatus =
      req.body?.status === 'active' && tempPassword ? 'active' : 'pending';

    db.prepare(`
      INSERT INTO agent_profiles (
        id, employee_id, full_name, email, phone, photo_url, job_title, department,
        role_id, status, permission_overrides_json, password_hash, password_salt,
        invite_token_hash, invite_expires_at, date_joined, last_login_at, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
    `).run(
      id,
      employeeId,
      fullName,
      email,
      phone,
      photoUrl,
      jobTitle,
      department,
      role.id,
      initialStatus,
      JSON.stringify(requestedOverrides),
      passwordHash,
      passwordSalt,
      inviteTokenHash,
      inviteExpiresAt,
      dateJoined,
      ctx.email,
      now,
      now
    );

    const createdAgent = mapAgentRow(db.prepare('SELECT * FROM agent_profiles WHERE id = ?').get(id));
    const inviteUrl = buildInviteUrl(req, rawToken, 'invite');
    let emailDelivery: any = null;
    if (sendInviteEmail) {
      emailDelivery = await dispatchAgentInviteEmail({
        email,
        fullName,
        roleName: role.name,
        inviteUrl,
        tempPassword: tempPassword || undefined,
        mode: 'invite',
      });
    }

    recordAgentActivity({
      agentId: ctx.agentId || ctx.userId,
      agentName: ctx.name,
      agentEmail: ctx.email,
      module: 'agents',
      action: 'create',
      recordId: createdAgent.employeeId,
      summary: `Created employee account for ${createdAgent.fullName} (${role.name}).`,
      metadata: { targetEmail: createdAgent.email, roleId: role.id, roleName: role.name },
      req,
    });

    await syncAgentsToPlatformSettingsDirectory();
    void syncAgentSnapshotToSupabase();

    return res.status(201).json({
      success: true,
      agent: createdAgent,
      inviteUrl,
      emailDelivery,
    });
  });

  // 5. Update Agent Profile, Role Assignment & Individual Overrides
  app.patch('/api/admin/agents/:id', async (req, res) => {
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin' });
    }
    const ctx = resolveStaffContext(req);
    const targetId = String(req.params.id || '').trim();
    const existingRow = db
      .prepare('SELECT * FROM agent_profiles WHERE id = ? OR employee_id = ?')
      .get(targetId, targetId) as any;
    if (!existingRow) {
      return res.status(404).json({ error: 'Agent profile not found.' });
    }

    const isSelf = ctx.agentId === existingRow.id || ctx.email === String(existingRow.email).toLowerCase();
    if (!ctx.isSuperAdmin && !canAccessModule(ctx, 'agents', 'edit')) {
      return res.status(403).json({ error: 'Permission denied: you cannot edit employee profiles.' });
    }

    const wantsRoleChange =
      req.body?.roleId !== undefined && String(req.body.roleId).trim() !== String(existingRow.role_id);
    const wantsOverrideChange = req.body?.permissionOverrides !== undefined;
    const wantsStatusChange =
      req.body?.status !== undefined && String(req.body.status).trim() !== String(existingRow.status);

    const canManagePerms = canManageEmployeePermissionsRole(ctx);
    const existingTargetRole = getRoleById(String(existingRow.role_id || ''));

    // Strictly block ANY employee (even Admin Manager) from modifying their own role, permissions, or status
    if (isSelf && !ctx.isSuperAdmin && (wantsRoleChange || wantsOverrideChange || wantsStatusChange)) {
      return res.status(403).json({
        error: 'Security policy: employees cannot alter their own role, status, or permissions.',
      });
    }

    // Only Super Admin or Admin Manager can alter permission overrides or manage Admin Manager accounts
    if (!canManagePerms && wantsOverrideChange) {
      return res.status(403).json({
        error: 'Only the Super Admin or Admin Manager can modify custom permission overrides.',
      });
    }
    if (!ctx.isSuperAdmin && existingTargetRole?.slug === 'admin_manager' && !canManagePerms) {
      return res.status(403).json({
        error: 'Only the Super Admin or Admin Manager can modify Admin Manager accounts.',
      });
    }

    const fullName =
      req.body?.fullName !== undefined ? String(req.body.fullName).trim().slice(0, 120) : existingRow.full_name;
    if (!fullName) {
      return res.status(400).json({ error: 'Full name cannot be empty.' });
    }

    const nextEmail =
      req.body?.email !== undefined ? String(req.body.email).trim().toLowerCase().slice(0, 180) : existingRow.email;
    if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      return res.status(400).json({ error: 'Valid email address is required.' });
    }
    if (isSuperAdminEmail(nextEmail)) {
      return res.status(409).json({ error: 'Cannot assign a Super Admin email to an agent record.' });
    }
    if (nextEmail !== String(existingRow.email).toLowerCase()) {
      const dup = db
        .prepare('SELECT id FROM agent_profiles WHERE lower(email) = ? AND id != ?')
        .get(nextEmail, existingRow.id);
      if (dup) {
        return res.status(409).json({ error: 'Another agent already uses this email address.' });
      }
    }

    const nextRoleId = req.body?.roleId !== undefined ? String(req.body.roleId).trim() : existingRow.role_id;
    const role = getRoleById(nextRoleId);
    if (!role) {
      return res.status(400).json({ error: 'Invalid role selected.' });
    }
    if (wantsRoleChange && !ctx.isSuperAdmin && role.slug === 'admin_manager' && !canManagePerms) {
      return res.status(403).json({ error: 'Only the Super Admin or Admin Manager can assign the Admin Manager role.' });
    }

    const nextStatusRaw = req.body?.status !== undefined ? String(req.body.status).trim() : existingRow.status;
    if (!VALID_STATUSES.has(nextStatusRaw as AgentStatus)) {
      return res.status(400).json({ error: 'Invalid agent account status.' });
    }

    const nextOverrides = wantsOverrideChange
      ? normalizePermissionOverrides(req.body.permissionOverrides)
      : normalizePermissionOverrides(JSON.parse(existingRow.permission_overrides_json || '{}'));

    const phone = req.body?.phone !== undefined ? String(req.body.phone).trim().slice(0, 40) : existingRow.phone;
    const photoUrl = req.body?.photoUrl !== undefined ? String(req.body.photoUrl).trim().slice(0, 1000) : existingRow.photo_url;
    const jobTitle = req.body?.jobTitle !== undefined ? String(req.body.jobTitle).trim().slice(0, 100) : existingRow.job_title;
    const department = req.body?.department !== undefined ? String(req.body.department).trim().slice(0, 80) : existingRow.department;
    const dateJoined = req.body?.dateJoined !== undefined ? String(req.body.dateJoined).trim().slice(0, 20) : existingRow.date_joined;
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE agent_profiles
      SET full_name = ?,
          email = ?,
          phone = ?,
          photo_url = ?,
          job_title = ?,
          department = ?,
          role_id = ?,
          status = ?,
          permission_overrides_json = ?,
          date_joined = ?,
          updated_at = ?
      WHERE id = ?
    `).run(
      fullName,
      nextEmail,
      phone,
      photoUrl,
      jobTitle,
      department,
      role.id,
      nextStatusRaw,
      JSON.stringify(nextOverrides),
      dateJoined,
      now,
      existingRow.id
    );

    const updatedAgent = mapAgentRow(db.prepare('SELECT * FROM agent_profiles WHERE id = ?').get(existingRow.id));

    recordAgentActivity({
      agentId: ctx.agentId || ctx.userId,
      agentName: ctx.name,
      agentEmail: ctx.email,
      module: 'agents',
      action: wantsRoleChange || wantsOverrideChange ? 'permission_change' : 'edit',
      recordId: updatedAgent.employeeId,
      summary:
        wantsRoleChange || wantsOverrideChange
          ? `Updated role/permissions for ${updatedAgent.fullName} (${role.name}).`
          : `Updated employee profile for ${updatedAgent.fullName}.`,
      metadata: { targetEmail: updatedAgent.email, roleId: role.id, status: updatedAgent.status },
      req,
    });

    await syncAgentsToPlatformSettingsDirectory();
    void syncAgentSnapshotToSupabase();

    return res.json({ success: true, agent: updatedAgent });
  });

  // 6. Lifecycle Status Toggle (Activate / Deactivate / Suspend)
  app.post('/api/admin/agents/:id/status', async (req, res) => {
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin' });
    }
    const ctx = resolveStaffContext(req);
    if (!ctx.isSuperAdmin && !canAccessModule(ctx, 'agents', 'manage')) {
      return res.status(403).json({ error: 'Permission denied: you cannot change agent account status.' });
    }

    const targetId = String(req.params.id || '').trim();
    const nextStatus = String(req.body?.status || '').trim().toLowerCase() as AgentStatus;
    if (!VALID_STATUSES.has(nextStatus) || nextStatus === 'pending') {
      return res.status(400).json({ error: 'Status must be active, inactive, or suspended.' });
    }

    const existingRow = db.prepare('SELECT * FROM agent_profiles WHERE id = ?').get(targetId) as any;
    if (!existingRow) {
      return res.status(404).json({ error: 'Agent profile not found.' });
    }
    if (ctx.agentId === existingRow.id && !ctx.isSuperAdmin) {
      return res.status(403).json({ error: 'You cannot modify your own account status.' });
    }
    const targetRole = getRoleById(String(existingRow.role_id || ''));
    if (!ctx.isSuperAdmin && targetRole?.slug === 'admin_manager' && !canManageEmployeePermissionsRole(ctx)) {
      return res.status(403).json({ error: 'Only the Super Admin or Admin Manager can change an Admin Manager status.' });
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE agent_profiles SET status = ?, updated_at = ? WHERE id = ?').run(nextStatus, now, existingRow.id);
    const updatedAgent = mapAgentRow(db.prepare('SELECT * FROM agent_profiles WHERE id = ?').get(existingRow.id));

    recordAgentActivity({
      agentId: ctx.agentId || ctx.userId,
      agentName: ctx.name,
      agentEmail: ctx.email,
      module: 'agents',
      action: 'status_change',
      recordId: updatedAgent.employeeId,
      summary: `Changed status of ${updatedAgent.fullName} to ${nextStatus}.`,
      req,
    });

    await syncAgentsToPlatformSettingsDirectory();
    void syncAgentSnapshotToSupabase();

    return res.json({ success: true, agent: updatedAgent });
  });

  // 7. Reset Agent Password (sets optional temporary password and/or issues fresh reset link via Resend)
  app.post('/api/admin/agents/:id/reset-password', async (req, res) => {
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin' });
    }
    const ctx = resolveStaffContext(req);
    if (!ctx.isSuperAdmin && !canAccessModule(ctx, 'agents', 'manage')) {
      return res.status(403).json({ error: 'Permission denied: you cannot reset employee passwords.' });
    }

    const targetId = String(req.params.id || '').trim();
    const existingRow = db.prepare('SELECT * FROM agent_profiles WHERE id = ?').get(targetId) as any;
    if (!existingRow) {
      return res.status(404).json({ error: 'Agent profile not found.' });
    }
    const targetRole = getRoleById(String(existingRow.role_id || ''));
    if (!ctx.isSuperAdmin && targetRole?.slug === 'admin_manager' && !canManageEmployeePermissionsRole(ctx)) {
      return res.status(403).json({ error: 'Only the Super Admin or Admin Manager can reset an Admin Manager password.' });
    }

    const tempPassword = String(req.body?.tempPassword || '');
    if (tempPassword && tempPassword.length < 8) {
      return res.status(400).json({ error: 'Temporary password must be at least 8 characters.' });
    }

    const rawToken = crypto.randomBytes(24).toString('base64url');
    const inviteTokenHash = hashInviteToken(rawToken);
    const inviteExpiresAt = new Date(Date.now() + INVITE_TTL_MS).toISOString();
    const now = new Date().toISOString();

    if (tempPassword) {
      const { hash, salt } = hashAgentPassword(tempPassword);
      db.prepare(`
        UPDATE agent_profiles
        SET password_hash = ?, password_salt = ?, invite_token_hash = ?, invite_expires_at = ?, updated_at = ?
        WHERE id = ?
      `).run(hash, salt, inviteTokenHash, inviteExpiresAt, now, existingRow.id);
    } else {
      db.prepare(`
        UPDATE agent_profiles
        SET invite_token_hash = ?, invite_expires_at = ?, updated_at = ?
        WHERE id = ?
      `).run(inviteTokenHash, inviteExpiresAt, now, existingRow.id);
    }

    const updatedAgent = mapAgentRow(db.prepare('SELECT * FROM agent_profiles WHERE id = ?').get(existingRow.id));
    const resetUrl = buildInviteUrl(req, rawToken, 'reset');
    const emailDelivery = await dispatchAgentInviteEmail({
      email: updatedAgent.email,
      fullName: updatedAgent.fullName,
      roleName: updatedAgent.roleName || 'Employee',
      inviteUrl: resetUrl,
      tempPassword: tempPassword || undefined,
      mode: 'reset',
    });

    recordAgentActivity({
      agentId: ctx.agentId || ctx.userId,
      agentName: ctx.name,
      agentEmail: ctx.email,
      module: 'agents',
      action: 'password_reset',
      recordId: updatedAgent.employeeId,
      summary: `Issued password reset for ${updatedAgent.fullName}.`,
      req,
    });

    return res.json({
      success: true,
      agent: updatedAgent,
      resetUrl,
      emailDelivery,
    });
  });

  // 8. Resend Invitation Link
  app.post('/api/admin/agents/:id/resend-invite', async (req, res) => {
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin' });
    }
    const ctx = resolveStaffContext(req);
    if (!ctx.isSuperAdmin && !canAccessModule(ctx, 'agents', 'manage')) {
      return res.status(403).json({ error: 'Permission denied: you cannot resend invitations.' });
    }

    const targetId = String(req.params.id || '').trim();
    const existingRow = db.prepare('SELECT * FROM agent_profiles WHERE id = ?').get(targetId) as any;
    if (!existingRow) {
      return res.status(404).json({ error: 'Agent profile not found.' });
    }
    const targetRole = getRoleById(String(existingRow.role_id || ''));
    if (!ctx.isSuperAdmin && targetRole?.slug === 'admin_manager' && !canManageEmployeePermissionsRole(ctx)) {
      return res.status(403).json({ error: 'Only the Super Admin or Admin Manager can resend an Admin Manager invite.' });
    }

    const rawToken = crypto.randomBytes(24).toString('base64url');
    const inviteTokenHash = hashInviteToken(rawToken);
    const inviteExpiresAt = new Date(Date.now() + INVITE_TTL_MS).toISOString();
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE agent_profiles
      SET invite_token_hash = ?, invite_expires_at = ?, updated_at = ?
      WHERE id = ?
    `).run(inviteTokenHash, inviteExpiresAt, now, existingRow.id);

    const updatedAgent = mapAgentRow(db.prepare('SELECT * FROM agent_profiles WHERE id = ?').get(existingRow.id));
    const inviteUrl = buildInviteUrl(req, rawToken, 'invite');
    const emailDelivery = await dispatchAgentInviteEmail({
      email: updatedAgent.email,
      fullName: updatedAgent.fullName,
      roleName: updatedAgent.roleName || 'Employee',
      inviteUrl,
      mode: 'invite',
    });

    recordAgentActivity({
      agentId: ctx.agentId || ctx.userId,
      agentName: ctx.name,
      agentEmail: ctx.email,
      module: 'agents',
      action: 'resend_invite',
      recordId: updatedAgent.employeeId,
      summary: `Resent onboarding invitation email to ${updatedAgent.email}.`,
      req,
    });

    return res.json({
      success: true,
      agent: updatedAgent,
      inviteUrl,
      emailDelivery,
    });
  });

  // 9. Delete Agent Account
  app.delete('/api/admin/agents/:id', async (req, res) => {
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin' });
    }
    const ctx = resolveStaffContext(req);
    if (!ctx.isSuperAdmin && !canAccessModule(ctx, 'agents', 'delete')) {
      return res.status(403).json({ error: 'Permission denied: you cannot delete agent accounts.' });
    }

    const targetId = String(req.params.id || '').trim();
    const existingRow = db.prepare('SELECT * FROM agent_profiles WHERE id = ?').get(targetId) as any;
    if (!existingRow) {
      return res.status(404).json({ error: 'Agent profile not found.' });
    }
    if (ctx.agentId === existingRow.id) {
      return res.status(403).json({ error: 'You cannot delete your own active session account.' });
    }
    const targetRole = getRoleById(String(existingRow.role_id || ''));
    if (!ctx.isSuperAdmin && targetRole?.slug === 'admin_manager' && !canManageEmployeePermissionsRole(ctx)) {
      return res.status(403).json({ error: 'Only the Super Admin or Admin Manager can delete an Admin Manager account.' });
    }

    db.prepare('DELETE FROM agent_profiles WHERE id = ?').run(existingRow.id);
    const supabase = getSupabaseClient();
    if (supabase) {
      try {
        await supabase.from('agent_profiles').delete().eq('id', existingRow.id);
      } catch {
        // Ignore remote cleanup error
      }
    }

    recordAgentActivity({
      agentId: ctx.agentId || ctx.userId,
      agentName: ctx.name,
      agentEmail: ctx.email,
      module: 'agents',
      action: 'delete',
      recordId: String(existingRow.employee_id || existingRow.id),
      summary: `Deleted employee account for ${existingRow.full_name} (${existingRow.email}).`,
      req,
    });

    await syncAgentsToPlatformSettingsDirectory();
    void syncAgentSnapshotToSupabase();

    return res.json({ success: true, id: existingRow.id });
  });

  // =========================================================================
  // ROLE & PERMISSION MANAGEMENT ROUTES (Super Admin & Admin Manager)
  // =========================================================================

  app.get('/api/admin/roles', (req, res) => {
    const ctx = resolveStaffContext(req);
    if (!canAccessModule(ctx, 'agents', 'view') && !ctx.isSuperAdmin) {
      return res.status(403).json({ error: 'Permission denied.' });
    }
    const roles = (db.prepare('SELECT * FROM agent_roles ORDER BY is_system DESC, name ASC').all() as any[]).map(mapRoleRow);
    return res.json({ success: true, roles, modules: RBAC_MODULES, actions: RBAC_ACTIONS });
  });

  app.post('/api/admin/roles', async (req, res) => {
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin' });
    }
    const ctx = resolveStaffContext(req);
    if (!canManageEmployeePermissionsRole(ctx)) {
      return res.status(403).json({ error: 'Only the Super Admin or Admin Manager can create employee roles.' });
    }

    const name = String(req.body?.name || '').trim().slice(0, 80);
    const description = String(req.body?.description || '').trim().slice(0, 300);
    if (!name) {
      return res.status(400).json({ error: 'Role name is required.' });
    }
    const dup = db.prepare('SELECT id FROM agent_roles WHERE lower(name) = ?').get(name.toLowerCase());
    if (dup) {
      return res.status(409).json({ error: 'A role with this name already exists.' });
    }

    const id = `role-${crypto.randomBytes(6).toString('hex')}`;
    let slug = slugifyRoleName(name);
    if (db.prepare('SELECT id FROM agent_roles WHERE slug = ?').get(slug)) {
      slug = `${slug}_${Date.now().toString().slice(-4)}`;
    }
    const permissions = normalizePermissionMatrix(req.body?.permissions, false);
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO agent_roles (id, name, slug, description, is_system, permissions_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, 0, ?, ?, ?)
    `).run(id, name, slug, description, JSON.stringify(permissions), now, now);

    const created = getRoleById(id)!;
    recordAgentActivity({
      agentId: ctx.agentId || ctx.userId,
      agentName: ctx.name,
      agentEmail: ctx.email,
      module: 'agents',
      action: 'permission_change',
      recordId: created.id,
      summary: `Created custom role "${created.name}".`,
      req,
    });
    void syncAgentSnapshotToSupabase();

    return res.status(201).json({ success: true, role: created });
  });

  app.patch('/api/admin/roles/:id', async (req, res) => {
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin' });
    }
    const ctx = resolveStaffContext(req);
    if (!canManageEmployeePermissionsRole(ctx)) {
      return res.status(403).json({ error: 'Only the Super Admin or Admin Manager can modify role permissions.' });
    }

    const roleId = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT * FROM agent_roles WHERE id = ?').get(roleId) as any;
    if (!existing) {
      return res.status(404).json({ error: 'Role not found.' });
    }
    if (!ctx.isSuperAdmin && (existing.slug === 'admin_manager' || ctx.roleId === roleId)) {
      return res.status(403).json({
        error: 'Security policy: only the Super Admin can modify your own role or Admin Manager permissions.',
      });
    }

    const nextName =
      req.body?.name !== undefined && !existing.is_system
        ? String(req.body.name).trim().slice(0, 80)
        : existing.name;
    if (!nextName) {
      return res.status(400).json({ error: 'Role name cannot be empty.' });
    }
    if (nextName.toLowerCase() !== String(existing.name).toLowerCase()) {
      const dup = db
        .prepare('SELECT id FROM agent_roles WHERE lower(name) = ? AND id != ?')
        .get(nextName.toLowerCase(), roleId);
      if (dup) {
        return res.status(409).json({ error: 'Another role already uses that name.' });
      }
    }

    const description =
      req.body?.description !== undefined ? String(req.body.description).trim().slice(0, 300) : existing.description;
    const permissions =
      req.body?.permissions !== undefined
        ? normalizePermissionMatrix(req.body.permissions, false)
        : normalizePermissionMatrix(JSON.parse(existing.permissions_json || '{}'), false);
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE agent_roles
      SET name = ?, description = ?, permissions_json = ?, updated_at = ?
      WHERE id = ?
    `).run(nextName, description, JSON.stringify(permissions), now, roleId);

    const updated = getRoleById(roleId)!;
    recordAgentActivity({
      agentId: ctx.agentId || ctx.userId,
      agentName: ctx.name,
      agentEmail: ctx.email,
      module: 'agents',
      action: 'permission_change',
      recordId: updated.id,
      summary: `Updated permissions matrix for role "${updated.name}".`,
      req,
    });
    void syncAgentSnapshotToSupabase();

    return res.json({ success: true, role: updated });
  });

  app.post('/api/admin/roles/:id/duplicate', async (req, res) => {
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin' });
    }
    const ctx = resolveStaffContext(req);
    if (!canManageEmployeePermissionsRole(ctx)) {
      return res.status(403).json({ error: 'Only the Super Admin or Admin Manager can duplicate roles.' });
    }

    const sourceId = String(req.params.id || '').trim();
    const source = getRoleById(sourceId);
    if (!source) {
      return res.status(404).json({ error: 'Source role not found.' });
    }

    let copyName = String(req.body?.name || `${source.name} (Copy)`).trim().slice(0, 80);
    let idx = 2;
    while (db.prepare('SELECT id FROM agent_roles WHERE lower(name) = ?').get(copyName.toLowerCase())) {
      copyName = `${source.name} (Copy ${idx++})`;
    }

    const id = `role-${crypto.randomBytes(6).toString('hex')}`;
    const slug = `${slugifyRoleName(copyName)}_${Date.now().toString().slice(-4)}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO agent_roles (id, name, slug, description, is_system, permissions_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, 0, ?, ?, ?)
    `).run(id, copyName, slug, source.description, JSON.stringify(source.permissions), now, now);

    const duplicated = getRoleById(id)!;
    recordAgentActivity({
      agentId: ctx.agentId || ctx.userId,
      agentName: ctx.name,
      agentEmail: ctx.email,
      module: 'agents',
      action: 'permission_change',
      recordId: duplicated.id,
      summary: `Duplicated role "${source.name}" into custom role "${duplicated.name}".`,
      req,
    });
    void syncAgentSnapshotToSupabase();

    return res.status(201).json({ success: true, role: duplicated });
  });

  app.delete('/api/admin/roles/:id', async (req, res) => {
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin' });
    }
    const ctx = resolveStaffContext(req);
    if (!canManageEmployeePermissionsRole(ctx)) {
      return res.status(403).json({ error: 'Only the Super Admin or Admin Manager can delete custom roles.' });
    }

    const roleId = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT * FROM agent_roles WHERE id = ?').get(roleId) as any;
    if (!existing) {
      return res.status(404).json({ error: 'Role not found.' });
    }
    if (existing.is_system) {
      return res.status(403).json({ error: 'Built-in system roles cannot be deleted.' });
    }
    const assignedCount = (
      db.prepare('SELECT COUNT(*) as cnt FROM agent_profiles WHERE role_id = ?').get(roleId) as { cnt?: number }
    )?.cnt || 0;
    if (assignedCount > 0) {
      return res.status(409).json({
        error: `Cannot delete "${existing.name}" because ${assignedCount} agent(s) are currently assigned to it.`,
      });
    }

    db.prepare('DELETE FROM agent_roles WHERE id = ?').run(roleId);
    const supabase = getSupabaseClient();
    if (supabase) {
      try {
        await supabase.from('agent_roles').delete().eq('id', roleId);
      } catch {
        // Ignore cleanup failure
      }
    }

    recordAgentActivity({
      agentId: ctx.agentId || ctx.userId,
      agentName: ctx.name,
      agentEmail: ctx.email,
      module: 'agents',
      action: 'delete',
      recordId: roleId,
      summary: `Deleted custom role "${existing.name}".`,
      req,
    });
    void syncAgentSnapshotToSupabase();

    return res.json({ success: true, id: roleId });
  });

  // =========================================================================
  // AGENT ACTIVITY LOGS ROUTE
  // =========================================================================

  app.get('/api/admin/agent-logs', (req, res) => {
    const ctx = resolveStaffContext(req);
    if (!canAccessModule(ctx, 'agents', 'view') && !ctx.isSuperAdmin) {
      return res.status(403).json({ error: 'Permission denied: you cannot view agent activity logs.' });
    }

    const agentId = String(req.query.agentId || '').trim();
    const moduleFilter = String(req.query.module || '').trim().toLowerCase();
    const actionFilter = String(req.query.action || '').trim().toLowerCase();
    const search = String(req.query.search || '').trim().toLowerCase();
    const limit = Math.min(500, Math.max(10, Number(req.query.limit) || 150));

    const conditions: string[] = [];
    const params: any[] = [];
    if (agentId && agentId !== 'all') {
      conditions.push('agent_id = ?');
      params.push(agentId);
    }
    if (moduleFilter && moduleFilter !== 'all') {
      conditions.push('lower(module) = ?');
      params.push(moduleFilter);
    }
    if (actionFilter && actionFilter !== 'all') {
      conditions.push('lower(action) = ?');
      params.push(actionFilter);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM agent_activity_logs ${whereClause} ORDER BY datetime(created_at) DESC LIMIT ?`)
      .all(...params, limit) as any[];

    let logs = rows.map(mapActivityLogRow);
    if (search) {
      logs = logs.filter((l) => {
        const hay = `${l.agentName} ${l.agentEmail} ${l.action} ${l.module} ${l.recordId} ${l.summary}`.toLowerCase();
        return hay.includes(search);
      });
    }

    return res.json({ success: true, logs });
  });

  return {
    resolveStaffContext,
    canAccessModule,
    recordAgentActivity,
    syncPlatformSettingsDirectoryToAgents,
    syncAgentsToPlatformSettingsDirectory,
    getRoleById,
    mapAgentRow,
  };
}
