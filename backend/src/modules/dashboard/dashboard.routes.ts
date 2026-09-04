import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions } from '../../middleware/rbac';
import { sendSuccess } from '../../utils/response';
import prisma from '../../config/database';
import { decrypt } from '../../utils/encryption';

const router = Router();
router.use(authenticate, loadPermissions);

router.get('/stats', async (req, res) => {
  let tenantId = req.user!.tenantId;
  const { timeFilter, customMonth, companyId, officeId } = req.query;

  let user: any = null;
  let isSuperAdmin = false;
  let isAdminLevel = false;

  try {
    let tenantId: string | undefined = req.user!.tenantId;

    // Check if user is Super Admin
    user = await prisma.user.findFirst({
      where: {
        id: req.user!.userId
      },
      include: { userRoles: { include: { role: true } } }
    });
    
    isSuperAdmin = req.user!.email === 'admin@mk.com' || user?.email === 'admin@mk.com' || user?.userRoles.some((ur: any) => ur.role.name === 'SUPER_ADMIN' || ur.role.name === 'SYSTEM_ADMIN');
    isAdminLevel = isSuperAdmin || user?.userRoles?.some((ur: any) => ur.role.isSuperHR || ur.role.name === 'HR Manager' || ur.role.name === 'Admin' || ur.role.name === 'CEO' || ur.role.scope === 'TENANT' || ur.role.scope === 'COMPANY');


    if (isSuperAdmin) {
      if (companyId && companyId !== '') {
        const comp = await prisma.company.findUnique({ where: { id: companyId as string } });
        tenantId = comp ? comp.tenantId : undefined;
      } else {
        tenantId = undefined; // Undefined means skip tenant filtering (query all tenants)
      }
    } else {
      if (!tenantId) {
        if (companyId) {
          const comp = await prisma.company.findUnique({ where: { id: companyId as string } });
          if (comp) tenantId = comp.tenantId;
        }
        if (!tenantId) {
          const firstComp = await prisma.company.findFirst();
          if (firstComp) tenantId = firstComp.tenantId;
        }
      }
    }
    if (!tenantId && !isSuperAdmin) {
      return res.status(400).json({ success: false, message: 'Tenant ID could not be determined' });
    }
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to resolve tenant' });
  }

  const now = new Date();
  let startDate = new Date(0); // Epoch for 'all'
  let endDate = new Date(now.getFullYear() + 10, 0, 1); // far future for 'all'

  if (timeFilter === '7days' || timeFilter === 'week') {
    startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    endDate = now;
  } else if (timeFilter === '30days' || timeFilter === 'month') {
    startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    endDate = now;
  } else if (timeFilter === '3months' || timeFilter === 'quarter') {
    startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    endDate = now;
  } else if (timeFilter === 'custom_month' && customMonth) {
    const [y, m] = (customMonth as string).split('-');
    startDate = new Date(Number(y), Number(m) - 1, 1);
    endDate = new Date(Number(y), Number(m), 0, 23, 59, 59, 999);
  }

  try {
    const attendanceDateStr = req.query.attendanceDate as string;
    let targetDate = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    if (attendanceDateStr) {
      const parts = attendanceDateStr.split('-');
      if (parts.length === 3) {
        targetDate = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
      }
    }

    const currentYear = new Date().getFullYear();

    const isGlobalViewer = isSuperAdmin || user?.userRoles?.some((ur: any) => ur.role.name === 'Admin' || ur.role.name === 'CEO' || ur.role.name === 'HR Manager' || ur.role.isSuperHR || ur.role.scope === 'TENANT');

    const currEmp = await prisma.employee.findUnique({ 
      where: { userId: req.user!.userId },
      include: { directReports: { select: { id: true } } }
    });

    const empDirectFilter: any = {};
    if (isGlobalViewer) {
      if (officeId && officeId !== '') {
        empDirectFilter.officeId = officeId as string;
      } else if (companyId && companyId !== '') {
        empDirectFilter.office = { companyId: companyId as string };
      }
    } else if (currEmp && (currEmp as any).directReports && (currEmp as any).directReports.length > 0) {
      // Manager with reportees (or Super HR acting as manager)
      empDirectFilter.OR = [
        { id: currEmp.id },
        { reportingManagerId: currEmp.id }
      ];
      // Apply office/company filters if they exist for team view
      if (officeId && officeId !== '') {
        empDirectFilter.officeId = officeId as string;
      }
    } else if (currEmp) {
      // Regular employee or manager without reportees
      empDirectFilter.id = currEmp.id;
    }
    const empRelFilter = Object.keys(empDirectFilter).length > 0 ? { employee: empDirectFilter } : {};

    // Fetch everything in parallel
    const [
      totalEmployees,
      attendances,
      targetDateAttendances,
      targetHoliday,
      leavesToday,
      activeEmployees,
      leaves,
      upcomingHolidays,
      expenses,
      travelRequests,
      travelRequestsToday,
      travelLogsToday,
      payrollRuns,
      employee,
      travelLogs
    ] = await Promise.all([
      prisma.employee.count({ where: { tenantId, isActive: true, ...empDirectFilter } }),
      prisma.attendance.findMany({ where: { tenantId, date: { gte: startDate, lte: endDate }, ...empRelFilter } }),
      prisma.attendance.findMany({ where: { tenantId, date: targetDate, ...empRelFilter } }),
      prisma.holiday.findFirst({ 
        where: { 
          tenantId, 
          date: targetDate,
          ...(currEmp?.holidayGroupId ? { OR: [{ holidayGroupId: currEmp.holidayGroupId }, { holidayGroupId: null }] } : {})
        } 
      }),
      prisma.leaveApplication.findMany({
        where: {
          tenantId,
          ...empRelFilter,
          workflowStatus: { in: ['HR_APPROVED', 'COMPLETED'] },
          startDate: { lte: targetDate },
          endDate: { gte: targetDate }
        }
      }),
      prisma.employee.findMany({ where: { tenantId, isActive: true, ...empDirectFilter }, select: { id: true } }),
      prisma.leaveApplication.findMany({ where: { tenantId, createdAt: { gte: startDate, lte: endDate }, ...empRelFilter } }),
      prisma.holiday.findMany({ 
        where: { 
          tenantId, 
          date: { gte: now },
          ...(currEmp?.holidayGroupId ? { OR: [{ holidayGroupId: currEmp.holidayGroupId }, { holidayGroupId: null }] } : {})
        }, 
        orderBy: { date: 'asc' }, take: 3 
      }),
      prisma.expenseClaim.findMany({ where: { tenantId, createdAt: { gte: startDate, lte: endDate }, ...empRelFilter } }),
      prisma.travelRequest.findMany({ where: { tenantId, createdAt: { gte: startDate, lte: endDate }, ...empRelFilter } }),
      prisma.travelRequest.findMany({
        where: {
          tenantId,
          ...empRelFilter,
          workflowStatus: { in: ['HR_APPROVED', 'COMPLETED'] },
          travelStartDate: { lte: targetDate },
          travelEndDate: { gte: targetDate }
        }
      }),
      prisma.travelLog.findMany({ where: { tenantId, date: targetDate, ...empRelFilter } }),
      prisma.payrollRun.findMany({
        where: { tenantId, createdAt: { gte: startDate, lte: endDate } },
        include: { salarySlips: true }
      }),
      prisma.employee.findUnique({ where: { userId: req.user!.userId } }),
      prisma.travelLog.findMany({ 
        where: { tenantId, date: { gte: startDate, lte: endDate }, ...empRelFilter },
        include: { employee: { select: { perKmRate: true } } }
      })
    ]);

    // Attendance Stats
    const uniqueDays = new Set(attendances.map(a => a.date.toISOString().split('T')[0])).size || 1;
    const present = attendances.filter(a => (a.status as string) === 'PRESENT').length;
    const absent = attendances.filter(a => (a.status as string) === 'ABSENT').length;
    const late = attendances.filter(a => (a.status as string) === 'LATE').length;
    const avgDailyAttendance = Math.round(present / uniqueDays);

    const employeesOnLeaveIds = new Set(leavesToday.map(l => l.employeeId));
    const todayOnLeave = employeesOnLeaveIds.size;
    const todayPresent = targetDateAttendances.filter(a => (a.status as string) === 'PRESENT' || (a.status as string) === 'HALF_DAY').length;
    const todayLate = targetDateAttendances.filter(a => (a.lateMinutes || 0) > 0).length;
    const explicitAbsent = targetDateAttendances.filter(a => (a.status as string) === 'ABSENT').length;

    const activeEmployeesCount = activeEmployees.length;
    const employeesWithRecordsIds = new Set(targetDateAttendances.map(a => a.employeeId));
    let missingCount = 0;
    if (!targetHoliday) {
      missingCount = activeEmployees.filter(emp => !employeesWithRecordsIds.has(emp.id) && !employeesOnLeaveIds.has(emp.id)).length;
    }
    const todayAbsent = explicitAbsent + missingCount;

    // Leave Stats
    const pendingLeaves = leaves.filter(l => l.workflowStatus === 'SUBMITTED' || l.workflowStatus === 'RM_APPROVED').length;
    const approvedLeaves = leaves.filter(l => l.workflowStatus === 'HR_APPROVED' || l.workflowStatus === 'COMPLETED').length;
    const rejectedLeaves = leaves.filter(l => l.workflowStatus === 'REJECTED').length;

    // Expense Stats
    const pendingExpenses = expenses.filter(e => e.workflowStatus !== 'COMPLETED' && e.workflowStatus !== 'REJECTED').length;
    const approvedExpenses = expenses.filter(e => e.workflowStatus === 'COMPLETED').length;
    const totalExpensePayout = expenses.filter(e => e.workflowStatus === 'COMPLETED').reduce((sum, e) => sum + (e.approvedAmount || e.totalAmount || 0), 0);

    // Travel Requests Stats
    const pendingTravelRequests = travelRequests.filter(t => t.workflowStatus === 'SUBMITTED' || t.workflowStatus === 'RM_APPROVED').length;
    const approvedTravelRequests = travelRequests.filter(t => t.workflowStatus === 'HR_APPROVED' || t.workflowStatus === 'COMPLETED').length;
    const rejectedTravelRequests = travelRequests.filter(t => t.workflowStatus === 'REJECTED').length;

    // Travel Logs Stats
    const pendingTravelLogsArr = travelLogs.filter(t => t.workflowStatus === 'SUBMITTED' || t.workflowStatus === 'RM_APPROVED');
    const approvedTravelLogsArr = travelLogs.filter(t => t.workflowStatus === 'HR_APPROVED' || t.workflowStatus === 'COMPLETED');
    const rejectedTravelLogsArr = travelLogs.filter(t => t.workflowStatus === 'REJECTED');

    const pendingTravelLogs = pendingTravelLogsArr.length;
    const approvedTravelLogs = approvedTravelLogsArr.length;
    const rejectedTravelLogs = rejectedTravelLogsArr.length;

    const calcKm = (arr: any[]) => {
      const val = arr.reduce((sum, t) => sum + (t.totalKm || 0), 0);
      return parseFloat(val.toFixed(2));
    };
    const calcCost = (arr: any[]) => {
      const val = arr.reduce((sum, t) => sum + ((t.totalKm || 0) * (t.employee?.perKmRate || 0)), 0);
      return parseFloat(val.toFixed(2));
    };

    const pendingKm = calcKm(pendingTravelLogsArr);
    const pendingCost = calcCost(pendingTravelLogsArr);
    const approvedKm = calcKm(approvedTravelLogsArr);
    const approvedCost = calcCost(approvedTravelLogsArr);
    const rejectedKm = calcKm(rejectedTravelLogsArr);
    const rejectedCost = calcCost(rejectedTravelLogsArr);

    const totalTravelLogsKm = calcKm(travelLogs);
    const totalTravelLogsCost = calcCost(travelLogs);

    const todayOnTravel = new Set(travelRequestsToday.map(t => t.employeeId)).size;
    const todayTravelLogsCount = new Set(travelLogsToday.map(t => t.employeeId)).size;

    // Payroll Stats
    let totalGross = 0;
    let totalNet = 0;
    let totalDeductions = 0;
    payrollRuns.forEach(run => {
      run.salarySlips.forEach(slip => {
        try { totalGross += parseFloat(decrypt(slip.grossSalary || '')) || 0; } catch (e) {}
        try { totalNet += parseFloat(decrypt(slip.netSalary || '')) || 0; } catch (e) {}
        try { totalDeductions += parseFloat(decrypt(slip.totalDeductions || '')) || 0; } catch (e) {}
      });
    });

    // User Leave Balances
    let userLeaveBalances: any[] = [];
    if (employee) {
      userLeaveBalances = await prisma.leaveAllocation.findMany({
        where: { employeeId: employee.id, year: currentYear },
        include: { leaveType: { select: { name: true, code: true, isCompOff: true } } }
      });
    }

    sendSuccess(res, {
      employees: { total: totalEmployees },
      attendance: { 
        total: attendances.length, 
        present, absent, late, avgDailyAttendance,
        today: { 
          total: activeEmployeesCount, 
          present: todayPresent, 
          absent: todayAbsent, 
          late: todayLate,
          onLeave: todayOnLeave,
          onTravel: todayOnTravel,
          travelLogs: todayTravelLogsCount,
          isHoliday: !!targetHoliday,
          holidayName: targetHoliday?.name
        }
      },
      leaves: { total: leaves.length, pending: pendingLeaves, approved: approvedLeaves, rejected: rejectedLeaves },
      expenses: { total: expenses.length, pending: pendingExpenses, approved: approvedExpenses, totalPayout: totalExpensePayout },
      travelRequests: { total: travelRequests.length, pending: pendingTravelRequests, approved: approvedTravelRequests, rejected: rejectedTravelRequests },
      travelLogs: { total: travelLogs.length, pending: pendingTravelLogs, pendingKm, pendingCost, approved: approvedTravelLogs, approvedKm, approvedCost, rejected: rejectedTravelLogs, rejectedKm, rejectedCost, totalKm: totalTravelLogsKm, totalCost: totalTravelLogsCost },
      payroll: { runs: payrollRuns.length, totalGross, totalNet, totalDeductions },
      upcomingHolidays,
      userLeaveBalances
    });

  } catch (error: any) {
    console.error("Dashboard Stats Error: ", error);
    res.status(500).json({ success: false, message: 'Failed to fetch dashboard stats', error: error?.message || String(error) });
  }
});

router.get('/my-stats', async (req, res) => {
  const tenantId = req.user!.tenantId;
  const { timeFilter } = req.query; // 'week', 'month', 'year'
  const now = new Date();
  
  let startDate = new Date(now.getFullYear(), now.getMonth(), 1); // default month
  let endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0); // default end of month
  
  if (timeFilter === 'week') {
    startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    endDate = now; // up to now
  } else if (timeFilter === 'year') {
    startDate = new Date(now.getFullYear(), 0, 1);
    endDate = new Date(now.getFullYear(), 11, 31);
  }

  try {
    const employee = await prisma.employee.findUnique({ where: { userId: req.user!.userId } });
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    const [
      attendances,
      leaves,
      upcomingHolidays,
      travelRequests,
      travelLogs
    ] = await Promise.all([
      prisma.attendance.findMany({ where: { employeeId: employee.id, date: { gte: startDate, lte: endDate } } }),
      prisma.leaveApplication.findMany({ where: { employeeId: employee.id, startDate: { gte: startDate, lte: endDate } } }),
      prisma.holiday.findMany({ 
        where: { 
          tenantId, 
          date: { gte: now, lte: endDate },
          ...(employee?.holidayGroupId ? { OR: [{ holidayGroupId: employee.holidayGroupId }, { holidayGroupId: null }] } : {})
        }, 
        orderBy: { date: 'asc' } 
      }),
      prisma.travelRequest.findMany({ where: { employeeId: employee.id, createdAt: { gte: startDate, lte: endDate } } }),
      prisma.travelLog.findMany({ where: { employeeId: employee.id, date: { gte: startDate, lte: endDate } } })
    ]);

    const present = attendances.filter(a => (a.status as string) === 'PRESENT' || (a.status as string) === 'HALF_DAY').length;
    const absent = attendances.filter(a => (a.status as string) === 'ABSENT').length;
    const late = attendances.filter(a => (a.lateMinutes || 0) > 0).length;

    const approvedLeaves = leaves.filter(l => l.workflowStatus === 'HR_APPROVED' || l.workflowStatus === 'COMPLETED').length;

    const pendingTravelRequests = travelRequests.filter(t => t.workflowStatus === 'SUBMITTED' || t.workflowStatus === 'RM_APPROVED').length;
    const approvedTravelRequests = travelRequests.filter(t => t.workflowStatus === 'HR_APPROVED' || t.workflowStatus === 'COMPLETED').length;
    const rejectedTravelRequests = travelRequests.filter(t => t.workflowStatus === 'REJECTED').length;

    const pendingTravelLogsArr = travelLogs.filter(t => t.workflowStatus === 'SUBMITTED' || t.workflowStatus === 'RM_APPROVED');
    const approvedTravelLogsArr = travelLogs.filter(t => t.workflowStatus === 'HR_APPROVED' || t.workflowStatus === 'COMPLETED');
    const rejectedTravelLogsArr = travelLogs.filter(t => t.workflowStatus === 'REJECTED');

    const pendingTravelLogs = pendingTravelLogsArr.length;
    const approvedTravelLogs = approvedTravelLogsArr.length;
    const rejectedTravelLogs = rejectedTravelLogsArr.length;

    const perKmRate = employee.perKmRate || 0;
    const calcKm = (arr: any[]) => {
      const val = arr.reduce((sum, t) => sum + (t.totalKm || 0), 0);
      return parseFloat(val.toFixed(2));
    };
    const calcCost = (km: number) => {
      const val = km * perKmRate;
      return parseFloat(val.toFixed(2));
    };

    const pendingKm = calcKm(pendingTravelLogsArr);
    const pendingCost = calcCost(pendingKm);
    const approvedKm = calcKm(approvedTravelLogsArr);
    const approvedCost = calcCost(approvedKm);
    const rejectedKm = calcKm(rejectedTravelLogsArr);
    const rejectedCost = calcCost(rejectedKm);

    const totalTravelLogsKm = calcKm(travelLogs);
    const totalTravelLogsCost = calcCost(totalTravelLogsKm);

    sendSuccess(res, {
      attendance: {
        present,
        absent,
        late
      },
      leaves: {
        approved: approvedLeaves
      },
      travelRequests: { total: travelRequests.length, pending: pendingTravelRequests, approved: approvedTravelRequests, rejected: rejectedTravelRequests },
      travelLogs: { total: travelLogs.length, pending: pendingTravelLogs, pendingKm, pendingCost, approved: approvedTravelLogs, approvedKm, approvedCost, rejected: rejectedTravelLogs, rejectedKm, rejectedCost, totalKm: totalTravelLogsKm, totalCost: totalTravelLogsCost },
      upcomingHolidays
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch personal stats' });
  }
});

export default router;
