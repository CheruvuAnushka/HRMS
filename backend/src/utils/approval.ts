import { ForbiddenError } from './errors';

export function validateApprovalPermissions(
  perms: any,
  currentUserEmployee: any,
  requestEmployeeId: string,
  requestReportingManagerId: string | null,
  requiredPermission?: string
) {
  const isHR = perms.isSuperHR || perms.tenantScoped || perms.roles.some((r: any) => r.isSuperHR || r.roleName.toLowerCase().includes('hr'));
  const hasPermission = requiredPermission ? perms.permissions.includes(requiredPermission) : true;
  const isManager = !!(currentUserEmployee && requestReportingManagerId === currentUserEmployee.id);
  const isSelf = !!(currentUserEmployee && requestEmployeeId === currentUserEmployee.id);

  const isSuperAdmin = perms.roles?.some((r: any) => r.roleName === 'Super Admin' || r.roleName === 'SuperAdmin');
  if (isSelf && !isSuperAdmin) {
    throw new ForbiddenError('You cannot approve your own requests.');
  }

  if (!isHR && (!isManager || !hasPermission)) {
    throw new ForbiddenError('Insufficient permissions. You must be the reporting manager or have HR privileges to approve this request.');
  }

  return { isHR, isManager };
}
