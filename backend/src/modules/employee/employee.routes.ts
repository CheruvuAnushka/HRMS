import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import { employeeService } from './employee.service';
import { createEmployeeSchema, updateEmployeeSchema, transferEmployeeSchema, exitEmployeeSchema } from './employee.validators';

const router = Router();
router.use(authenticate, loadPermissions);

// GET /api/employees - List employees
router.get('/', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const perms = (req as any).permissions;
  
  // Strict Scope Demo Limits
  let queryOfficeId = req.query.officeId as string;
  let queryCompanyId = req.query.companyId as string;

  if (!perms.isSuperHR && !perms.tenantScoped) {
     if (perms.officeIds.length > 0) queryOfficeId = perms.officeIds[0];
     else if (perms.companyIds.length > 0) queryCompanyId = perms.companyIds[0];
  }

  const { data, total } = await employeeService.getAll(req.user!.tenantId, pagination, {
    search: req.query.search as string,
    companyId: queryCompanyId,
    officeId: queryOfficeId,
    departmentId: req.query.departmentId as string,
    status: req.query.status as any,
    currentUserId: req.user!.userId,
    isSuperHR: perms.isSuperHR || perms.tenantScoped,
  });
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});


// POST /api/employees - Create employee
router.post('/', requirePermission('employee:create'), validate(createEmployeeSchema), async (req, res) => {
  const perms = (req as any).permissions;
  const body = req.body;
  
  // Enforce implicit scope on creation for Demo
  if (!perms.isSuperHR && !perms.tenantScoped) {
     if (perms.officeIds.length > 0) {
        body.officeId = perms.officeIds[0];
     }
     if (perms.companyIds.length > 0) {
        body.primaryCompanyId = perms.companyIds[0];
     }
  }

  const employee = await employeeService.create(req.user!.tenantId, body);
  sendCreated(res, employee);
});

// GET /api/employees/exit-requests/all
router.get('/exit-requests/all', async (req, res) => {
  const perms = (req as any).permissions;
  const requests = await employeeService.getExitRequests(req.user!.tenantId, req.user!.userId, perms.isSuperHR);
  sendSuccess(res, requests);
});

// PUT /api/employees/exit-requests/:requestId/manager
router.put('/exit-requests/:requestId/manager', async (req, res) => {
  const { status } = req.body;
  const request = await employeeService.updateExitRequestStatus(req.user!.tenantId, req.params.requestId, 'MANAGER', status, req.user!.userId);
  sendSuccess(res, request, 200, 'Manager status updated');
});

// PUT /api/employees/exit-requests/:requestId/hr
router.put('/exit-requests/:requestId/hr', requirePermission('employee:exit'), async (req, res) => {
  const { status } = req.body;
  const request = await employeeService.updateExitRequestStatus(req.user!.tenantId, req.params.requestId, 'HR', status, req.user!.userId);
  sendSuccess(res, request, 200, 'HR status updated');
});

// GET /api/employees/:id - Get employee details
router.get('/:id', async (req, res) => {
  const employee = await employeeService.getById(req.user!.tenantId, req.params.id);
  sendSuccess(res, employee);
});

// PUT /api/employees/:id - Update employee
router.put('/:id', requirePermission('employee:edit'), validate(updateEmployeeSchema), async (req, res) => {
  const employee = await employeeService.update(req.user!.tenantId, req.params.id, req.body, req.user!.userId);
  sendSuccess(res, employee, 200, 'Employee updated');
});

// POST /api/employees/:id/transfer - Transfer employee
router.post('/:id/transfer', requirePermission('employee:transfer'), validate(transferEmployeeSchema), async (req, res) => {
  const employee = await employeeService.transfer(req.user!.tenantId, req.params.id, req.body, req.user!.userId);
  sendSuccess(res, employee, 200, 'Employee transferred');
});

// POST /api/employees/:id/exit - Initiate exit
router.post('/:id/exit', requirePermission('employee:exit'), validate(exitEmployeeSchema), async (req, res) => {
  const employee = await employeeService.initiateExit(req.user!.tenantId, req.params.id, req.body, req.user!.userId);
  sendSuccess(res, employee, 200, 'Exit initiated');
});

// POST /api/employees/:id/complete-exit - Complete exit
router.post('/:id/complete-exit', requirePermission('employee:exit'), async (req, res) => {
  const employee = await employeeService.completeExit(req.user!.tenantId, req.params.id, req.user!.userId);
  sendSuccess(res, employee, 200, 'Exit completed');
});

// GET /api/employees/:id/history - Get employee history
router.get('/:id/history', async (req, res) => {
  const history = await employeeService.getHistory(req.user!.tenantId, req.params.id);
  sendSuccess(res, history);
});

// GET /api/employees/:id/direct-reports - Get direct reports
router.get('/:id/direct-reports', async (req, res) => {
  const reports = await employeeService.getDirectReports(req.user!.tenantId, req.params.id);
  sendSuccess(res, reports);
});

// POST /api/employees/:id/reactivate - Reactivate employee & linked user
router.post('/:id/reactivate', requirePermission('employee:edit'), async (req, res) => {
  const employee = await employeeService.reactivate(req.user!.tenantId, req.params.id, req.user!.userId);
  sendSuccess(res, employee, 200, 'Employee reactivated successfully');
});

// DELETE /api/employees/:id - Delete or archive employee & linked user
router.delete('/:id', requirePermission('employee:exit'), async (req, res) => {
  const isPermanent = req.query.permanent === 'true';
  const employee = await employeeService.delete(req.user!.tenantId, req.params.id, isPermanent, req.user!.userId);
  sendSuccess(res, employee, 200, isPermanent ? 'Employee permanently deleted' : 'Employee deactivated and credentials archived');
});

export default router;
