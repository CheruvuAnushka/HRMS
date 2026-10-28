import { employeeService } from "../employee/employee.service";

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions } from '../../middleware/rbac';
import { sendSuccess } from '../../utils/response';
import prisma from '../../config/database';
import { decrypt, decryptJson } from '../../utils/encryption';

const router = Router();
router.use(authenticate, loadPermissions);

router.get('/stats', async (req, res) => {
  let tenantId: string | undefined = req.user?.tenantId;
  const { timeFilter, customMonth, companyId, officeId } = req.query;

  const cleanCompanyId = typeof companyId === 'string' && companyId.trim() !== '' && companyId !== 'undefined' && companyId !== 'null' ? companyId.trim() : undefined;
  const cleanOfficeId = typeof officeId === 'string' && officeId.trim() !== '' && officeId !== 'undefined' && officeId !== 'null' ? officeId.trim() : undefined;

  let user: any = null;
  let isSuperAdmin = false;
  let isAdminLevel = false;

  try {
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
      if (cleanCompanyId) {
        const comp = await prisma.company.findUnique({ where: { id: cleanCompanyId } });
        tenantId = comp ? comp.tenantId : undefined;
      } else {
        tenantId = undefined; // Undefined means skip tenant filtering (query all tenants)
      }
    } else {
      if (!tenantId) {
        if (cleanCompanyId) {
          const comp = await prisma.company.findUnique({ where: { id: cleanCompanyId } });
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
    startDate = new Date(Date.UTC(Number(y), Number(m) - 1, 1));
    endDate = new Date(Date.UTC(Number(y), Number(m), 0, 23, 59, 59, 999));
  } else if (timeFilter === 'custom_date' && req.query.attendanceDate) {
    const parts = (req.query.attendanceDate as string).split('-');
    if (parts.length === 3) {
      startDate = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 0, 0, 0, 0));
      endDate = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 23, 59, 59, 999));
    }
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
    const reqEmployeeId = req.query.employeeId as string;

    if (reqEmployeeId) {
      if (isGlobalViewer) {
        empDirectFilter.id = reqEmployeeId;
      } else if (currEmp) {
        const descendantIds = await employeeService.getDescendantEmployeeIds(tenantId, currEmp.id);
        if (currEmp.id === reqEmployeeId || descendantIds.includes(reqEmployeeId)) {
          empDirectFilter.id = reqEmployeeId;
        } else {
          return res.status(403).json({ success: false, message: 'Not authorized to view this employee dashboard' });
        }
      }
    } else {
      if (isGlobalViewer) {
        if (cleanOfficeId) {
          empDirectFilter.officeId = cleanOfficeId;
        } else if (cleanCompanyId) {
          empDirectFilter.office = { companyId: cleanCompanyId };
        }
      } else if (currEmp && (currEmp as any).directReports && (currEmp as any).directReports.length > 0) {
        // Manager with reportees (fetch entire hierarchy)
        const descendantIds = await employeeService.getDescendantEmployeeIds(tenantId, currEmp.id);
        
        empDirectFilter.id = { in: [currEmp.id, ...descendantIds] };
        // Apply office/company filters if they exist for team view
        if (cleanOfficeId) {
          empDirectFilter.officeId = cleanOfficeId;
        } else if (cleanCompanyId) {
          empDirectFilter.office = { companyId: cleanCompanyId };
        }
      } else if (currEmp) {
        // Regular employee or manager without reportees
        empDirectFilter.id = currEmp.id;
      }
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
          ...(cleanOfficeId ? { OR: [{ officeId: cleanOfficeId }, { officeId: null, companyId: null }] }
            : cleanCompanyId ? { OR: [{ companyId: cleanCompanyId }, { officeId: null, companyId: null }] }
            : {}),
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
      prisma.leaveApplication.findMany({
        where: {
          tenantId,
          ...empRelFilter,
          OR: [
            { createdAt: { gte: startDate, lte: endDate } },
            { startDate: { lte: endDate }, endDate: { gte: startDate } }
          ]
        }
      }),
      prisma.holiday.findMany({ 
        where: { 
          tenantId, 
          date: { gte: now },
          ...(cleanOfficeId ? { OR: [{ officeId: cleanOfficeId }, { officeId: null, companyId: null }] }
            : cleanCompanyId ? { OR: [{ companyId: cleanCompanyId }, { officeId: null, companyId: null }] }
            : {}),
          ...(currEmp?.holidayGroupId ? { OR: [{ holidayGroupId: currEmp.holidayGroupId }, { holidayGroupId: null }] } : {})
        }, 
        orderBy: { date: 'asc' }, take: 3 
      }),
      prisma.expenseClaim.findMany({ where: { tenantId, createdAt: { gte: startDate, lte: endDate }, ...empRelFilter } }),
      prisma.travelRequest.findMany({
        where: {
          tenantId,
          ...empRelFilter,
          OR: [
            { createdAt: { gte: startDate, lte: endDate } },
            { travelStartDate: { lte: endDate }, travelEndDate: { gte: startDate } }
          ]
        }
      }),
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
        where: {
          tenantId,
          ...(timeFilter === 'custom_month' && customMonth
            ? { month: customMonth as string }
            : { createdAt: { gte: startDate, lte: endDate } }),
          ...(cleanCompanyId ? { companyId: cleanCompanyId } : {})
        },
        include: {
          salarySlips: {
            where: {
              ...empRelFilter
            }
          }
        }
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
    const approvedExpenses = expenses.filter(e => e.workflowStatus === 'COMPLETED' || e.workflowStatus === 'HR_APPROVED').length;
    const totalExpensePayout = expenses.filter(e => e.workflowStatus === 'COMPLETED' || e.workflowStatus === 'HR_APPROVED').reduce((sum, e) => sum + (e.approvedAmount || e.totalAmount || 0), 0);
    const pendingExpensePayout = expenses.filter(e => e.workflowStatus !== 'COMPLETED' && e.workflowStatus !== 'REJECTED').reduce((sum, e) => sum + (e.totalAmount || 0), 0);

    // Travel Requests Stats
    const pendingTravelRequestsArr = travelRequests.filter(t => t.workflowStatus === 'SUBMITTED' || t.workflowStatus === 'RM_APPROVED');
    const approvedTravelRequestsArr = travelRequests.filter(t => t.workflowStatus === 'HR_APPROVED' || t.workflowStatus === 'COMPLETED');
    const rejectedTravelRequestsArr = travelRequests.filter(t => t.workflowStatus === 'REJECTED');

    const pendingTravelRequests = pendingTravelRequestsArr.length;
    const approvedTravelRequests = approvedTravelRequestsArr.length;
    const rejectedTravelRequests = rejectedTravelRequestsArr.length;
    
    const pendingTravelRequestsPayout = pendingTravelRequestsArr.reduce((sum, t) => sum + (t.advanceRequested || t.estimatedCost || 0), 0);
    const approvedTravelRequestsPayout = approvedTravelRequestsArr.reduce((sum, t) => sum + (t.approvedAmount || 0), 0);
    const totalTravelRequestsPayout = approvedTravelRequestsPayout;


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
    let matchingRunsCount = 0;
    payrollRuns.forEach(run => {
      if (run.salarySlips.length > 0) matchingRunsCount++;
      run.salarySlips.forEach(slip => {
        try { totalGross += parseFloat(decrypt(slip.grossSalary || '')) || 0; } catch (e) {}
        try { totalNet += parseFloat(decrypt(slip.netSalary || '')) || 0; } catch (e) {}
        try { totalDeductions += parseFloat(decrypt(slip.totalDeductions || '')) || 0; } catch (e) {}
      });
    });

    // User Leave Balances
    let userLeaveBalances: any[] = [];
    const targetEmpId = reqEmployeeId || employee?.id;
    if (targetEmpId) {
      userLeaveBalances = await prisma.leaveAllocation.findMany({
        where: { employeeId: targetEmpId, year: currentYear },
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
      expenses: { total: expenses.length, pending: pendingExpenses, approved: approvedExpenses, totalPayout: totalExpensePayout, pendingPayout: pendingExpensePayout },
      travelRequests: { total: travelRequests.length, pending: pendingTravelRequests, approved: approvedTravelRequests, rejected: rejectedTravelRequests, totalPayout: totalTravelRequestsPayout, pendingPayout: pendingTravelRequestsPayout, approvedPayout: approvedTravelRequestsPayout },
      travelLogs: { total: travelLogs.length, pending: pendingTravelLogs, pendingKm, pendingCost, approved: approvedTravelLogs, approvedKm, approvedCost, rejected: rejectedTravelLogs, rejectedKm, rejectedCost, totalKm: totalTravelLogsKm, totalCost: totalTravelLogsCost },
      payroll: { runs: matchingRunsCount, totalGross: Math.round(totalGross), totalNet: Math.round(totalNet), totalDeductions: Math.round(totalDeductions) },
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

    const pendingTravelRequestsArr = travelRequests.filter(t => t.workflowStatus === 'SUBMITTED' || t.workflowStatus === 'RM_APPROVED');
    const approvedTravelRequestsArr = travelRequests.filter(t => t.workflowStatus === 'HR_APPROVED' || t.workflowStatus === 'COMPLETED');
    const rejectedTravelRequestsArr = travelRequests.filter(t => t.workflowStatus === 'REJECTED');

    const pendingTravelRequests = pendingTravelRequestsArr.length;
    const approvedTravelRequests = approvedTravelRequestsArr.length;
    const rejectedTravelRequests = rejectedTravelRequestsArr.length;
    
    const pendingTravelRequestsPayout = pendingTravelRequestsArr.reduce((sum, t) => sum + (t.advanceRequested || t.estimatedCost || 0), 0);
    const approvedTravelRequestsPayout = approvedTravelRequestsArr.reduce((sum, t) => sum + (t.approvedAmount || 0), 0);
    const totalTravelRequestsPayout = approvedTravelRequestsPayout;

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
      travelRequests: { total: travelRequests.length, pending: pendingTravelRequests, approved: approvedTravelRequests, rejected: rejectedTravelRequests, totalPayout: totalTravelRequestsPayout, pendingPayout: pendingTravelRequestsPayout, approvedPayout: approvedTravelRequestsPayout },
      travelLogs: { total: travelLogs.length, pending: pendingTravelLogs, pendingKm, pendingCost, approved: approvedTravelLogs, approvedKm, approvedCost, rejected: rejectedTravelLogs, rejectedKm, rejectedCost, totalKm: totalTravelLogsKm, totalCost: totalTravelLogsCost },
      upcomingHolidays
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch personal stats' });
  }
});

router.get('/export-monthly-summary', async (req, res) => {
  try {
    let tenantId: string | undefined = req.user!.tenantId;
    const { month, companyId, officeId } = req.query;

    const user = await prisma.user.findFirst({
      where: { id: req.user!.userId },
      include: { userRoles: { include: { role: true } } }
    });

    const isSuperAdmin = req.user!.email === 'admin@mk.com' || user?.email === 'admin@mk.com' || user?.userRoles?.some((ur: any) => ur.role.name === 'SUPER_ADMIN' || ur.role.name === 'SYSTEM_ADMIN');

    if (isSuperAdmin) {
      if (companyId && companyId !== '') {
        const comp = await prisma.company.findUnique({ where: { id: companyId as string } });
        tenantId = comp ? comp.tenantId : undefined;
      } else {
        tenantId = undefined;
      }
    } else if (!tenantId) {
      if (companyId) {
        const comp = await prisma.company.findUnique({ where: { id: companyId as string } });
        if (comp) tenantId = comp.tenantId;
      }
      if (!tenantId) {
        const firstComp = await prisma.company.findFirst();
        if (firstComp) tenantId = firstComp.tenantId;
      }
    }

    const monthStr = (month as string) || new Date().toISOString().slice(0, 7);
    const [yearStr, monthNumStr] = monthStr.split('-');
    const year = parseInt(yearStr, 10);
    const monthNum = parseInt(monthNumStr, 10);
    const daysInMonth = new Date(year, monthNum, 0).getDate();
    const startDate = new Date(Date.UTC(year, monthNum - 1, 1, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, monthNum - 1, daysInMonth, 23, 59, 59, 999));
    const todayStr = new Date().toISOString().split('T')[0];

    // 1. Fetch active employees matching filters
    const employeeWhere: any = {
      status: 'ACTIVE',
      ...(tenantId ? { tenantId } : {}),
      ...(companyId && companyId !== '' ? { primaryCompanyId: companyId as string } : {}),
      ...(officeId && officeId !== '' ? { officeId: officeId as string } : {})
    };

    const employees = await prisma.employee.findMany({
      where: employeeWhere,
      include: {
        office: {
          include: { company: true }
        },
        department: true,
        designation: true,
        salaryAssignments: {
          where: { isActive: true },
          take: 1,
          include: { salaryStructure: true }
        }
      },
      orderBy: [{ employeeCode: 'asc' }, { firstName: 'asc' }]
    });

    if (employees.length === 0) {
      return sendSuccess(res, { month: monthStr, daysInMonth, totalEmployees: 0, records: [] });
    }

    const empIds = employees.map(e => e.id);

    // 2. Fetch all related entities in parallel
    const [
      holidays,
      attendances,
      leaves,
      travelLogs,
      expenseClaims,
      travelRequests,
      advanceSalaries,
      salarySlips
    ] = await Promise.all([
      prisma.holiday.findMany({
        where: {
          ...(tenantId ? { tenantId } : {}),
          date: { gte: startDate, lte: endDate }
        }
      }),
      prisma.attendance.findMany({
        where: {
          employeeId: { in: empIds },
          date: { gte: startDate, lte: endDate }
        }
      }),
      prisma.leaveApplication.findMany({
        where: {
          employeeId: { in: empIds },
          startDate: { lte: endDate },
          endDate: { gte: startDate }
        },
        include: { leaveType: true }
      }),
      prisma.travelLog.findMany({
        where: {
          employeeId: { in: empIds },
          date: { gte: startDate, lte: endDate }
        }
      }),
      prisma.expenseClaim.findMany({
        where: {
          employeeId: { in: empIds },
          createdAt: { gte: startDate, lte: endDate }
        }
      }),
      prisma.travelRequest.findMany({
        where: {
          employeeId: { in: empIds },
          travelStartDate: { gte: startDate, lte: endDate }
        }
      }),
      prisma.advanceSalary.findMany({
        where: {
          employeeId: { in: empIds },
          createdAt: { gte: startDate, lte: endDate }
        }
      }),
      prisma.salarySlip.findMany({
        where: {
          employeeId: { in: empIds },
          month: monthStr
        }
      })
    ]);

    // 3. Process each employee
    const records = employees.map(emp => {
      // Holidays applicable to this employee
      const empHolidays = holidays.filter(h => 
        (h.officeId === emp.officeId) || 
        (h.companyId === emp.primaryCompanyId) || 
        (!h.officeId && !h.companyId)
      );
      const holidaySet = new Set(empHolidays.map(h => h.date.toISOString().split('T')[0]));

      // Attendance map
      const empAttendances = attendances.filter(a => a.employeeId === emp.id);
      const attMap = new Map<string, string>();
      empAttendances.forEach(a => {
        attMap.set(a.date.toISOString().split('T')[0], a.status);
      });

      let presentDays = 0;
      let absentDays = 0;
      let sundaysHolidaysWorked = 0;
      let totalWorkingDays = 0;
      let workingDaysTillNow = 0;

      for (let d = 1; d <= daysInMonth; d++) {
        const dObj = new Date(Date.UTC(year, monthNum - 1, d));
        const dStr = dObj.toISOString().split('T')[0];
        const dayOfWeek = dObj.getUTCDay(); // 0 = Sunday, 6 = Saturday
        const isWknd = dayOfWeek === 0 || dayOfWeek === 6;
        const isHol = holidaySet.has(dStr);
        const status = attMap.get(dStr);

        if (isWknd || isHol) {
          if (status === 'PRESENT') {
            sundaysHolidaysWorked += 1;
          } else if (status === 'HALF_DAY') {
            sundaysHolidaysWorked += 0.5;
          }
        } else {
          totalWorkingDays++;
          if (dStr <= todayStr) {
            workingDaysTillNow++;
          }

          if (status === 'PRESENT') {
            presentDays += 1;
          } else if (status === 'HALF_DAY') {
            presentDays += 0.5;
            absentDays += 0.5;
          } else {
            absentDays += 1;
          }
        }
      }

      // Leaves
      const empLeaves = leaves.filter(l => l.employeeId === emp.id);
      let approvedLeaves = 0;
      let pendingLeaves = 0;
      for (const l of empLeaves) {
        const lStart = new Date(Math.max(new Date(l.startDate).getTime(), startDate.getTime()));
        const lEnd = new Date(Math.min(new Date(l.endDate).getTime(), endDate.getTime()));
        const diffDays = Math.max(0, Math.ceil((lEnd.getTime() - lStart.getTime()) / (1000 * 60 * 60 * 24)) + 1);
        const effectiveDays = l.leaveUnit === 'FULL_DAY' ? diffDays : 0.5 * diffDays;

        if (l.workflowStatus === 'COMPLETED' || l.workflowStatus === 'HR_APPROVED') {
          approvedLeaves += effectiveDays;
        } else if (l.workflowStatus === 'SUBMITTED' || l.workflowStatus === 'RM_APPROVED') {
          pendingLeaves += effectiveDays;
        }
      }

      // Travel Logs
      const empTravelLogs = travelLogs.filter(t => t.employeeId === emp.id);
      const travelKmAdded = parseFloat(empTravelLogs.reduce((sum, t) => sum + (t.totalKm || 0), 0).toFixed(2));
      const approvedLogs = empTravelLogs.filter(t => t.workflowStatus === 'COMPLETED' || t.workflowStatus === 'HR_APPROVED');
      const travelKmApproved = parseFloat(approvedLogs.reduce((sum, t) => sum + (t.totalKm || 0), 0).toFixed(2));
      const perKmRate = emp.perKmRate ? parseFloat(emp.perKmRate.toString()) : 0;
      const travelAmountApproved = Math.round(travelKmApproved * perKmRate);

      // Expense Claims
      const empExpenses = expenseClaims.filter(e => e.employeeId === emp.id);
      const expenseClaimsTotal = Math.round(empExpenses.reduce((sum, e) => sum + (e.totalAmount || 0), 0));
      const approvedExpenses = empExpenses.filter(e => e.workflowStatus === 'COMPLETED' || e.workflowStatus === 'HR_APPROVED');
      const expenseClaimsApproved = Math.round(approvedExpenses.reduce((sum, e) => sum + (e.approvedAmount || e.totalAmount || 0), 0));

      // Travel Requests
      const empTravelReqs = travelRequests.filter(t => t.employeeId === emp.id);
      const travelRequestsRequested = Math.round(empTravelReqs.reduce((sum, t) => sum + (t.advanceRequested || t.estimatedCost || 0), 0));
      const approvedTravelReqs = empTravelReqs.filter(t => t.workflowStatus === 'COMPLETED' || t.workflowStatus === 'HR_APPROVED');
      const travelRequestsApproved = Math.round(approvedTravelReqs.reduce((sum, t) => sum + (t.approvedAmount || 0), 0));

      // Advances
      const empAdvances = advanceSalaries.filter(a => a.employeeId === emp.id);
      let advanceTaken = 0;
      let advanceReverted = 0;
      for (const adv of empAdvances) {
        if (adv.workflowStatus === 'COMPLETED') {
          try {
            const appAmt = adv.approvedAmount ? parseFloat(decryptJson(adv.approvedAmount) || decrypt(adv.approvedAmount) || '0') : 0;
            advanceTaken += appAmt;
          } catch (e) {}
        }
        try {
          const recAmt = adv.recoveredAmount ? parseFloat(decryptJson(adv.recoveredAmount) || decrypt(adv.recoveredAmount) || '0') : 0;
          advanceReverted += recAmt;
        } catch (e) {}
      }
      advanceTaken = Math.round(advanceTaken);
      advanceReverted = Math.round(advanceReverted);

      // Salary Components
      const empSlip = salarySlips.find(s => s.employeeId === emp.id);
      let baseSalary = 0;
      if (emp.salaryAssignments && emp.salaryAssignments.length > 0) {
        try {
          const rawBase = emp.salaryAssignments[0].baseSalary || '0';
          const decryptedBase = decrypt(rawBase);
          baseSalary = Math.round(parseFloat(decryptedBase || '0') || 0);
        } catch (e) {}
      }

      let grossSalary = 0;
      let netSalary = 0;
      let totalDeductions = 0;
      let cutInLeavesAndAbsents = 0;
      let addsOnSundayWorkings = 0;
      let totalAdditions = 0;
      let earningsBreakdown: Record<string, number> = {};
      let deductionsBreakdown: Record<string, number> = {};

      if (empSlip) {
        grossSalary = Math.round(parseFloat(empSlip.grossSalary || '0') || 0);
        netSalary = Math.round(parseFloat(empSlip.netSalary || '0') || 0);
        totalDeductions = Math.round(parseFloat(empSlip.totalDeductions || '0') || 0);
        try {
          const meta = typeof empSlip.metadata === 'object' && empSlip.metadata ? empSlip.metadata : JSON.parse(empSlip.metadata || '{}');
          const lopDays = meta.lopDays || 0;
          cutInLeavesAndAbsents = Math.round((baseSalary / daysInMonth) * lopDays);
          addsOnSundayWorkings = meta.sundayHolidayAddition != null ? Math.round(meta.sundayHolidayAddition) : Math.round((baseSalary / daysInMonth) * (meta.sundayHolidayWorkDays || 0));
        } catch (e) {}
        totalAdditions = Math.round(Math.max(0, grossSalary - (baseSalary - cutInLeavesAndAbsents)));

        // Parse slip earnings and deductions
        try {
          const rawEb = typeof empSlip.earnings === 'object' && empSlip.earnings ? empSlip.earnings : decryptJson(empSlip.earnings);
          for (const [k, v] of Object.entries(rawEb || {})) earningsBreakdown[k] = Math.round(Number(v) || 0);
        } catch (e) {
          try {
            const parsedEb = JSON.parse(empSlip.earnings || '{}');
            for (const [k, v] of Object.entries(parsedEb || {})) earningsBreakdown[k] = Math.round(Number(v) || 0);
          } catch(err) {}
        }

        try {
          const rawDb = typeof empSlip.deductions === 'object' && empSlip.deductions ? empSlip.deductions : decryptJson(empSlip.deductions);
          for (const [k, v] of Object.entries(rawDb || {})) deductionsBreakdown[k] = Math.round(Number(v) || 0);
        } catch (e) {
          try {
            const parsedDb = JSON.parse(empSlip.deductions || '{}');
            for (const [k, v] of Object.entries(parsedDb || {})) deductionsBreakdown[k] = Math.round(Number(v) || 0);
          } catch(err) {}
        }
      } else {
        const perDayRate = baseSalary / daysInMonth;
        const unexcusedAbsence = Math.max(0, absentDays - approvedLeaves);
        cutInLeavesAndAbsents = Math.round(perDayRate * unexcusedAbsence);
        addsOnSundayWorkings = Math.round(perDayRate * sundaysHolidaysWorked);
        grossSalary = Math.round(Math.max(0, baseSalary - cutInLeavesAndAbsents + addsOnSundayWorkings));
        totalAdditions = addsOnSundayWorkings;

        // Project earnings and deductions from assigned structure
        const struct = emp.salaryAssignments?.[0]?.salaryStructure;
        let componentsList: any[] = struct?.components as any[] || [];
        if (!Array.isArray(componentsList)) {
          componentsList = [
            ...(struct?.components as any)?.earnings?.map((c: any) => ({ ...c, type: 'earning' })) || [],
            ...(struct?.components as any)?.deductions?.map((c: any) => ({ ...c, type: 'deduction' })) || []
          ];
        }

        const earningsComps = componentsList.filter(c => c.type === 'earning');
        const deductionsComps = componentsList.filter(c => c.type === 'deduction');
        const effectiveBase = Math.max(0, baseSalary - cutInLeavesAndAbsents);

        if (earningsComps.length === 0) {
          if (effectiveBase > 0) earningsBreakdown['Basic'] = Math.round(effectiveBase);
        } else {
          for (const comp of earningsComps) {
            const compVal = parseFloat(comp.value) || 0;
            let amt = 0;
            if (comp.calcType === 'percentage') {
              amt = (effectiveBase * compVal) / 100;
            } else if (comp.calcType === 'conditional_percentage' || comp.calcType === 'capped_percentage') {
              const baseForCalc = (!comp.baseComponent || comp.baseComponent === 'Gross') ? effectiveBase : (earningsBreakdown[comp.baseComponent] || 0);
              const threshold = comp.conditionThreshold || Infinity;
              amt = (Math.min(baseForCalc, threshold) * compVal) / 100;
            } else if (comp.calcType === 'fixed') {
              amt = compVal;
            }
            earningsBreakdown[comp.name] = Math.round(amt);
          }
        }

        if (addsOnSundayWorkings > 0) {
          earningsBreakdown['Sunday/Holiday Work Addition'] = addsOnSundayWorkings;
        }

        for (const comp of deductionsComps) {
          const compVal = parseFloat(comp.value) || 0;
          let amt = 0;
          if (comp.calcType === 'percentage') {
            amt = (effectiveBase * compVal) / 100;
          } else if (comp.calcType === 'conditional_percentage' || comp.calcType === 'capped_percentage') {
            const baseForCalc = (!comp.baseComponent || comp.baseComponent === 'Gross') ? effectiveBase : (earningsBreakdown[comp.baseComponent] || 0);
            const threshold = comp.conditionThreshold || Infinity;
            amt = (Math.min(baseForCalc, threshold) * compVal) / 100;
          } else if (comp.calcType === 'fixed') {
            amt = compVal;
          }
          const dAmt = Math.round(amt);
          deductionsBreakdown[comp.name] = dAmt;
          totalDeductions += dAmt;
        }
        totalDeductions = Math.round(totalDeductions);
        netSalary = Math.round(Math.max(0, grossSalary - totalDeductions));
      }

      let decryptedAccountNo = '';
      let decryptedIfsc = '';
      try {
        decryptedAccountNo = emp.bankAccountNumber ? (decrypt(emp.bankAccountNumber) || emp.bankAccountNumber) : '';
      } catch(e) { decryptedAccountNo = emp.bankAccountNumber || ''; }
      try {
        decryptedIfsc = emp.bankIfsc ? (decrypt(emp.bankIfsc) || emp.bankIfsc) : '';
      } catch(e) { decryptedIfsc = emp.bankIfsc || ''; }

      return {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
        company: emp.office?.company?.name || '',
        office: emp.office?.name || '',
        department: emp.department?.name || '',
        designation: emp.designation?.name || '',
        dob: emp.dateOfBirth ? new Date(emp.dateOfBirth).toISOString().split('T')[0] : '',
        doj: emp.joiningDate ? new Date(emp.joiningDate).toISOString().split('T')[0] : '',
        address: emp.currentAddress || emp.permanentAddress || '',
        pfNumber: emp.pfNumber || '',
        esiNumber: emp.esiNumber || '',
        accountNo: decryptedAccountNo,
        ifscCode: decryptedIfsc,
        perKmRate,
        totalWorkingDaysInMonth: totalWorkingDays,
        totalWorkingDaysTillNow: workingDaysTillNow,
        presentDays,
        absentDays,
        approvedLeaves,
        pendingLeaves,
        totalSundaysWorking: sundaysHolidaysWorked,
        travelKmAdded,
        travelKmApproved,
        travelAmountApproved,
        expenseClaimsTotal,
        expenseClaimsApproved,
        travelRequestsRequested,
        travelRequestsApproved,
        advanceTaken,
        advanceReverted,
        baseSalary,
        earningsBreakdown,
        grossSalary,
        cutInLeavesAndAbsents,
        addsOnSundayWorkings,
        totalAdditions,
        deductionsBreakdown,
        totalDeductions,
        netSalary
      };
    });

    sendSuccess(res, {
      month: monthStr,
      daysInMonth,
      totalEmployees: records.length,
      records
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to generate monthly summary export' });
  }
});

export default router;
