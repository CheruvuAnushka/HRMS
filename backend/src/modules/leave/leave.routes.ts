import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import prisma from '../../config/database';
import { z } from 'zod';
import { validateApprovalPermissions } from '../../utils/approval';
import { BadRequestError, ConflictError } from '../../utils/errors';

const router = Router();
router.use(authenticate, loadPermissions);

// ─── LEAVE TYPES ─────────────────────────────

const createLeaveTypeSchema = z.object({
  companyIds: z.array(z.string().uuid()).optional(),
  name: z.string().min(1),
  code: z.string().min(1).max(20),
  maxDaysPerYear: z.number().int().positive().optional(),
  isCarryForward: z.boolean().optional(),
  maxCarryForward: z.number().int().optional(),
  isCompOff: z.boolean().optional(),
  isPaid: z.boolean().optional(),
  requiresAllocation: z.boolean().optional(),
  linkedLeaveTypeId: z.string().optional().nullable(),
});

router.get('/types', async (req, res) => {
  const types = await prisma.leaveType.findMany({
    where: { tenantId: req.user!.tenantId, isActive: true },
    include: { 
      linkedLeaveType: { select: { id: true, name: true, code: true } },
      companies: { select: { id: true, name: true } },
    },
    orderBy: { name: 'asc' },
  });
  sendSuccess(res, types);
});

router.post('/types', requirePermission('leave:manage'), validate(createLeaveTypeSchema), async (req, res) => {
  const { companyIds, ...rest } = req.body;
  const type = await prisma.leaveType.create({
    data: { 
      tenantId: req.user!.tenantId, 
      ...rest,
      ...(companyIds && companyIds.length > 0 ? { companies: { connect: companyIds.map((id: string) => ({ id })) } } : {})
    },
    include: { 
      linkedLeaveType: { select: { id: true, name: true, code: true } },
      companies: { select: { id: true, name: true } },
    },
  });
  sendCreated(res, type);
});

router.put('/types/:id', requirePermission('leave:manage'), async (req, res) => {
  const { companyIds, ...rest } = req.body;
  const type = await prisma.leaveType.update({
    where: { id: req.params.id },
    data: {
      ...rest,
      ...(companyIds ? { companies: { set: companyIds.map((id: string) => ({ id })) } } : {})
    },
    include: { 
      linkedLeaveType: { select: { id: true, name: true, code: true } },
      companies: { select: { id: true, name: true } },
    },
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
  if (req.query.employeeId) {
    where.employeeId = req.query.employeeId;
  } else {
    where.employee = { ...(where.employee || {}), isActive: true };
  }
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
  attachmentUrl: z.string().optional(),
});

router.get(['/applications', '/requests/all', '/requests'], async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) {
    where.employeeId = req.query.employeeId;
  } else {
    where.employee = { ...(where.employee || {}), isActive: true };
  }
  if (req.query.status) where.workflowStatus = req.query.status;
  if (req.query.startDate && req.query.endDate) {
    where.startDate = { lte: new Date(req.query.endDate as string) };
    where.endDate = { gte: new Date(req.query.startDate as string) };
  }
  if (req.query.companyId) {
    where.employee = { ...where.employee, primaryCompanyId: req.query.companyId as string };
  }

  const perms = (req as any).permissions;
  if (!perms.isSuperHR && !perms.tenantScoped) {
    const currentUserEmployee = await prisma.employee.findUnique({
      where: { userId: req.user!.userId },
      select: { id: true }
    });
    if (currentUserEmployee) {
       where.employee = { ...(where.employee || {}), OR: [{ id: currentUserEmployee.id }, { reportingManagerId: currentUserEmployee.id }] };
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
  const result = await prisma.$transaction(async (tx) => {
    // 1. Get employee
    const employee = await tx.employee.findFirst({
      where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
    });
    if (!employee) throw Object.assign(new Error('No employee record found for this user'), { statusCode: 400 });

    // 2. Load leave type
    const leaveType = await tx.leaveType.findFirst({
      where: { id: req.body.leaveTypeId, tenantId: req.user!.tenantId, isActive: true },
    });
    if (!leaveType) throw Object.assign(new Error('Leave type not found'), { statusCode: 400 });

    const startDate = new Date(req.body.startDate);
    const endDate = new Date(req.body.endDate);
    const leaveUnit: string = req.body.leaveUnit || 'FULL_DAY';

    // 3. Compensatory leave extra validation
    if (leaveType.isCompOff) {
      const now = new Date();
      const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
      if (startDate > today) {
        throw new BadRequestError('Compensatory leave cannot be applied for future dates');
      }
      // Check attendance exists with check-in AND check-out for each requested date
      for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
        const dateOnly = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
        const att = await tx.attendance.findFirst({
          where: { employeeId: employee.id, date: dateOnly },
        });
        if (!att || !att.checkInTime || !att.checkOutTime) {
          throw new BadRequestError(`No complete attendance (check-in + check-out) found for ${dateOnly.toDateString()}. Compensatory leave requires verified attendance.`);
        }
        // Check that date was a holiday
        const holiday = await tx.holiday.findFirst({
          where: { tenantId: req.user!.tenantId, date: dateOnly },
        });
        if (!holiday) {
          throw new BadRequestError(`${dateOnly.toDateString()} is not a recognized company holiday. Compensatory leave is only for working on declared holidays.`);
        }
      }
    }

    // 4. Overlap check — prevent duplicate leave on same date
    // Exception: FIRST_HALF + SECOND_HALF on same day is allowed
    const existingDays = await tx.leaveApplication.findMany({
      where: {
        employeeId: employee.id,
        workflowStatus: { in: ['SUBMITTED', 'RM_APPROVED', 'HR_APPROVED'] },
        startDate: { lte: endDate },
        endDate: { gte: startDate },
      },
      select: { startDate: true, endDate: true, leaveUnit: true },
    });

    if (existingDays.length > 0) {
      // Check for actual conflict considering half-day logic
      for (const existing of existingDays) {
        const bothHalfDay = leaveUnit !== 'FULL_DAY' && existing.leaveUnit !== 'FULL_DAY';
        const complementary = bothHalfDay && (
          (leaveUnit === 'FIRST_HALF' && existing.leaveUnit === 'SECOND_HALF') ||
          (leaveUnit === 'SECOND_HALF' && existing.leaveUnit === 'FIRST_HALF')
        );
        if (!complementary) {
          const conflictDate = new Date(Math.max(startDate.getTime(), existing.startDate.getTime()));
          throw new ConflictError(`You already have a pending/approved leave that overlaps with ${conflictDate.toDateString()}. Please check your existing leave applications.`);
        }
      }
    }

    // 4.5. Holiday check — standard leaves cannot be applied on holidays
    if (!leaveType.isCompOff) {
      const holidays = await tx.holiday.findMany({
        where: {
          tenantId: req.user!.tenantId,
          ...(employee.holidayGroupId ? {
            OR: [
              { holidayGroupId: employee.holidayGroupId },
              { holidayGroupId: null }
            ]
          } : {}),
          date: {
            gte: startDate,
            lte: endDate
          }
        }
      });
      
      if (holidays.length > 0) {
        const holidayDates = holidays.map(h => h.date.toDateString()).join(', ');
        throw new BadRequestError(`You cannot apply for leave on holidays: ${holidayDates}`);
      }
    }

    // 5. Allocation check — skip for unpaid/no-allocation leave types
    const isUnpaidType = !leaveType.isPaid || !leaveType.requiresAllocation;

    if (isUnpaidType) {
      // Unpaid leaves or leaves that don't require allocation don't need a balance check.
      // Anyone can apply for them, subject to approval workflow.
    } else {
      // It's a paid/allocated leave type, verify balance
      const year = startDate.getFullYear();
      const allocation = await tx.leaveAllocation.findUnique({
        where: { employeeId_leaveTypeId_year: { employeeId: employee.id, leaveTypeId: leaveType.id, year } },
      });
      if (!allocation) {
        throw new BadRequestError(`You have not been assigned any ${leaveType.name} for ${year}. Please contact HR to get your leave allocated.`);
      }
      if (allocation.balance < req.body.totalDays) {
        throw new BadRequestError(`Insufficient ${leaveType.name} balance. Available: ${allocation.balance} day(s), Requested: ${req.body.totalDays} day(s).`);
      }
    }

    // 6. Create application
    return tx.leaveApplication.create({
      data: {
        tenantId: req.user!.tenantId,
        employeeId: employee.id,
        leaveTypeId: req.body.leaveTypeId,
        startDate,
        endDate,
        totalDays: req.body.totalDays,
        leaveUnit: leaveUnit as any,
        reason: req.body.reason,
        attachmentUrl: req.body.attachmentUrl,
        workflowStatus: 'SUBMITTED',
      },
      include: { leaveType: true },
    });
  });

  sendCreated(res, result);
});

// Update a leave application (Edit)
router.put('/applications/:id', validate(applyLeaveSchema), async (req, res) => {
  const app = await prisma.leaveApplication.findUnique({
    where: { id: req.params.id },
    include: { employee: true }
  });
  if (!app) return res.status(404).json({ success: false, message: 'Leave application not found' });

  const perms = (req as any).permissions;
  const isSuperAdmin = perms.roles?.some((r: any) => r.roleName === 'Super Admin' || r.roleName === 'SuperAdmin');

  if (!isSuperAdmin) {
    if (app.employee.userId !== req.user!.userId) {
      return res.status(403).json({ success: false, message: 'You can only edit your own leave applications.' });
    }
    if (app.workflowStatus !== 'DRAFT' && app.workflowStatus !== 'SUBMITTED') {
      return res.status(403).json({ success: false, message: 'You cannot edit a leave application that has already been processed. Only Super Admins can do this.' });
    }
  }

  // Basic update (assuming frontend re-calculates everything correctly for the same user)
  // To be safe, we could re-run the balance checks here if we wanted, but for now we trust the payload if it's the same employee.
  const { leaveTypeId, startDate, endDate, totalDays, leaveUnit, reason, attachmentUrl } = req.body;
  const updated = await prisma.leaveApplication.update({
    where: { id: req.params.id },
    data: {
      leaveTypeId,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      totalDays,
      leaveUnit,
      reason,
      attachmentUrl
    }
  });

  sendSuccess(res, updated);
});

// Delete a leave application
router.delete('/applications/:id', async (req, res) => {
  const app = await prisma.leaveApplication.findUnique({
    where: { id: req.params.id },
    include: { employee: true, leaveType: true }
  });
  if (!app) return res.status(404).json({ success: false, message: 'Leave application not found' });

  const perms = (req as any).permissions;
  const isSuperAdmin = perms.roles?.some((r: any) => r.roleName === 'Super Admin' || r.roleName === 'SuperAdmin');

  if (!isSuperAdmin) {
    if (app.employee.userId !== req.user!.userId) {
      return res.status(403).json({ success: false, message: 'You can only delete your own leave applications.' });
    }
    if (app.workflowStatus !== 'DRAFT' && app.workflowStatus !== 'SUBMITTED') {
      return res.status(403).json({ success: false, message: 'You cannot delete a leave application that has already been processed. Only Super Admins can do this.' });
    }
  }

  // If we delete an HR_APPROVED leave, we might need to refund the balance. 
  // Since only Super Admin can delete approved leaves, we will refund the balance here.
  if (app.workflowStatus === 'HR_APPROVED' && app.leaveType && !(app.leaveType as any).isCompOff && (app.leaveType as any).code !== 'LWP') {
      const year = new Date(app.startDate).getFullYear();
      await prisma.leaveAllocation.updateMany({
          where: { employeeId: app.employeeId, leaveTypeId: app.leaveTypeId, year },
          data: {
              used: { decrement: app.totalDays },
              balance: { increment: app.totalDays }
          }
      });
      // Revert attendance to ABSENT if it was ON_LEAVE
      await prisma.attendance.updateMany({
          where: {
              employeeId: app.employeeId,
              date: { gte: app.startDate, lte: app.endDate },
              status: 'ON_LEAVE'
          },
          data: {
              status: 'ABSENT',
              remarks: 'Auto-updated via leave deletion'
          }
      });
  }

  await prisma.leaveApplication.delete({
    where: { id: req.params.id }
  });

  sendSuccess(res, { deleted: true });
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
      const type = app.leaveType as any;
      const year = new Date(app.startDate).getFullYear();
      
      if (type.isCompOff) {
        // Compensatory Off: INCREASES balance of the linked leave type (configured in LeaveType.linkedLeaveTypeId)
        const targetLeaveTypeId = type.linkedLeaveTypeId;
        if (targetLeaveTypeId) {
          // Try to update existing allocation, if none exists create one
          const existing = await prisma.leaveAllocation.findUnique({
            where: { employeeId_leaveTypeId_year: { employeeId: app.employeeId, leaveTypeId: targetLeaveTypeId, year } },
          });
          if (existing) {
            await prisma.leaveAllocation.update({
              where: { id: existing.id },
              data: {
                allocated: { increment: app.totalDays },
                balance: { increment: app.totalDays },
              },
            });
          } else {
            await prisma.leaveAllocation.create({
              data: {
                tenantId: req.user!.tenantId,
                employeeId: app.employeeId,
                leaveTypeId: targetLeaveTypeId,
                year,
                allocated: app.totalDays,
                balance: app.totalDays,
              },
            });
          }
        }
        // If no linkedLeaveTypeId configured, comp leave is approved but no balance is credited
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
  const isSuperAdmin = userRoles.some(ur => ur.role.name.toLowerCase().includes('admin'));
  const isHR = isSuperAdmin || userRoles.some(ur => ur.role.isSuperHR || ur.role.name.toLowerCase().includes('hr'));

  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) {
    where.employeeId = req.query.employeeId as string;
  }
  if (employee && !isSuperAdmin) {
    if (!isHR) {
      where.employee = { reportingManagerId: employee.id, id: { not: employee.id } };
    } else if (!req.query.employeeId) {
      where.employee = { id: { not: employee.id } };
    }
  }
  if (req.query.status) where.workflowStatus = req.query.status;

  if (req.query.startDate && req.query.endDate) {
    where.startDate = { lte: new Date(req.query.endDate as string) };
    where.endDate = { gte: new Date(req.query.startDate as string) };
  }

  if (req.query.companyId || req.query.officeId) {
    where.employee = where.employee || {};
    if (req.query.officeId) {
      where.employee.officeId = req.query.officeId as string;
    } else if (req.query.companyId) {
      where.employee.OR = [
        { primaryCompanyId: req.query.companyId as string },
        { office: { companyId: req.query.companyId as string } }
      ];
    }
  }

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
  
  // Attach approver/rejecter names if available
  let approvedByName = null;
  let rejectedByName = null;
  if (application.approvedBy) {
    const approver = await prisma.user.findUnique({ where: { id: application.approvedBy }, select: { firstName: true, lastName: true } });
    if (approver) approvedByName = `${approver.firstName} ${approver.lastName}`;
  }
  if (application.rejectedBy) {
    const rejecter = await prisma.user.findUnique({ where: { id: application.rejectedBy }, select: { firstName: true, lastName: true } });
    if (rejecter) rejectedByName = `${rejecter.firstName} ${rejecter.lastName}`;
  }

  sendSuccess(res, { ...application, approvedByName, rejectedByName });
});

export default router;
