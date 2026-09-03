import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions } from '../../middleware/rbac';
import { sendSuccess } from '../../utils/response';
import prisma from '../../config/database';

const router = Router();
router.use(authenticate, loadPermissions);

router.get('/stats', async (req, res) => {
  const tenantId = req.user!.tenantId;
  const { timeFilter, companyId, officeId, month } = req.query; // 'all', 'week', 'month', 'quarter'

  const now = new Date();
  let startDate = new Date(0); // Epoch for 'all'
  let endDate = new Date(now.getFullYear() + 10, 0, 1); // Way in the future

  if (month) {
    // month is "YYYY-MM"
    const [yearStr, monthStr] = (month as string).split('-');
    const mYear = parseInt(yearStr, 10);
    const mMonth = parseInt(monthStr, 10) - 1; // 0-indexed
    startDate = new Date(mYear, mMonth, 1);
    endDate = new Date(mYear, mMonth + 1, 0, 23, 59, 59, 999);
  } else if (timeFilter === 'week') {
    startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    endDate = now;
  } else if (timeFilter === 'month') {
    startDate = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
    endDate = now;
  } else if (timeFilter === 'quarter') {
    startDate = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate());
    endDate = now;
  } else {
    endDate = now;
  }

  const isSuperUser = (req as any).permissions?.roles?.some((r: any) => r.isSuperHR || r.scope === 'TENANT' || r.roleName === 'Admin' || r.roleName === 'CEO');

  const employeeFilter: any = {};
  if (companyId) employeeFilter.companyId = companyId as string;
  if (officeId) employeeFilter.officeId = officeId as string;

  let rbacEmployeeWhere: any = null;

  try {
    if (!isSuperUser) {
      const currentUserEmployee = await prisma.employee.findUnique({
        where: { userId: req.user!.userId },
        select: { id: true }
      });
      if (currentUserEmployee) {
        rbacEmployeeWhere = {
          OR: [
            { id: currentUserEmployee.id },
            { reportingManagerId: currentUserEmployee.id }
          ]
        };
      } else {
        rbacEmployeeWhere = { id: 'NO_ACCESS' };
      }
      Object.assign(employeeFilter, rbacEmployeeWhere);
    }

    // Basic Counts
    const activeEmployeesWhere: any = { tenantId, isActive: true };
    if (companyId) activeEmployeesWhere.companyId = companyId as string;
    if (officeId) activeEmployeesWhere.officeId = officeId as string;
    if (rbacEmployeeWhere) {
      Object.assign(activeEmployeesWhere, rbacEmployeeWhere);
    }
    
    const totalEmployees = await prisma.employee.count({ where: activeEmployeesWhere });
    
    // Attendance Stats
    const attendances = await prisma.attendance.findMany({
      where: { 
        tenantId, 
        date: { gte: startDate, lte: endDate },
        ...(Object.keys(employeeFilter).length > 0 && { employee: employeeFilter })
      }
    });
    
    const uniqueDays = new Set(attendances.map(a => a.date.toISOString().split('T')[0])).size || 1;
    const present = attendances.filter(a => (a.status as string) === 'PRESENT' || (a.status as string) === 'HALF_DAY').length;
    const absent = attendances.filter(a => (a.status as string) === 'ABSENT').length;
    const late = attendances.filter(a => (a.status as string) === 'LATE' || (a.lateMinutes || 0) > 0).length;
    const avgDailyAttendance = Math.round(present / uniqueDays);

    // Target Date Attendance (for today's quick stats)
    const getISTDateMidnight = () => {
      const istTime = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
      const todayStr = `${istTime.getFullYear()}-${String(istTime.getMonth() + 1).padStart(2, '0')}-${String(istTime.getDate()).padStart(2, '0')}`;
      return new Date(todayStr + "T00:00:00Z");
    };

    const attendanceDateStr = req.query.attendanceDate as string;
    let targetDate = getISTDateMidnight();
    
    if (attendanceDateStr) {
      const parts = attendanceDateStr.split('-');
      if (parts.length === 3) {
        targetDate = new Date(`${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}T00:00:00Z`);
      }
    }

    const targetDateAttendances = await prisma.attendance.findMany({
      where: { 
        tenantId, 
        date: targetDate,
        ...(Object.keys(employeeFilter).length > 0 && { employee: employeeFilter })
      }
    });

    const targetHoliday = await prisma.holiday.findFirst({
      where: { tenantId, date: targetDate }
    });

    const leavesToday = await prisma.leaveApplication.findMany({
      where: {
        tenantId,
        workflowStatus: { in: ['HR_APPROVED', 'COMPLETED'] },
        startDate: { lte: targetDate },
        endDate: { gte: targetDate },
        ...(Object.keys(employeeFilter).length > 0 && { employee: employeeFilter })
      }
    });
    const employeesOnLeaveIds = new Set(leavesToday.map(l => l.employeeId));
    const todayOnLeave = employeesOnLeaveIds.size;

    const travelsToday = await prisma.travelRequest.findMany({
      where: {
        tenantId,
        workflowStatus: { in: ['HR_APPROVED', 'COMPLETED'] },
        travelStartDate: { lte: targetDate },
        travelEndDate: { gte: targetDate },
        ...(Object.keys(employeeFilter).length > 0 && { employee: employeeFilter })
      }
    });
    const employeesOnTravelIds = new Set(travelsToday.map(t => t.employeeId));
    const todayOnTravel = employeesOnTravelIds.size;

    const travelLogsToday = await prisma.travelLog.findMany({
      where: {
        tenantId,
        date: targetDate,
        ...(Object.keys(employeeFilter).length > 0 && { employee: employeeFilter })
      }
    });
    const todayTravelLogs = travelLogsToday.length;

    const todayPresent = targetDateAttendances.filter(a => (a.status as string) === 'PRESENT' || (a.status as string) === 'HALF_DAY').length;
    const todayLate = targetDateAttendances.filter(a => (a.lateMinutes || 0) > 0).length;
    const explicitAbsent = targetDateAttendances.filter(a => (a.status as string) === 'ABSENT').length;

    const activeEmployees = await prisma.employee.findMany({ where: activeEmployeesWhere, select: { id: true } });
    const activeEmployeesCount = activeEmployees.length;
    const employeesWithRecordsIds = new Set(targetDateAttendances.map(a => a.employeeId));
    
    let missingCount = 0;
    if (!targetHoliday) {
      missingCount = activeEmployees.filter(emp => !employeesWithRecordsIds.has(emp.id) && !employeesOnLeaveIds.has(emp.id)).length;
    }
    const todayAbsent = explicitAbsent + missingCount;

    // Leave Stats
    const leaves = await prisma.leaveApplication.findMany({
      where: { 
        tenantId, 
        createdAt: { gte: startDate, lte: endDate },
        ...(Object.keys(employeeFilter).length > 0 && { employee: employeeFilter })
      }
    });
    const pendingLeaves = leaves.filter(l => l.workflowStatus === 'SUBMITTED' || l.workflowStatus === 'RM_APPROVED').length;
    const approvedLeaves = leaves.filter(l => l.workflowStatus === 'HR_APPROVED' || l.workflowStatus === 'COMPLETED').length;
    const rejectedLeaves = leaves.filter(l => l.workflowStatus === 'REJECTED').length;

    // Travel Stats
    const travelReqs = await prisma.travelRequest.findMany({
      where: { 
        tenantId, 
        createdAt: { gte: startDate, lte: endDate },
        ...(Object.keys(employeeFilter).length > 0 && { employee: employeeFilter })
      }
    });
    const pendingTravels = travelReqs.filter(t => t.workflowStatus === 'SUBMITTED' || t.workflowStatus === 'RM_APPROVED').length;
    const approvedTravels = travelReqs.filter(t => t.workflowStatus === 'HR_APPROVED' || t.workflowStatus === 'COMPLETED').length;
    const rejectedTravels = travelReqs.filter(t => t.workflowStatus === 'REJECTED').length;

    // Upcoming Holidays
    const upcomingHolidays = await prisma.holiday.findMany({
      where: { tenantId, date: { gte: now } },
      orderBy: { date: 'asc' },
      take: 3
    });

    // Expense Stats
    const expenses = await prisma.expenseClaim.findMany({
      where: { 
        tenantId, 
        createdAt: { gte: startDate, lte: endDate },
        ...(Object.keys(employeeFilter).length > 0 && { employee: employeeFilter })
      }
    });
    const pendingExpenses = expenses.filter(e => e.workflowStatus !== 'COMPLETED' && e.workflowStatus !== 'REJECTED').length;
    const approvedExpenses = expenses.filter(e => e.workflowStatus === 'COMPLETED').length;
    const totalExpensePayout = expenses
      .filter(e => e.workflowStatus === 'COMPLETED')
      .reduce((sum, e) => sum + (e.approvedAmount || e.totalAmount || 0), 0);

    // Payroll Stats (payroll run relation to employee isn't direct, so we filter salary slips)
    const payrollRuns = await prisma.payrollRun.findMany({
      where: { tenantId, createdAt: { gte: startDate, lte: endDate } },
      include: { 
        salarySlips: {
          where: {
            ...(Object.keys(employeeFilter).length > 0 && { employee: employeeFilter })
          }
        } 
      }
    });
    
    let totalGross = 0;
    let totalNet = 0;
    let totalDeductions = 0;
    
    payrollRuns.forEach(run => {
      run.salarySlips.forEach(slip => {
        totalGross += parseFloat(slip.grossSalary || '0');
        totalNet += parseFloat(slip.netSalary || '0');
        totalDeductions += parseFloat(slip.totalDeductions || '0');
      });
    });

    // User Leave Balances
    let userLeaveBalances: any[] = [];
    const employee = await prisma.employee.findUnique({ where: { userId: req.user!.userId } });
    if (employee) {
      const currentYear = new Date().getFullYear();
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
          travelLogs: todayTravelLogs,
          isHoliday: !!targetHoliday,
          holidayName: targetHoliday?.name
        }
      },
      leaves: { total: leaves.length, pending: pendingLeaves, approved: approvedLeaves, rejected: rejectedLeaves },
      travelRequests: { total: travelReqs.length, pending: pendingTravels, approved: approvedTravels, rejected: rejectedTravels },
      expenses: { total: expenses.length, pending: pendingExpenses, approved: approvedExpenses, totalPayout: totalExpensePayout },
      payroll: { runs: payrollRuns.length, totalGross, totalNet, totalDeductions },
      upcomingHolidays,
      userLeaveBalances
    });

  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch dashboard stats' });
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

    // Attendance Stats
    const attendances = await prisma.attendance.findMany({
      where: { employeeId: employee.id, date: { gte: startDate, lte: endDate } }
    });
    
    const present = attendances.filter(a => (a.status as string) === 'PRESENT' || (a.status as string) === 'HALF_DAY').length;
    const absent = attendances.filter(a => (a.status as string) === 'ABSENT').length;
    const late = attendances.filter(a => (a.lateMinutes || 0) > 0).length;

    // Leave Stats
    const leaves = await prisma.leaveApplication.findMany({
      where: { employeeId: employee.id, startDate: { gte: startDate, lte: endDate } }
    });
    const approvedLeaves = leaves.filter(l => l.workflowStatus === 'HR_APPROVED' || l.workflowStatus === 'COMPLETED').length;

    // Upcoming Holidays for the selected timeframe
    const upcomingHolidays = await prisma.holiday.findMany({
      where: { tenantId, date: { gte: now, lte: endDate } },
      orderBy: { date: 'asc' }
    });

    sendSuccess(res, {
      attendance: {
        present,
        absent,
        late
      },
      leaves: {
        approved: approvedLeaves
      },
      upcomingHolidays
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch personal stats' });
  }
});

export default router;
