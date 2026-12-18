import { fetchJsonSafely } from '../../utils/safeFetch';
import type {
  AgentActivityLogRecord,
  AgentProfileRecord,
  AgentRoleRecord,
  AgentStatus,
  PermissionMatrix,
  PermissionOverrides,
} from '../../shared/rbac';

export interface AgentsDashboardSummary {
  totalAgents: number;
  activeAgents: number;
  inactiveAgents: number;
  pendingInvitations: number;
  recentlyActiveAgents: number;
}

export interface AssignableAgentSummary {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  jobTitle: string;
  department: string;
  roleId: string;
  roleName: string;
  roleSlug: string;
  status: AgentStatus;
}

export interface AgentMutationPayload {
  fullName?: string;
  email?: string;
  phone?: string;
  photoUrl?: string;
  jobTitle?: string;
  department?: string;
  employeeId?: string;
  roleId?: string;
  status?: AgentStatus;
  dateJoined?: string;
  tempPassword?: string;
  sendInviteEmail?: boolean;
  permissionOverrides?: PermissionOverrides;
}

function throwApiError(res: { status: number; data: any }, fallback: string): never {
  const msg = res?.data?.error || res?.data?.message || fallback;
  throw new Error(msg);
}

export async function fetchAgentsDashboard(params?: {
  search?: string;
  status?: string;
  roleId?: string;
}): Promise<{
  summary: AgentsDashboardSummary;
  agents: AgentProfileRecord[];
  roles: AgentRoleRecord[];
}> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.status && params.status !== 'all') qs.set('status', params.status);
  if (params?.roleId && params.roleId !== 'all') qs.set('roleId', params.roleId);
  const query = qs.toString();

  const res = await fetchJsonSafely<{
    success?: boolean;
    summary?: AgentsDashboardSummary;
    agents?: AgentProfileRecord[];
    roles?: AgentRoleRecord[];
    error?: string;
  }>(`/api/admin/agents${query ? `?${query}` : ''}`, {
    method: 'GET',
    credentials: 'include',
  });

  if (!res.ok || !res.data?.success) {
    throwApiError(res, 'Failed to load agents directory.');
  }

  return {
    summary: res.data.summary || {
      totalAgents: 0,
      activeAgents: 0,
      inactiveAgents: 0,
      pendingInvitations: 0,
      recentlyActiveAgents: 0,
    },
    agents: Array.isArray(res.data.agents) ? res.data.agents : [],
    roles: Array.isArray(res.data.roles) ? res.data.roles : [],
  };
}

export async function fetchAssignableAgents(): Promise<AssignableAgentSummary[]> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    agents?: AssignableAgentSummary[];
    error?: string;
  }>('/api/admin/agents/assignable', {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok || !res.data?.success) {
    throwApiError(res, 'Failed to load assignable booking agents.');
  }
  return Array.isArray(res.data.agents) ? res.data.agents : [];
}

export async function fetchAgentDetail(id: string): Promise<{
  agent: AgentProfileRecord;
  recentLogs: AgentActivityLogRecord[];
}> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    agent?: AgentProfileRecord;
    recentLogs?: AgentActivityLogRecord[];
    error?: string;
  }>(`/api/admin/agents/${encodeURIComponent(id)}`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok || !res.data?.success || !res.data.agent) {
    throwApiError(res, 'Failed to load agent profile.');
  }
  return {
    agent: res.data.agent,
    recentLogs: Array.isArray(res.data.recentLogs) ? res.data.recentLogs : [],
  };
}

export async function createAgentAccount(payload: AgentMutationPayload): Promise<{
  agent: AgentProfileRecord;
  inviteUrl: string;
  emailDelivery: any;
}> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    agent?: AgentProfileRecord;
    inviteUrl?: string;
    emailDelivery?: any;
    error?: string;
  }>('/api/admin/agents', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok || !res.data?.success || !res.data.agent) {
    throwApiError(res, 'Failed to create employee account.');
  }
  return {
    agent: res.data.agent,
    inviteUrl: res.data.inviteUrl || '',
    emailDelivery: res.data.emailDelivery || null,
  };
}

export async function updateAgentAccount(
  id: string,
  payload: AgentMutationPayload
): Promise<AgentProfileRecord> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    agent?: AgentProfileRecord;
    error?: string;
  }>(`/api/admin/agents/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok || !res.data?.success || !res.data.agent) {
    throwApiError(res, 'Failed to update employee profile.');
  }
  return res.data.agent;
}

export async function changeAgentStatus(
  id: string,
  status: 'active' | 'inactive' | 'suspended'
): Promise<AgentProfileRecord> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    agent?: AgentProfileRecord;
    error?: string;
  }>(`/api/admin/agents/${encodeURIComponent(id)}/status`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  if (!res.ok || !res.data?.success || !res.data.agent) {
    throwApiError(res, 'Failed to update agent status.');
  }
  return res.data.agent;
}

export async function resetAgentPassword(
  id: string,
  tempPassword?: string
): Promise<{
  agent: AgentProfileRecord;
  resetUrl: string;
  emailDelivery: any;
}> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    agent?: AgentProfileRecord;
    resetUrl?: string;
    emailDelivery?: any;
    error?: string;
  }>(`/api/admin/agents/${encodeURIComponent(id)}/reset-password`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tempPassword: tempPassword || '' }),
  });
  if (!res.ok || !res.data?.success || !res.data.agent) {
    throwApiError(res, 'Failed to reset agent password.');
  }
  return {
    agent: res.data.agent,
    resetUrl: res.data.resetUrl || '',
    emailDelivery: res.data.emailDelivery || null,
  };
}

export async function resendAgentInvite(id: string): Promise<{
  agent: AgentProfileRecord;
  inviteUrl: string;
  emailDelivery: any;
}> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    agent?: AgentProfileRecord;
    inviteUrl?: string;
    emailDelivery?: any;
    error?: string;
  }>(`/api/admin/agents/${encodeURIComponent(id)}/resend-invite`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  if (!res.ok || !res.data?.success || !res.data.agent) {
    throwApiError(res, 'Failed to resend invitation.');
  }
  return {
    agent: res.data.agent,
    inviteUrl: res.data.inviteUrl || '',
    emailDelivery: res.data.emailDelivery || null,
  };
}

export async function deleteAgentAccount(id: string): Promise<void> {
  const res = await fetchJsonSafely<{ success?: boolean; error?: string }>(
    `/api/admin/agents/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
    }
  );
  if (!res.ok || !res.data?.success) {
    throwApiError(res, 'Failed to delete employee account.');
  }
}

export async function fetchRolesList(): Promise<AgentRoleRecord[]> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    roles?: AgentRoleRecord[];
    error?: string;
  }>('/api/admin/roles', {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok || !res.data?.success) {
    throwApiError(res, 'Failed to load roles.');
  }
  return Array.isArray(res.data.roles) ? res.data.roles : [];
}

export async function createCustomRole(payload: {
  name: string;
  description: string;
  permissions: PermissionMatrix;
}): Promise<AgentRoleRecord> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    role?: AgentRoleRecord;
    error?: string;
  }>('/api/admin/roles', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok || !res.data?.success || !res.data.role) {
    throwApiError(res, 'Failed to create role.');
  }
  return res.data.role;
}

export async function updateRoleMatrix(
  roleId: string,
  payload: {
    name?: string;
    description?: string;
    permissions?: PermissionMatrix;
  }
): Promise<AgentRoleRecord> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    role?: AgentRoleRecord;
    error?: string;
  }>(`/api/admin/roles/${encodeURIComponent(roleId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok || !res.data?.success || !res.data.role) {
    throwApiError(res, 'Failed to update role.');
  }
  return res.data.role;
}

export async function duplicateRole(roleId: string, name?: string): Promise<AgentRoleRecord> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    role?: AgentRoleRecord;
    error?: string;
  }>(`/api/admin/roles/${encodeURIComponent(roleId)}/duplicate`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name || '' }),
  });
  if (!res.ok || !res.data?.success || !res.data.role) {
    throwApiError(res, 'Failed to duplicate role.');
  }
  return res.data.role;
}

export async function deleteCustomRole(roleId: string): Promise<void> {
  const res = await fetchJsonSafely<{ success?: boolean; error?: string }>(
    `/api/admin/roles/${encodeURIComponent(roleId)}`,
    {
      method: 'DELETE',
      credentials: 'include',
    }
  );
  if (!res.ok || !res.data?.success) {
    throwApiError(res, 'Failed to delete role.');
  }
}

export async function fetchAgentActivityLogs(params?: {
  agentId?: string;
  module?: string;
  action?: string;
  search?: string;
  limit?: number;
}): Promise<AgentActivityLogRecord[]> {
  const qs = new URLSearchParams();
  if (params?.agentId && params.agentId !== 'all') qs.set('agentId', params.agentId);
  if (params?.module && params.module !== 'all') qs.set('module', params.module);
  if (params?.action && params.action !== 'all') qs.set('action', params.action);
  if (params?.search) qs.set('search', params.search);
  if (params?.limit) qs.set('limit', String(params.limit));
  const query = qs.toString();

  const res = await fetchJsonSafely<{
    success?: boolean;
    logs?: AgentActivityLogRecord[];
    error?: string;
  }>(`/api/admin/agent-logs${query ? `?${query}` : ''}`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok || !res.data?.success) {
    throwApiError(res, 'Failed to load activity logs.');
  }
  return Array.isArray(res.data.logs) ? res.data.logs : [];
}

export async function fetchSupabaseRbacSchema(): Promise<{
  sql: string;
  supabaseConfigured: boolean;
}> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    sql?: string;
    supabaseConfigured?: boolean;
    error?: string;
  }>('/api/admin/agents/supabase-schema', {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok || !res.data?.success) {
    throwApiError(res, 'Failed to load database setup script.');
  }
  return {
    sql: res.data.sql || '',
    supabaseConfigured: Boolean(res.data.supabaseConfigured),
  };
}
