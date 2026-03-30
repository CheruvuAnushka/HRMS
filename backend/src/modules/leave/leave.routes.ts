import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import prisma from '../../config/database';
import { z } from 'zod';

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
  employeeId: z.string().uuid(),
  leaveTypeId: z.string().uuid(),
  year: z.number().int(),
  allocated: z.number().positive(),
  carriedOver: z.number().min(0).optional(),
});

router.get('/allocations', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) where.employeeId = req.query.employeeId;
  if (req.query.year) where.year = parseInt(req.query.year as string);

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
  leaveTypeId: z.string().uuid(),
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
router.put('/applications/:id/status', requirePermission('leave:approve'), async (req, res) => {
  const { status, rejectionReason } = req.body;
  const data: any = { workflowStatus: status };

  if (status === 'REJECTED') {
    data.rejectedBy = req.user!.userId;
    data.rejectedAt = new Date();
    data.rejectionReason = rejectionReason;
  } else {
    data.approvedBy = req.user!.userId;
    data.approvedAt = new Date();
  }

  // If completed, deduct from balance
  if (status === 'COMPLETED' || status === 'HR_APPROVED') {
    const app = await prisma.leaveApplication.findUnique({ where: { id: req.params.id } });
    if (app) {
      const year = new Date(app.startDate).getFullYear();
      await prisma.leaveAllocation.updateMany({
        where: { employeeId: app.employeeId, leaveTypeId: app.leaveTypeId, year },
        data: {
          used: { increment: app.totalDays },
          balance: { decrement: app.totalDays },
        },
      });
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

export default router;
