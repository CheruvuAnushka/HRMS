import { employeeService } from "../employee/employee.service";

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions } from '../../middleware/rbac';
import { sendSuccess } from '../../utils/response';
import prisma from '../../config/database';
import { decrypt, decryptJson } from '../../utils/encryption';
import { resolveEmployeePerKmRate } from '../../utils/india-geo';
import { computeMonthCalendar, exportSalarySheet } from '../payroll/salarySheetExportService';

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

    const targetMonthStr = (timeFilter === 'custom_month' && customMonth)
      ? (customMonth as string)
      : (req.query.attendanceDate ? (req.query.attendanceDate as string).slice(0, 7) : now.toISOString().slice(0, 7));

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
      prisma.employee.findMany({
        where: { tenantId, isActive: true, ...empDirectFilter },
        select: {
          id: true,
          officeId: true,
          primaryCompanyId: true,
          pfEligible: true,
          esiEligible: true,
          pfPercentage: true,
          esiPercentage: true,
          ignoreAttendance: true,
          salaryAssignments: {
            where: { isActive: true },
            take: 1,
            select: { baseSalary: true }
          },
          shiftAssignments: {
            take: 1,
            select: { shift: { select: { workingDays: true } } }
          }
        }
      }),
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
          month: targetMonthStr,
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

    // Expense Stats (Mutually exclusive workflow statuses)
    const pendingExpensesArr = expenses.filter(e => e.workflowStatus === 'SUBMITTED' || e.workflowStatus === 'RM_APPROVED');
    const approvedExpensesArr = expenses.filter(e => e.workflowStatus === 'COMPLETED' || e.workflowStatus === 'HR_APPROVED');
    const rejectedExpensesArr = expenses.filter(e => e.workflowStatus === 'REJECTED');

    const pendingExpenses = pendingExpensesArr.length;
    const approvedExpenses = approvedExpensesArr.length;
    const rejectedExpenses = rejectedExpensesArr.length;

    const totalExpensePayout = approvedExpensesArr.reduce((sum, e) => {
      const amt = (e.approvedAmount != null && e.approvedAmount > 0) ? e.approvedAmount : (e.totalAmount || 0);
      return sum + amt;
    }, 0);
    const pendingExpensePayout = pendingExpensesArr.reduce((sum, e) => sum + (e.totalAmount || 0), 0);

    // Travel Requests Stats (Fallback to estimatedCost / advanceRequested when approvedAmount is 0 or null)
    const pendingTravelRequestsArr = travelRequests.filter(t => t.workflowStatus === 'SUBMITTED' || t.workflowStatus === 'RM_APPROVED');
    const approvedTravelRequestsArr = travelRequests.filter(t => t.workflowStatus === 'HR_APPROVED' || t.workflowStatus === 'COMPLETED');
    const rejectedTravelRequestsArr = travelRequests.filter(t => t.workflowStatus === 'REJECTED');

    const pendingTravelRequests = pendingTravelRequestsArr.length;
    const approvedTravelRequests = approvedTravelRequestsArr.length;
    const rejectedTravelRequests = rejectedTravelRequestsArr.length;
    
    const pendingTravelRequestsPayout = pendingTravelRequestsArr.reduce((sum, t) => {
      const amt = (t.advanceRequested != null && t.advanceRequested > 0) ? t.advanceRequested : (t.estimatedCost || 0);
      return sum + amt;
    }, 0);
    const approvedTravelRequestsPayout = approvedTravelRequestsArr.reduce((sum, t) => {
      const amt = (t.approvedAmount != null && t.approvedAmount > 0) ? t.approvedAmount : (t.estimatedCost || t.advanceRequested || 0);
      return sum + amt;
    }, 0);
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

    let isMtdAccrual = false;
    let isDailySalary = false;
    let calculatedDays = 0;

    const isDayView = timeFilter === 'custom_date' && !!attendanceDateStr;
    const [pYearStr, pMonthNumStr, pDayNumStr] = (isDayView && attendanceDateStr ? attendanceDateStr : targetMonthStr).split('-');
    const pYear = parseInt(pYearStr, 10);
    const pMonthNum = parseInt(pMonthNumStr, 10);
    const pDayNum = pDayNumStr ? parseInt(pDayNumStr, 10) : 1;
    const pDaysInMonth = new Date(pYear, pMonthNum, 0).getDate();

    if (isDayView && attendanceDateStr) {
      // ─── 1. DAILY VIEW: Calculate salary for the single selected day ───
      isDailySalary = true;
      calculatedDays = 1;
      const dayStr = attendanceDateStr;

      const pStartDate = new Date(Date.UTC(pYear, pMonthNum - 1, 1, 0, 0, 0));
      const pEndDate = new Date(Date.UTC(pYear, pMonthNum - 1, pDaysInMonth, 23, 59, 59, 999));
      const targetDayStart = new Date(Date.UTC(pYear, pMonthNum - 1, pDayNum, 0, 0, 0));
      const targetDayEnd = new Date(Date.UTC(pYear, pMonthNum - 1, pDayNum, 23, 59, 59, 999));

      const [monthHolidays, targetLeaves] = await Promise.all([
        prisma.holiday.findMany({
          where: {
            tenantId,
            date: { gte: pStartDate, lte: pEndDate }
          }
        }),
        prisma.leaveApplication.findMany({
          where: {
            tenantId,
            ...empRelFilter,
            workflowStatus: { in: ['HR_APPROVED', 'COMPLETED'] },
            startDate: { lte: targetDayEnd },
            endDate: { gte: targetDayStart }
          },
          include: { leaveType: true }
        })
      ]);

      const targetPaidLeaveMap = new Map<string, number>();
      targetLeaves.forEach(l => {
        if (l.leaveType?.isPaid) {
          const unitVal = (l.leaveUnit === 'FIRST_HALF' || l.leaveUnit === 'SECOND_HALF') ? 0.5 : 1.0;
          targetPaidLeaveMap.set(l.employeeId, unitVal);
        }
      });

      const targetAttMap = new Map<string, string>();
      targetDateAttendances.forEach(a => {
        targetAttMap.set(a.employeeId, a.status);
      });

      let dayGrossTotal = 0;
      let dayDeductionsTotal = 0;
      let dayNetTotal = 0;

      for (const emp of activeEmployees as any[]) {
        let assignedGross = 0;
        if (emp.salaryAssignments && emp.salaryAssignments.length > 0) {
          try {
            const raw = emp.salaryAssignments[0].baseSalary || '0';
            assignedGross = Math.round(parseFloat(decrypt(raw) || raw) || 0);
          } catch (e) {}
        }
        if (assignedGross <= 0) continue;

        const dailyRate = assignedGross / pDaysInMonth;
        const shiftDays = emp.shiftAssignments?.[0]?.shift?.workingDays || null;
        const cal = computeMonthCalendar(pYear, pMonthNum, monthHolidays, emp.officeId, emp.primaryCompanyId, shiftDays);
        const isOffDay = cal.offDayDateSet.has(dayStr);

        const status = targetAttMap.get(emp.id);
        const paidLeaveVal = targetPaidLeaveMap.get(emp.id) || 0;

        let regularFraction = 0;
        let overtimeFraction = 0;

        if (isOffDay) {
          regularFraction = 1.0; // Weekly off / holiday is paid
          if (status === 'PRESENT') {
            overtimeFraction = 1.0; // Worked on off-day -> 1 extra day OT
          } else if (status === 'HALF_DAY') {
            overtimeFraction = 0.5;
          }
        } else {
          if (emp.ignoreAttendance || status === 'PRESENT') {
            regularFraction = 1.0;
          } else if (status === 'HALF_DAY') {
            regularFraction = 0.5 + Math.min(0.5, paidLeaveVal);
          } else if (paidLeaveVal > 0) {
            regularFraction = Math.min(1.0, paidLeaveVal);
          } else {
            regularFraction = 0; // Absent or LOP
          }
        }

        const empDailyGross = Math.round((dailyRate * regularFraction) + (dailyRate * overtimeFraction));
        const empDailyBasic = Math.round(empDailyGross * 0.5);

        const isPf = emp.pfEligible !== false;
        const isEsi = emp.esiEligible !== false;
        const pfRate = isPf ? (emp.pfPercentage != null ? emp.pfPercentage : 24) : 0;
        const esiRate = isEsi ? (emp.esiPercentage != null ? emp.esiPercentage : 4) : 0;

        // Daily prorated capping
        let pfBase = empDailyBasic;
        if (emp.salaryAssignments?.[0]?.salaryStructure) {
          try {
            const comps = typeof emp.salaryAssignments[0].salaryStructure.components === 'string'
              ? JSON.parse(emp.salaryAssignments[0].salaryStructure.components)
              : emp.salaryAssignments[0].salaryStructure.components;
            const pfComp = comps?.find((c: any) => c.name?.toUpperCase() === 'PF');
            const capVal = pfComp?.capLimit || pfComp?.conditionThreshold;
            if (capVal) {
              const dailyCap = capVal / pDaysInMonth;
              pfBase = Math.min(pfBase, dailyCap);
            }
          } catch(e) {}
        }

        const empDailyPf = isPf ? Math.round((pfBase * pfRate) / 100) : 0;
        const empDailyEsi = isEsi ? Math.round((empDailyGross * esiRate) / 100) : 0;
        const empDailyDed = empDailyPf + empDailyEsi;
        const empDailyNet = Math.max(0, empDailyGross - empDailyDed);

        dayGrossTotal += empDailyGross;
        dayDeductionsTotal += empDailyDed;
        dayNetTotal += empDailyNet;
      }

      totalGross = dayGrossTotal;
      totalDeductions = dayDeductionsTotal;
      totalNet = dayNetTotal;
    } else if (matchingRunsCount > 0) {
      // ─── 2. MONTHLY VIEW WITH PAYROLL RUN PROCESSED ───
      isMtdAccrual = false;
      calculatedDays = pDaysInMonth;
    } else {
      // ─── 3. MONTHLY VIEW WITHOUT PAYROLL RUN (ACCRUED LIVE) ───
      isMtdAccrual = true;
      const isCurrentMonth = now.getFullYear() === pYear && (now.getMonth() + 1) === pMonthNum;
      if (isCurrentMonth) {
        calculatedDays = Math.min(now.getDate(), pDaysInMonth);
      } else if (new Date(pYear, pMonthNum - 1, 1) < new Date(now.getFullYear(), now.getMonth(), 1)) {
        calculatedDays = pDaysInMonth; // past month
      } else {
        calculatedDays = 0; // future month
      }

      if (calculatedDays > 0) {
        const pStartDate = new Date(Date.UTC(pYear, pMonthNum - 1, 1, 0, 0, 0));
        const pEndDate = new Date(Date.UTC(pYear, pMonthNum - 1, pDaysInMonth, 23, 59, 59, 999));
        const mtdHolidays = await prisma.holiday.findMany({
          where: {
            tenantId,
            date: { gte: pStartDate, lte: pEndDate }
          }
        });

        let mtdGross = 0;
        let mtdDeductions = 0;
        let mtdNet = 0;

        for (const emp of activeEmployees as any[]) {
          let assignedGross = 0;
          if (emp.salaryAssignments && emp.salaryAssignments.length > 0) {
            try {
              const raw = emp.salaryAssignments[0].baseSalary || '0';
              assignedGross = Math.round(parseFloat(decrypt(raw) || raw) || 0);
            } catch (e) {}
          }
          if (assignedGross <= 0) continue;

          const shiftDays = emp.shiftAssignments?.[0]?.shift?.workingDays || null;
          const cal = computeMonthCalendar(pYear, pMonthNum, mtdHolidays, emp.officeId, emp.primaryCompanyId, shiftDays);

          // Count off-days up to calculatedDays
          let offDaysSoFar = 0;
          for (let d = 1; d <= calculatedDays; d++) {
            const dStr = `${pYear}-${String(pMonthNum).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            if (cal.offDayDateSet.has(dStr)) {
              offDaysSoFar++;
            }
          }

          // Count present and overtime days up to calculatedDays
          let presentDaysSoFar = 0;
          let overtimeDaysSoFar = 0;
          if (emp.ignoreAttendance) {
            presentDaysSoFar = Math.max(0, calculatedDays - offDaysSoFar);
          } else {
            const empLeaves = leaves.filter((l: any) =>
              l.employeeId === emp.id &&
              (l.workflowStatus === 'COMPLETED' || l.workflowStatus === 'HR_APPROVED')
            );
            const paidLeaveDayMap = new Map<string, number>();
            empLeaves.forEach((l: any) => {
              if (l.leaveType?.isPaid) {
                const unitVal = (l.leaveUnit === 'FIRST_HALF' || l.leaveUnit === 'SECOND_HALF') ? 0.5 : 1.0;
                let cur = new Date(Math.max(new Date(l.startDate).getTime(), pStartDate.getTime()));
                const endL = new Date(Math.min(new Date(l.endDate).getTime(), pEndDate.getTime()));
                while (cur <= endL) {
                  const dStr = cur.toISOString().split('T')[0];
                  paidLeaveDayMap.set(dStr, Math.min(1.0, (paidLeaveDayMap.get(dStr) || 0) + unitVal));
                  cur.setUTCDate(cur.getUTCDate() + 1);
                }
              }
            });

            const empAtts = attendances.filter((a: any) => a.employeeId === emp.id);
            const attMap = new Map<string, string>();
            empAtts.forEach((a: any) => {
              attMap.set(a.date.toISOString().split('T')[0], a.status);
            });

            for (let d = 1; d <= calculatedDays; d++) {
              const dStr = `${pYear}-${String(pMonthNum).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
              const isOffDay = cal.offDayDateSet.has(dStr);
              const status = attMap.get(dStr);
              const paidLeaveVal = paidLeaveDayMap.get(dStr) || 0;

              if (isOffDay) {
                if (status === 'PRESENT') {
                  overtimeDaysSoFar += 1;
                } else if (status === 'HALF_DAY') {
                  overtimeDaysSoFar += 0.5;
                }
              } else {
                if (status === 'PRESENT') {
                  presentDaysSoFar += 1;
                } else if (status === 'HALF_DAY') {
                  presentDaysSoFar += (0.5 + Math.min(0.5, paidLeaveVal));
                } else if (paidLeaveVal > 0) {
                  presentDaysSoFar += Math.min(1.0, paidLeaveVal);
                }
              }
            }
          }

          const standardSalaryDays = Math.min(calculatedDays, offDaysSoFar + presentDaysSoFar);
          const empEarnedGross = Math.round((assignedGross / pDaysInMonth) * standardSalaryDays);
          const empOvertimeSalary = Math.round((assignedGross / pDaysInMonth) * overtimeDaysSoFar);
          const empBasic = Math.round(empEarnedGross * 0.5);

          const isPf = emp.pfEligible !== false;
          const isEsi = emp.esiEligible !== false;
          const pfRate = isPf ? (emp.pfPercentage != null ? emp.pfPercentage : 24) : 0;
          const esiRate = isEsi ? (emp.esiPercentage != null ? emp.esiPercentage : 4) : 0;

          // Deductions calculation with capping
          let pfBase = empBasic;
          if (emp.salaryAssignments?.[0]?.salaryStructure) {
            try {
              const comps = typeof emp.salaryAssignments[0].salaryStructure.components === 'string'
                ? JSON.parse(emp.salaryAssignments[0].salaryStructure.components)
                : emp.salaryAssignments[0].salaryStructure.components;
              const pfComp = comps?.find((c: any) => c.name?.toUpperCase() === 'PF');
              if (pfComp?.capLimit || pfComp?.conditionThreshold) {
                pfBase = Math.min(pfBase, pfComp.capLimit || pfComp.conditionThreshold);
              }
            } catch(e) {}
          }
          const pfDed = Math.round((pfBase * pfRate) / 100);
          const esiDed = Math.round((empBasic * esiRate) / 100);
          const empTotalDed = pfDed + esiDed;
          const empNet = Math.max(0, empEarnedGross + empOvertimeSalary - empTotalDed);

          mtdGross += (empEarnedGross + empOvertimeSalary);
          mtdDeductions += empTotalDed;
          mtdNet += empNet;
        }

        totalGross = mtdGross;
        totalDeductions = mtdDeductions;
        totalNet = mtdNet;
      }
    }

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
      payroll: {
        runs: matchingRunsCount,
        totalGross: Math.round(totalGross),
        totalNet: Math.round(totalNet),
        totalDeductions: Math.round(totalDeductions),
        isMtdAccrual,
        calculatedDays,
        totalMonthDays: pDaysInMonth
      },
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
      const shiftWorkingDays = (emp as any).shiftAssignments?.[0]?.shift?.workingDays || null;
      const cal = computeMonthCalendar(
        year,
        monthNum,
        holidays,
        emp.officeId,
        emp.primaryCompanyId,
        shiftWorkingDays
      );

      // Attendance map
      const empAttendances = attendances.filter(a => a.employeeId === emp.id);
      const attMap = new Map<string, string>();
      empAttendances.forEach(a => {
        attMap.set(a.date.toISOString().split('T')[0], a.status);
      });

      // Approved leaves
      const empLeaves = leaves.filter(l =>
        l.employeeId === emp.id &&
        (l.workflowStatus === 'COMPLETED' || l.workflowStatus === 'HR_APPROVED')
      );
      const paidLeaveDayMap = new Map<string, number>();
      empLeaves.forEach(l => {
        if (l.leaveType?.isPaid) {
          const unitVal = (l.leaveUnit === 'FIRST_HALF' || l.leaveUnit === 'SECOND_HALF') ? 0.5 : 1.0;
          let cur = new Date(Math.max(new Date(l.startDate).getTime(), startDate.getTime()));
          const endL = new Date(Math.min(new Date(l.endDate).getTime(), endDate.getTime()));
          while (cur <= endL) {
            const dStr = cur.toISOString().split('T')[0];
            paidLeaveDayMap.set(dStr, Math.min(1.0, (paidLeaveDayMap.get(dStr) || 0) + unitVal));
            cur.setUTCDate(cur.getUTCDate() + 1);
          }
        }
      });

      let actualPresentDays = 0;
      let absentDays = 0;
      let sundaysHolidaysWorked = 0;

      for (let d = 1; d <= daysInMonth; d++) {
        const dObj = new Date(Date.UTC(year, monthNum - 1, d));
        const dStr = dObj.toISOString().split('T')[0];
        const status = attMap.get(dStr);
        const isOffDay = cal.offDayDateSet.has(dStr);
        const paidLeaveVal = paidLeaveDayMap.get(dStr) || 0;

        if (isOffDay) {
          if (status === 'PRESENT') {
            sundaysHolidaysWorked += 1;
            actualPresentDays += 1;
          } else if (status === 'HALF_DAY') {
            sundaysHolidaysWorked += 0.5;
            actualPresentDays += 0.5;
          }
        } else {
          if (status === 'PRESENT') {
            actualPresentDays += 1;
          } else if (status === 'HALF_DAY') {
            actualPresentDays += (0.5 + Math.min(0.5, paidLeaveVal));
            if (paidLeaveVal < 0.5) {
              absentDays += 0.5;
            }
          } else if (paidLeaveVal > 0) {
            actualPresentDays += Math.min(1.0, paidLeaveVal);
            if (paidLeaveVal < 1.0) {
              absentDays += (1.0 - paidLeaveVal);
            }
          } else {
            absentDays += 1;
          }
        }
      }

      if (emp.ignoreAttendance) {
        actualPresentDays = cal.workingDaysInMonth;
        absentDays = 0;
      }

      // Salary Calculation Days & Overtime
      const overtimeDays = sundaysHolidaysWorked;
      const regularWorkingDaysAttended = Math.max(0, actualPresentDays - overtimeDays);
      const standardSalaryCalculationDays = Math.min(daysInMonth, regularWorkingDaysAttended + cal.sundayAndHolidays);

      // Base Salary
      let baseSalary = 0;
      if (emp.salaryAssignments && emp.salaryAssignments.length > 0) {
        try {
          const rawBase = emp.salaryAssignments[0].baseSalary || '0';
          const decryptedBase = decrypt(rawBase);
          baseSalary = Math.round(parseFloat(decryptedBase || '0') || 0);
        } catch (e) {}
      }

      // Earned Gross Salary on Standard Calculation Days
      const earnedGrossSalary = daysInMonth > 0 ? Math.round((baseSalary / daysInMonth) * standardSalaryCalculationDays) : 0;
      const overtimeSalary = daysInMonth > 0 ? Math.round((baseSalary / daysInMonth) * overtimeDays) : 0;
      const contractualBasic = Math.round(baseSalary * 0.50);
      const contractualHra = Math.round(baseSalary * 0.35);
      const contractualConveyance = Math.round(baseSalary * 0.15);

      const earnedBasic = Math.round(earnedGrossSalary * 0.50);
      const earnedHra = Math.round(earnedGrossSalary * 0.35);
      const earnedConveyance = Math.round(earnedGrossSalary * 0.15);

      // Salary Structure Capping & Eligibility Rules
      let pfCapVal: number | null = null;
      let esiCapVal: number | null = null;
      let pfEligibleByRule = true;
      let esiEligibleByRule = true;

      if (emp.salaryAssignments?.[0]?.salaryStructure) {
        try {
          const comps = typeof emp.salaryAssignments[0].salaryStructure.components === 'string'
            ? JSON.parse(emp.salaryAssignments[0].salaryStructure.components)
            : emp.salaryAssignments[0].salaryStructure.components;
          const pfComp = comps?.find((c: any) => c.name?.toUpperCase() === 'PF');
          const esiComp = comps?.find((c: any) => c.name?.toUpperCase() === 'ESI');

          if (pfComp) {
            pfCapVal = pfComp.capLimit || pfComp.conditionThreshold || null;
            if (pfComp.hasEligibility && pfComp.eligibilityThreshold != null && pfComp.eligibilityThreshold > 0) {
              const eligBase = (!pfComp.eligibilityBase || pfComp.eligibilityBase === 'Gross') ? earnedGrossSalary : earnedBasic;
              const op = pfComp.eligibilityOperator || 'lte';
              pfEligibleByRule = (op === 'lte') ? (eligBase <= pfComp.eligibilityThreshold) : (eligBase >= pfComp.eligibilityThreshold);
            }
          }

          if (esiComp) {
            esiCapVal = esiComp.capLimit || esiComp.conditionThreshold || null;
            if (esiComp.hasEligibility && esiComp.eligibilityThreshold != null && esiComp.eligibilityThreshold > 0) {
              const eligBase = (!esiComp.eligibilityBase || esiComp.eligibilityBase === 'Gross') ? earnedGrossSalary : earnedBasic;
              const op = esiComp.eligibilityOperator || 'lte';
              esiEligibleByRule = (op === 'lte') ? (eligBase <= esiComp.eligibilityThreshold) : (eligBase >= esiComp.eligibilityThreshold);
            }
          }
        } catch(e) {}
      }

      const isPfEligible = emp.pfEligible !== false && pfEligibleByRule;
      const isEsiEligible = emp.esiEligible !== false && esiEligibleByRule;
      const pfRate = isPfEligible ? (emp.pfPercentage != null ? emp.pfPercentage : 24) : 0;
      const esiRate = isEsiEligible ? (emp.esiPercentage != null ? emp.esiPercentage : 4) : 0;

      let pfBase = earnedBasic;
      if (pfCapVal && pfCapVal > 0) pfBase = Math.min(pfBase, pfCapVal);
      let esiBase = earnedGrossSalary;
      if (esiCapVal && esiCapVal > 0) esiBase = Math.min(esiBase, esiCapVal);

      const pfDeduction = isPfEligible ? Math.round((pfBase * pfRate) / 100) : 0;
      const esiDeduction = isEsiEligible ? Math.round((esiBase * esiRate) / 100) : 0;
      const totalEarnedSalary = Math.max(0, earnedGrossSalary - pfDeduction - esiDeduction);

      // Travel Logs
      const empTravelLogs = travelLogs.filter(t => t.employeeId === emp.id);
      const travelKmAdded = parseFloat(empTravelLogs.reduce((sum, t) => sum + (t.totalKm || 0), 0).toFixed(2));
      const approvedLogs = empTravelLogs.filter(t => t.workflowStatus === 'COMPLETED' || t.workflowStatus === 'HR_APPROVED');
      const travelKmApproved = parseFloat(approvedLogs.reduce((sum, t) => sum + (t.totalKm || 0), 0).toFixed(2));
      const perKmRate = resolveEmployeePerKmRate(emp);
      const kmAmount = Math.round(travelKmApproved * perKmRate);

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

      // Total Payment (Includes Earned Salary + Overtime Salary + KM + Travel + Expenses)
      const totalPayment = totalEarnedSalary + overtimeSalary + kmAmount + travelRequestsApproved + expenseClaimsApproved;

      // Advances
      const empAdvances = advanceSalaries.filter(a => a.employeeId === emp.id);
      let advanceReceived = 0;
      let advanceDeduction = 0;
      for (const adv of empAdvances) {
        if (adv.workflowStatus === 'COMPLETED') {
          let appAmt = 0;
          let emiAmt = 0;
          let recAmt = 0;
          try { appAmt = adv.approvedAmount ? parseFloat(decryptJson(adv.approvedAmount) || decrypt(adv.approvedAmount) || '0') : 0; } catch (e) {}
          try { emiAmt = adv.finalEmiAmount ? parseFloat(decryptJson(adv.finalEmiAmount) || decrypt(adv.finalEmiAmount) || '0') : appAmt; } catch (e) {}
          try { recAmt = adv.recoveredAmount ? parseFloat(decryptJson(adv.recoveredAmount) || decrypt(adv.recoveredAmount) || '0') : 0; } catch (e) {}

          const remaining = Math.max(0, appAmt - recAmt);
          advanceReceived += remaining;
          if (!adv.isSettled && remaining > 0) {
            advanceDeduction += Math.min(emiAmt, remaining);
          }
        }
      }
      advanceReceived = Math.round(advanceReceived);
      advanceDeduction = Math.round(advanceDeduction);
      const finalBankTransfer = Math.max(0, totalPayment - advanceDeduction);
      const balanceAdvanceNextMonth = Math.max(0, advanceReceived - advanceDeduction);

      let decryptedAccountNo = '';
      let decryptedIfsc = '';
      try {
        decryptedAccountNo = emp.bankAccountNumber ? (decrypt(emp.bankAccountNumber) || emp.bankAccountNumber) : '';
      } catch(e) { decryptedAccountNo = emp.bankAccountNumber || ''; }
      try {
        decryptedIfsc = emp.bankIfsc ? (decrypt(emp.bankIfsc) || emp.bankIfsc) : '';
      } catch(e) { decryptedIfsc = emp.bankIfsc || ''; }

      const earningsBreakdown: Record<string, number> = {
        'Basic': earnedBasic,
        'HRA': earnedHra,
        'Conveyance': earnedConveyance
      };

      const deductionsBreakdown: Record<string, number> = {
        'PF': pfDeduction,
        'ESI': esiDeduction
      };

      return {
        employeeId: emp.id,
        employeeCode: emp.employeeCode || 'N/A',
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
        totalMonthDays: daysInMonth,
        sundayAndHolidays: cal.sundayAndHolidays,
        workingDaysInMonth: cal.workingDaysInMonth,
        actualPresentDays,
        salaryCalculationDays: standardSalaryCalculationDays,
        overtimeDays,
        overtimeSalary,
        baseSalary,
        contractualBasic,
        contractualHra,
        contractualConveyance,
        earnedGrossSalary,
        earnedBasic,
        earnedHra,
        earnedConveyance,
        pfDeduction,
        esiDeduction,
        totalEarnedSalary,
        earningsBreakdown,
        deductionsBreakdown,
        travelKmAdded,
        travelKmApproved,
        kmAmount,
        travelAmountApproved: travelRequestsApproved,
        expenseClaimsTotal,
        expenseClaimsApproved,
        totalPayment,
        advanceDeduction,
        finalBankTransfer,
        advanceReceived,
        balanceAdvanceNextMonth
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

router.get('/export-monthly-summary-excel', async (req, res) => {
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
    const cleanCompanyId = typeof companyId === 'string' && companyId.trim() !== '' ? companyId.trim() : undefined;
    const cleanOfficeId = typeof officeId === 'string' && officeId.trim() !== '' ? officeId.trim() : undefined;

    await exportSalarySheet({
      tenantId,
      month: monthStr,
      companyId: cleanCompanyId,
      officeId: cleanOfficeId,
      res
    });
  } catch (error: any) {
    console.error('Failed to export monthly summary excel:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to export monthly summary excel' });
  }
});

export default router;
