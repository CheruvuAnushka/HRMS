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

export const DEFAULT_SYSTEM_CRM_ROLES = [
  { code: 'GM', name: 'General Manager', level: 1, description: 'Head of State / Apex State Sales Leader', isSystem: true },
  { code: 'RM', name: 'Regional Manager', level: 2, description: 'Head of Region / Districts under State GM', isSystem: true },
  { code: 'SM', name: 'Sales Manager', level: 3, description: 'Regional Sales Manager under RM', isSystem: true },
  { code: 'COORDINATOR', name: 'Sales Coordinator', level: 4, description: 'Coordinates field operations and dealer communication between SM and ASM', isSystem: true },
  { code: 'ASM', name: 'Area Sales Manager', level: 5, description: 'District / Area Sales Leader under Coordinator/SM', isSystem: true },
  { code: 'EXECUTIVE', name: 'Sales Executive', level: 6, description: 'Field Sales Representative under Area Sales Manager', isSystem: true },
];

/**
 * Ensures standard system CRM roles exist for a tenant ONLY if no roles have been defined yet.
 * If the tenant already has CRM roles configured, preserves their exact hierarchy.
 */
export async function ensureDefaultCrmRoles(tenantId: string): Promise<void> {
  try {
    const existingCount = await prisma.crmRoleDefinition.count({ where: { tenantId } });
    if (existingCount > 0) {
      return;
    }
    for (const d of DEFAULT_SYSTEM_CRM_ROLES) {
      await prisma.crmRoleDefinition.create({
        data: {
          tenantId,
          code: d.code,
          name: d.name,
          level: d.level,
          description: d.description,
          isSystem: true,
          isActive: true
        }
      });
    }
  } catch (err) {
    console.error('Error ensuring default CRM roles:', err);
  }
}

/**
 * Dynamically resolves all CRM role hierarchy levels for a tenant.
 * Lower number = higher in hierarchy (1 is highest/top of hierarchy).
 */
export async function getCrmRoleLevels(tenantId: string): Promise<Record<string, number>> {
  try {
    const roles = await prisma.crmRoleDefinition.findMany({
      where: { tenantId, isActive: true },
      orderBy: { level: 'asc' },
      select: { code: true, level: true }
    });

    if (roles.length === 0) {
      await ensureDefaultCrmRoles(tenantId);
      return { ...CRM_ROLE_LEVELS };
    }

    const levels: Record<string, number> = {
      SUPER_ADMIN: 0,
      ADMIN: 0
    };

    for (const r of roles) {
      levels[r.code] = r.level;
      levels[r.code.toUpperCase()] = r.level;
    }

    return levels;
  } catch (err) {
    console.error('Error in getCrmRoleLevels, using default levels:', err);
    return { ...CRM_ROLE_LEVELS };
  }
}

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

  const roleLevels = await getCrmRoleLevels(tenantId);
  const maxLevel = Math.max(...Object.values(roleLevels), 6);
  const myLevel = me.crmRole ? (roleLevels[me.crmRole.toUpperCase()] ?? maxLevel) : maxLevel;
  const isExecutive = myLevel >= maxLevel;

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
    const targetLevel = u.crmRole ? (roleLevels[u.crmRole.toUpperCase()] ?? maxLevel) : maxLevel;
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
  chainMap?: {
    gm?: { id: string; name: string; role: string; email?: string } | null;
    rm?: { id: string; name: string; role: string; email?: string } | null;
    sm?: { id: string; name: string; role: string; email?: string } | null;
    coordinator?: { id: string; name: string; role: string; email?: string } | null;
    asm?: { id: string; name: string; role: string; email?: string } | null;
    assignedTo?: { id: string; name: string; role: string; email?: string } | null;
  };
}

/**
 * Maps a role code or designation to one of the 5 standard management tiers:
 * GM > RM > SM > COORDINATOR > ASM (or EXECUTIVE for field staff).
 * Dynamically factors in tenant's custom CrmRoleDefinition order.
 */
function mapRoleToHierarchyTier(
  rawRole: string | null | undefined,
  rawDesig: string | null | undefined,
  roleDefs: Array<{ code: string; name: string; level: number }>
): 'ASM' | 'COORDINATOR' | 'SM' | 'RM' | 'GM' | 'EXECUTIVE' | null {
  const roleCode = (rawRole || '').trim().toUpperCase();
  const desigName = (rawDesig || '').trim().toUpperCase();

  // 1. Direct standard role code matching
  if (roleCode === 'GM') return 'GM';
  if (roleCode === 'RM') return 'RM';
  if (roleCode === 'COORDINATOR') return 'COORDINATOR';
  if (roleCode === 'SM') return 'SM';
  if (roleCode === 'ASM') return 'ASM';
  if (roleCode === 'EXECUTIVE') return 'EXECUTIVE';

  // 2. Direct standard designation keyword matching
  if (desigName.includes('GENERAL MANAGER') || desigName.includes('STATE GM') || desigName.includes('STATE HEAD')) {
    return 'GM';
  }
  if (desigName.includes('REGIONAL MANAGER') || desigName.includes('REGIONAL HEAD') || desigName.includes('ZONAL')) {
    return 'RM';
  }
  if (desigName.includes('COORDINATOR') || desigName.includes('CO-ORDINATOR')) {
    return 'COORDINATOR';
  }
  if (desigName.includes('SALES MANAGER') || desigName.includes('STATE MANAGER')) {
    return 'SM';
  }
  if (desigName.includes('ASM') || desigName.includes('AREA SALES') || desigName.includes('AREA MANAGER')) {
    return 'ASM';
  }
  if (desigName.includes('EXECUTIVE') || desigName.includes('REPRESENTATIVE')) {
    return 'EXECUTIVE';
  }

  // 3. Dynamic position matching from tenant role definitions sorted by level asc
  if (roleCode && roleDefs.length > 0) {
    const matched = roleDefs.find((r) => r.code.toUpperCase() === roleCode);
    if (matched) {
      const code = matched.code.toUpperCase();
      if (code === 'GM' || code === 'RM' || code === 'COORDINATOR' || code === 'SM' || code === 'ASM' || code === 'EXECUTIVE') {
        return code as any;
      }
    }
  }

  return null;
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
  const [targetUser, tenantRoleDefs] = await Promise.all([
    prisma.user.findFirst({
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
    }),
    prisma.crmRoleDefinition.findMany({
      where: { tenantId, isActive: true },
      orderBy: { level: 'asc' },
      select: { code: true, name: true, level: true }
    })
  ]);

  if (!targetUser) {
    throw new Error('Target sales representative could not be found or is inactive.');
  }

  const effectiveTier = mapRoleToHierarchyTier(
    targetUser.crmRole,
    targetUser.employee?.designation?.name,
    tenantRoleDefs
  ) || 'EXECUTIVE';

  let gmId: string | null = null;
  let rmId: string | null = null;
  let smId: string | null = null;
  let coordinatorId: string | null = null;
  let asmId: string | null = null;
  const assignedToId: string = targetUser.id;

  if (effectiveTier === 'GM') gmId = targetUser.id;
  else if (effectiveTier === 'RM') rmId = targetUser.id;
  else if (effectiveTier === 'SM') smId = targetUser.id;
  else if (effectiveTier === 'COORDINATOR') coordinatorId = targetUser.id;
  else if (effectiveTier === 'ASM') asmId = targetUser.id;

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
    crmRole: effectiveTier,
    designation: targetUser.employee?.designation?.name
  });

  // Walk up reporting hierarchy:
  // Primary: crmReportsToId, Secondary: employee.reportingManager.userId
  let walkerUserId: string | null =
    targetUser.crmReportsToId || targetUser.employee?.reportingManager?.userId || null;
  const visited = new Set<string>([targetUser.id]);
  let depth = 0;

  while (walkerUserId && !visited.has(walkerUserId) && depth < 10) {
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

    const mappedRole = mapRoleToHierarchyTier(
      mgr.crmRole,
      mgr.employee?.designation?.name,
      tenantRoleDefs
    );

    // Populate each corresponding tier slot if not yet filled
    if (mappedRole === 'ASM' && !asmId) {
      asmId = mgr.id;
    } else if (mappedRole === 'COORDINATOR' && !coordinatorId) {
      coordinatorId = mgr.id;
    } else if (mappedRole === 'SM' && !smId) {
      smId = mgr.id;
    } else if (mappedRole === 'RM' && !rmId) {
      rmId = mgr.id;
    } else if (mappedRole === 'GM' && !gmId) {
      gmId = mgr.id;
    }

    if (mappedRole && !chainUsers.some((u) => u.id === mgr.id)) {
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

  // Sort chain users strictly by role level (level: 'asc') from apex (Level 1) to ground rep
  const getRoleLevel = (code: string) => {
    const def = tenantRoleDefs.find((r) => r.code.toUpperCase() === code.toUpperCase());
    if (def) return def.level;
    return CRM_ROLE_LEVELS[code.toUpperCase()] ?? 99;
  };
  chainUsers.sort((a, b) => getRoleLevel(a.crmRole) - getRoleLevel(b.crmRole));

  // Construct structured chainMap for UI components
  const gmUser = gmId ? chainUsers.find((u) => u.id === gmId) : null;
  const rmUser = rmId ? chainUsers.find((u) => u.id === rmId) : null;
  const smUser = smId ? chainUsers.find((u) => u.id === smId) : null;
  const coordUser = coordinatorId ? chainUsers.find((u) => u.id === coordinatorId) : null;
  const asmUser = asmId ? chainUsers.find((u) => u.id === asmId) : null;

  const chainMap = {
    gm: gmUser ? { id: gmUser.id, name: gmUser.name, role: 'GM', email: gmUser.email } : null,
    rm: rmUser ? { id: rmUser.id, name: rmUser.name, role: 'RM', email: rmUser.email } : null,
    sm: smUser ? { id: smUser.id, name: smUser.name, role: 'SM', email: smUser.email } : null,
    coordinator: coordUser ? { id: coordUser.id, name: coordUser.name, role: 'COORDINATOR', email: coordUser.email } : null,
    asm: asmUser ? { id: asmUser.id, name: asmUser.name, role: 'ASM', email: asmUser.email } : null,
    assignedTo: {
      id: targetUser.id,
      name: `${targetUser.firstName} ${targetUser.lastName}`.trim(),
      role: effectiveTier,
      email: targetUser.email
    }
  };

  return {
    assignedToId,
    asmId,
    coordinatorId,
    smId,
    rmId,
    gmId,
    chain: chainUsers,
    chainMap
  };
}

