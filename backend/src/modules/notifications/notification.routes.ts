import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions } from '../../middleware/rbac';
import { sendSuccess, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import { notificationService } from '../../services/notification';
import prisma from '../../config/database';

const router = Router();
router.use(authenticate, loadPermissions);

// Get my notifications
router.get('/', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });

  const orConditions: any[] = [{ userId: req.user!.userId }];
  if (employee) orConditions.push({ employeeId: employee.id });

  const where: any = {
    tenantId: req.user!.tenantId,
    OR: orConditions,
  };
  if (req.query.unreadOnly === 'true') where.isRead = false;

  const [data, total] = await Promise.all([
    prisma.notification.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.notification.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

// Get unread count
router.get('/unread-count', async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });

  const orConditions: any[] = [{ userId: req.user!.userId }];
  if (employee) orConditions.push({ employeeId: employee.id });

  const count = await prisma.notification.count({
    where: {
      tenantId: req.user!.tenantId,
      isRead: false,
      OR: orConditions,
    },
  });
  sendSuccess(res, { count });
});

// Mark as read
router.put('/:id/read', async (req, res) => {
  await notificationService.markRead(req.params.id);
  sendSuccess(res, null, 200, 'Marked as read');
});

// Mark all as read
router.put('/mark-all-read', async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });

  const orConditions: any[] = [{ userId: req.user!.userId }];
  if (employee) orConditions.push({ employeeId: employee.id });

  await prisma.notification.updateMany({
    where: {
      tenantId: req.user!.tenantId,
      isRead: false,
      OR: orConditions,
    },
    data: { isRead: true, readAt: new Date() },
  });
  sendSuccess(res, null, 200, 'All marked as read');
});

export default router;
