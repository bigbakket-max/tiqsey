import { useMemo } from 'react';
import { useAuth, ADMIN_EMAILS } from '../../contexts/AuthContext';
import {
  canManageEmployeePermissionsRole,
  hasModulePermission,
  isBookingAgentRoleSlug,
  type RbacActionId,
  type RbacModuleId,
} from '../../shared/rbac';

export function useAdminPermission(moduleId: RbacModuleId) {
  const { user } = useAuth();

  return useMemo(() => {
    const emailLower = String(user?.email || '').trim().toLowerCase();
    const isSuperAdmin =
      Boolean(user?.isSuperAdmin) ||
      ADMIN_EMAILS.includes(emailLower) ||
      (user?.role === 'admin' && !user?.agentId && !user?.permissions);

    const agentRoleSlug = String(user?.agentRoleSlug || (isSuperAdmin ? 'super_admin' : '')).trim().toLowerCase();
    const isAdminManager = !isSuperAdmin && agentRoleSlug === 'admin_manager';
    const isBookingAgent = !isSuperAdmin && isBookingAgentRoleSlug(agentRoleSlug);
    const canManagePermissions = canManageEmployeePermissionsRole({
      isSuperAdmin,
      roleSlug: agentRoleSlug,
      permissions: user?.permissions,
    });

    const can = (action: RbacActionId): boolean =>
      hasModulePermission(user?.permissions, moduleId, action, isSuperAdmin);

    return {
      isSuperAdmin,
      agentRoleSlug,
      isAdminManager,
      isBookingAgent,
      canManagePermissions,
      can,
      canView: can('view'),
      canCreate: can('create'),
      canEdit: can('edit'),
      canDelete: can('delete'),
      canApprove: can('approve'),
      canExport: can('export'),
      canManage: can('manage'),
    };
  }, [user, moduleId]);
}
