import prisma from '../../config/database';

export const CRM_ROLE_LEVELS: Record<string, number> = {
  SUPER_ADMIN: 0,
  ADMIN: 0,
  GM: 1, // General Manager -> Head of a State
  RM: 2, // Regional Manager -> Head of Region (districts under GM)
  SM: 3, // Sales Manager -> Under RM
  COORDINATOR: 4, // Coordinator -> Under SM / Sales Operations
  ASM: 5, // Area Sales Manager -> Under SM / Coordinator
  EXECUTIVE: 6, // Sales Executive -> Under ASM
};

export interface AssignableSalesUser {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  crmRole?: string;
  employeeCode?: string;
  designation?: string;
  isReportee: boolean;
  isSelf: boolean;
}

/**
 * Recursively find all user IDs in the CRM hierarchy who report to the given user (multi-level crmReportsToId tree)
 */
export async function getCrmDownlineUserIds(tenantId: string, managerUserId: string): Promise<string[]> {
  const reporteeUserIds = new Set<string>();
  let currentCrmManagerIds = [managerUserId];
  const visitedCrmIds = new Set<string>([managerUserId]);

  while (currentCrmManagerIds.length > 0) {
    const directCrmReports = await prisma.user.findMany({
      where: {
        tenantId,
        crmReportsToId: { in: currentCrmManagerIds },
        isActive: true
      },
      select: { id: true }
    });

    if (directCrmReports.length === 0) break;

    const nextCrmIds: string[] = [];
    for (const report of directCrmReports) {
      if (!visitedCrmIds.has(report.id)) {
        visitedCrmIds.add(report.id);
        nextCrmIds.push(report.id);
        reporteeUserIds.add(report.id);
      }
    }
    currentCrmManagerIds = nextCrmIds;
  }

  return Array.from(reporteeUserIds);
}

/**
 * Recursively find all user IDs of employees who report to the given user (HRMS + CRM hierarchy combined)
 */
export async function getReporteeUserIds(tenantId: string, managerUserId: string): Promise<string[]> {
  const reporteeUserIds = new Set<string>(await getCrmDownlineUserIds(tenantId, managerUserId));

  // 2. HRMS Reporting hierarchy fallback
  const managerEmp = await prisma.employee.findFirst({
    where: { userId: managerUserId, tenantId, isActive: true },
    select: { id: true }
  });

  if (managerEmp) {
    let currentManagerEmpIds = [managerEmp.id];
    const visitedEmpIds = new Set<string>([managerEmp.id]);

    while (currentManagerEmpIds.length > 0) {
      const directReports = await prisma.employee.findMany({
        where: {
          tenantId,
          reportingManagerId: { in: currentManagerEmpIds },
          isActive: true
        },
        select: {
          id: true,
          userId: true
        }
      });

      if (directReports.length === 0) break;

      const nextManagerIds: string[] = [];
      for (const report of directReports) {
        if (!visitedEmpIds.has(report.id)) {
          visitedEmpIds.add(report.id);
          nextManagerIds.push(report.id);
        }
        if (report.userId) {
          reporteeUserIds.add(report.userId);
        }
      }
      currentManagerEmpIds = nextManagerIds;
    }
  }

  return Array.from(reporteeUserIds);
}

/**
 * Get active territory scope assigned to a user (States, Districts, Pincodes)
 */
export async function getUserTerritoryScope(tenantId: string, userId: string) {
  const assignments = await prisma.crmTerritoryAssignment.findMany({
    where: { tenantId, userId }
  });

  const states = Array.from(new Set(assignments.map((a) => a.state).filter(Boolean)));
  const districts = Array.from(new Set(assignments.map((a) => a.district).filter(Boolean) as string[]));
  const pincodes = Array.from(new Set(assignments.map((a) => a.pincode).filter(Boolean) as string[]));
  const wholeStates = assignments.filter((a) => !a.district).map((a) => a.state);

  return {
    states,
    districts,
    pincodes,
    wholeStates,
    hasTerritories: assignments.length > 0
  };
}

/**
 * Auto-find the appropriate assignee when a dealer is created:
 * 1. Checks if specific Pincode has an assigned sales user.
 * 2. Checks if specific District has an assigned RM/SM.
 * 3. Checks if State has a GM assigned (handed over complete state, district == null).
 */
export async function autoFindAssigneeForDealer(
  tenantId: string,
  state: string,
  district?: string,
  pincode?: string
): Promise<string | null> {
  const cleanState = (state || '').trim();
  const cleanDistrict = (district || '').trim();
  const cleanPincode = (pincode || '').trim();

  // 1. Check exact pincode assignment
  if (cleanPincode) {
    const pinAssignee = await prisma.crmTerritoryAssignment.findFirst({
      where: {
        tenantId,
        pincode: cleanPincode,
        user: { isActive: true }
      },
      select: { userId: true },
      orderBy: { createdAt: 'desc' }
    });
    if (pinAssignee) return pinAssignee.userId;
  }

  // 2. Check exact district assignment
  if (cleanDistrict) {
    const districtAssignee = await prisma.crmTerritoryAssignment.findFirst({
      where: {
        tenantId,
        state: { equals: cleanState, mode: 'insensitive' },
        district: { equals: cleanDistrict, mode: 'insensitive' },
        pincode: null,
        user: { isActive: true }
      },
      select: { userId: true },
      orderBy: { createdAt: 'desc' }
    });
    if (districtAssignee) return districtAssignee.userId;
  }

  // 3. Check State-level GM assignment (complete state handed over, district is null)
  if (cleanState) {
    const stateGmAssignee = await prisma.crmTerritoryAssignment.findFirst({
      where: {
        tenantId,
        state: { equals: cleanState, mode: 'insensitive' },
        district: null,
        user: { isActive: true }
      },
      select: { userId: true },
      orderBy: { createdAt: 'desc' }
    });
    if (stateGmAssignee) return stateGmAssignee.userId;

    // Fallback: Check if there's any active GM whose crmRole is GM and has state assigned
    const directGm = await prisma.user.findFirst({
      where: {
        tenantId,
        isActive: true,
        crmRole: 'GM',
        crmTerritories: {
          some: {
            state: { equals: cleanState, mode: 'insensitive' },
            district: null
          }
        }
      },
      select: { id: true }
    });
    if (directGm) return directGm.id;
  }

  return null;
}

/**
 * Get users that the current user can assign dealers or meetings to
 * Higher levels can assign down the hierarchy:
 * Admin (Level 0) -> GM, RM, SM, ASM, Executive
 * GM (Level 1) -> RM, SM, ASM, Executive (in their assigned state or team)
 * RM (Level 2) -> SM, ASM, Executive (in their assigned districts or team)
 * SM (Level 3) -> ASM, Executive
 * ASM (Level 4) -> Executive
 * Executive (Level 5) -> Only self
 */
export async function getAssignableSalesUsers(
  tenantId: string,
  currentUserId: string,
  isAdminLevel: boolean
): Promise<{
  canAssign: boolean;
  isSuperAdmin: boolean;
  isManager: boolean;
  users: AssignableSalesUser[];
}> {
  if (isAdminLevel) {
    // Admin / Super Admin can assign to ANY sales user in the tenant
    const salesUsers = await prisma.user.findMany({
      where: {
        tenantId,
        isActive: true,
        OR: [
          { isSalesUser: true },
          { crmRole: { not: null } },
          { userRoles: { some: { role: { name: { contains: 'Sales', mode: 'insensitive' } } } } }
        ]
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        crmRole: true,
        employee: {
          select: {
            employeeCode: true,
            designation: { select: { name: true } }
          }
        }
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }]
    });

    return {
      canAssign: true,
      isSuperAdmin: true,
      isManager: true,
      users: salesUsers.map((u) => ({
        id: u.id,
        name: `${u.firstName} ${u.lastName}`.trim(),
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        crmRole: u.crmRole || undefined,
        employeeCode: u.employee?.employeeCode || undefined,
        designation: u.employee?.designation?.name || undefined,
        isReportee: u.id !== currentUserId,
        isSelf: u.id === currentUserId
      }))
    };
  }

  // Get current user's CRM role and rank
  const me = await prisma.user.findUnique({
    where: { id: currentUserId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      crmRole: true,
      employee: {
        select: {
          employeeCode: true,
          designation: { select: { name: true } }
        }
      }
    }
  });

  if (!me) {
    return { canAssign: false, isSuperAdmin: false, isManager: false, users: [] };
  }

  const myLevel = me.crmRole ? (CRM_ROLE_LEVELS[me.crmRole] ?? 6) : 6;
  const isExecutive = myLevel >= 6;

  // Find all downline reportees via CRM / HRMS
  const reporteeUserIds = await getReporteeUserIds(tenantId, currentUserId);
  const territoryScope = await getUserTerritoryScope(tenantId, currentUserId);

  // If user is a GM / RM, also include users with territory overlapping theirs
  let territoryUserIds: string[] = [];
  if (myLevel === 1 && territoryScope.states.length > 0) {
    // GM: find users assigned within the same states
    const stateUsers = await prisma.crmTerritoryAssignment.findMany({
      where: {
        tenantId,
        state: { in: territoryScope.states }
      },
      select: { userId: true }
    });
    territoryUserIds = stateUsers.map((s) => s.userId);
  } else if (myLevel === 2 && territoryScope.districts.length > 0) {
    // RM: find users assigned within the same districts
    const distUsers = await prisma.crmTerritoryAssignment.findMany({
      where: {
        tenantId,
        district: { in: territoryScope.districts }
      },
      select: { userId: true }
    });
    territoryUserIds = distUsers.map((d) => d.userId);
  }

  const combinedCandidateIds = Array.from(
    new Set([currentUserId, ...reporteeUserIds, ...territoryUserIds])
  );

  const candidateUsers = await prisma.user.findMany({
    where: {
      id: { in: combinedCandidateIds },
      tenantId,
      isActive: true
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      crmRole: true,
      employee: {
        select: {
          employeeCode: true,
          designation: { select: { name: true } }
        }
      }
    },
    orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }]
  });

  // Filter: A manager can assign to subordinates strictly below their level OR themselves
  const filteredUsers = candidateUsers.filter((u) => {
    if (u.id === currentUserId) return true;
    const targetLevel = u.crmRole ? (CRM_ROLE_LEVELS[u.crmRole] ?? 6) : 6;
    return targetLevel > myLevel || reporteeUserIds.includes(u.id);
  });

  const canAssign = !isExecutive && filteredUsers.length > 1;

  return {
    canAssign,
    isSuperAdmin: false,
    isManager: !isExecutive,
    users: filteredUsers.map((u) => ({
      id: u.id,
      name: `${u.firstName} ${u.lastName}`.trim(),
      firstName: u.firstName,
      lastName: u.lastName,
      email: u.email,
      crmRole: u.crmRole || undefined,
      employeeCode: u.employee?.employeeCode || undefined,
      designation: u.employee?.designation?.name || undefined,
      isReportee: u.id !== currentUserId,
      isSelf: u.id === currentUserId
    }))
  };
}

export interface ResolvedHierarchyChain {
  assignedToId: string;
  asmId: string | null;
  coordinatorId: string | null;
  smId: string | null;
  rmId: string | null;
  gmId: string | null;
  chain: Array<{
    id: string;
    name: string;
    email: string;
    crmRole: string;
    designation?: string;
  }>;
}

/**
 * Resolve full upline sales management hierarchy chain for a given sales user
 * Walking up via crmReportsToId, employee.reportingManager, and CRM territory assignments.
 */
export async function resolveUserUplineChain(
  tenantId: string,
  targetUserId: string,
  territoryHint?: { state?: string; district?: string }
): Promise<ResolvedHierarchyChain> {
  const targetUser = await prisma.user.findFirst({
    where: { id: targetUserId, tenantId, isActive: true },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      crmRole: true,
      crmReportsToId: true,
      employee: {
        select: {
          employeeCode: true,
          reportingManagerId: true,
          designation: { select: { name: true } },
          reportingManager: {
            select: {
              userId: true
            }
          }
        }
      }
    }
  });

  if (!targetUser) {
    throw new Error('Target sales representative could not be found or is inactive.');
  }

  const effectiveRole = targetUser.crmRole || 'EXECUTIVE';
  let gmId: string | null = null;
  let rmId: string | null = null;
  let smId: string | null = null;
  let coordinatorId: string | null = null;
  let asmId: string | null = null;
  const assignedToId: string = targetUser.id;

  if (effectiveRole === 'GM') gmId = targetUser.id;
  else if (effectiveRole === 'RM') rmId = targetUser.id;
  else if (effectiveRole === 'SM') smId = targetUser.id;
  else if (effectiveRole === 'COORDINATOR') coordinatorId = targetUser.id;
  else if (effectiveRole === 'ASM') asmId = targetUser.id;

  const chainUsers: Array<{
    id: string;
    name: string;
    email: string;
    crmRole: string;
    designation?: string;
  }> = [];

  chainUsers.push({
    id: targetUser.id,
    name: `${targetUser.firstName} ${targetUser.lastName}`.trim(),
    email: targetUser.email,
    crmRole: effectiveRole,
    designation: targetUser.employee?.designation?.name
  });

  // Walk up reporting hierarchy:
  // Primary: crmReportsToId, Secondary: employee.reportingManager.userId
  let walkerUserId: string | null =
    targetUser.crmReportsToId || targetUser.employee?.reportingManager?.userId || null;
  const visited = new Set<string>([targetUser.id]);
  let depth = 0;

  while (walkerUserId && !visited.has(walkerUserId) && depth < 8) {
    visited.add(walkerUserId);
    depth++;

    const mgr = await prisma.user.findFirst({
      where: { id: walkerUserId, tenantId, isActive: true },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        crmRole: true,
        isSalesUser: true,
        crmReportsToId: true,
        employee: {
          select: {
            reportingManager: { select: { userId: true } },
            designation: { select: { name: true } }
          }
        }
      }
    });

    if (!mgr) break;

    // A user must have CRM access (crmRole or isSalesUser) to be in the Sales CRM hierarchy.
    // Non-sales employees (e.g. HR, IT, Finance) must never be assigned as ASM/Coordinator/SM/RM/GM.
    if (!mgr.crmRole && !mgr.isSalesUser) {
      walkerUserId = mgr.crmReportsToId || mgr.employee?.reportingManager?.userId || null;
      continue;
    }

    const mgrRole = mgr.crmRole || '';
    const desigName = (mgr.employee?.designation?.name || '').toUpperCase();

    let mappedRole: 'ASM' | 'COORDINATOR' | 'SM' | 'RM' | 'GM' | null = null;

    if (mgrRole === 'GM' || desigName.includes('GENERAL MANAGER')) {
      mappedRole = 'GM';
    } else if (mgrRole === 'RM' || desigName.includes('REGIONAL MANAGER')) {
      mappedRole = 'RM';
    } else if (mgrRole === 'SM' || desigName.includes('SALES MANAGER') || desigName.includes('STATE MANAGER')) {
      mappedRole = 'SM';
    } else if (mgrRole === 'COORDINATOR' || desigName.includes('COORDINATOR')) {
      mappedRole = 'COORDINATOR';
    } else if (mgrRole === 'ASM' || desigName.includes('ASM') || desigName.includes('AREA SALES')) {
      mappedRole = 'ASM';
    }

    // Strictly enforce 6-tier sales hierarchy order:
    // GM > RM > SM > COORDINATOR > ASM > EXECUTIVE.
    // Never assign a lower tier if an upper tier has already been reached.
    if (mappedRole === 'ASM' && !asmId && !coordinatorId && !smId && !rmId && !gmId) {
      asmId = mgr.id;
    } else if (mappedRole === 'COORDINATOR' && !coordinatorId && !smId && !rmId && !gmId) {
      coordinatorId = mgr.id;
    } else if (mappedRole === 'SM' && !smId && !rmId && !gmId) {
      smId = mgr.id;
    } else if (mappedRole === 'RM' && !rmId && !gmId) {
      rmId = mgr.id;
    } else if (mappedRole === 'GM' && !gmId) {
      gmId = mgr.id;
    }

    if (mappedRole) {
      chainUsers.push({
        id: mgr.id,
        name: `${mgr.firstName} ${mgr.lastName}`.trim(),
        email: mgr.email,
        crmRole: mappedRole,
        designation: mgr.employee?.designation?.name
      });
    }

    walkerUserId = mgr.crmReportsToId || mgr.employee?.reportingManager?.userId || null;
  }

  // Fallback: If territoryHint provided, check territory assignments for any missing tiers
  if (territoryHint?.state && (!gmId || !rmId)) {
    const cleanState = territoryHint.state.trim();
    const cleanDistrict = territoryHint.district?.trim();

    if (!gmId) {
      const stateGm = await prisma.crmTerritoryAssignment.findFirst({
        where: {
          tenantId,
          state: { equals: cleanState, mode: 'insensitive' },
          district: null,
          user: { isActive: true, crmRole: 'GM' }
        },
        select: {
          user: {
            select: { id: true, firstName: true, lastName: true, email: true, crmRole: true }
          }
        }
      });
      if (stateGm?.user) {
        gmId = stateGm.user.id;
        if (!chainUsers.some((u) => u.id === gmId)) {
          chainUsers.push({
            id: stateGm.user.id,
            name: `${stateGm.user.firstName} ${stateGm.user.lastName}`.trim(),
            email: stateGm.user.email,
            crmRole: 'GM'
          });
        }
      }
    }

    if (!rmId && cleanDistrict) {
      const distRm = await prisma.crmTerritoryAssignment.findFirst({
        where: {
          tenantId,
          state: { equals: cleanState, mode: 'insensitive' },
          district: { equals: cleanDistrict, mode: 'insensitive' },
          user: { isActive: true, crmRole: 'RM' }
        },
        select: {
          user: {
            select: { id: true, firstName: true, lastName: true, email: true, crmRole: true }
          }
        }
      });
      if (distRm?.user) {
        rmId = distRm.user.id;
        if (!chainUsers.some((u) => u.id === rmId)) {
          chainUsers.push({
            id: distRm.user.id,
            name: `${distRm.user.firstName} ${distRm.user.lastName}`.trim(),
            email: distRm.user.email,
            crmRole: 'RM'
          });
        }
      }
    }
  }

  return {
    assignedToId,
    asmId,
    coordinatorId,
    smId,
    rmId,
    gmId,
    chain: chainUsers
  };
}

