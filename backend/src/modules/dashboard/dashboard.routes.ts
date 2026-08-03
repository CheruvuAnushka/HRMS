import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions } from '../../middleware/rbac';
import { sendSuccess } from '../../utils/response';
import prisma from '../../config/database';

const router = Router();
router.use(authenticate, loadPermissions);

router.get('/stats', async (req, res) => {
  const tenantId = req.user!.tenantId;
  const { timeFilter } = req.query; // 'all', 'week', 'month', 'quarter'

  const now = new Date();
  let startDate = new Date(0); // Epoch for 'all'

  if (timeFilter === 'week') {
    startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else if (timeFilter === 'month') {
    startDate = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
  } else if (timeFilter === 'quarter') {
    startDate = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate());
  }

  try {
    // Basic Counts
    const totalEmployees = await prisma.employee.count({ where: { tenantId, isActive: true } });
    
    // Attendance Stats
    const attendances = await prisma.attendance.findMany({
      where: { tenantId, date: { gte: startDate } }
    });
    
    // Unique days in the attendance dataset for average calculation
    const uniqueDays = new Set(attendances.map(a => a.date.toISOString().split('T')[0])).size || 1;
    const present = attendances.filter(a => (a.status as string) === 'PRESENT').length;
    const absent = attendances.filter(a => (a.status as string) === 'ABSENT').length;
    const late = attendances.filter(a => (a.status as string) === 'LATE').length;
    const avgDailyAttendance = Math.round(present / uniqueDays);

    // Target Date Attendance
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
      where: { tenantId, date: targetDate }
    });

    // Check if targetDate is a holiday
    const targetHoliday = await prisma.holiday.findFirst({
      where: { tenantId, date: targetDate }
    });

    // Check approved leaves for the target date
    const leavesToday = await prisma.leaveApplication.findMany({
      where: {
        tenantId,
        workflowStatus: { in: ['HR_APPROVED', 'COMPLETED'] },
        startDate: { lte: targetDate },
        endDate: { gte: targetDate }
      }
    });
    const employeesOnLeaveIds = new Set(leavesToday.map(l => l.employeeId));
    const todayOnLeave = employeesOnLeaveIds.size;

    const todayPresent = targetDateAttendances.filter(a => (a.status as string) === 'PRESENT' || (a.status as string) === 'HALF_DAY').length;
    const todayLate = targetDateAttendances.filter(a => (a.lateMinutes || 0) > 0).length;

    const explicitAbsent = targetDateAttendances.filter(a => (a.status as string) === 'ABSENT').length;

    // Dynamically calculate missing / not checked in
    const activeEmployees = await prisma.employee.findMany({ where: { tenantId, isActive: true }, select: { id: true } });
    const activeEmployeesCount = activeEmployees.length;
    const employeesWithRecordsIds = new Set(targetDateAttendances.map(a => a.employeeId));
    
    let missingCount = 0;
    if (!targetHoliday) {
      missingCount = activeEmployees.filter(emp => !employeesWithRecordsIds.has(emp.id) && !employeesOnLeaveIds.has(emp.id)).length;
    }
    const todayAbsent = explicitAbsent + missingCount;

    // Leave Stats
    const leaves = await prisma.leaveApplication.findMany({
      where: { tenantId, createdAt: { gte: startDate } }
    });
    const pendingLeaves = leaves.filter(l => l.workflowStatus === 'SUBMITTED' || l.workflowStatus === 'RM_APPROVED').length;
    const approvedLeaves = leaves.filter(l => l.workflowStatus === 'HR_APPROVED' || l.workflowStatus === 'COMPLETED').length;
    const rejectedLeaves = leaves.filter(l => l.workflowStatus === 'REJECTED').length;

    // Upcoming Holidays
    const upcomingHolidays = await prisma.holiday.findMany({
      where: { tenantId, date: { gte: now } },
      orderBy: { date: 'asc' },
      take: 3
    });

    // Expense Stats
    const expenses = await prisma.expenseClaim.findMany({
      where: { tenantId, createdAt: { gte: startDate } }
    });
    const pendingExpenses = expenses.filter(e => e.workflowStatus !== 'COMPLETED' && e.workflowStatus !== 'REJECTED').length;
    const approvedExpenses = expenses.filter(e => e.workflowStatus === 'COMPLETED').length;
    const totalExpensePayout = expenses
      .filter(e => e.workflowStatus === 'COMPLETED')
      .reduce((sum, e) => sum + (e.approvedAmount || e.totalAmount || 0), 0);

    // Payroll Stats
    const payrollRuns = await prisma.payrollRun.findMany({
      where: { tenantId, createdAt: { gte: startDate } },
      include: { salarySlips: true }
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
          isHoliday: !!targetHoliday,
          holidayName: targetHoliday?.name
        }
      },
      leaves: { total: leaves.length, pending: pendingLeaves, approved: approvedLeaves, rejected: rejectedLeaves },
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
