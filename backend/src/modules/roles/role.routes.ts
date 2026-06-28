import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendSuccess, sendCreated } from '../../utils/response';
import prisma from '../../config/database';
import { z } from 'zod';
import { NotFoundError, AppError } from '../../utils/errors';

const router = Router();
router.use(authenticate, loadPermissions);

// All available permission strings
const ALL_PERMISSIONS = [
  'asset:manage', 'attendance:approve', 'attendance:manage', 'audit:view',
  'company:create', 'company:delete', 'company:edit',
  'department:create', 'department:delete', 'department:edit',
  'designation:create', 'designation:delete', 'designation:edit',
  'document:delete',
  'employee:create', 'employee:edit', 'employee:exit', 'employee:transfer', 'employee:view',
  'expense:approve', 'expense:manage',
  'holiday:manage',
  'leave:approve', 'leave:manage',
  'office:create', 'office:delete', 'office:edit',
  'onboarding:manage',
  'payroll:manage', 'salary:manage_structure', 'salary:process', 'salary:view',
  'performance:manage',
  'recruitment:manage',
  'tenant:manage',
  'travel:approve'
];

// ─── SCHEMAS ─────────────────────────────────

const createRoleSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  scope: z.enum(['TENANT', 'COMPANY', 'OFFICE']),
  isSuperHR: z.boolean().optional(),
  permissions: z.array(z.string()).optional(),
});

const updateRoleSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().optional(),
  scope: z.enum(['TENANT', 'COMPANY', 'OFFICE']).optional(),
  isSuperHR: z.boolean().optional(),
  permissions: z.array(z.string()).optional(),
});

// ─── GET ALL PERMISSIONS ─────────────────────

router.get('/permissions', (_req, res) => {
  // Group permissions by module for the UI
  const grouped: Record<string, string[]> = {};
  for (const perm of ALL_PERMISSIONS) {
    const [module] = perm.split(':');
    if (!grouped[module]) grouped[module] = [];
    grouped[module].push(perm);
  }
  sendSuccess(res, { all: ALL_PERMISSIONS, grouped });
});

// ─── LIST ROLES ──────────────────────────────

router.get('/', async (req, res) => {
  const roles = await prisma.role.findMany({
    where: { tenantId: req.user!.tenantId },
    orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    include: {
      _count: { select: { userRoles: true } },
    },
  });
  sendSuccess(res, roles);
});

// ─── GET ROLE ────────────────────────────────

router.get('/:id', async (req, res) => {
  const role = await prisma.role.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
    include: {
      userRoles: {
        include: {
          user: { select: { id: true, email: true, firstName: true, lastName: true } },
        },
      },
    },
  });
  if (!role) throw new NotFoundError('Role');
  sendSuccess(res, role);
});

// ─── CREATE ROLE ─────────────────────────────

router.post('/', requirePermission('tenant:manage'), validate(createRoleSchema), async (req, res) => {
  const { name, description, scope, isSuperHR, permissions } = req.body;

  // Check for duplicate name
  const existing = await prisma.role.findFirst({
    where: { tenantId: req.user!.tenantId, name },
  });
  if (existing) {
    return res.status(409).json({ success: false, message: 'Role name already exists' });
  }

  const role = await prisma.role.create({
    data: {
      tenantId: req.user!.tenantId,
      name,
      description,
      scope,
      isSuperHR: isSuperHR || false,
      permissions: permissions || [],
    },
  });
  sendCreated(res, role);
});

// ─── UPDATE ROLE ─────────────────────────────

router.put('/:id', requirePermission('tenant:manage'), validate(updateRoleSchema), async (req, res) => {
  const role = await prisma.role.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
  });
  if (!role) throw new NotFoundError('Role');

  const updated = await prisma.role.update({
    where: { id: req.params.id },
    data: req.body,
  });
  sendSuccess(res, updated, 200, 'Role updated');
});

// ─── DELETE ROLE ─────────────────────────────

router.delete('/:id', requirePermission('tenant:manage'), async (req, res) => {
  const role = await prisma.role.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
  });
  if (!role) throw new NotFoundError('Role');
  if (role.isSystem) throw new AppError('Cannot delete system role', 400);

  // Check if role is assigned to anyone
  const assignmentCount = await prisma.userRole.count({ where: { roleId: req.params.id } });
  if (assignmentCount > 0) {
    throw new AppError(`Cannot delete role — assigned to ${assignmentCount} user(s). Remove assignments first.`, 400);
  }

  await prisma.role.delete({ where: { id: req.params.id } });
  sendSuccess(res, null, 200, 'Role deleted');
});

export default router;
