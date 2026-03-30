import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import prisma from '../../config/database';

const router = Router();
router.use(authenticate, loadPermissions);

// ─── PERFORMANCE REVIEWS ────────────────────

router.get('/reviews', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) where.employeeId = req.query.employeeId;
  if (req.query.status) where.status = req.query.status;

  const [data, total] = await Promise.all([
    prisma.performanceReview.findMany({
      where, skip: pagination.skip, take: pagination.take,
      orderBy: { createdAt: 'desc' },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true } },
        reviewer: { select: { id: true, firstName: true, lastName: true } },
      },
    }),
    prisma.performanceReview.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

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

router.put('/reviews/:id', async (req, res) => {
  const data: any = { ...req.body };
  if (data.status === 'FINALIZED') { data.finalizedBy = req.user!.userId; data.finalizedAt = new Date(); }
  const review = await prisma.performanceReview.update({ where: { id: req.params.id }, data });
  sendSuccess(res, review);
});

// ─── GOALS / KPIs ───────────────────────────

router.get('/goals', async (req, res) => {
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) where.employeeId = req.query.employeeId;
  if (req.query.reviewId) where.reviewId = req.query.reviewId;

  const goals = await prisma.goal.findMany({
    where,
    include: { employee: { select: { id: true, firstName: true, lastName: true } } },
    orderBy: { createdAt: 'desc' },
  });
  sendSuccess(res, goals);
});

router.post('/goals', async (req, res) => {
  const goal = await prisma.goal.create({
    data: {
      tenantId: req.user!.tenantId,
      ...req.body,
      dueDate: req.body.dueDate ? new Date(req.body.dueDate) : undefined,
    },
  });
  sendCreated(res, goal);
});

router.put('/goals/:id', async (req, res) => {
  const goal = await prisma.goal.update({ where: { id: req.params.id }, data: req.body });
  sendSuccess(res, goal);
});

export default router;
