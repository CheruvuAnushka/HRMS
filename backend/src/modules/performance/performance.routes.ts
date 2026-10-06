import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import prisma from '../../config/database';

const router = Router();
router.use(authenticate, loadPermissions);

// ─── PERFORMANCE REVIEWS ────────────────────────────────────

// GET all reviews (HR/Manager)
router.get('/reviews', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) {
    where.employeeId = req.query.employeeId;
  } else {
    where.employee = { ...(where.employee || {}), isActive: true };
  }
  if (req.query.status) where.status = req.query.status;
  if (req.query.cycle) where.cycle = req.query.cycle;

  // RBAC Security Fencing
  const perms = (req as any).permissions;
  const isManager = perms?.isSuperHR || perms?.permissions?.includes('performance:manage');
  if (!isManager) {
    const me = await prisma.employee.findUnique({ where: { userId: req.user!.userId } });
    if (me) {
      where.OR = [
        { employeeId: me.id },
        { employee: { reportingManagerId: me.id } }
      ];
    } else {
      where.employeeId = 'NO_ACCESS';
    }
  }

  const [data, total] = await Promise.all([
    prisma.performanceReview.findMany({
      where, skip: pagination.skip, take: pagination.take,
      orderBy: { createdAt: 'desc' },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, designation: true, department: true } },
        reviewer: { select: { id: true, firstName: true, lastName: true } },
        goals: true,
      },
    }),
    prisma.performanceReview.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

// GET my own reviews (Employee)
router.get('/reviews/my', async (req, res) => {
  const me = await prisma.employee.findUnique({ where: { userId: req.user!.userId } });
  if (!me) return sendSuccess(res, []);

  const reviews = await prisma.performanceReview.findMany({
    where: { tenantId: req.user!.tenantId, employeeId: me.id },
    orderBy: { createdAt: 'desc' },
    include: {
      reviewer: { select: { id: true, firstName: true, lastName: true } },
      goals: true,
    },
  });
  sendSuccess(res, reviews);
});

// POST create a single review (HR)
router.post('/reviews', requirePermission('performance:manage'), async (req, res) => {
  const review = await prisma.performanceReview.create({
    data: {
      tenantId: req.user!.tenantId,
      ...req.body,
      periodStart: new Date(req.body.periodStart),
      periodEnd: new Date(req.body.periodEnd),
    },
  });
  sendCreated(res, review);
});

// POST bulk-create reviews for a cycle for all active employees (HR)
router.post('/reviews/bulk-create', requirePermission('performance:manage'), async (req, res) => {
  const { cycle, periodStart, periodEnd } = req.body;
  const tenantId = req.user!.tenantId;

  const employees = await prisma.employee.findMany({
    where: { tenantId, status: 'ACTIVE' },
    include: { reportingManager: { select: { id: true } } },
  });

  let created = 0;
  let skipped = 0;

  for (const emp of employees) {
    // Check if review already exists for this period
    const existing = await prisma.performanceReview.findFirst({
      where: { tenantId, employeeId: emp.id, cycle, periodStart: new Date(periodStart) },
    });
    if (existing) { skipped++; continue; }

    await prisma.performanceReview.create({
      data: {
        tenantId,
        employeeId: emp.id,
        reviewerId: emp.reportingManagerId ?? undefined,
        cycle,
        periodStart: new Date(periodStart),
        periodEnd: new Date(periodEnd),
        status: 'DRAFT',
      },
    });
    created++;
  }

  sendSuccess(res, { created, skipped, total: employees.length });
});

// PATCH employee submits self-appraisal
router.patch('/reviews/:id/self', async (req, res) => {
  const { selfRating, selfComments } = req.body;

  // Verify this review belongs to the logged-in employee
  const me = await prisma.employee.findUnique({ where: { userId: req.user!.userId } });
  const review = await prisma.performanceReview.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
  });

  if (!review) return res.status(404).json({ success: false, message: 'Review not found' });
  if (me && review.employeeId !== me.id) {
    return res.status(403).json({ success: false, message: 'You can only submit your own self-appraisal' });
  }

  const updated = await prisma.performanceReview.update({
    where: { id: req.params.id },
    data: { selfRating, selfComments, status: 'SELF_ASSESSMENT' },
  });
  sendSuccess(res, updated);
});

// PATCH manager submits manager review
router.patch('/reviews/:id/manager', requirePermission('performance:manage'), async (req, res) => {
  const { managerRating, managerComments } = req.body;

  const updated = await prisma.performanceReview.update({
    where: { id: req.params.id },
    data: { managerRating, managerComments, status: 'MANAGER_REVIEW' },
  });
  sendSuccess(res, updated);
});

// POST HR finalizes a review
router.post('/reviews/:id/finalize', requirePermission('performance:manage'), async (req, res) => {
  const { finalRating, hrComments } = req.body;
  const review = await prisma.performanceReview.update({
    where: { id: req.params.id },
    data: {
      finalRating,
      hrComments,
      finalizedBy: req.user!.userId,
      finalizedAt: new Date(),
      status: 'FINALIZED' as any,
    },
  });
  sendSuccess(res, review);
});

// PUT update review (general)
router.put('/reviews/:id', requirePermission('performance:manage'), async (req, res) => {
  const data: any = { ...req.body };
  if (data.periodStart) data.periodStart = new Date(data.periodStart);
  if (data.periodEnd) data.periodEnd = new Date(data.periodEnd);
  const review = await prisma.performanceReview.update({ where: { id: req.params.id }, data });
  sendSuccess(res, review);
});

// ─── GOALS / KPIs ───────────────────────────────────────────

// GET goals
router.get('/goals', async (req, res) => {
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) {
    where.employeeId = req.query.employeeId;
  } else {
    where.employee = { ...(where.employee || {}), isActive: true };
  }
  if (req.query.reviewId) where.reviewId = req.query.reviewId;
  if (req.query.status) where.status = req.query.status;

  // Non-managers: only own goals and direct reports' goals
  const perms = (req as any).permissions;
  const isManager = perms?.isSuperHR || perms?.permissions?.includes('performance:manage');
  if (!isManager) {
    const me = await prisma.employee.findUnique({ where: { userId: req.user!.userId } });
    if (me) {
      where.OR = [
        { employeeId: me.id },
        { employee: { reportingManagerId: me.id } }
      ];
    } else {
      where.employeeId = 'NO_ACCESS';
    }
  }

  const goals = await prisma.goal.findMany({
    where,
    include: { employee: { select: { id: true, firstName: true, lastName: true, designation: true } } },
    orderBy: { createdAt: 'desc' },
  });
  sendSuccess(res, goals);
});

// POST create goal
router.post('/goals', async (req, res) => {
  const { title, description, targetValue, dueDate, employeeId, reviewId, weightage } = req.body;
  const goal = await prisma.goal.create({
    data: {
      tenantId: req.user!.tenantId,
      employeeId,
      reviewId,
      title,
      description,
      targetValue,
      weightage,
      dueDate: dueDate ? new Date(dueDate) : undefined,
    },
  });
  sendCreated(res, goal);
});

// PATCH employee updates own goal progress
router.patch('/goals/:id/progress', async (req, res) => {
  const { achievedValue, status } = req.body;

  // Verify ownership unless manager
  const isManager = (req as any).permissions?.isSuperHR || (req as any).permissions?.permissions?.includes('performance:manage');
  if (!isManager) {
    const me = await prisma.employee.findUnique({ where: { userId: req.user!.userId } });
    const goal = await prisma.goal.findFirst({ where: { id: req.params.id } });
    if (goal && goal.employeeId !== me?.id) {
      return res.status(403).json({ success: false, message: 'You can only update your own goals' });
    }
  }

  const goal = await prisma.goal.update({
    where: { id: req.params.id },
    data: { achievedValue, status },
  });
  sendSuccess(res, goal);
});

// PUT update goal (manager scoring, editing)
router.put('/goals/:id', async (req, res) => {
  const goal = await prisma.goal.update({ where: { id: req.params.id }, data: req.body });
  sendSuccess(res, goal);
});

// DELETE goal
router.delete('/goals/:id', requirePermission('performance:manage'), async (req, res) => {
  await prisma.goal.delete({ where: { id: req.params.id } });
  sendSuccess(res, { deleted: true });
});

// ─── ANALYTICS ──────────────────────────────────────────────

router.get('/analytics', requirePermission('performance:manage'), async (req, res) => {
  const tenantId = req.user!.tenantId;

  const [reviews, goals, employees] = await Promise.all([
    prisma.performanceReview.findMany({
      where: { tenantId },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, department: true, designation: true } },
      },
    }),
    prisma.goal.findMany({ where: { tenantId } }),
    prisma.employee.count({ where: { tenantId, status: 'ACTIVE' } }),
  ]);

  // Finalized reviews
  const finalized = reviews.filter(r => r.status === 'FINALIZED' && r.finalRating !== null);
  const avgRating = finalized.length > 0
    ? finalized.reduce((sum, r) => sum + (r.finalRating ?? 0), 0) / finalized.length
    : 0;

  // Reviews pending (not finalized)
  const reviewsPending = reviews.filter(r => r.status !== 'FINALIZED').length;

  // Top performers (rating >= 4)
  const topPerformers = finalized
    .filter(r => (r.finalRating ?? 0) >= 4)
    .sort((a, b) => (b.finalRating ?? 0) - (a.finalRating ?? 0))
    .slice(0, 5)
    .map(r => ({
      employeeId: r.employeeId,
      name: `${r.employee.firstName} ${r.employee.lastName}`,
      designation: (r.employee as any).designation,
      department: (r.employee as any).department,
      rating: r.finalRating,
    }));

  // Rating distribution (1–5)
  const ratingDist = [1, 2, 3, 4, 5].map(star => ({
    star,
    count: finalized.filter(r => Math.round(r.finalRating ?? 0) === star).length,
  }));

  // Department breakdown
  const deptMap: Record<string, { count: number; ratingSum: number; goalsTotal: number; goalsCompleted: number }> = {};
  for (const r of finalized) {
    const deptName = (r.employee as any).department?.name ?? 'Unassigned';
    if (!deptMap[deptName]) deptMap[deptName] = { count: 0, ratingSum: 0, goalsTotal: 0, goalsCompleted: 0 };
    deptMap[deptName].count++;
    deptMap[deptName].ratingSum += r.finalRating ?? 0;
  }
  for (const g of goals) {
    // We can't easily join department here without more includes; skip for now
  }
  const deptBreakdown = Object.entries(deptMap).map(([name, d]) => ({
    department: name,
    employees: d.count,
    avgRating: d.count > 0 ? +(d.ratingSum / d.count).toFixed(2) : 0,
  }));

  // Goals stats
  const goalsCompleted = goals.filter(g => g.status === 'COMPLETED').length;
  const goalsTotal = goals.length;

  sendSuccess(res, {
    summary: {
      totalEmployees: employees,
      totalReviews: reviews.length,
      finalizedReviews: finalized.length,
      reviewsPending,
      avgRating: +avgRating.toFixed(2),
      topPerformersCount: topPerformers.length,
      goalsTotal,
      goalsCompleted,
      goalCompletionRate: goalsTotal > 0 ? +((goalsCompleted / goalsTotal) * 100).toFixed(1) : 0,
    },
    ratingDistribution: ratingDist,
    topPerformers,
    departmentBreakdown: deptBreakdown,
  });
});

export default router;
