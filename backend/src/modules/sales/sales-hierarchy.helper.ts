import prisma from '../../config/database';

export interface AssignableSalesUser {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  employeeCode?: string;
  designation?: string;
  isReportee: boolean;
  isSelf: boolean;
}

/**
 * Recursively find all user IDs of employees who report to the given user
 */
export async function getReporteeUserIds(tenantId: string, managerUserId: string): Promise<string[]> {
  const managerEmp = await prisma.employee.findFirst({
    where: { userId: managerUserId, tenantId, isActive: true },
    select: { id: true }
  });

  if (!managerEmp) {
    return [];
  }

  const reporteeUserIds: string[] = [];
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
      if (report.userId && !reporteeUserIds.includes(report.userId)) {
        reporteeUserIds.push(report.userId);
      }
    }
    currentManagerEmpIds = nextManagerIds;
  }

  return reporteeUserIds;
}

/**
 * Get users that the current user can assign dealers or meetings to
 */
export async function getAssignableSalesUsers(
  tenantId: string,
  currentUserId: string,
  isSuperAdmin: boolean
): Promise<{
  canAssign: boolean;
  isSuperAdmin: boolean;
  isManager: boolean;
  users: AssignableSalesUser[];
}> {
  if (isSuperAdmin) {
    // Super Admin can assign to ANY sales user in the tenant
    const salesUsers = await prisma.user.findMany({
      where: {
        tenantId,
        isActive: true,
        OR: [
          { isSalesUser: true },
          { userRoles: { some: { role: { name: { contains: 'Sales', mode: 'insensitive' } } } } }
        ]
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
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
        employeeCode: u.employee?.employeeCode || undefined,
        designation: u.employee?.designation?.name || undefined,
        isReportee: u.id !== currentUserId,
        isSelf: u.id === currentUserId
      }))
    };
  }

  // Check if current user is a manager (has direct or indirect reportees)
  const reporteeUserIds = await getReporteeUserIds(tenantId, currentUserId);
  const isManager = reporteeUserIds.length > 0;

  if (!isManager) {
    // Solo sales rep cannot reassign dealers to others
    const me = await prisma.user.findUnique({
      where: { id: currentUserId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true
      }
    });

    return {
      canAssign: false,
      isSuperAdmin: false,
      isManager: false,
      users: me
        ? [
            {
              id: me.id,
              name: `${me.firstName} ${me.lastName}`.trim(),
              firstName: me.firstName,
              lastName: me.lastName,
              email: me.email,
              isReportee: false,
              isSelf: true
            }
          ]
        : []
    };
  }

  // Manager can assign to their reportees AND themselves
  const allAllowedIds = [currentUserId, ...reporteeUserIds];
  const teamUsers = await prisma.user.findMany({
    where: {
      id: { in: allAllowedIds },
      tenantId,
      isActive: true
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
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
    isSuperAdmin: false,
    isManager: true,
    users: teamUsers.map((u) => ({
      id: u.id,
      name: `${u.firstName} ${u.lastName}`.trim(),
      firstName: u.firstName,
      lastName: u.lastName,
      email: u.email,
      employeeCode: u.employee?.employeeCode || undefined,
      designation: u.employee?.designation?.name || undefined,
      isReportee: u.id !== currentUserId,
      isSelf: u.id === currentUserId
    }))
  };
}
