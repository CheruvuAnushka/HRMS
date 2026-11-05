import prisma from '../../config/database';

export interface DispatchRoleLevelMap {
  [code: string]: number;
}

export const DEFAULT_SYSTEM_DISPATCH_ROLES = [
  { code: 'DISPATCH_HEAD', name: 'Dispatch Head', level: 1, description: 'Head of Logistics & Warehouse Operations' },
  { code: 'DISPATCH_MANAGER', name: 'Dispatch Manager', level: 2, description: 'Warehouse & Regional Fulfillment Manager' },
  { code: 'DISPATCH_COORDINATOR', name: 'Dispatch Coordinator', level: 3, description: 'Dispatch & Challan Inward/Outward Coordinator' },
  { code: 'DISPATCH_EXECUTIVE', name: 'Dispatch Executive', level: 4, description: 'Warehouse Packaging & Dispatch Floor Executive' },
  { code: 'DELIVERY_AGENT', name: 'Delivery Agent / Driver', level: 5, description: 'Fleet Driver & On-Site Delivery Personnel' },
];

/**
 * Ensures default system dispatch roles are seeded for the given tenant
 */
export async function ensureDefaultDispatchRoles(tenantId: string): Promise<void> {
  const count = await prisma.dispatchRoleDefinition.count({
    where: { tenantId },
  });

  if (count === 0) {
    for (const r of DEFAULT_SYSTEM_DISPATCH_ROLES) {
      await prisma.dispatchRoleDefinition.create({
        data: {
          tenantId,
          code: r.code,
          name: r.name,
          level: r.level,
          description: r.description,
          isSystem: true,
          isActive: true,
        },
      });
    }
  }
}

/**
 * Get dynamic mapping of dispatch role codes to hierarchy levels for a tenant
 */
export async function getDispatchRoleLevels(tenantId: string): Promise<DispatchRoleLevelMap> {
  await ensureDefaultDispatchRoles(tenantId);
  const roles = await prisma.dispatchRoleDefinition.findMany({
    where: { tenantId, isActive: true },
    select: { code: true, level: true },
  });

  const map: DispatchRoleLevelMap = {};
  for (const r of roles) {
    map[r.code.toUpperCase()] = r.level;
  }
  return map;
}

/**
 * Recursively find all user IDs in the dispatch downline reporting under a manager
 */
export async function getDispatchSubordinateIds(managerId: string, tenantId: string): Promise<string[]> {
  const directReports = await prisma.user.findMany({
    where: {
      tenantId,
      dispatchReportsToId: managerId,
      isActive: true,
    },
    select: { id: true },
  });

  const directIds = directReports.map((u: any) => u.id);
  const allSubordinates: string[] = [...directIds];

  for (const subId of directIds) {
    const subSub = await getDispatchSubordinateIds(subId, tenantId);
    allSubordinates.push(...subSub);
  }

  return [...new Set(allSubordinates)];
}

/**
 * Check if a given role or object represents Super Admin / Super HR privileges
 */
export function isSuperRole(r: any): boolean {
  if (!r) return false;
  if (r.isSuperHR === true) return true;
  if (r.scope === 'TENANT') return true;
  const name = String(r.name || r.roleName || r.code || '').trim().toLowerCase();
  return (
    name === 'super admin' ||
    name === 'superadmin' ||
    name === 'super_admin' ||
    name === 'admin' ||
    name === 'administrator' ||
    name.includes('super admin') ||
    name.includes('superadmin')
  );
}

/**
 * Check if a user has stock management permissions (can view or adjust stock)
 */
export async function canUserManageStock(
  userId: string,
  userRoles: any[],
  tenantId: string,
  requiredAccess: 'VIEW' | 'UPDATE' = 'UPDATE'
): Promise<boolean> {
  if (!userId) return false;

  // 1. Direct role check if passed in userRoles
  if (userRoles?.some(isSuperRole)) return true;

  // 2. Fetch user from DB with roles and flags (fallback without tenantId restriction for safety)
  const user = await prisma.user.findFirst({
    where: { id: userId },
    select: { 
      canManageStock: true, 
      dispatchRole: true,
      crmRole: true,
      userRoles: {
        include: { role: true },
      },
    },
  });

  if (!user) return false;

  // Check if user has Super Admin or isSuperHR role
  if (user.userRoles?.some((ur: any) => isSuperRole(ur.role))) {
    return true;
  }

  // If user has direct canManageStock flag
  if (user.canManageStock) return true;

  // Check standard dispatch management roles
  const dispatchCode = user.dispatchRole?.toUpperCase();
  if (dispatchCode === 'DISPATCH_HEAD' || dispatchCode === 'DISPATCH_MANAGER' || dispatchCode === 'DISPATCH_COORDINATOR') {
    return true;
  }

  // Check custom StockRolePermission
  const roleCodesToCheck = [
    dispatchCode,
    user.crmRole?.toUpperCase(),
    ...user.userRoles.map((ur: any) => ur.role.name.toUpperCase()),
  ].filter(Boolean) as string[];

  if (roleCodesToCheck.length > 0) {
    const permissions = await prisma.stockRolePermission.findMany({
      where: {
        tenantId,
        roleCode: { in: roleCodesToCheck },
      },
    });

    for (const perm of permissions) {
      if (requiredAccess === 'VIEW') {
        if (perm.accessType === 'VIEW' || perm.accessType === 'BOTH' || perm.accessType === 'UPDATE') {
          return true;
        }
      } else {
        if (perm.accessType === 'UPDATE' || perm.accessType === 'BOTH') {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * Get list of eligible assignable dispatch personnel for assignment modals
 */
export async function getAssignableDispatchUsers(
  currentUserId: string,
  currentUserRoles: any[],
  tenantId: string
) {
  let isSuper = currentUserRoles?.some(isSuperRole);
  if (!isSuper && currentUserId) {
    const me = await prisma.user.findFirst({
      where: { id: currentUserId },
      include: { userRoles: { include: { role: true } } },
    });
    if (me?.userRoles?.some((ur: any) => isSuperRole(ur.role))) {
      isSuper = true;
    }
  }

  // Fetch all active users with a dispatchRole or isDispatchUser = true
  const users = await prisma.user.findMany({
    where: {
      tenantId,
      isActive: true,
      OR: [
        { dispatchRole: { not: null } },
        { isDispatchUser: true },
        { isDispatchOnly: true },
      ],
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      dispatchRole: true,
      dispatchReportsToId: true,
      canManageStock: true,
      employee: {
        select: {
          employeeCode: true,
          designation: { select: { name: true } },
          department: { select: { name: true } },
        },
      },
    },
    orderBy: [{ firstName: 'asc' }],
  });

  if (isSuper) {
    return users;
  }

  const currentUser = await prisma.user.findUnique({
    where: { id: currentUserId },
    select: { dispatchRole: true },
  });

  const roleLevels = await getDispatchRoleLevels(tenantId);
  const myLevel = currentUser?.dispatchRole ? roleLevels[currentUser.dispatchRole.toUpperCase()] ?? 999 : 999;
  const downlineIds = await getDispatchSubordinateIds(currentUserId, tenantId);

  // User can assign to their direct/indirect downline OR anyone strictly below their rank level
  return users.filter((u: any) => {
    if (u.id === currentUserId) return true;
    if (downlineIds.includes(u.id)) return true;
    if (u.dispatchRole) {
      const targetLevel = roleLevels[u.dispatchRole.toUpperCase()] ?? 999;
      if (targetLevel > myLevel) return true;
    }
    return false;
  });
}
