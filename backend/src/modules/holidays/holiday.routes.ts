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

const createHolidaySchema = z.object({
  companyId: z.string().uuid().optional(),
  officeId: z.string().uuid().optional(),
  name: z.string().min(1),
  date: z.string(),
  description: z.string().optional(),
  holidayGroupId: z.string().uuid().optional(),
});

router.get('/', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.companyId) where.companyId = req.query.companyId;
  if (req.query.officeId) where.officeId = req.query.officeId;
  if (req.query.holidayGroupId) {
    where.OR = [
      { holidayGroupId: req.query.holidayGroupId },
      { holidayGroupId: null }
    ];
  }
  if (req.query.year) {
    const year = parseInt(req.query.year as string);
    where.date = { gte: new Date(`${year}-01-01`), lte: new Date(`${year}-12-31`) };
  }

  const [data, total] = await Promise.all([
    prisma.holiday.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { date: 'asc' },
      include: {
        company: { select: { id: true, name: true } },
        office: { select: { id: true, name: true } },
      },
    }),
    prisma.holiday.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

router.post('/', requirePermission('holiday:manage'), validate(createHolidaySchema), async (req, res) => {
  const holiday = await prisma.holiday.create({
    data: {
      tenantId: req.user!.tenantId,
      companyId: req.body.companyId,
      officeId: req.body.officeId,
      name: req.body.name,
      date: new Date(req.body.date),
      description: req.body.description,
      holidayGroupId: req.body.holidayGroupId,
    },
  });
  sendCreated(res, holiday);
});

router.put('/:id', requirePermission('holiday:manage'), async (req, res) => {
  const data: any = { ...req.body };
  if (data.date) data.date = new Date(data.date);
  const holiday = await prisma.holiday.update({ where: { id: req.params.id }, data });
  sendSuccess(res, holiday);
});

router.delete('/:id', requirePermission('holiday:manage'), async (req, res) => {
  await prisma.holiday.delete({ where: { id: req.params.id } });
  sendSuccess(res, null, 200, 'Holiday deleted');
});

export default router;
