import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions } from '../../middleware/rbac';
import { sendSuccess } from '../../utils/response';
import prisma from '../../config/database';

const router = Router();
router.use(authenticate, loadPermissions);

// ─── ATTENDANCE SUMMARY REPORT ──────────────
// Aggregates attendance status counts for a given month
// Scoped: tenant admins see all, managers see reportees only

router.get('/attendance-summary', async (req, res) => {
  const tenantId = req.user!.tenantId;
  const month = (req.query.month as string) || (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
  })();

  const [year, m] = month.split('-').map(Number);
  const startDate = new Date(Date.UTC(year, m - 1, 1));
  const endDate = new Date(Date.UTC(year, m, 0));

  // Scope: determine if manager/HR/admin
  const perms = (req as any).permissions;
  const where: any = {
    tenantId,
    date: { gte: startDate, lte: endDate },
  };

  if (!perms.isSuperHR && !perms.tenantScoped) {
    const currentEmp = await prisma.employee.findFirst({
      where: { userId: req.user!.userId, tenantId },
      select: { id: true }
    });
    if (currentEmp) {
      where.employee = { OR: [{ id: currentEmp.id }, { reportingManagerId: currentEmp.id }] };
    } else {
      where.employeeId = 'NO_ACCESS';
    }
  }

  const records = await prisma.attendance.findMany({
    where,
    select: { status: true, date: true, workingHours: true, lateMinutes: true },
  });

  // Aggregate by status
  const statusCounts: Record<string, number> = {};
  let totalHours = 0;
  let totalLateMinutes = 0;
  let lateCount = 0;

  for (const r of records) {
    statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
    totalHours += r.workingHours || 0;
    if (r.lateMinutes && r.lateMinutes > 0) {
      totalLateMinutes += r.lateMinutes;
      lateCount++;
    }
  }

  // Aggregate by day for the chart
  const dayMap: Record<string, { present: number; absent: number; halfDay: number; leave: number }> = {};
  for (const r of records) {
    const dayKey = new Date(r.date).toISOString().split('T')[0];
    if (!dayMap[dayKey]) dayMap[dayKey] = { present: 0, absent: 0, halfDay: 0, leave: 0 };
    if (r.status === 'PRESENT') dayMap[dayKey].present++;
    else if (r.status === 'ABSENT') dayMap[dayKey].absent++;
    else if (r.status === 'HALF_DAY') dayMap[dayKey].halfDay++;
    else if (r.status === 'ON_LEAVE') dayMap[dayKey].leave++;
  }

  const dailyBreakdown = Object.entries(dayMap)
    .map(([date, counts]) => ({ date, ...counts }))
    .sort((a, b) => a.date.localeCompare(b.date));

  sendSuccess(res, {
    month,
    totalRecords: records.length,
    statusCounts,
    totalHours: Math.round(totalHours * 100) / 100,
    averageHours: records.length > 0 ? Math.round((totalHours / records.length) * 100) / 100 : 0,
    lateCount,
    totalLateMinutes,
    dailyBreakdown,
  });
});

// ─── LEAVE SUMMARY REPORT ───────────────────

router.get('/leave-summary', async (req, res) => {
  const tenantId = req.user!.tenantId;
  const year = parseInt(req.query.year as string) || new Date().getFullYear();

  const perms = (req as any).permissions;
  const where: any = {
    tenantId,
    startDate: { gte: new Date(year, 0, 1) },
    endDate: { lte: new Date(year, 11, 31) },
  };

  if (!perms.isSuperHR && !perms.tenantScoped) {
    const currentEmp = await prisma.employee.findFirst({
      where: { userId: req.user!.userId, tenantId },
      select: { id: true },
    });
    if (currentEmp) {
      where.employee = { OR: [{ id: currentEmp.id }, { reportingManagerId: currentEmp.id }] };
    } else {
      where.employeeId = 'NO_ACCESS';
    }
  }

  const applications = await prisma.leaveApplication.findMany({
    where,
    select: {
      totalDays: true,
      workflowStatus: true,
      startDate: true,
      leaveType: { select: { name: true, code: true } },
    },
  });

  // By type
  const byType: Record<string, { total: number; approved: number; rejected: number; pending: number }> = {};
  const monthlyTrend: Record<string, number> = {};

  for (const app of applications) {
    const key = app.leaveType?.name || 'Other';
    if (!byType[key]) byType[key] = { total: 0, approved: 0, rejected: 0, pending: 0 };
    byType[key].total += app.totalDays || 0;

    if (app.workflowStatus === 'COMPLETED' || app.workflowStatus === 'RM_APPROVED') {
      byType[key].approved += app.totalDays || 0;
    } else if (app.workflowStatus === 'REJECTED') {
      byType[key].rejected += app.totalDays || 0;
    } else {
      byType[key].pending += app.totalDays || 0;
    }

    // Monthly trend
    const monthKey = `${new Date(app.startDate).getFullYear()}-${String(new Date(app.startDate).getMonth() + 1).padStart(2, '0')}`;
    monthlyTrend[monthKey] = (monthlyTrend[monthKey] || 0) + (app.totalDays || 0);
  }

  const totalDays = applications.reduce((acc, a) => acc + (a.totalDays || 0), 0);
  const approvedApps = applications.filter(a => a.workflowStatus === 'COMPLETED' || a.workflowStatus === 'RM_APPROVED');
  const rejectedApps = applications.filter(a => a.workflowStatus === 'REJECTED');

  const monthlyData = Object.entries(monthlyTrend)
    .map(([month, days]) => ({ month, days }))
    .sort((a, b) => a.month.localeCompare(b.month));

  sendSuccess(res, {
    year,
    totalApplications: applications.length,
    totalDays,
    approvedDays: approvedApps.reduce((acc, a) => acc + (a.totalDays || 0), 0),
    rejectedDays: rejectedApps.reduce((acc, a) => acc + (a.totalDays || 0), 0),
    byType,
    monthlyData,
  });
});

// ─── HEADCOUNT / EMPLOYEE REPORT ────────────

router.get('/headcount', async (req, res) => {
  const tenantId = req.user!.tenantId;

  const perms = (req as any).permissions;
  const where: any = { tenantId };

  if (!perms.isSuperHR && !perms.tenantScoped) {
    if (perms.companyIds?.length) {
      where.office = { companyId: { in: perms.companyIds } };
    } else if (perms.officeIds?.length) {
      where.officeId = { in: perms.officeIds };
    }
  }

  const employees = await prisma.employee.findMany({
    where: { ...where, isActive: true },
    select: {
      status: true,
      employmentType: true,
      department: { select: { name: true } },
      designation: { select: { name: true } },
      gender: true,
    },
  });

  // By department
  const byDept: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  const byType: Record<string, number> = {};
  const byGender: Record<string, number> = {};

  for (const emp of employees) {
    const dept = emp.department?.name || 'Unassigned';
    byDept[dept] = (byDept[dept] || 0) + 1;

    byStatus[emp.status] = (byStatus[emp.status] || 0) + 1;
    byType[emp.employmentType || 'FULL_TIME'] = (byType[emp.employmentType || 'FULL_TIME'] || 0) + 1;
    byGender[emp.gender || 'Not Specified'] = (byGender[emp.gender || 'Not Specified'] || 0) + 1;
  }

  sendSuccess(res, {
    totalEmployees: employees.length,
    byDepartment: Object.entries(byDept).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    byStatus: Object.entries(byStatus).map(([name, count]) => ({ name, count })),
    byEmploymentType: Object.entries(byType).map(([name, count]) => ({ name, count })),
    byGender: Object.entries(byGender).map(([name, count]) => ({ name, count })),
  });
});

// ─── TEAM ATTENDANCE REPORT (PER-EMPLOYEE) ──
// Reporting managers see their reportees, HR/admins see all

router.get('/team-attendance', async (req, res) => {
  const tenantId = req.user!.tenantId;
  const month = (req.query.month as string) || (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
  })();

  const [year, m] = month.split('-').map(Number);
  const startDate = new Date(Date.UTC(year, m - 1, 1));
  const endDate = new Date(Date.UTC(year, m, 0));

  const perms = (req as any).permissions;

  // Step 1: Get the list of employees this user can see
  const empWhere: any = { tenantId };

  if (!perms.isSuperHR && !perms.tenantScoped) {
    const currentEmp = await prisma.employee.findFirst({
      where: { userId: req.user!.userId, tenantId },
      select: { id: true }
    });
    if (currentEmp) {
      // Show reportees + self
      empWhere.OR = [
        { id: currentEmp.id },
        { reportingManagerId: currentEmp.id },
      ];
    } else {
      return sendSuccess(res, { month, employees: [] });
    }
  }

  const employees = await prisma.employee.findMany({
    where: { ...empWhere, isActive: true },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      employeeCode: true,
      department: { select: { name: true } },
      designation: { select: { name: true } },
    },
    orderBy: { firstName: 'asc' },
  });

  if (employees.length === 0) {
    return sendSuccess(res, { month, employees: [] });
  }

  // Step 2: Get attendance for all these employees for the month
  const empIds = employees.map(e => e.id);

  const attendance = await prisma.attendance.findMany({
    where: {
      employeeId: { in: empIds },
      date: { gte: startDate, lte: endDate },
    },
    select: {
      employeeId: true,
      status: true,
      workingHours: true,
      lateMinutes: true,
      date: true,
      checkInTime: true,
      checkOutTime: true,
    },
  });

  // Step 3: Aggregate per-employee
  const empMap: Record<string, {
    present: number; absent: number; halfDay: number; leave: number;
    totalHours: number; lateCount: number; totalDays: number;
    records: Array<{ date: string; status: string; checkIn: string | null; checkOut: string | null; hours: number | null }>;
  }> = {};

  for (const emp of employees) {
    empMap[emp.id] = { present: 0, absent: 0, halfDay: 0, leave: 0, totalHours: 0, lateCount: 0, totalDays: 0, records: [] };
  }

  for (const att of attendance) {
    const e = empMap[att.employeeId];
    if (!e) continue;
    e.totalDays++;
    if (att.status === 'PRESENT') e.present++;
    else if (att.status === 'ABSENT') e.absent++;
    else if (att.status === 'HALF_DAY') e.halfDay++;
    else if (att.status === 'ON_LEAVE') e.leave++;
    e.totalHours += att.workingHours || 0;
    if (att.lateMinutes && att.lateMinutes > 0) e.lateCount++;
    e.records.push({
      date: att.date.toISOString().split('T')[0],
      status: att.status,
      checkIn: att.checkInTime ? att.checkInTime.toISOString() : null,
      checkOut: att.checkOutTime ? att.checkOutTime.toISOString() : null,
      hours: att.workingHours,
    });
  }

  // Step 4: Build response with employee details
  const result = employees.map(emp => ({
    id: emp.id,
    name: `${emp.firstName} ${emp.lastName}`,
    code: emp.employeeCode,
    department: emp.department?.name || '',
    designation: emp.designation?.name || '',
    ...empMap[emp.id],
    totalHours: Math.round((empMap[emp.id]?.totalHours || 0) * 100) / 100,
    avgHours: empMap[emp.id]?.totalDays > 0
      ? Math.round(((empMap[emp.id]?.totalHours || 0) / empMap[emp.id].totalDays) * 100) / 100
      : 0,
  }));

  sendSuccess(res, { month, employees: result });
});

// ─── TEAM LEAVE REPORT (PER-EMPLOYEE) ───────

router.get('/team-leave', async (req, res) => {
  const tenantId = req.user!.tenantId;
  const year = parseInt(req.query.year as string) || new Date().getFullYear();

  const perms = (req as any).permissions;
  const empWhere: any = { tenantId };

  if (!perms.isSuperHR && !perms.tenantScoped) {
    const currentEmp = await prisma.employee.findFirst({
      where: { userId: req.user!.userId, tenantId },
      select: { id: true }
    });
    if (currentEmp) {
      empWhere.OR = [
        { id: currentEmp.id },
        { reportingManagerId: currentEmp.id },
      ];
    } else {
      return sendSuccess(res, { year, employees: [] });
    }
  }

  const employees = await prisma.employee.findMany({
    where: { ...empWhere, isActive: true },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      employeeCode: true,
      department: { select: { name: true } },
    },
    orderBy: { firstName: 'asc' },
  });

  if (employees.length === 0) {
    return sendSuccess(res, { year, employees: [] });
  }

  const empIds = employees.map(e => e.id);

  const applications = await prisma.leaveApplication.findMany({
    where: {
      employeeId: { in: empIds },
      startDate: { gte: new Date(year, 0, 1) },
      endDate: { lte: new Date(year, 11, 31) },
    },
    select: {
      employeeId: true,
      totalDays: true,
      workflowStatus: true,
      leaveType: { select: { name: true } },
    },
  });

  // Aggregate per-employee
  const empLeaveMap: Record<string, { totalDays: number; approved: number; pending: number; rejected: number }> = {};
  for (const emp of employees) {
    empLeaveMap[emp.id] = { totalDays: 0, approved: 0, pending: 0, rejected: 0 };
  }

  for (const app of applications) {
    const e = empLeaveMap[app.employeeId];
    if (!e) continue;
    const days = app.totalDays || 0;
    e.totalDays += days;
    if (app.workflowStatus === 'COMPLETED' || app.workflowStatus === 'RM_APPROVED') {
      e.approved += days;
    } else if (app.workflowStatus === 'REJECTED') {
      e.rejected += days;
    } else {
      e.pending += days;
    }
  }

  const result = employees.map(emp => ({
    id: emp.id,
    name: `${emp.firstName} ${emp.lastName}`,
    code: emp.employeeCode,
    department: emp.department?.name || '',
    ...empLeaveMap[emp.id],
  }));

  sendSuccess(res, { year, employees: result });
});

export default router;
