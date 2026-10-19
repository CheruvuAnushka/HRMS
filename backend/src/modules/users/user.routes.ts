import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import prisma from '../../config/database';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { NotFoundError } from '../../utils/errors';

const router = Router();
router.use(authenticate, loadPermissions);

// ─── SCHEMAS ─────────────────────────────────

const createUserSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(6),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  isSalesOnly: z.boolean().optional(),
  isSalesUser: z.boolean().optional(),
  crmRole: z.string().optional().nullable(),
  isDispatchOnly: z.boolean().optional(),
  isDispatchUser: z.boolean().optional(),
  dispatchRole: z.string().optional().nullable(),
  canManageStock: z.boolean().optional(),
});

const updateUserSchema = z.object({
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  isActive: z.boolean().optional(),
  isSalesOnly: z.boolean().optional(),
  isSalesUser: z.boolean().optional(),
  crmRole: z.string().optional().nullable(),
  isDispatchOnly: z.boolean().optional(),
  isDispatchUser: z.boolean().optional(),
  dispatchRole: z.string().optional().nullable(),
  canManageStock: z.boolean().optional(),
});

const assignRoleSchema = z.object({
  roleId: z.string().min(1),
  companyId: z.string().min(1).optional().nullable(),
  officeId: z.string().min(1).optional().nullable(),
});

// ─── LIST USERS ──────────────────────────────

router.get('/', requirePermission('employee:view'), async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.search) {
    where.OR = [
      { firstName: { contains: req.query.search as string, mode: 'insensitive' } },
      { lastName: { contains: req.query.search as string, mode: 'insensitive' } },
      { email: { contains: req.query.search as string, mode: 'insensitive' } },
    ];
  }
  if (req.query.isActive !== undefined) where.isActive = req.query.isActive === 'true';

  const [data, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, email: true, firstName: true, lastName: true,
        isActive: true, lastLoginAt: true, createdAt: true,
        isSalesUser: true, isSalesOnly: true, crmRole: true,
        isDispatchUser: true, isDispatchOnly: true, dispatchRole: true, canManageStock: true,
        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        userRoles: {
          include: {
            role: { select: { id: true, name: true, scope: true, isSuperHR: true } },
          },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

// ─── GET USER ────────────────────────────────

router.get('/:id', requirePermission('tenant:manage'), async (req, res) => {
  const user = await prisma.user.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
    select: {
      id: true, email: true, firstName: true, lastName: true,
      isActive: true, lastLoginAt: true, createdAt: true,
      isSalesUser: true, isSalesOnly: true, crmRole: true,
      isDispatchUser: true, isDispatchOnly: true, dispatchRole: true, canManageStock: true,
      employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
      userRoles: {
        include: {
          role: { select: { id: true, name: true, scope: true, isSuperHR: true, permissions: true } },
        },
      },
    },
  });
  if (!user) throw new NotFoundError('User');
  sendSuccess(res, user);
});

// ─── CREATE USER ─────────────────────────────

router.post('/', requirePermission('tenant:manage'), validate(createUserSchema), async (req, res) => {
  const { email, password, firstName, lastName } = req.body;

  // Check if email already exists in this tenant
  const existing = await prisma.user.findFirst({
    where: { tenantId: req.user!.tenantId, email },
  });
  if (existing) {
    return res.status(409).json({ success: false, message: 'Email already exists in this tenant' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const isSalesOnly = Boolean(req.body.isSalesOnly);
  const isSalesUser = isSalesOnly || Boolean(req.body.isSalesUser) || Boolean(req.body.crmRole);
  const crmRole = req.body.crmRole || null;

  const isDispatchOnly = Boolean(req.body.isDispatchOnly);
  const isDispatchUser = isDispatchOnly || Boolean(req.body.isDispatchUser) || Boolean(req.body.dispatchRole);
  const dispatchRole = req.body.dispatchRole || null;
  const canManageStock = Boolean(req.body.canManageStock);

  const user = await prisma.user.create({
    data: {
      tenantId: req.user!.tenantId,
      email,
      passwordHash,
      firstName,
      lastName,
      isSalesOnly,
      isSalesUser,
      crmRole,
      isDispatchOnly,
      isDispatchUser,
      dispatchRole,
      canManageStock,
    },
    select: { 
      id: true, email: true, firstName: true, lastName: true, 
      isSalesOnly: true, isSalesUser: true, crmRole: true, 
      isDispatchOnly: true, isDispatchUser: true, dispatchRole: true, canManageStock: true, 
      createdAt: true 
    },
  });

  sendCreated(res, user);
});

// ─── UPDATE USER ─────────────────────────────

router.put('/:id', requirePermission('tenant:manage'), validate(updateUserSchema), async (req, res) => {
  const user = await prisma.user.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
  });
  if (!user) throw new NotFoundError('User');

  const data: any = { ...req.body };

  // Synchronize reactivation and restore archived credentials if reactivating
  if (data.isActive === true && !user.isActive) {
    if (user.email.includes('#archived#')) {
      const originalEmail = user.email.split('#archived#')[0];
      const taken = await prisma.user.findFirst({
        where: { tenantId: req.user!.tenantId, email: originalEmail, id: { not: user.id } },
      });
      if (taken) {
        return res.status(409).json({
          success: false,
          message: `Cannot reactivate: the original email (${originalEmail}) is already assigned to another user.`
        });
      }
      data.email = originalEmail;
    }

    // Also sync reactivation with Employee profile if linked
    const employee = await prisma.employee.findFirst({
      where: { userId: user.id }
    });
    if (employee) {
      const empData: any = { isActive: true, status: 'ACTIVE', exitDate: null, lastWorkingDay: null };
      if (employee.employeeCode && employee.employeeCode.includes('#archived#')) {
        const originalCode = employee.employeeCode.split('#archived#')[0];
        const takenEmp = await prisma.employee.findFirst({
          where: { tenantId: req.user!.tenantId, employeeCode: originalCode, id: { not: employee.id } }
        });
        if (!takenEmp) {
          empData.employeeCode = originalCode;
        }
      }
      if (employee.email && employee.email.includes('#archived#')) {
        empData.email = employee.email.split('#archived#')[0];
      }
      await prisma.employee.update({
        where: { id: employee.id },
        data: empData
      });
    }
  }

  const updated = await prisma.user.update({
    where: { id: req.params.id },
    data,
    select: { 
      id: true, email: true, firstName: true, lastName: true, isActive: true, 
      isSalesUser: true, isSalesOnly: true, crmRole: true,
      isDispatchUser: true, isDispatchOnly: true, dispatchRole: true, canManageStock: true,
    },
  });
  sendSuccess(res, updated, 200, 'User updated');
});

// ─── DEACTIVATE / DELETE USER ────────────────

router.delete('/:id', requirePermission('tenant:manage'), async (req, res) => {
  const user = await prisma.user.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
  });
  if (!user) throw new NotFoundError('User');

  const isPermanent = req.query.permanent === 'true';

  if (isPermanent) {
    // Unlink from employee if linked
    await prisma.employee.updateMany({
      where: { userId: user.id },
      data: { userId: null },
    });

    // Delete user roles
    await prisma.userRole.deleteMany({
      where: { userId: user.id },
    });

    // Delete audit logs & feedback if any
    await prisma.auditLog.deleteMany({
      where: { userId: user.id },
    });
    await prisma.interviewFeedback.deleteMany({
      where: { interviewerId: user.id },
    });

    // Permanently delete the user record
    await prisma.user.delete({
      where: { id: user.id },
    });

    return sendSuccess(res, null, 200, 'User permanently deleted');
  }

  // Soft Deletion / Credential Archiving
  const timestamp = Date.now();
  let archivedEmail = user.email;
  if (!user.email.includes('#archived#')) {
    archivedEmail = `${user.email}#archived#${timestamp}`;
  }

  await prisma.user.update({
    where: { id: req.params.id },
    data: { 
      isActive: false,
      email: archivedEmail,
    },
  });

  const employee = await prisma.employee.findFirst({
    where: { userId: req.params.id }
  });
  
  if (employee) {
    let archivedCode = employee.employeeCode;
    let archivedEmpEmail = employee.email;
    if (archivedCode && !archivedCode.includes('#archived#')) {
      archivedCode = `${archivedCode}#archived#${timestamp}`;
    }
    if (archivedEmpEmail && !archivedEmpEmail.includes('#archived#')) {
      archivedEmpEmail = `${archivedEmpEmail}#archived#${timestamp}`;
    }
    await prisma.employee.update({
      where: { id: employee.id },
      data: { 
        isActive: false, 
        status: 'EXITED',
        employeeCode: archivedCode,
        email: archivedEmpEmail,
      }
    });
  }

  sendSuccess(res, null, 200, 'User deactivated and credentials archived for reuse');
});

// ─── RESET PASSWORD ──────────────────────────

router.post('/:id/reset-password', requirePermission('tenant:manage'), async (req, res) => {
  const { newPassword } = req.body;
  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
  }

  const user = await prisma.user.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
  });
  if (!user) throw new NotFoundError('User');

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({
    where: { id: req.params.id },
    data: { passwordHash },
  });
  sendSuccess(res, null, 200, 'Password reset');
});

// ─── ASSIGN ROLE TO USER ─────────────────────

router.post('/:id/roles', requirePermission('tenant:manage'), validate(assignRoleSchema), async (req, res) => {
  const user = await prisma.user.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
  });
  if (!user) throw new NotFoundError('User');

  const { roleId, companyId, officeId } = req.body;

  // Verify role belongs to same tenant
  const role = await prisma.role.findFirst({
    where: { id: roleId, tenantId: req.user!.tenantId },
  });
  if (!role) throw new NotFoundError('Role');

  // STRICT SCOPING VALIDATION
  if (role.scope === 'COMPANY' && !companyId) {
    return res.status(400).json({ success: false, message: 'companyId is required for COMPANY scoped roles' });
  }
  if (role.scope === 'OFFICE' && !officeId) {
    return res.status(400).json({ success: false, message: 'officeId is required for OFFICE scoped roles' });
  }

  // Create or update role assignment
  const assignment = await prisma.userRole.upsert({
    where: {
      userId_roleId_companyId_officeId: {
        userId: req.params.id,
        roleId,
        companyId: companyId || '',
        officeId: officeId || '',
      },
    },
    create: {
      userId: req.params.id,
      roleId,
      companyId: role.scope === 'COMPANY' || role.scope === 'OFFICE' ? companyId : null,
      officeId: role.scope === 'OFFICE' ? officeId : null,
    },
    update: {},
    include: { role: { select: { id: true, name: true, scope: true } } },
  });

  sendCreated(res, assignment);
});

// ─── GET USER ROLES ──────────────────────────

router.get('/:id/roles', requirePermission('tenant:manage'), async (req, res) => {
  const roles = await prisma.userRole.findMany({
    where: { userId: req.params.id },
    include: {
      role: { select: { id: true, name: true, scope: true, isSuperHR: true, permissions: true } },
    },
  });
  sendSuccess(res, roles);
});

// ─── REMOVE ROLE FROM USER ───────────────────

router.delete('/:id/roles/:userRoleId', requirePermission('tenant:manage'), async (req, res) => {
  await prisma.userRole.delete({
    where: { id: req.params.userRoleId },
  });
  sendSuccess(res, null, 200, 'Role removed');
});

export default router;
