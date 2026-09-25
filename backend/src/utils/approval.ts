import { ForbiddenError } from './errors';

export function validateApprovalPermissions(
  perms: any,
  currentUserEmployee: any,
  requestEmployeeId: string,
  requestReportingManagerId: string | null,
  requiredPermission?: string
) {
  if (!perms) perms = {};

  const isSuperAdmin = Boolean(
    perms.isSuperAdmin ||
    perms.roles?.some((r: any) => /super\s*admin|system\s*admin|^admin$/i.test(r.roleName || ''))
  );

  const isHR = Boolean(
    isSuperAdmin ||
    perms.isSuperHR ||
    perms.tenantScoped ||
    perms.roles?.some((r: any) => r.isSuperHR || /super\s*admin|system\s*admin|admin|hr/i.test(r.roleName || ''))
  );

  const isSelf = !!(currentUserEmployee && requestEmployeeId === currentUserEmployee.id);
  if (isSelf && !isSuperAdmin) {
    throw new ForbiddenError('You cannot approve your own requests.');
  }

  // Super Admin and Super HR have tenant-wide authority to approve requests
  if (isSuperAdmin || isHR) {
    return { isHR: true, isManager: true, isSuperAdmin };
  }

  const isDirectManager = !!(currentUserEmployee && requestReportingManagerId === currentUserEmployee.id);

  const hasPermission = requiredPermission
    ? (perms.permissions?.includes(requiredPermission) || perms.roles?.some((r: any) => r.permissions?.includes(requiredPermission)))
    : true;

  const isManagerRole = perms.roles?.some((r: any) => /manager|lead|supervisor/i.test(r.roleName || ''));

  // A manager must either be the direct reporting manager or have a manager role with approval permission
  const isAuthorizedManager = isDirectManager || (isManagerRole && hasPermission);

  if (!isAuthorizedManager) {
    throw new ForbiddenError('Insufficient permissions. You must be the reporting manager or have HR/Admin privileges to approve this request.');
  }

  return { isHR: false, isManager: true, isSuperAdmin: false };
}
