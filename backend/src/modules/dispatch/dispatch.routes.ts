import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { authenticate } from '../../middleware/auth';
import { dispatchService } from './dispatch.service';
import { getAssignableDispatchUsers } from './dispatch-hierarchy.helper';
import { BadRequestError } from '../../utils/errors';
import prisma from '../../config/database';

const router = Router();

const piUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
});

// Protect all dispatch routes with authentication
router.use(authenticate);

// Normalize user context (JWT only gives userId, tenantId, email)
router.use(async (req: any, _res, next) => {
  if (req.user) {
    req.user.id = req.user.userId || req.user.id;
    try {
      const dbUser = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: {
          dispatchRole: true,
          crmRole: true,
          canManageStock: true,
          employee: {
            select: { officeId: true },
          },
          userRoles: {
            include: { role: true },
          },
        },
      });
      if (dbUser) {
        req.user.roles = dbUser.userRoles.map((ur: any) => ({
          id: ur.role.id,
          name: ur.role.name,
          roleName: ur.role.name,
          isSuperHR: ur.role.isSuperHR,
          scope: ur.role.scope,
        }));
        req.user.dispatchRole = dbUser.dispatchRole;
        req.user.crmRole = dbUser.crmRole;
        req.user.canManageStock = dbUser.canManageStock;
        req.user.officeId = dbUser.employee?.officeId;
      }
    } catch (e) {
      // ignore
    }
  }
  next();
});

// =========================================================================
// DASHBOARD
// =========================================================================
router.get('/dashboard', async (req: any, res) => {
  const result = await dispatchService.getDispatchDashboardOverview(
    req.user.tenantId,
    { id: req.user.id, roles: req.user.roles, dispatchRole: req.user.dispatchRole }
  );
  res.json(result);
});

// =========================================================================
// ASSIGNABLE DISPATCH USERS & TEAM ACCESS
// =========================================================================
router.get('/assignable-users', async (req: any, res) => {
  const users = await getAssignableDispatchUsers(
    req.user.id,
    req.user.roles,
    req.user.tenantId
  );
  res.json(users);
});

router.get('/team-users', async (req: any, res) => {
  const users = await dispatchService.getDispatchTeamUsers(req.user.tenantId);
  res.json(users);
});

router.get('/all-portal-users', async (req: any, res) => {
  const users = await dispatchService.getAllPortalUsersForDispatch(req.user.tenantId);
  res.json(users);
});

router.post('/access/toggle', async (req: any, res) => {
  const { userId, grant, isDispatchOnly, dispatchRole, dispatchReportsToId, canManageStock, allowedOfficeIds } = req.body;
  if (!userId) throw new BadRequestError('userId is required');
  if (typeof grant !== 'boolean') throw new BadRequestError('grant boolean is required');

  const result = await dispatchService.toggleDispatchUserAccess(
    req.user.tenantId,
    userId,
    grant,
    { isDispatchOnly, dispatchRole, dispatchReportsToId, canManageStock, allowedOfficeIds }
  );
  res.json(result);
});

// =========================================================================
// DISPATCH ORDERS
// =========================================================================
router.get('/orders', async (req: any, res) => {
  const orders = await dispatchService.getDispatchOrders(
    req.user.tenantId,
    { id: req.user.id, roles: req.user.roles, dispatchRole: req.user.dispatchRole },
    req.query
  );
  res.json(orders);
});

// Central Payments Ledger (linked to quotations and dispatch orders)
router.get('/payments', async (req: any, res) => {
  const result = await dispatchService.getAllPayments(
    req.user.tenantId,
    req.query
  );
  res.json(result);
});

router.get('/orders/:id', async (req: any, res) => {
  const order = await dispatchService.getDispatchOrderById(req.user.tenantId, req.params.id);
  res.json(order);
});

router.put('/orders/:id', async (req: any, res) => {
  const updated = await dispatchService.updateDispatchOrder(
    req.user.tenantId,
    req.params.id,
    req.body,
    req.user.id
  );
  res.json(updated);
});

router.put('/orders/:id/status', async (req: any, res) => {
  const { status, ...metadata } = req.body;
  if (!status) throw new BadRequestError('Status is required');

  const updated = await dispatchService.updateDispatchStatus(
    req.user.tenantId,
    req.params.id,
    status,
    metadata,
    req.user.id
  );
  res.json(updated);
});

router.put('/orders/:id/assign', async (req: any, res) => {
  const updated = await dispatchService.assignDispatchOrder(
    req.user.tenantId,
    req.params.id,
    req.body,
    req.user.id
  );
  res.json(updated);
});

router.post('/orders/:id/payments', async (req: any, res) => {
  const payment = await dispatchService.addDispatchPayment(
    req.user.tenantId,
    req.params.id,
    req.body,
    req.user.id
  );
  res.json(payment);
});

router.put('/orders/:id/verify-payment', async (req: any, res) => {
  const result = await dispatchService.verifyDispatchPayment(
    req.user.tenantId,
    req.params.id,
    req.user.id,
    req.body
  );
  res.json(result);
});

// Upload Proforma Invoice (PI) document
router.post('/orders/:id/upload-pi', piUpload.single('file'), async (req: any, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }
    const tenantId = req.user.tenantId;
    const dir = path.resolve(__dirname, `../../../uploads/${tenantId}/proforma-invoices`);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const ext = path.extname(req.file.originalname) || '.pdf';
    const filename = `${uuidv4()}${ext}`;
    fs.writeFileSync(path.join(dir, filename), req.file.buffer);

    const url = `/uploads/${tenantId}/proforma-invoices/${filename}`;

    const invoiceNumber = req.body.invoiceNumber;
    const invoiceDate = req.body.invoiceDate;
    const updated = await dispatchService.updateProformaInvoice(tenantId, req.params.id, req.user.id, {
      invoiceUrl: url,
      invoiceNumber,
      invoiceDate,
    });

    res.json({ success: true, url, filename: req.file.originalname, order: updated });
  } catch (error: any) {
    res.status(500).json({ success: false, message: 'Failed to upload Proforma Invoice', error: error.message });
  }
});

router.put('/orders/:id/proforma-invoice', async (req: any, res) => {
  const result = await dispatchService.updateProformaInvoice(
    req.user.tenantId,
    req.params.id,
    req.user.id,
    req.body
  );
  res.json(result);
});

router.put('/orders/:id/transfer-office', async (req: any, res) => {
  const { toOfficeId, assignedToId, coordinatorId, notes } = req.body;
  if (!toOfficeId) throw new BadRequestError('toOfficeId is required');

  const result = await dispatchService.transferOrderOffice(
    req.user.tenantId,
    req.params.id,
    { toOfficeId, assignedToId, coordinatorId, notes },
    req.user.id,
    req.user.roles
  );
  res.json(result);
});

// =========================================================================
// INVENTORY & STOCK
// =========================================================================
router.get('/inventory', async (req: any, res) => {
  const items = await dispatchService.getInventory(req.user.tenantId, req.query);
  res.json(items);
});

router.get('/inventory/low-stock-alerts', async (req: any, res) => {
  const result = await dispatchService.checkLowStockAlerts(
    req.user.tenantId,
    req.user.id,
    req.user.roles
  );
  res.json(result);
});

router.post('/inventory/adjust', async (req: any, res) => {
  const { productId, changeType, quantity, reason, officeId, referenceId } = req.body;
  if (!productId) throw new BadRequestError('productId is required');
  if (!changeType) throw new BadRequestError('changeType is required');
  if (!quantity) throw new BadRequestError('quantity is required');

  const result = await dispatchService.adjustStock(
    req.user.tenantId,
    productId,
    { changeType, quantity, reason, officeId, referenceId },
    req.user.id,
    req.user.roles
  );
  res.json(result);
});

router.post('/inventory/transfer', async (req: any, res) => {
  const { productId, fromOfficeId, toOfficeId, quantity, reason } = req.body;
  if (!productId || !fromOfficeId || !toOfficeId || !quantity) {
    throw new BadRequestError('productId, fromOfficeId, toOfficeId, and quantity are required');
  }

  const result = await dispatchService.transferStock(
    req.user.tenantId,
    {
      productId,
      fromOfficeId,
      toOfficeId,
      quantity,
      reason: reason || 'Inter-office stock transfer',
    },
    req.user.id,
    req.user.roles
  );
  res.json(result);
});

// =========================================================================
// DAILY PHYSICAL INVENTORY AUDIT & GODOWN HEAD APPROVAL
// =========================================================================
router.get('/godowns/auditors', async (req: any, res) => {
  const result = await dispatchService.getGodownAuditors(req.user.tenantId);
  res.json(result);
});

router.post('/godowns/:officeId/auditor', async (req: any, res) => {
  const { auditorUserId } = req.body;
  const result = await dispatchService.setGodownAuditor(
    req.user.tenantId,
    req.params.officeId,
    auditorUserId || null
  );
  res.json(result);
});

router.get('/inventory/daily-audit/form', async (req: any, res) => {
  const officeId = req.query.officeId || req.user.officeId;
  if (!officeId) throw new BadRequestError('officeId query param is required');

  const form = await dispatchService.getDailyAuditForm(
    req.user.tenantId,
    String(officeId),
    req.user.id
  );
  res.json(form);
});

router.post('/inventory/daily-audit/submit', async (req: any, res) => {
  const { officeId, items } = req.body;
  const targetOfficeId = officeId || req.user.officeId;
  if (!targetOfficeId) throw new BadRequestError('officeId is required');

  const result = await dispatchService.submitDailyAudit(
    req.user.tenantId,
    String(targetOfficeId),
    req.user.id,
    { items }
  );
  res.json(result);
});

router.get('/inventory/daily-audit/list', async (req: any, res) => {
  const audits = await dispatchService.getDailyAuditsList(req.user.tenantId, req.query);
  res.json(audits);
});

router.get('/inventory/daily-audit/:id', async (req: any, res) => {
  const audit = await dispatchService.getDailyAuditById(req.user.tenantId, req.params.id);
  res.json(audit);
});

router.post('/inventory/daily-audit/:id/review', async (req: any, res) => {
  const { decision, reviewNotes, rejectionReason } = req.body;
  if (!decision || (decision !== 'APPROVE' && decision !== 'REJECT')) {
    throw new BadRequestError('Valid decision (APPROVE or REJECT) is required');
  }

  const result = await dispatchService.reviewDailyAudit(
    req.user.tenantId,
    req.params.id,
    req.user.id,
    decision,
    { reviewNotes, rejectionReason }
  );
  res.json(result);
});

router.get('/stock-permissions', async (req: any, res) => {
  const permissions = await dispatchService.getStockPermissions(req.user.tenantId);
  res.json(permissions);
});

router.post('/stock-permissions', async (req: any, res) => {
  const { permissions } = req.body;
  if (!Array.isArray(permissions)) throw new BadRequestError('permissions array is required');
  const result = await dispatchService.saveStockPermissions(req.user.tenantId, permissions);
  res.json(result);
});

router.get('/user-stock-access', async (req: any, res) => {
  const access = await dispatchService.getUserStockAccess(req.user.tenantId, req.user.id);
  res.json(access);
});

router.get('/offices', async (req: any, res) => {
  const offices = await prisma.office.findMany({
    where: { company: { tenantId: req.user.tenantId }, isActive: true },
    select: {
      id: true,
      name: true,
      code: true,
      city: true,
      state: true,
      stateName: true,
      address: true,
      godownAddress: true,
    },
    orderBy: { name: 'asc' },
  });
  res.json(offices);
});

router.post('/inventory/products', async (req: any, res) => {
  if (!req.body.name?.trim()) throw new BadRequestError('Product name is required');
  const product = await dispatchService.createInventoryProduct(
    req.user.tenantId,
    req.body,
    req.user.id,
    req.user.roles
  );
  res.json(product);
});

router.get('/inventory/history', async (req: any, res) => {
  const history = await dispatchService.getStockMovements(req.user.tenantId, req.query);
  res.json(history);
});

// =========================================================================
// DISPATCH ROLES & HIERARCHY
// =========================================================================
router.get('/roles', async (req: any, res) => {
  const roles = await dispatchService.getDispatchRoles(req.user.tenantId);
  res.json(roles);
});

router.post('/roles', async (req: any, res) => {
  const role = await dispatchService.createDispatchRole(req.user.tenantId, req.body);
  res.json(role);
});

router.put('/roles/reorder', async (req: any, res) => {
  const { roleIds } = req.body;
  if (!roleIds) throw new BadRequestError('roleIds is required');
  const roles = await dispatchService.reorderDispatchRoles(req.user.tenantId, roleIds);
  res.json(roles);
});

router.put('/roles/:id', async (req: any, res) => {
  const role = await dispatchService.updateDispatchRole(req.user.tenantId, req.params.id, req.body);
  res.json(role);
});

router.delete('/roles/:id', async (req: any, res) => {
  const result = await dispatchService.deleteDispatchRole(req.user.tenantId, req.params.id);
  res.json(result);
});

router.put('/users/:id/dispatch-role', async (req: any, res) => {
  const user = await dispatchService.updateUserDispatchRole(
    req.user.tenantId,
    req.params.id,
    req.body
  );
  res.json(user);
});

export default router;
