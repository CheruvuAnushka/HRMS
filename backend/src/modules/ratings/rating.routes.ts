import { Router } from 'express';
import prisma from '../../config/database';
import { authenticate } from '../../middleware/auth';
import { loadPermissions } from '../../middleware/rbac';
import { sendSuccess, sendCreated } from '../../utils/response';
import { ratingService } from './rating.service';
import { RATING_CRITERIA } from './rating.types';
import { ForbiddenError, BadRequestError } from '../../utils/errors';

const router = Router();
router.use(authenticate, loadPermissions);

// Helper to check Super Admin or Super HR privileges
function isSuperAdminOrHR(req: any): boolean {
  const perms = req.permissions;
  const user = req.user;
  if (perms?.isSuperHR || user?.isSuperHR) return true;
  if (user?.isSuperAdmin) return true;
  const roles = [
    ...(Array.isArray(perms?.roles) ? perms.roles : []),
    ...(Array.isArray(user?.roles) ? user.roles : []),
  ];
  return roles.some((r: any) => {
    if (!r) return false;
    if (r.isSuperHR) return true;
    const name = String(r.roleName || r.name || '').trim().toLowerCase();
    return (
      name === 'super admin' ||
      name === 'superadmin' ||
      name === 'super_admin' ||
      name === 'admin' ||
      name === 'administrator' ||
      name === 'super hr' ||
      name === 'superhr' ||
      name === 'super_hr' ||
      name === 'hr director'
    );
  });
}

// ─── CRITERIA DEFINITIONS ────────────────────────────
router.get('/criteria', (req, res) => {
  sendSuccess(res, RATING_CRITERIA);
});

// ─── MY OWN PERFORMANCE RATINGS (EMPLOYEE VIEW) ──────
router.get('/my', async (req, res) => {
  const me = await prisma.employee.findUnique({
    where: { userId: req.user!.userId },
    select: { id: true },
  });
  if (!me) return sendSuccess(res, { overallAverage: 0, monthsRated: 0, monthlyScores: [] });

  const year = req.query.year ? Number(req.query.year) : undefined;
  const result = await ratingService.getEmployeeRatings(
    req.user!.tenantId,
    me.id,
    req.user!.userId,
    false, // Self view
    year
  );
  sendSuccess(res, result);
});

// ─── WINDOW STATUS & FLYER CHECK ─────────────────────
router.get('/status', async (req, res) => {
  const adminFlag = isSuperAdminOrHR(req);
  const status = await ratingService.getWindowStatus(req.user!.tenantId, req.user!.userId, adminFlag);
  sendSuccess(res, status);
});

// ─── CONFIGURATION ───────────────────────────────────
router.get('/config', async (req, res) => {
  const config = await ratingService.getConfig(req.user!.tenantId);
  sendSuccess(res, config);
});

router.put('/config', async (req, res) => {
  if (!isSuperAdminOrHR(req)) {
    throw new ForbiddenError('Only Super Admins or Super HR can modify Rating configuration');
  }
  const updated = await ratingService.updateConfig(req.user!.tenantId, req.body);
  sendSuccess(res, updated, 200, 'Rating configuration updated successfully');
});

// ─── SUBMIT / UPDATE RATING ──────────────────────────
router.post('/', async (req, res) => {
  const adminFlag = isSuperAdminOrHR(req);
  const rating = await ratingService.submitRating(
    req.user!.tenantId,
    req.user!.userId,
    req.body,
    adminFlag
  );
  sendSuccess(res, rating, 201, 'Rating submitted successfully');
});

// ─── ACCESSIBLE EMPLOYEES (HIERARCHY SCOPED) ──────────
router.get('/accessible-employees', async (req, res) => {
  const adminFlag = isSuperAdminOrHR(req);
  const list = await ratingService.getAccessibleEmployees(
    req.user!.tenantId,
    req.user!.userId,
    adminFlag
  );
  sendSuccess(res, list);
});

// ─── SCOREBOARD & REPORTS ────────────────────────────
router.get('/scoreboard', async (req, res) => {
  const adminFlag = isSuperAdminOrHR(req);
  const query = {
    year: req.query.year ? Number(req.query.year) : undefined,
    month: req.query.month ? Number(req.query.month) : undefined,
    quarter: req.query.quarter as string | undefined,
    companyId: req.query.companyId as string | undefined,
    departmentId: req.query.departmentId as string | undefined,
  };
  const scoreboard = await ratingService.getScoreboard(
    req.user!.tenantId,
    req.user!.userId,
    adminFlag,
    query
  );
  sendSuccess(res, scoreboard);
});

// ─── SPECIFIC MONTH ENTRY FOR EDITING ─────────────────
router.get('/entry', async (req, res) => {
  const { employeeId, month, year } = req.query;
  if (!employeeId || !month || !year) {
    throw new BadRequestError('employeeId, month, and year are required');
  }
  const adminFlag = isSuperAdminOrHR(req);
  if (!adminFlag) {
    const me = await prisma.employee.findUnique({
      where: { userId: req.user!.userId },
      select: { id: true },
    });
    const targetId = String(employeeId);
    const isSelf = me?.id === targetId;
    let isManager = false;
    if (me) {
      const targetEmp = await prisma.employee.findUnique({
        where: { id: targetId },
        select: { reportingManagerId: true },
      });
      if (targetEmp?.reportingManagerId === me.id) isManager = true;
      if (!isManager) {
        isManager = await ratingService.isDescendant(req.user!.tenantId, me.id, targetId);
      }
    }
    if (!isSelf && !isManager) {
      throw new ForbiddenError('You do not have permission to view this rating entry');
    }
  }
  const rating = await prisma.monthlyRating.findUnique({
    where: {
      employeeId_month_year: {
        employeeId: String(employeeId),
        month: Number(month),
        year: Number(year),
      },
    },
    include: {
      employee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          employeeCode: true,
          department: { select: { name: true } },
          designation: { select: { name: true } },
        },
      },
      rater: {
        select: { id: true, firstName: true, lastName: true, employeeCode: true },
      },
    },
  });
  sendSuccess(res, rating);
});

// ─── EMPLOYEE RATINGS (PRIVACY ENFORCED) ─────────────
router.get('/employee/:id', async (req, res) => {
  const adminFlag = isSuperAdminOrHR(req);
  const year = req.query.year ? Number(req.query.year) : undefined;
  const result = await ratingService.getEmployeeRatings(
    req.user!.tenantId,
    req.params.id,
    req.user!.userId,
    adminFlag,
    year
  );
  sendSuccess(res, result);
});

// ─── DELETE RATING (SUPER ADMIN ONLY) ──────────────────
router.delete('/entry', async (req, res) => {
  if (!isSuperAdminOrHR(req)) {
    throw new ForbiddenError('Only Super Admins can delete performance ratings');
  }
  const { employeeId, month, year } = req.query;
  if (!employeeId || !month || !year) {
    throw new BadRequestError('employeeId, month, and year are required');
  }
  const result = await ratingService.deleteRatingEntry(
    req.user!.tenantId,
    String(employeeId),
    Number(month),
    Number(year)
  );
  sendSuccess(res, result, 200, 'Monthly rating deleted successfully');
});

router.delete('/employee/:id', async (req, res) => {
  if (!isSuperAdminOrHR(req)) {
    throw new ForbiddenError('Only Super Admins can delete performance ratings');
  }
  const year = req.query.year ? Number(req.query.year) : undefined;
  const result = await ratingService.deleteEmployeeRatings(
    req.user!.tenantId,
    req.params.id,
    year
  );
  sendSuccess(res, result, 200, 'Employee ratings deleted successfully');
});

// ─── EXCEPTIONS MANAGEMENT (SUPER ADMIN) ─────────────
router.post('/exceptions', async (req, res) => {
  if (!isSuperAdminOrHR(req)) {
    throw new ForbiddenError('Only Super Admins can grant rating window unlock exceptions');
  }
  const exception = await ratingService.grantException(
    req.user!.tenantId,
    req.user!.userId,
    req.body
  );
  sendCreated(res, exception, 'Unlock exception granted successfully');
});

router.get('/exceptions', async (req, res) => {
  if (!isSuperAdminOrHR(req)) {
    throw new ForbiddenError('Only Super Admins can view exceptions');
  }
  const exceptions = await ratingService.getExceptions(req.user!.tenantId);
  sendSuccess(res, exceptions);
});

router.delete('/exceptions/:id', async (req, res) => {
  if (!isSuperAdminOrHR(req)) {
    throw new ForbiddenError('Only Super Admins can revoke exceptions');
  }
  const result = await ratingService.revokeException(req.user!.tenantId, req.params.id);
  sendSuccess(res, result);
});

export default router;
