import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import prisma from '../../config/database';

const router = Router();
router.use(authenticate, loadPermissions);

// ─── ASSETS INVENTORY ───────────────────────

router.get('/', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.category) where.category = req.query.category;
  if (req.query.isAvailable) where.isAvailable = req.query.isAvailable === 'true';

  const [data, total] = await Promise.all([
    prisma.asset.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { name: 'asc' },
    }),
    prisma.asset.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

router.post('/', requirePermission('asset:manage'), async (req, res) => {
  const asset = await prisma.asset.create({
    data: { tenantId: req.user!.tenantId, ...req.body },
  });
  sendCreated(res, asset);
});

router.put('/:id', requirePermission('asset:manage'), async (req, res) => {
  const asset = await prisma.asset.update({ where: { id: req.params.id }, data: req.body });
  sendSuccess(res, asset);
});

router.delete('/:id', requirePermission('asset:manage'), async (req, res) => {
  await prisma.asset.delete({ where: { id: req.params.id } });
  sendSuccess(res, null, 200, 'Asset deleted');
});

// ─── EMPLOYEE ASSETS ────────────────────────

router.post('/assign', requirePermission('asset:manage'), async (req, res) => {
  const { employeeId, assetId, notes } = req.body;
  
  const ea = await prisma.employeeAsset.create({
    data: { employeeId, assetId, notes },
  });
  await prisma.asset.update({ where: { id: assetId }, data: { isAvailable: false } });
  sendCreated(res, ea);
});

router.get('/employee/:employeeId', async (req, res) => {
  const assets = await prisma.employeeAsset.findMany({
    where: { employeeId: req.params.employeeId, returnDate: null },
    include: { asset: true },
  });
  sendSuccess(res, assets);
});

// Return asset
router.post('/return/:id', requirePermission('asset:manage'), async (req, res) => {
  const { returnCondition, notes } = req.body;
  const ea = await prisma.employeeAsset.update({
    where: { id: req.params.id },
    data: { returnDate: new Date(), returnCondition, notes },
    include: { asset: true },
  });
  await prisma.asset.update({
    where: { id: ea.assetId },
    data: { isAvailable: true, condition: returnCondition || ea.asset.condition },
  });
  sendSuccess(res, ea, 200, 'Asset returned');
});

export default router;
