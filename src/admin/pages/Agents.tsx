import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  UsersRound,
  UserPlus,
  Search,
  RefreshCw,
  ShieldCheck,
  History,
  Eye,
  Edit3,
  Power,
  ShieldBan,
  Trash2,
  KeyRound,
  Mail,
  X,
  Copy,
  Check,
  Plus,
  CopyPlus,
  Database,
  Download,
  Lock,
  ChevronDown,
  ChevronRight,
  Phone,
  Briefcase,
  Building2,
  Calendar,
  Clock,
  IdCard,
  EyeOff,
  Shuffle,
  AlertTriangle,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../contexts/AuthContext';
import { useAdminToast } from '../contexts/AdminToastContext';
import { useAdminPermission } from '../hooks/useAdminPermission';
import { ADMIN_EASE, TableSkeleton } from '../components/AdminMotion';
import UserAvatar from '../../components/UserAvatar';
import { exportRowsToCsv } from '../../utils/adminConfigClient';
import {
  RBAC_MODULES,
  RBAC_ACTIONS,
  SUPER_ADMIN_ROLE_INFO,
  CORE_ROLE_ACCESS_STRUCTURE,
  createEmptyPermissionMatrix,
  countEnabledPermissions,
  normalizePermissionMatrix,
  type AgentActivityLogRecord,
  type AgentProfileRecord,
  type AgentRoleRecord,
  type AgentStatus,
  type OverrideSetting,
  type PermissionMatrix,
  type PermissionOverrides,
  type RbacActionId,
  type RbacModuleId,
} from '../../shared/rbac';
import {
  fetchAgentsDashboard,
  fetchAgentDetail,
  createAgentAccount,
  updateAgentAccount,
  changeAgentStatus,
  resetAgentPassword,
  resendAgentInvite,
  deleteAgentAccount,
  createCustomRole,
  updateRoleMatrix,
  duplicateRole,
  deleteCustomRole,
  fetchAgentActivityLogs,
  fetchSupabaseRbacSchema,
  type AgentsDashboardSummary,
} from '../utils/agentsClient';

type ActiveTab = 'directory' | 'roles' | 'logs';

const STATUS_META: Record<
  AgentStatus,
  { label: string; dotClass: string; textClass: string }
> = {
  active: {
    label: 'Active',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-700 dark:text-emerald-400',
  },
  pending: {
    label: 'Pending Invite',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-700 dark:text-amber-400',
  },
  inactive: {
    label: 'Inactive',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-600 dark:text-slate-400',
  },
  suspended: {
    label: 'Suspended',
    dotClass: 'bg-rose-500',
    textClass: 'text-rose-700 dark:text-rose-400',
  },
};

function formatDateTimeParts(iso: string | null | undefined): {
  date: string;
  time: string;
  full: string;
} {
  if (!iso) return { date: 'Never', time: '—', full: 'Never signed in' };
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return { date: String(iso), time: '—', full: String(iso) };
  }
  const date = parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
  const time = parsed.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  return { date, time, full: `${date} · ${time}` };
}

function generateStrongPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*';
  let result = '';
  const arr = new Uint32Array(14);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
    for (let i = 0; i < arr.length; i += 1) {
      result += chars[arr[i] % chars.length];
    }
    return result;
  }
  for (let i = 0; i < 14; i += 1) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

function countOverrides(overrides?: PermissionOverrides | null): number {
  if (!overrides) return 0;
  let total = 0;
  for (const mod of RBAC_MODULES) {
    const row = overrides[mod.id];
    if (!row) continue;
    for (const act of RBAC_ACTIONS) {
      if (row[act.id] === 'allow' || row[act.id] === 'deny') total += 1;
    }
  }
  return total;
}

function formatActionLabel(action: string): string {
  return action
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function Agents() {
  const { user } = useAuth();
  const { notify } = useAdminToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    isSuperAdmin,
    canCreate,
    canEdit,
    canDelete,
    canManage,
    canExport,
    canManagePermissions,
  } = useAdminPermission('agents');

  const activeTab: ActiveTab = useMemo(() => {
    const raw = searchParams.get('tab');
    if (raw === 'roles') return 'roles';
    if (raw === 'logs') return 'logs';
    return 'directory';
  }, [searchParams]);

  const setActiveTab = (tab: ActiveTab) => {
    if (tab === 'directory') {
      searchParams.delete('tab');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ tab }, { replace: true });
    }
  };

  // Core state
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [summary, setSummary] = useState<AgentsDashboardSummary>({
    totalAgents: 0,
    activeAgents: 0,
    inactiveAgents: 0,
    pendingInvitations: 0,
    recentlyActiveAgents: 0,
  });
  const [agents, setAgents] = useState<AgentProfileRecord[]>([]);
  const [roles, setRoles] = useState<AgentRoleRecord[]>([]);

  // Directory filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'active' | 'pending' | 'inactive' | 'suspended' | 'recent'
  >('all');
  const [roleFilter, setRoleFilter] = useState('all');

  // Slide-over detail drawer
  const [drawerAgent, setDrawerAgent] = useState<AgentProfileRecord | null>(null);
  const [drawerLogs, setDrawerLogs] = useState<AgentActivityLogRecord[]>([]);
  const [drawerLoading, setDrawerLoading] = useState(false);

  // Add / Edit Agent Modal
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<AgentProfileRecord | null>(null);
  const [savingAgent, setSavingAgent] = useState(false);
  const [showOverridesEditor, setShowOverridesEditor] = useState(false);
  const [showTempPassword, setShowTempPassword] = useState(false);
  const [agentForm, setAgentForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    photoUrl: '',
    jobTitle: '',
    department: 'Operations',
    employeeId: '',
    roleId: 'role-booking-manager',
    status: 'pending' as AgentStatus,
    dateJoined: new Date().toISOString().slice(0, 10),
    tempPassword: '',
    sendInviteEmail: true,
    permissionOverrides: {} as PermissionOverrides,
  });

  // Invite / Reset Link confirmation dialog
  const [credentialResult, setCredentialResult] = useState<{
    title: string;
    email: string;
    url: string;
    emailSent: boolean;
    tempPassword?: string;
  } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<AgentProfileRecord | null>(null);
  const [resetTempPass, setResetTempPass] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<AgentProfileRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Roles & Permissions Tab State
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [roleDraftName, setRoleDraftName] = useState('');
  const [roleDraftDescription, setRoleDraftDescription] = useState('');
  const [roleDraftPermissions, setRoleDraftPermissions] = useState<PermissionMatrix>(() =>
    createEmptyPermissionMatrix(false)
  );
  const [roleDirty, setRoleDirty] = useState(false);
  const [savingRole, setSavingRole] = useState(false);
  const [createRoleModalOpen, setCreateRoleModalOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDescription, setNewRoleDescription] = useState('');
  const [creatingRole, setCreatingRole] = useState(false);

  // Activity Logs Tab State
  const [logs, setLogs] = useState<AgentActivityLogRecord[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logAgentFilter, setLogAgentFilter] = useState('all');
  const [logModuleFilter, setLogModuleFilter] = useState('all');
  const [logActionFilter, setLogActionFilter] = useState('all');
  const [logSearch, setLogSearch] = useState('');

  // Database & RLS Modal
  const [schemaModalOpen, setSchemaModalOpen] = useState(false);
  const [schemaSql, setSchemaSql] = useState('');
  const [supabaseConnected, setSupabaseConnected] = useState(false);
  const [schemaLoading, setSchemaLoading] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const loadDirectory = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      try {
        const data = await fetchAgentsDashboard();
        setSummary(data.summary);
        setAgents(data.agents);
        setRoles(data.roles);
        if (data.roles.length > 0 && !selectedRoleId) {
          setSelectedRoleId(data.roles[0].id);
        }
      } catch (err: any) {
        notify('error', err?.message || 'Failed to load agents management data.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [notify, selectedRoleId]
  );

  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const items = await fetchAgentActivityLogs({
        agentId: logAgentFilter,
        module: logModuleFilter,
        action: logActionFilter,
        search: logSearch.trim(),
        limit: 200,
      });
      setLogs(items);
    } catch (err: any) {
      notify('error', err?.message || 'Failed to load agent activity logs.');
    } finally {
      setLogsLoading(false);
    }
  }, [logAgentFilter, logModuleFilter, logActionFilter, logSearch, notify]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  useEffect(() => {
    if (activeTab === 'logs') {
      void loadLogs();
    }
  }, [activeTab, loadLogs]);

  // Sync active role draft when selection changes
  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) || roles[0] || null,
    [roles, selectedRoleId]
  );

  useEffect(() => {
    if (!selectedRole) return;
    setSelectedRoleId(selectedRole.id);
    setRoleDraftName(selectedRole.name);
    setRoleDraftDescription(selectedRole.description);
    setRoleDraftPermissions(normalizePermissionMatrix(selectedRole.permissions, false));
    setRoleDirty(false);
  }, [selectedRole]);

  const canManageSelectedRole = Boolean(
    canManagePermissions && (isSuperAdmin || selectedRole?.slug !== 'admin_manager')
  );

  const isEditingSelf = Boolean(
    editingAgent &&
      ((user?.agentId && editingAgent.id === user.agentId) ||
        (user?.email && editingAgent.email.toLowerCase() === user.email.toLowerCase()))
  );
  const canEditTargetPermissions = editingAgent
    ? Boolean(
        canManagePermissions &&
          !isEditingSelf &&
          (isSuperAdmin || editingAgent.roleSlug !== 'admin_manager')
      )
    : Boolean(canManagePermissions);
  const selectableRolesForAgentForm = useMemo(
    () =>
      roles.filter(
        (r) =>
          isSuperAdmin ||
          r.slug !== 'admin_manager' ||
          (editingAgent && editingAgent.roleId === r.id)
      ),
    [roles, isSuperAdmin, editingAgent]
  );

  // Filtered agents list
  const filteredAgents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return agents.filter((agent) => {
      if (statusFilter === 'recent') {
        if (!agent.lastLoginAt || new Date(agent.lastLoginAt).getTime() < sevenDaysAgo) {
          return false;
        }
      } else if (statusFilter !== 'all' && agent.status !== statusFilter) {
        return false;
      }
      if (roleFilter !== 'all' && agent.roleId !== roleFilter) return false;
      if (q) {
        const haystack =
          `${agent.fullName} ${agent.email} ${agent.employeeId} ${agent.jobTitle} ${agent.department} ${agent.roleName || ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [agents, searchQuery, statusFilter, roleFilter]);

  const openProfileDrawer = async (agent: AgentProfileRecord) => {
    setDrawerAgent(agent);
    setDrawerLogs([]);
    setDrawerLoading(true);
    try {
      const detail = await fetchAgentDetail(agent.id);
      setDrawerAgent(detail.agent);
      setDrawerLogs(detail.recentLogs);
    } catch (err: any) {
      notify('error', err?.message || 'Unable to load latest agent details.');
    } finally {
      setDrawerLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingAgent(null);
    setShowOverridesEditor(false);
    setShowTempPassword(false);
    setAgentForm({
      fullName: '',
      email: '',
      phone: '',
      photoUrl: '',
      jobTitle: '',
      department: 'Operations',
      employeeId: '',
      roleId: roles[0]?.id || 'role-booking-manager',
      status: 'pending',
      dateJoined: new Date().toISOString().slice(0, 10),
      tempPassword: '',
      sendInviteEmail: true,
      permissionOverrides: {},
    });
    setAgentModalOpen(true);
  };

  const openEditModal = (agent: AgentProfileRecord) => {
    setEditingAgent(agent);
    setShowOverridesEditor(countOverrides(agent.permissionOverrides) > 0);
    setShowTempPassword(false);
    setAgentForm({
      fullName: agent.fullName,
      email: agent.email,
      phone: agent.phone || '',
      photoUrl: agent.photoUrl || '',
      jobTitle: agent.jobTitle || '',
      department: agent.department || '',
      employeeId: agent.employeeId,
      roleId: agent.roleId,
      status: agent.status,
      dateJoined: agent.dateJoined || new Date().toISOString().slice(0, 10),
      tempPassword: '',
      sendInviteEmail: false,
      permissionOverrides: agent.permissionOverrides || {},
    });
    setAgentModalOpen(true);
  };

  const handleSaveAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentForm.fullName.trim()) {
      notify('warning', 'Full name is required.');
      return;
    }
    if (!agentForm.email.trim()) {
      notify('warning', 'Work email address is required.');
      return;
    }
    if (agentForm.tempPassword && agentForm.tempPassword.length < 8) {
      notify('warning', 'Temporary password must be at least 8 characters.');
      return;
    }

    setSavingAgent(true);
    try {
      if (editingAgent) {
        const payload: any = {
          fullName: agentForm.fullName.trim(),
          email: agentForm.email.trim(),
          phone: agentForm.phone.trim(),
          photoUrl: agentForm.photoUrl.trim(),
          jobTitle: agentForm.jobTitle.trim(),
          department: agentForm.department.trim(),
          dateJoined: agentForm.dateJoined,
        };
        if (canEditTargetPermissions) {
          payload.roleId = agentForm.roleId;
          payload.status = agentForm.status;
          payload.permissionOverrides = agentForm.permissionOverrides;
        }
        const updated = await updateAgentAccount(editingAgent.id, payload);
        notify('success', `Updated profile for ${updated.fullName}.`);
        setAgentModalOpen(false);
        if (drawerAgent?.id === updated.id) setDrawerAgent(updated);
      } else {
        const created = await createAgentAccount({
          fullName: agentForm.fullName.trim(),
          email: agentForm.email.trim(),
          phone: agentForm.phone.trim(),
          photoUrl: agentForm.photoUrl.trim(),
          jobTitle: agentForm.jobTitle.trim(),
          department: agentForm.department.trim(),
          employeeId: agentForm.employeeId.trim() || undefined,
          roleId: agentForm.roleId,
          status: agentForm.tempPassword ? agentForm.status : 'pending',
          dateJoined: agentForm.dateJoined,
          tempPassword: agentForm.tempPassword || undefined,
          sendInviteEmail: agentForm.sendInviteEmail,
          permissionOverrides: canManagePermissions ? agentForm.permissionOverrides : undefined,
        });
        notify('success', `Created agent account for ${created.agent.fullName}.`);
        setAgentModalOpen(false);
        setCredentialResult({
          title: 'Employee Onboarding Link Ready',
          email: created.agent.email,
          url: created.inviteUrl,
          emailSent: Boolean(created.emailDelivery?.success),
          tempPassword: agentForm.tempPassword || undefined,
        });
      }
      await loadDirectory(true);
    } catch (err: any) {
      notify('error', err?.message || 'Unable to save employee record.');
    } finally {
      setSavingAgent(false);
    }
  };

  const handleStatusChange = async (
    agent: AgentProfileRecord,
    nextStatus: 'active' | 'inactive' | 'suspended'
  ) => {
    try {
      const updated = await changeAgentStatus(agent.id, nextStatus);
      notify(
        'success',
        `${updated.fullName} is now ${STATUS_META[updated.status]?.label || updated.status}.`
      );
      if (drawerAgent?.id === updated.id) setDrawerAgent(updated);
      await loadDirectory(true);
    } catch (err: any) {
      notify('error', err?.message || 'Could not change agent status.');
    }
  };

  const handleResendInvite = async (agent: AgentProfileRecord) => {
    try {
      const res = await resendAgentInvite(agent.id);
      setCredentialResult({
        title: 'Fresh Invitation Link Generated',
        email: res.agent.email,
        url: res.inviteUrl,
        emailSent: Boolean(res.emailDelivery?.success),
      });
      notify('success', `Invitation link refreshed for ${res.agent.email}.`);
      await loadDirectory(true);
    } catch (err: any) {
      notify('error', err?.message || 'Failed to resend invitation.');
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (resetTempPass && resetTempPass.length < 8) {
      notify('warning', 'Temporary password must be at least 8 characters.');
      return;
    }
    setResetBusy(true);
    try {
      const res = await resetAgentPassword(resetTarget.id, resetTempPass || undefined);
      setResetTarget(null);
      setCredentialResult({
        title: 'Password Reset Link Ready',
        email: res.agent.email,
        url: res.resetUrl,
        emailSent: Boolean(res.emailDelivery?.success),
        tempPassword: resetTempPass || undefined,
      });
      setResetTempPass('');
      notify('success', `Password reset issued for ${res.agent.fullName}.`);
      await loadDirectory(true);
    } catch (err: any) {
      notify('error', err?.message || 'Failed to reset password.');
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await deleteAgentAccount(deleteTarget.id);
      notify('success', `Removed ${deleteTarget.fullName} from Agents.`);
      if (drawerAgent?.id === deleteTarget.id) setDrawerAgent(null);
      setDeleteTarget(null);
      await loadDirectory(true);
    } catch (err: any) {
      notify('error', err?.message || 'Failed to delete employee account.');
    } finally {
      setDeleteBusy(false);
    }
  };

  // Override toggle helper inside Add/Edit modal
  const setOverrideCell = (
    modId: RbacModuleId,
    actId: RbacActionId,
    value: OverrideSetting
  ) => {
    setAgentForm((prev) => {
      const next: PermissionOverrides = { ...prev.permissionOverrides };
      const modMap = { ...(next[modId] || {}) };
      if (value === 'inherit') {
        delete modMap[actId];
      } else {
        modMap[actId] = value;
      }
      if (Object.keys(modMap).length === 0) {
        delete next[modId];
      } else {
        next[modId] = modMap;
      }
      return { ...prev, permissionOverrides: next };
    });
  };

  // Role Permission Matrix actions
  const toggleRolePermission = (modId: RbacModuleId, actId: RbacActionId) => {
    if (!canManageSelectedRole) return;
    setRoleDraftPermissions((prev) => ({
      ...prev,
      [modId]: {
        ...prev[modId],
        [actId]: !prev[modId][actId],
      },
    }));
    setRoleDirty(true);
  };

  const toggleRoleModuleRow = (modId: RbacModuleId) => {
    if (!canManageSelectedRole) return;
    setRoleDraftPermissions((prev) => {
      const allOn = RBAC_ACTIONS.every((a) => prev[modId][a.id]);
      const nextRow = { ...prev[modId] };
      for (const a of RBAC_ACTIONS) nextRow[a.id] = !allOn;
      return { ...prev, [modId]: nextRow };
    });
    setRoleDirty(true);
  };

  const toggleRoleActionColumn = (actId: RbacActionId) => {
    if (!canManageSelectedRole) return;
    setRoleDraftPermissions((prev) => {
      const allOn = RBAC_MODULES.every((m) => prev[m.id][actId]);
      const next = { ...prev };
      for (const m of RBAC_MODULES) {
        next[m.id] = { ...next[m.id], [actId]: !allOn };
      }
      return next;
    });
    setRoleDirty(true);
  };

  const handleSaveRolePermissions = async () => {
    if (!selectedRole || !canManageSelectedRole) return;
    setSavingRole(true);
    try {
      await updateRoleMatrix(selectedRole.id, {
        name: selectedRole.isSystem ? undefined : roleDraftName.trim(),
        description: roleDraftDescription.trim(),
        permissions: roleDraftPermissions,
      });
      notify('success', `Saved permissions for ${roleDraftName || selectedRole.name}.`);
      setRoleDirty(false);
      await loadDirectory(true);
    } catch (err: any) {
      notify('error', err?.message || 'Failed to save role permissions.');
    } finally {
      setSavingRole(false);
    }
  };

  const handleDuplicateSelectedRole = async () => {
    if (!selectedRole || !canManagePermissions) return;
    try {
      const copy = await duplicateRole(selectedRole.id);
      notify('success', `Created custom role "${copy.name}".`);
      await loadDirectory(true);
      setSelectedRoleId(copy.id);
    } catch (err: any) {
      notify('error', err?.message || 'Failed to duplicate role.');
    }
  };

  const handleDeleteSelectedRole = async () => {
    if (!selectedRole || selectedRole.isSystem || !canManageSelectedRole) return;
    try {
      await deleteCustomRole(selectedRole.id);
      notify('success', `Deleted custom role "${selectedRole.name}".`);
      setSelectedRoleId('');
      await loadDirectory(true);
    } catch (err: any) {
      notify('error', err?.message || 'Could not delete role.');
    }
  };

  const handleCreateCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) {
      notify('warning', 'Role name is required.');
      return;
    }
    setCreatingRole(true);
    try {
      const base = createEmptyPermissionMatrix(false);
      base.dashboard.view = true;
      const created = await createCustomRole({
        name: newRoleName.trim(),
        description: newRoleDescription.trim(),
        permissions: base,
      });
      notify('success', `Custom role "${created.name}" created.`);
      setCreateRoleModalOpen(false);
      setNewRoleName('');
      setNewRoleDescription('');
      await loadDirectory(true);
      setSelectedRoleId(created.id);
    } catch (err: any) {
      notify('error', err?.message || 'Failed to create custom role.');
    } finally {
      setCreatingRole(false);
    }
  };

  const openSchemaModal = async () => {
    setSchemaModalOpen(true);
    setSchemaLoading(true);
    try {
      const res = await fetchSupabaseRbacSchema();
      setSchemaSql(res.sql);
      setSupabaseConnected(res.supabaseConfigured);
    } catch (err: any) {
      notify('error', err?.message || 'Failed to load database setup script.');
    } finally {
      setSchemaLoading(false);
    }
  };

  const handleCopyText = async (text: string, kind: 'url' | 'sql') => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'url') {
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 2000);
      } else {
        setCopiedSql(true);
        setTimeout(() => setCopiedSql(false), 2000);
      }
    } catch {
      notify('error', 'Clipboard copy failed. Please select and copy manually.');
    }
  };

  const handleExportLogs = () => {
    if (logs.length === 0) {
      notify('warning', 'No activity log rows to export.');
      return;
    }
    exportRowsToCsv(
      `tiqsey-agent-activity-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Agent Name', 'Agent Email', 'Action', 'Module', 'Date', 'Time', 'Record ID', 'Summary'],
      logs.map((row) => {
        const dt = formatDateTimeParts(row.createdAt);
        return [
          row.agentName,
          row.agentEmail,
          row.action,
          row.module,
          dt.date,
          dt.time,
          row.recordId || '—',
          row.summary,
        ];
      })
    );
    notify('success', `Exported ${logs.length} activity log rows.`);
  };

  const selectedFormRole = useMemo(
    () => roles.find((r) => r.id === agentForm.roleId) || null,
    [roles, agentForm.roleId]
  );

  return (
    <div className="space-y-5 max-w-[1440px] mx-auto">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-sky-600/20 text-white dark:text-sky-400 flex items-center justify-center shrink-0">
              <UsersRound className="w-4.5 h-4.5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Agents Management
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Employee credentials, role-based access control, granular overrides, and live audit trails.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={openSchemaModal}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Database className="w-4 h-4 text-slate-500" />
            <span>Database & RLS</span>
          </button>

          {(isSuperAdmin || canCreate) && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add New Agent</span>
            </button>
          )}
        </div>
      </div>

      {/* 5-KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
        {[
          {
            key: 'all' as const,
            label: 'Total Agents',
            value: summary.totalAgents,
            hint: 'All team profiles',
          },
          {
            key: 'active' as const,
            label: 'Active Agents',
            value: summary.activeAgents,
            hint: 'Verified access',
          },
          {
            key: 'inactive' as const,
            label: 'Inactive Agents',
            value: summary.inactiveAgents,
            hint: 'Disabled or suspended',
          },
          {
            key: 'pending' as const,
            label: 'Pending Invitations',
            value: summary.pendingInvitations,
            hint: 'Awaiting activation',
          },
          {
            key: 'recent' as const,
            label: 'Recently Active Agents',
            value: summary.recentlyActiveAgents,
            hint: 'Signed in last 7 days',
          },
        ].map((kpi) => {
          const isSelected = activeTab === 'directory' && statusFilter === kpi.key;
          return (
            <button
              key={kpi.key}
              type="button"
              onClick={() => {
                setActiveTab('directory');
                setStatusFilter(kpi.key);
              }}
              className={`p-4 text-left transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-sky-50/70 dark:bg-sky-950/30'
                  : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
              }`}
            >
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {kpi.label}
              </p>
              <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums font-mono">
                {kpi.value}
              </p>
              <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                {kpi.hint}
              </p>
            </button>
          );
        })}
      </div>

      {/* Workspace Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div
          role="tablist"
          aria-label="Agents management sections"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'directory'}
            onClick={() => setActiveTab('directory')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'directory'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <UsersRound className="w-3.5 h-3.5" />
            <span>Directory</span>
          </button>

          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'roles'}
            onClick={() => setActiveTab('roles')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'roles'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Roles & Permissions</span>
          </button>

          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'logs'}
            onClick={() => setActiveTab('logs')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'logs'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Activity Logs</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => (activeTab === 'logs' ? loadLogs() : loadDirectory(true))}
          disabled={refreshing || logsLoading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshing || logsLoading ? 'animate-spin' : ''}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {/* TAB 1: DIRECTORY */}
      {activeTab === 'directory' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          {/* Toolbar */}
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by name, email, employee ID, job title..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                aria-label="Filter by role"
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              >
                <option value="all">All Roles</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Status Filter Buttons */}
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-xl">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'active', label: 'Active' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'inactive', label: 'Inactive' },
                  { id: 'suspended', label: 'Suspended' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === opt.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Agents Table */}
          {loading ? (
            <div className="p-4">
              <TableSkeleton rows={5} cols={6} />
            </div>
          ) : filteredAgents.length === 0 ? (
            <div className="py-16 px-6 text-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center mx-auto mb-3">
                <UsersRound className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {agents.length === 0 ? 'No employee agents added yet' : 'No matching agents found'}
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                {agents.length === 0
                  ? 'Create individual employee logins with assigned job roles and module permissions without sharing Super Admin credentials.'
                  : 'Try clearing your search query or switching status and role filters.'}
              </p>
              {agents.length === 0 && (isSuperAdmin || canCreate) && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Add New Agent</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-4">Agent</th>
                    <th className="py-3 px-3">Employee ID</th>
                    <th className="py-3 px-3">Role & Department</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Last Login</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {filteredAgents.map((agent) => {
                    const statusInfo = STATUS_META[agent.status] || STATUS_META.pending;
                    const lastLogin = formatDateTimeParts(agent.lastLoginAt);
                    const overrideCount = countOverrides(agent.permissionOverrides);
                    const isSelf =
                      user?.agentId === agent.id ||
                      user?.email?.toLowerCase() === agent.email.toLowerCase();
                    const isProtectedAdminManager =
                      agent.roleSlug === 'admin_manager' && !isSuperAdmin;
                    const lockDestructiveAndPerms = isSelf || isProtectedAdminManager;

                    return (
                      <tr
                        key={agent.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => openProfileDrawer(agent)}
                            className="flex items-center gap-3 text-left group cursor-pointer"
                          >
                            <div className="w-9 h-9 rounded-full shrink-0 overflow-hidden">
                              <UserAvatar
                                src={agent.photoUrl}
                                name={agent.fullName}
                                imgClassName="w-9 h-9 rounded-full object-cover"
                                fallbackClassName="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                                iconClassName="w-4 h-4"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors truncate max-w-[200px]">
                                {agent.fullName}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                                {agent.email}
                              </p>
                            </div>
                          </button>
                        </td>

                        <td className="py-3 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {agent.employeeId}
                        </td>

                        <td className="py-3 px-3">
                          <p className="font-semibold text-slate-800 dark:text-slate-200">
                            {agent.roleName || 'Custom Role'}
                            {overrideCount > 0 && (
                              <span className="ml-1.5 text-[11px] font-normal text-sky-600 dark:text-sky-400">
                                · {overrideCount} override{overrideCount > 1 ? 's' : ''}
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {agent.jobTitle || 'Staff'}
                            {agent.department ? ` · ${agent.department}` : ''}
                          </p>
                        </td>

                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${statusInfo.textClass}`}
                          >
                            <span
                              aria-hidden="true"
                              className={`w-1.5 h-1.5 rounded-full ${statusInfo.dotClass}`}
                            />
                            {statusInfo.label}
                          </span>
                        </td>

                        <td className="py-3 px-3 tabular-nums text-slate-600 dark:text-slate-300">
                          <span>{lastLogin.date}</span>
                          {agent.lastLoginAt && (
                            <span className="block text-[11px] text-slate-400">
                              {lastLogin.time}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openProfileDrawer(agent)}
                              title="View Agent Profile"
                              aria-label={`View profile for ${agent.fullName}`}
                              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                            </button>

                            {(isSuperAdmin || canEdit) && !isProtectedAdminManager && (
                              <button
                                type="button"
                                onClick={() => openEditModal(agent)}
                                title="Edit Agent"
                                aria-label={`Edit ${agent.fullName}`}
                                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            )}

                            {(isSuperAdmin || canManage) && !lockDestructiveAndPerms && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleStatusChange(
                                      agent,
                                      agent.status === 'active' ? 'inactive' : 'active'
                                    )
                                  }
                                  title={
                                    agent.status === 'active'
                                      ? 'Deactivate Agent'
                                      : 'Activate Agent'
                                  }
                                  aria-label={
                                    agent.status === 'active'
                                      ? `Deactivate ${agent.fullName}`
                                      : `Activate ${agent.fullName}`
                                  }
                                  className={`w-8 h-8 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                                    agent.status === 'active'
                                      ? 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                      : 'text-slate-400 hover:text-emerald-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  <Power className="w-4 h-4" />
                                </button>

                                {agent.status !== 'suspended' && (
                                  <button
                                    type="button"
                                    onClick={() => handleStatusChange(agent, 'suspended')}
                                    title="Suspend Agent"
                                    aria-label={`Suspend ${agent.fullName}`}
                                    className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
                                  >
                                    <ShieldBan className="w-4 h-4" />
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetTarget(agent);
                                    setResetTempPass('');
                                  }}
                                  title="Reset Password"
                                  aria-label={`Reset password for ${agent.fullName}`}
                                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                >
                                  <KeyRound className="w-4 h-4" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleResendInvite(agent)}
                                  title="Resend Invitation"
                                  aria-label={`Resend invitation to ${agent.fullName}`}
                                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40 transition-colors cursor-pointer"
                                >
                                  <Mail className="w-4 h-4" />
                                </button>
                              </>
                            )}

                            {(isSuperAdmin || canDelete) && !lockDestructiveAndPerms && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(agent)}
                                title="Delete Agent"
                                aria-label={`Delete ${agent.fullName}`}
                                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ROLES & PERMISSIONS */}
      {activeTab === 'roles' && (
        <div className="space-y-5">
          {/* Core Role & Access Hierarchy Reference */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Role &amp; Access Structure
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Core Tiqsey platform hierarchy enforcing employee isolation, booking scoping, and administrative control
                </p>
              </div>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {CORE_ROLE_ACCESS_STRUCTURE.length} core tiers
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="py-2.5 px-4">Role</th>
                    <th className="py-2.5 px-4">Access Scope</th>
                    <th className="py-2.5 px-4 text-right">Protection</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {CORE_ROLE_ACCESS_STRUCTURE.map((tier) => {
                    const matchedRole = roles.find((r) => r.slug === tier.slug);
                    const isRootTier = tier.slug === 'super_admin';
                    const isSelectedTier = matchedRole && selectedRole?.id === matchedRole.id;
                    return (
                      <tr
                        key={tier.id}
                        className={`transition-colors ${
                          isSelectedTier
                            ? 'bg-sky-50/60 dark:bg-sky-950/25'
                            : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                        }`}
                      >
                        <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">
                          {matchedRole ? (
                            <button
                              type="button"
                              onClick={() => setSelectedRoleId(matchedRole.id)}
                              className="hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer text-left"
                            >
                              {tier.role}
                            </button>
                          ) : (
                            tier.role
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                          {tier.access}
                        </td>
                        <td className="py-2.5 px-4 text-right text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {isRootTier ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Root Authority
                            </span>
                          ) : tier.slug === 'admin_manager' && !isSuperAdmin ? (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                              <Lock className="w-3 h-3" />
                              Super Admin Managed
                            </span>
                          ) : (
                            <span>Configurable Matrix</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Role List */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Employee Roles
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {roles.length} configured roles + {SUPER_ADMIN_ROLE_INFO.name}
                </p>
              </div>
              {canManagePermissions && (
                <button
                  type="button"
                  onClick={() => setCreateRoleModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Custom Role</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {/* Root Super Admin reference row */}
              <div className="p-3.5 bg-slate-50/70 dark:bg-slate-800/30">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    {SUPER_ADMIN_ROLE_INFO.name}
                  </span>
                  <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                    All 84/84
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                  {SUPER_ADMIN_ROLE_INFO.accessSummary} · Protected root role
                </p>
              </div>

              {roles.map((role) => {
                const active = selectedRole?.id === role.id;
                const enabledCount = countEnabledPermissions(role.permissions);
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => setSelectedRoleId(role.id)}
                    className={`w-full p-3.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-50/80 dark:bg-sky-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold truncate ${
                          active
                            ? 'text-sky-700 dark:text-sky-300'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {role.name}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {role.agentCount ?? 0} agents
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                      {role.isSystem ? 'Built-in role' : 'Custom role'} · {enabledCount}/84 permissions
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Matrix Editor */}
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            {selectedRole ? (
              <>
                <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {!selectedRole.isSystem && canManageSelectedRole ? (
                        <input
                          type="text"
                          value={roleDraftName}
                          onChange={(e) => {
                            setRoleDraftName(e.target.value);
                            setRoleDirty(true);
                          }}
                          aria-label="Role name"
                          className="text-base font-bold text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                        />
                      ) : (
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                          {selectedRole.name}
                        </h2>
                      )}
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        · {selectedRole.isSystem ? 'Built-in Role' : 'Custom Role'}
                      </span>
                    </div>

                    {canManageSelectedRole ? (
                      <input
                        type="text"
                        value={roleDraftDescription}
                        onChange={(e) => {
                          setRoleDraftDescription(e.target.value);
                          setRoleDirty(true);
                        }}
                        placeholder="Describe what this role is responsible for..."
                        className="w-full text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                      />
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {selectedRole.description}
                      </p>
                    )}
                  </div>

                  {canManageSelectedRole ? (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleDuplicateSelectedRole}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        <CopyPlus className="w-3.5 h-3.5" />
                        <span>Duplicate</span>
                      </button>

                      {!selectedRole.isSystem && (
                        <button
                          type="button"
                          onClick={handleDeleteSelectedRole}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleSaveRolePermissions}
                        disabled={!roleDirty || savingRole}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-sky-600 text-white hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{savingRole ? 'Saving...' : 'Save Permissions'}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 shrink-0">
                      <Lock className="w-3.5 h-3.5" />
                      <span>
                        {selectedRole.slug === 'admin_manager'
                          ? 'Super Admin only'
                          : 'View only'}
                      </span>
                    </div>
                  )}
                </div>

                {/* 12x7 Permission Matrix Table */}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        <th className="py-3 px-4">Module</th>
                        {RBAC_ACTIONS.map((act) => (
                          <th key={act.id} className="py-3 px-2 text-center">
                            <button
                              type="button"
                              disabled={!canManageSelectedRole}
                              onClick={() => toggleRoleActionColumn(act.id)}
                              title={canManageSelectedRole ? `Toggle all "${act.label}" permissions` : undefined}
                              className="inline-flex flex-col items-center gap-0.5 hover:text-sky-600 dark:hover:text-sky-400 disabled:cursor-default cursor-pointer"
                            >
                              <span>{act.label}</span>
                            </button>
                          </th>
                        ))}
                        <th className="py-3 px-3 text-right">Row</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {RBAC_MODULES.map((mod) => {
                        const rowPerms = roleDraftPermissions[mod.id];
                        const allChecked = RBAC_ACTIONS.every((a) => rowPerms[a.id]);
                        return (
                          <tr
                            key={mod.id}
                            className="hover:bg-slate-50/60 dark:hover:bg-slate-800/25 transition-colors"
                          >
                            <td className="py-3 px-4">
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {mod.label}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {mod.description}
                              </p>
                            </td>
                            {RBAC_ACTIONS.map((act) => (
                              <td key={act.id} className="py-3 px-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={Boolean(rowPerms[act.id])}
                                  disabled={!canManageSelectedRole}
                                  onChange={() => toggleRolePermission(mod.id, act.id)}
                                  aria-label={`${mod.label} ${act.label}`}
                                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-sky-600 focus:ring-sky-500 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                                />
                              </td>
                            ))}
                            <td className="py-3 px-3 text-right">
                              <button
                                type="button"
                                disabled={!canManageSelectedRole}
                                onClick={() => toggleRoleModuleRow(mod.id)}
                                className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                {allChecked ? 'Clear' : 'All'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null}
          </div>
        </div>
        </div>
      )}

      {/* TAB 3: ACTIVITY LOGS */}
      {activeTab === 'logs' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search agent, record ID, summary..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>

              <select
                value={logAgentFilter}
                onChange={(e) => setLogAgentFilter(e.target.value)}
                aria-label="Filter logs by agent"
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Staff</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.fullName}
                  </option>
                ))}
              </select>

              <select
                value={logModuleFilter}
                onChange={(e) => setLogModuleFilter(e.target.value)}
                aria-label="Filter logs by module"
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Modules</option>
                {RBAC_MODULES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>

              <select
                value={logActionFilter}
                onChange={(e) => setLogActionFilter(e.target.value)}
                aria-label="Filter logs by action"
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Actions</option>
                <option value="login">Login</option>
                <option value="logout">Logout</option>
                <option value="booking_confirm">Booking Confirm</option>
                <option value="booking_cancel">Booking Cancel</option>
                <option value="payment_refund">Payment Refund</option>
                <option value="create">Create</option>
                <option value="edit">Edit</option>
                <option value="delete">Delete</option>
                <option value="permission_change">Permission Change</option>
                <option value="status_change">Status Change</option>
                <option value="password_reset">Password Reset</option>
              </select>
            </div>

            {(isSuperAdmin || canExport) && (
              <button
                type="button"
                onClick={handleExportLogs}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            )}
          </div>

          {logsLoading ? (
            <div className="p-4">
              <TableSkeleton rows={6} cols={6} />
            </div>
          ) : logs.length === 0 ? (
            <div className="py-16 px-6 text-center">
              <History className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                No activity logs recorded for this filter
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Agent logins, booking updates, refunds, content edits, and permission changes appear here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-4">Agent Name</th>
                    <th className="py-3 px-3">Action</th>
                    <th className="py-3 px-3">Module</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3">Time</th>
                    <th className="py-3 px-3">Record ID</th>
                    <th className="py-3 px-4">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {logs.map((row) => {
                    const dt = formatDateTimeParts(row.createdAt);
                    return (
                      <tr
                        key={row.id}
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-800/25 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {row.agentName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {row.agentEmail || 'system'}
                          </p>
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-800 dark:text-slate-200">
                          {formatActionLabel(row.action)}
                        </td>
                        <td className="py-3 px-3 capitalize text-slate-600 dark:text-slate-300">
                          {row.module}
                        </td>
                        <td className="py-3 px-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {dt.date}
                        </td>
                        <td className="py-3 px-3 tabular-nums font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {dt.time}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {row.recordId || '—'}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-md">
                          {row.summary}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* EMPLOYEE PROFILE SLIDE-OVER DRAWER */}
      <AnimatePresence>
        {drawerAgent && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerAgent(null)}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.22, ease: ADMIN_EASE }}
              className="relative w-full max-w-xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full overflow-y-auto shadow-2xl z-10 flex flex-col"
            >
              {/* Drawer Header */}
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-14 h-14 rounded-full shrink-0 overflow-hidden">
                    <UserAvatar
                      src={drawerAgent.photoUrl}
                      name={drawerAgent.fullName}
                      imgClassName="w-14 h-14 rounded-full object-cover"
                      fallbackClassName="w-14 h-14 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center"
                      iconClassName="w-6 h-6"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                      {drawerAgent.fullName}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {drawerAgent.jobTitle || 'Team Member'} · {drawerAgent.roleName}
                    </p>
                    <p
                      className={`mt-1 inline-flex items-center gap-1.5 text-xs font-semibold ${
                        STATUS_META[drawerAgent.status]?.textClass || ''
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          STATUS_META[drawerAgent.status]?.dotClass || 'bg-slate-400'
                        }`}
                      />
                      {STATUS_META[drawerAgent.status]?.label || drawerAgent.status}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerAgent(null)}
                  aria-label="Close profile drawer"
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              <div className="p-5 space-y-6 flex-1">
                {/* Quick Actions */}
                {(isSuperAdmin || canEdit || canManage) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(drawerAgent)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Profile</span>
                    </button>
                    {user?.agentId !== drawerAgent.id && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            handleStatusChange(
                              drawerAgent,
                              drawerAgent.status === 'active' ? 'inactive' : 'active'
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>
                            {drawerAgent.status === 'active' ? 'Deactivate' : 'Activate'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(drawerAgent);
                            setResetTempPass('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Reset Password</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResendInvite(drawerAgent)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>Resend Invite</span>
                        </button>
                      </>
                    )}
                  </div>
                )}

                {/* Employee Metadata Grid (all 12 required profile fields) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs border-y border-slate-200 dark:border-slate-800 py-4">
                  <div className="flex items-start gap-2.5">
                    <Mail className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-slate-400">Email Address</p>
                      <p className="font-semibold text-slate-900 dark:text-white break-all">
                        {drawerAgent.email}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Phone className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-slate-400">Phone Number</p>
                      <p className="font-semibold text-slate-900 dark:text-white tabular-nums">
                        {drawerAgent.phone || 'Not provided'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <IdCard className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-slate-400">Employee ID</p>
                      <p className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {drawerAgent.employeeId}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Briefcase className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-slate-400">Job Title</p>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {drawerAgent.jobTitle || '—'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Building2 className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-slate-400">Department</p>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {drawerAgent.department || '—'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-slate-400">Assigned Role</p>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {drawerAgent.roleName}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Calendar className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-slate-400">Date Joined</p>
                      <p className="font-semibold text-slate-900 dark:text-white tabular-nums">
                        {drawerAgent.dateJoined}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-slate-400">Last Login</p>
                      <p className="font-semibold text-slate-900 dark:text-white tabular-nums">
                        {formatDateTimeParts(drawerAgent.lastLoginAt).full}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Assigned Effective Permissions Summary */}
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Assigned Permissions
                    </h3>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {countEnabledPermissions(drawerAgent.effectivePermissions)} active grants
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                    {RBAC_MODULES.map((mod) => {
                      const perms = drawerAgent.effectivePermissions?.[mod.id];
                      const activeActions = RBAC_ACTIONS.filter((a) => perms?.[a.id]).map(
                        (a) => a.label
                      );
                      return (
                        <div
                          key={mod.id}
                          className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                        >
                          <span className="font-medium text-slate-800 dark:text-slate-200 shrink-0">
                            {mod.label}
                          </span>
                          <span
                            className={`text-right ${
                              activeActions.length > 0
                                ? 'text-slate-600 dark:text-slate-300'
                                : 'text-slate-400 dark:text-slate-600'
                            }`}
                          >
                            {activeActions.length > 0 ? activeActions.join(' · ') : 'No access'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Agent Activity Timeline */}
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-2.5">
                    Recent Activity
                  </h3>
                  {drawerLoading ? (
                    <p className="text-xs text-slate-400">Loading activity timeline...</p>
                  ) : drawerLogs.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No actions recorded yet for this employee.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {drawerLogs.slice(0, 12).map((log) => (
                        <div
                          key={log.id}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {formatActionLabel(log.action)} · {log.module}
                            </span>
                            <span className="text-[11px] font-mono tabular-nums text-slate-400">
                              {formatDateTimeParts(log.createdAt).full}
                            </span>
                          </div>
                          <p className="mt-1 text-slate-600 dark:text-slate-300">{log.summary}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* ADD / EDIT AGENT MODAL */}
      <AnimatePresence>
        {agentModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !savingAgent && setAgentModalOpen(false)}
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.18, ease: ADMIN_EASE }}
              className="relative w-full max-w-3xl max-h-[90dvh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-10"
            >
              <div className="sticky top-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex items-center justify-between z-10">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {editingAgent ? `Edit Agent · ${editingAgent.fullName}` : 'Add New Agent'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {editingAgent
                      ? 'Update profile details, role assignment, and module-level overrides.'
                      : 'Provision an individual employee login and email invitation link.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAgentModalOpen(false)}
                  aria-label="Close modal"
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              <form onSubmit={handleSaveAgent} className="p-6 space-y-5 text-xs">
                {/* Photo preview + Basic identity */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="w-16 h-16 rounded-full shrink-0 overflow-hidden">
                    <UserAvatar
                      src={agentForm.photoUrl}
                      name={agentForm.fullName || 'New Agent'}
                      imgClassName="w-16 h-16 rounded-full object-cover"
                      fallbackClassName="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                      iconClassName="w-6 h-6"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Profile Photo URL (optional)
                    </label>
                    <input
                      type="url"
                      value={agentForm.photoUrl}
                      onChange={(e) =>
                        setAgentForm((prev) => ({ ...prev, photoUrl: e.target.value }))
                      }
                      placeholder="https://..."
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={agentForm.fullName}
                      onChange={(e) =>
                        setAgentForm((prev) => ({ ...prev, fullName: e.target.value }))
                      }
                      placeholder="e.g., Priya Nair"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Work Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={agentForm.email}
                      onChange={(e) =>
                        setAgentForm((prev) => ({ ...prev, email: e.target.value }))
                      }
                      placeholder="priya@tiqsey.com"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={agentForm.phone}
                      onChange={(e) =>
                        setAgentForm((prev) => ({ ...prev, phone: e.target.value }))
                      }
                      placeholder="+1 555 234 5678"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Employee ID
                    </label>
                    <input
                      type="text"
                      value={agentForm.employeeId}
                      disabled={Boolean(editingAgent)}
                      onChange={(e) =>
                        setAgentForm((prev) => ({ ...prev, employeeId: e.target.value }))
                      }
                      placeholder="Auto-generated if blank (e.g., EMP-1001)"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-mono disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Job Title
                    </label>
                    <input
                      type="text"
                      value={agentForm.jobTitle}
                      onChange={(e) =>
                        setAgentForm((prev) => ({ ...prev, jobTitle: e.target.value }))
                      }
                      placeholder="e.g., Senior Support Specialist"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Department
                    </label>
                    <input
                      type="text"
                      value={agentForm.department}
                      onChange={(e) =>
                        setAgentForm((prev) => ({ ...prev, department: e.target.value }))
                      }
                      placeholder="Operations, Support, Marketing, Finance..."
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Assigned Role *
                    </label>
                    <select
                      value={agentForm.roleId}
                      disabled={editingAgent ? !canEditTargetPermissions : !(canManagePermissions || canCreate)}
                      onChange={(e) =>
                        setAgentForm((prev) => ({ ...prev, roleId: e.target.value }))
                      }
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white disabled:opacity-60"
                    >
                      {selectableRolesForAgentForm.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Date Joined
                    </label>
                    <input
                      type="date"
                      value={agentForm.dateJoined}
                      onChange={(e) =>
                        setAgentForm((prev) => ({ ...prev, dateJoined: e.target.value }))
                      }
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* New Agent Credentials & Onboarding */}
                {!editingAgent ? (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          Credentials & Email Invitation
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Sends a 72-hour activation link so the employee sets their private password.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={agentForm.sendInviteEmail}
                          onChange={(e) =>
                            setAgentForm((prev) => ({
                              ...prev,
                              sendInviteEmail: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 rounded border-slate-300 text-sky-600"
                        />
                        <span>Email invite via Resend</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Optional Temporary Password
                        </label>
                        <div className="flex items-center gap-1.5">
                          <div className="relative flex-1">
                            <input
                              type={showTempPassword ? 'text' : 'password'}
                              value={agentForm.tempPassword}
                              onChange={(e) =>
                                setAgentForm((prev) => ({
                                  ...prev,
                                  tempPassword: e.target.value,
                                  status: e.target.value ? 'active' : 'pending',
                                }))
                              }
                              placeholder="Leave blank for invite-only setup"
                              className="w-full pl-3 pr-9 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={() => setShowTempPassword((p) => !p)}
                              aria-label="Toggle password visibility"
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              {showTempPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const pw = generateStrongPassword();
                              setAgentForm((prev) => ({
                                ...prev,
                                tempPassword: pw,
                                status: 'active',
                              }));
                              setShowTempPassword(true);
                            }}
                            title="Generate random strong password"
                            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 cursor-pointer"
                          >
                            <Shuffle className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Initial Account Status
                        </label>
                        <select
                          value={agentForm.status}
                          disabled={!agentForm.tempPassword}
                          onChange={(e) =>
                            setAgentForm((prev) => ({
                              ...prev,
                              status: e.target.value as AgentStatus,
                            }))
                          }
                          className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white disabled:opacity-60"
                        >
                          <option value="pending">Pending Invite (activates on email link)</option>
                          {agentForm.tempPassword && (
                            <option value="active">Active Immediately (temp password)</option>
                          )}
                        </select>
                      </div>
                    </div>
                  </div>
                ) : (
                  canEditTargetPermissions && (
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Account Status
                      </label>
                      <select
                        value={agentForm.status}
                        onChange={(e) =>
                          setAgentForm((prev) => ({
                            ...prev,
                            status: e.target.value as AgentStatus,
                          }))
                        }
                        className="w-full sm:w-64 px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                      >
                        <option value="active">Active</option>
                        <option value="pending">Pending Invite</option>
                        <option value="inactive">Inactive</option>
                        <option value="suspended">Suspended</option>
                      </select>
                    </div>
                  )
                )}

                {/* Per-Agent Permission Overrides (Super Admin & Admin Manager) */}
                {canEditTargetPermissions && (
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowOverridesEditor((prev) => !prev)}
                      className="w-full px-4 py-3 bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-between text-left cursor-pointer"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          Individual Permission Overrides
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Allow or deny specific actions for this agent beyond "{selectedFormRole?.name || 'their role'}" ({countOverrides(agentForm.permissionOverrides)} active).
                        </p>
                      </div>
                      {showOverridesEditor ? (
                        <ChevronDown className="w-4 h-4 text-slate-500" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-500" />
                      )}
                    </button>

                    {showOverridesEditor && (
                      <div className="overflow-x-auto border-t border-slate-200 dark:border-slate-800">
                        <table className="w-full min-w-[640px] text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-slate-800/40 text-[11px] font-semibold text-slate-500">
                              <th className="py-2 px-3">Module</th>
                              {RBAC_ACTIONS.map((a) => (
                                <th key={a.id} className="py-2 px-1.5 text-center">
                                  {a.label}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
                            {RBAC_MODULES.map((mod) => (
                              <tr key={mod.id}>
                                <td className="py-2 px-3 font-medium text-slate-800 dark:text-slate-200">
                                  {mod.label}
                                </td>
                                {RBAC_ACTIONS.map((act) => {
                                  const override =
                                    agentForm.permissionOverrides?.[mod.id]?.[act.id] || 'inherit';
                                  const roleAllowed = Boolean(
                                    selectedFormRole?.permissions?.[mod.id]?.[act.id]
                                  );
                                  return (
                                    <td key={act.id} className="py-1.5 px-1 text-center">
                                      <select
                                        value={override}
                                        onChange={(e) =>
                                          setOverrideCell(
                                            mod.id,
                                            act.id,
                                            e.target.value as OverrideSetting
                                          )
                                        }
                                        aria-label={`${mod.label} ${act.label} override`}
                                        className={`px-1 py-1 rounded border text-[10px] font-medium ${
                                          override === 'allow'
                                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                                            : override === 'deny'
                                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300'
                                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                                        }`}
                                      >
                                        <option value="inherit">
                                          {roleAllowed ? 'Role (Yes)' : 'Role (No)'}
                                        </option>
                                        <option value="allow">Allow</option>
                                        <option value="deny">Deny</option>
                                      </select>
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setAgentModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingAgent}
                    className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-sky-600 text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  >
                    {savingAgent
                      ? 'Saving...'
                      : editingAgent
                      ? 'Save Changes'
                      : 'Create Agent & Generate Invite'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* RESET PASSWORD MODAL */}
      <AnimatePresence>
        {resetTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !resetBusy && setResetTarget(null)}
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl z-10"
            >
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Reset Password · {resetTarget.fullName}
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Issues a fresh 72-hour password reset link to {resetTarget.email}. Optionally provide a temporary password as well.
              </p>

              <form onSubmit={handleResetPasswordSubmit} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Optional Temporary Password
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={resetTempPass}
                      onChange={(e) => setResetTempPass(e.target.value)}
                      placeholder="Leave blank for email-link reset only"
                      className="flex-1 px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setResetTempPass(generateStrongPassword())}
                      className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Generate
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    className="px-4 py-2 rounded-xl font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={resetBusy}
                    className="px-4 py-2 rounded-xl font-semibold bg-slate-900 dark:bg-sky-600 text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  >
                    {resetBusy ? 'Issuing Reset...' : 'Send Reset Link'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* CREDENTIAL LINK RESULT MODAL */}
      <AnimatePresence>
        {credentialResult && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCredentialResult(null)}
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl z-10 space-y-4 text-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {credentialResult.title}
                  </h3>
                  <p className="mt-1 text-slate-500 dark:text-slate-400">
                    {credentialResult.emailSent
                      ? `An invitation email was sent via Resend to ${credentialResult.email}.`
                      : `Email delivery is not configured or skipped; share this one-time setup link directly with ${credentialResult.email}.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCredentialResult(null)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={credentialResult.url}
                  className="flex-1 bg-transparent font-mono text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleCopyText(credentialResult.url, 'url')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 text-white font-semibold cursor-pointer shrink-0"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUrl ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              {credentialResult.tempPassword && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-amber-900 dark:text-amber-200">
                  Temporary password set: <span className="font-mono font-bold">{credentialResult.tempPassword}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setCredentialResult(null)}
                  className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-sky-600 text-white font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* CREATE CUSTOM ROLE MODAL */}
      <AnimatePresence>
        {createRoleModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !creatingRole && setCreateRoleModalOpen(false)}
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl z-10"
            >
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Create Custom Role
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Define a custom employee role, then customize its 12×7 module permissions matrix.
              </p>

              <form onSubmit={handleCreateCustomRole} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Role Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newRoleName}
                    onChange={(e) => setNewRoleName(e.target.value)}
                    placeholder="e.g., VIP Concierge Lead"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={newRoleDescription}
                    onChange={(e) => setNewRoleDescription(e.target.value)}
                    placeholder="Summarize responsibilities for this role..."
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateRoleModalOpen(false)}
                    className="px-4 py-2 rounded-xl font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingRole}
                    className="px-4 py-2 rounded-xl font-semibold bg-slate-900 dark:bg-sky-600 text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  >
                    {creatingRole ? 'Creating...' : 'Create Role'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DELETE CONFIRMATION MODAL */}
      <AnimatePresence>
        {deleteTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !deleteBusy && setDeleteTarget(null)}
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              className="relative w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl z-10 text-xs"
            >
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-3">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Delete {deleteTarget.fullName}?
              </h3>
              <p className="mt-1.5 text-slate-500 dark:text-slate-400 leading-relaxed">
                This permanently revokes login access for <span className="font-semibold text-slate-700 dark:text-slate-200">{deleteTarget.email}</span> and removes their employee profile. Historical audit logs are preserved.
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 rounded-xl font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={deleteBusy}
                  className="px-4 py-2 rounded-xl font-semibold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-60 cursor-pointer"
                >
                  {deleteBusy ? 'Deleting...' : 'Delete Agent'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DATABASE & RLS SCHEMA MODAL */}
      <AnimatePresence>
        {schemaModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSchemaModalOpen(false)}
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              className="relative w-full max-w-3xl max-h-[90dvh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-10 overflow-hidden text-xs"
            >
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Supabase Schema & Row Level Security (RLS)
                  </h3>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Local SQLite database active · Supabase integration:{' '}
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {supabaseConnected ? 'Connected & Auto-Syncing' : 'Ready (SQLite fallback active)'}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSchemaModalOpen(false)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-3 flex-1">
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Run this idempotent SQL migration in your Supabase SQL Editor to provision the{' '}
                  <span className="font-mono">agent_roles</span>,{' '}
                  <span className="font-mono">agent_profiles</span>, and{' '}
                  <span className="font-mono">agent_activity_logs</span> tables along with strict Row Level Security policies.
                </p>

                {schemaLoading ? (
                  <p className="text-slate-400 py-8 text-center">Loading SQL script...</p>
                ) : (
                  <pre className="p-4 rounded-xl bg-slate-950 text-slate-100 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[52vh]">
                    {schemaSql}
                  </pre>
                )}
              </div>

              <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyText(schemaSql, 'sql')}
                  disabled={!schemaSql}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold bg-slate-900 dark:bg-sky-600 text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSql ? 'Copied SQL' : 'Copy SQL Migration'}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
