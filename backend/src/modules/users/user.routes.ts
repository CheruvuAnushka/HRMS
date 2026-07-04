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
  email: z.string().email(),
  password: z.string().min(6),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
});

const updateUserSchema = z.object({
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  email: z.string().email().optional(),
  isActive: z.boolean().optional(),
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
  const user = await prisma.user.create({
    data: {
      tenantId: req.user!.tenantId,
      email,
      passwordHash,
      firstName,
      lastName,
    },
    select: { id: true, email: true, firstName: true, lastName: true, createdAt: true },
  });

  sendCreated(res, user);
});

// ─── UPDATE USER ─────────────────────────────

router.put('/:id', requirePermission('tenant:manage'), validate(updateUserSchema), async (req, res) => {
  const user = await prisma.user.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
  });
  if (!user) throw new NotFoundError('User');

  const updated = await prisma.user.update({
    where: { id: req.params.id },
    data: req.body,
    select: { id: true, email: true, firstName: true, lastName: true, isActive: true },
  });
  sendSuccess(res, updated, 200, 'User updated');
});

// ─── DEACTIVATE USER ─────────────────────────

router.delete('/:id', requirePermission('tenant:manage'), async (req, res) => {
  const user = await prisma.user.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
  });
  if (!user) throw new NotFoundError('User');

  await prisma.user.update({
    where: { id: req.params.id },
    data: { isActive: false },
  });

  const employee = await prisma.employee.findFirst({
    where: { userId: req.params.id }
  });
  
  if (employee) {
    await prisma.employee.update({
      where: { id: employee.id },
      data: { isActive: false, status: 'EXITED' }
    });
  }
  sendSuccess(res, null, 200, 'User deactivated');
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
