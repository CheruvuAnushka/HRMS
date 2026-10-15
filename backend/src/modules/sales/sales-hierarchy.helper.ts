import prisma from '../../config/database';

export const CRM_ROLE_LEVELS: Record<string, number> = {
  SUPER_ADMIN: 0,
  ADMIN: 0,
  GM: 1, // General Manager -> Head of a State
  RM: 2, // Regional Manager -> Head of Region (districts under GM)
  SM: 3, // Sales Manager -> Under RM
  ASM: 4, // Area Sales Manager -> Under SM
  EXECUTIVE: 5, // Sales Executive -> Under ASM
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
 * Recursively find all user IDs of employees who report to the given user (HRMS + CRM hierarchy combined)
 */
export async function getReporteeUserIds(tenantId: string, managerUserId: string): Promise<string[]> {
  const reporteeUserIds = new Set<string>();

  // 1. Direct and indirect CRM subordinates via crmReportsToId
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

  const myLevel = me.crmRole ? (CRM_ROLE_LEVELS[me.crmRole] ?? 5) : 5;
  const isExecutive = myLevel >= 5;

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
    const targetLevel = u.crmRole ? (CRM_ROLE_LEVELS[u.crmRole] ?? 5) : 5;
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

