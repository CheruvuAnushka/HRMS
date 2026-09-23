import { Router } from 'express';
import { advanceService } from './advance.service';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { sendSuccess, sendError } from '../../utils/response';
import prisma from '../../config/database';

const router = Router();

router.use(authenticate, loadPermissions);

// Helper to get current employee
async function getEmployeeId(userId: string) {
  const emp = await prisma.employee.findFirst({ where: { userId } });
  if (!emp) throw new Error('Employee not found for current user');
  return emp.id;
}

/**
 * Get Advances
 */
router.get('/', async (req, res) => {
  try {
    const emp = await prisma.employee.findFirst({ where: { userId: req.user!.userId } });
    const employeeId = emp?.id || '';
    const perms = (req as any).permissions;
    const userRoles = await prisma.userRole.findMany({
      where: { userId: req.user!.userId },
      include: { role: true },
    });
    const isSuperAdmin = userRoles.some(ur => ur.role.name.toLowerCase().includes('admin'));
    const isHR = isSuperAdmin || perms?.isSuperHR || userRoles.some(ur => ur.role.isSuperHR || ur.role.name.toLowerCase().includes('hr'));
    const roleName = isSuperAdmin ? 'Super Admin' : isHR ? 'HR Manager' : 'Employee';

    const advances = await advanceService.getAdvances(
      req.user!.tenantId,
      employeeId,
      roleName,
      {
        companyId: req.query.companyId as string,
        officeId: req.query.officeId as string,
        month: req.query.month as string,
      }
    );
    sendSuccess(res, advances);
  } catch (error: any) {
    sendError(res, error.message, 400);
  }
});

/**
 * Request Advance (Employee)
 */
router.post('/', async (req, res) => {
  try {
    const { amount, emiAmount, reason, requestedMonth, employeeId: targetEmployeeId } = req.body;
    if (!amount) throw new Error('Amount is required');

    const perms = (req as any).permissions;
    const userRoles = await prisma.userRole.findMany({
      where: { userId: req.user!.userId },
      include: { role: true },
    });
    const isSuperAdmin = userRoles.some(ur => ur.role.name.toLowerCase().includes('admin'));
    const isHR = isSuperAdmin || perms?.isSuperHR || userRoles.some(ur => ur.role.isSuperHR || ur.role.name.toLowerCase().includes('hr'));

    let employeeId: string;
    let autoApprove = false;

    if (targetEmployeeId && (isSuperAdmin || isHR)) {
      employeeId = targetEmployeeId;
      autoApprove = true;
    } else {
      employeeId = await getEmployeeId(req.user!.userId);
    }

    const advance = await advanceService.requestAdvance(
      req.user!.tenantId,
      employeeId,
      String(amount),
      emiAmount ? String(emiAmount) : null,
      reason || null,
      requestedMonth || null,
      autoApprove,
      req.user!.userId
    );
    sendSuccess(res, advance, 201);
  } catch (error: any) {
    sendError(res, error.message, 400);
  }
});

/**
 * Manager Review (Stage 1)
 */
router.put('/:id/stage1', async (req, res) => {
  try {
    const { status, approvedAmount, emiAmount, remark } = req.body;
    if (!status || !approvedAmount || !emiAmount || !remark) {
      throw new Error('Missing required fields for Manager Review');
    }

    const managerId = await getEmployeeId(req.user!.userId);
    const updated = await advanceService.managerReview(
      req.params.id,
      managerId,
      status,
      String(approvedAmount),
      String(emiAmount),
      remark
    );
    sendSuccess(res, updated);
  } catch (error: any) {
    sendError(res, error.message, 400);
  }
});

/**
 * HR Review (Stage 2)
 */
router.put('/:id/stage2', requirePermission('employee:manage'), async (req, res) => {
  try {
    const { status, approvedAmount, emiAmount, remark } = req.body;
    if (!status || !approvedAmount || !emiAmount || !remark) {
      throw new Error('Missing required fields for HR Review');
    }

    const hrManagerId = await getEmployeeId(req.user!.userId);
    const updated = await advanceService.hrReview(
      req.params.id,
      hrManagerId,
      status,
      String(approvedAmount),
      String(emiAmount),
      remark
    );
    sendSuccess(res, updated);
  } catch (error: any) {
    sendError(res, error.message, 400);
  }
});

/**
 * Settle Advance (Manual)
 */
router.put('/:id/settle', requirePermission('employee:manage'), async (req, res) => {
  try {
    const updated = await advanceService.settleAdvance(req.params.id);
    sendSuccess(res, updated);
  } catch (error: any) {
    sendError(res, error.message, 400);
  }
});

/**
 * Delete Advance (if unrecovered)
 */
router.delete('/:id', requirePermission('employee:manage'), async (req, res) => {
  try {
    await advanceService.deleteAdvance(req.params.id);
    sendSuccess(res, { message: 'Advance deleted successfully' });
  } catch (error: any) {
    sendError(res, error.message, 400);
  }
});

export default router;
