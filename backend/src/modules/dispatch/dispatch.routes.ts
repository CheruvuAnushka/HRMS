import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { dispatchService } from './dispatch.service';
import { getAssignableDispatchUsers } from './dispatch-hierarchy.helper';
import { BadRequestError } from '../../utils/errors';

const router = Router();

// Protect all dispatch routes with authentication
router.use(authenticate);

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
  const { userId, grant, isDispatchOnly } = req.body;
  if (!userId) throw new BadRequestError('userId is required');
  if (typeof grant !== 'boolean') throw new BadRequestError('grant boolean is required');

  const result = await dispatchService.toggleDispatchUserAccess(
    req.user.tenantId,
    userId,
    grant,
    isDispatchOnly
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

// =========================================================================
// INVENTORY & STOCK
// =========================================================================
router.get('/inventory', async (req: any, res) => {
  const items = await dispatchService.getInventory(req.user.tenantId, req.query);
  res.json(items);
});

router.post('/inventory/adjust', async (req: any, res) => {
  const { productId, changeType, quantity, reason } = req.body;
  if (!productId) throw new BadRequestError('productId is required');
  if (!changeType) throw new BadRequestError('changeType is required');
  if (!quantity) throw new BadRequestError('quantity is required');

  const result = await dispatchService.adjustStock(
    req.user.tenantId,
    productId,
    { changeType, quantity, reason },
    req.user.id,
    req.user.roles
  );
  res.json(result);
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
