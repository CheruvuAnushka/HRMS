import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import prisma from '../../config/database';
import { z } from 'zod';
import { validateApprovalPermissions } from '../../utils/approval';

const router = Router();
router.use(authenticate, loadPermissions);

// ─── LEAVE TYPES ─────────────────────────────

const createLeaveTypeSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(1).max(20),
  maxDaysPerYear: z.number().int().positive().optional(),
  isCarryForward: z.boolean().optional(),
  maxCarryForward: z.number().int().optional(),
  isCompOff: z.boolean().optional(),
});

router.get('/types', async (req, res) => {
  const types = await prisma.leaveType.findMany({
    where: { tenantId: req.user!.tenantId, isActive: true },
    orderBy: { name: 'asc' },
  });
  sendSuccess(res, types);
});

router.post('/types', requirePermission('leave:manage'), validate(createLeaveTypeSchema), async (req, res) => {
  const type = await prisma.leaveType.create({
    data: { tenantId: req.user!.tenantId, ...req.body },
  });
  sendCreated(res, type);
});

router.put('/types/:id', requirePermission('leave:manage'), async (req, res) => {
  const type = await prisma.leaveType.update({
    where: { id: req.params.id },
    data: req.body,
  });
  sendSuccess(res, type);
});

// ─── LEAVE ALLOCATIONS ──────────────────────

const allocateLeaveSchema = z.object({
  employeeId: z.string().min(1),
  leaveTypeId: z.string().min(1),
  year: z.number().int(),
  allocated: z.number().positive(),
  carriedOver: z.number().min(0).optional(),
});

router.get('/allocations', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) where.employeeId = req.query.employeeId;
  if (req.query.year) where.year = parseInt(req.query.year as string);

  const perms = (req as any).permissions;
  if (!perms.isSuperHR && !perms.tenantScoped) {
    const currentUserEmployee = await prisma.employee.findUnique({
      where: { userId: req.user!.userId },
      select: { id: true }
    });
    if (currentUserEmployee) {
       where.employee = { OR: [{ id: currentUserEmployee.id }, { reportingManagerId: currentUserEmployee.id }] };
    } else {
       where.employeeId = 'NO_ACCESS';
    }
  }

  const [data, total] = await Promise.all([
    prisma.leaveAllocation.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
        leaveType: { select: { id: true, name: true, code: true } },
      },
    }),
    prisma.leaveAllocation.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

router.post('/allocations', requirePermission('leave:manage'), validate(allocateLeaveSchema), async (req, res) => {
  const { allocated, carriedOver = 0, ...rest } = req.body;
  const allocation = await prisma.leaveAllocation.upsert({
    where: {
      employeeId_leaveTypeId_year: {
        employeeId: rest.employeeId,
        leaveTypeId: rest.leaveTypeId,
        year: rest.year,
      },
    },
    create: {
      tenantId: req.user!.tenantId,
      ...rest,
      allocated,
      carriedOver,
      balance: allocated + carriedOver,
    },
    update: { allocated, carriedOver, balance: allocated + carriedOver },
  });
  sendCreated(res, allocation);
});

// ─── LEAVE APPLICATIONS ─────────────────────

const applyLeaveSchema = z.object({
  leaveTypeId: z.string().min(1),
  startDate: z.string(),
  endDate: z.string(),
  totalDays: z.number().positive(),
  leaveUnit: z.enum(['FULL_DAY', 'FIRST_HALF', 'SECOND_HALF']).optional(),
  reason: z.string().optional(),
});

router.get('/applications', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) where.employeeId = req.query.employeeId;
  if (req.query.status) where.workflowStatus = req.query.status;

  const perms = (req as any).permissions;
  if (!perms.isSuperHR && !perms.tenantScoped) {
    const currentUserEmployee = await prisma.employee.findUnique({
      where: { userId: req.user!.userId },
      select: { id: true }
    });
    if (currentUserEmployee) {
       where.employee = { OR: [{ id: currentUserEmployee.id }, { reportingManagerId: currentUserEmployee.id }] };
    } else {
       where.employeeId = 'NO_ACCESS';
    }
  }

  const [data, total] = await Promise.all([
    prisma.leaveApplication.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { createdAt: 'desc' },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
        leaveType: { select: { id: true, name: true, code: true } },
      },
    }),
    prisma.leaveApplication.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

router.post('/applications', validate(applyLeaveSchema), async (req, res) => {
  // Get employee for the current user
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });

  if (!employee) {
    return res.status(400).json({ success: false, message: 'No employee record found for this user' });
  }

  const application = await prisma.leaveApplication.create({
    data: {
      tenantId: req.user!.tenantId,
      employeeId: employee.id,
      leaveTypeId: req.body.leaveTypeId,
      startDate: new Date(req.body.startDate),
      endDate: new Date(req.body.endDate),
      totalDays: req.body.totalDays,
      leaveUnit: req.body.leaveUnit || 'FULL_DAY',
      reason: req.body.reason,
      workflowStatus: 'SUBMITTED',
    },
    include: {
      leaveType: true,
    },
  });
  sendCreated(res, application);
});

// Update leave application status (approve/reject)
router.put('/applications/:id/status', async (req, res) => {
  const app = await prisma.leaveApplication.findUnique({ 
    where: { id: req.params.id },
    include: { leaveType: true, employee: true }
  });
  
  if (!app) return res.status(404).json({ success: false, message: 'Leave application not found' });

  // Load current user employee
  const currentUserEmployee = await prisma.employee.findUnique({
    where: { userId: req.user!.userId },
    select: { id: true }
  });

  // Validate approval permissions
  const perms = (req as any).permissions;
  const { isHR } = validateApprovalPermissions(
    perms,
    currentUserEmployee,
    app.employeeId,
    app.employee.reportingManagerId,
    'leave:approve'
  );

  // Payroll Lock Check
  const startMonth = app.startDate.getFullYear() + '-' + String(app.startDate.getMonth() + 1).padStart(2, '0');
  const endMonth = app.endDate.getFullYear() + '-' + String(app.endDate.getMonth() + 1).padStart(2, '0');
  
  const payrollLock = await prisma.payrollRun.findFirst({
    where: { 
      tenantId: req.user!.tenantId, 
      month: { in: [startMonth, endMonth] }, 
      status: 'COMPLETED' 
    }
  });

  if (payrollLock) {
    return res.status(400).json({ success: false, message: 'Payroll for the requested period is already processed. Cannot modify leave status.' });
  }

  const status = req.body.status || req.body.workflowStatus;
  const rejectionReason = req.body.rejectionReason;
  const data: any = {};

  if (status === 'REJECTED') {
    data.workflowStatus = 'REJECTED';
    data.rejectedBy = req.user!.userId;
    data.rejectedAt = new Date();
    data.rejectionReason = rejectionReason;
  } else if (status === 'APPROVED' || status === 'HR_APPROVED' || status === 'RM_APPROVED') {
    if (isHR) {
      data.workflowStatus = 'HR_APPROVED';
      data.approvedBy = req.user!.userId;
      data.approvedAt = new Date();
    } else {
      data.workflowStatus = 'RM_APPROVED';
      data.approvedBy = req.user!.userId;
      data.approvedAt = new Date();
    }
  } else {
    data.workflowStatus = status;
  }

  // Process balances on HR_APPROVED
  if (data.workflowStatus === 'HR_APPROVED') {
    if (app.leaveType) {
      const type = app.leaveType;
      const year = new Date(app.startDate).getFullYear();
      
      if (type.isCompOff) {
          // Compensatory Off INCREASES the balance of standard paid leave
          const standardLeave = await prisma.leaveType.findFirst({
              where: { tenantId: req.user!.tenantId, isCompOff: false, code: { not: 'LWP' } }
          });
          if (standardLeave) {
              await prisma.leaveAllocation.updateMany({
                where: { employeeId: app.employeeId, leaveTypeId: standardLeave.id, year },
                data: {
                  allocated: { increment: app.totalDays },
                  balance: { increment: app.totalDays },
                },
              });
          }
      } else {
          if (type.code !== 'LWP') {
            // Paid Leave (Decrease balance)
            await prisma.leaveAllocation.updateMany({
              where: { employeeId: app.employeeId, leaveTypeId: app.leaveTypeId, year },
              data: {
                used: { increment: app.totalDays },
                balance: { decrement: app.totalDays },
              },
            });
          }
          
          // Retrospective Attendance Update (Only for non-CompOff leaves)
          // Find any ABSENT attendances in the date range and update to ON_LEAVE
          await prisma.attendance.updateMany({
            where: {
              employeeId: app.employeeId,
              date: { gte: app.startDate, lte: app.endDate },
              status: 'ABSENT'
            },
            data: {
              status: 'ON_LEAVE',
              remarks: 'Auto-updated via approved leave'
            }
          });
      }
    }
  }

  const updated = await prisma.leaveApplication.update({
    where: { id: req.params.id },
    data,
    include: {
      employee: { select: { id: true, firstName: true, lastName: true } },
      leaveType: true,
    },
  });
  sendSuccess(res, updated);
});

// Get my leave balance
router.get('/my-balance', async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });
  if (!employee) return sendSuccess(res, []);

  const year = parseInt(req.query.year as string) || new Date().getFullYear();
  const balances = await prisma.leaveAllocation.findMany({
    where: { employeeId: employee.id, year },
    include: { leaveType: { select: { id: true, name: true, code: true } } },
  });
  sendSuccess(res, balances);
});

// Get my leave applications
router.get('/applications/my', async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });
  if (!employee) return sendSuccess(res, []);

  const data = await prisma.leaveApplication.findMany({
    where: { employeeId: employee.id },
    orderBy: { createdAt: 'desc' },
    include: {
      leaveType: { select: { id: true, name: true, code: true } },
    },
  });
  sendSuccess(res, data);
});

// Get team leave applications (reportees + HR sees all)
router.get('/applications/team', async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });

  const userRoles = await prisma.userRole.findMany({
    where: { userId: req.user!.userId },
    include: { role: true },
  });
  const isHR = userRoles.some(ur => ur.role.isSuperHR || ur.role.name === 'HR Manager');

  const where: any = { tenantId: req.user!.tenantId };
  if (!isHR && employee) {
    where.employee = { reportingManagerId: employee.id };
  }
  if (req.query.status) where.workflowStatus = req.query.status;

  const data = await prisma.leaveApplication.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, department: { select: { name: true } } } },
      leaveType: { select: { id: true, name: true, code: true } },
    },
  });
  sendSuccess(res, data);
});

// Get single leave application detail
router.get('/applications/:id', async (req, res) => {
  const application = await prisma.leaveApplication.findUnique({
    where: { id: req.params.id },
    include: {
      employee: {
        select: {
          id: true, firstName: true, lastName: true, employeeCode: true,
          department: { select: { name: true } },
          office: { select: { name: true } },
        },
      },
      leaveType: { select: { id: true, name: true, code: true } },
    },
  });
  if (!application) return res.status(404).json({ success: false, message: 'Application not found' });
  sendSuccess(res, application);
});

export default router;
