import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import { employeeService } from './employee.service';
import { employeeImportService } from './employeeImportService';
import { createEmployeeSchema, updateEmployeeSchema, transferEmployeeSchema, exitEmployeeSchema } from './employee.validators';
import prisma from '../../config/database';
import multer from 'multer';
import { fileStorage } from '../../services/fileStorage';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

const router = Router();
router.use(authenticate, loadPermissions);

// GET /api/employees - List employees
router.get('/', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const perms = (req as any).permissions;
  
  // Setup query scope for managers vs super hr
  let queryOfficeId = req.query.officeId as string;
  let queryCompanyId = req.query.companyId as string;

  const isSuperOrTenant = Boolean(perms.isSuperHR || perms.tenantScoped);
  const hasEmployeeView = Boolean(
    isSuperOrTenant ||
    perms.permissions?.includes('employee:view') ||
    perms.permissions?.includes('employee:manage') ||
    perms.roles?.some((r: any) => /admin|super|hr|owner|director|manager/i.test(r.roleName))
  );

  const { data, total } = await employeeService.getAll(req.user!.tenantId, pagination, {
    search: req.query.search as string,
    companyId: queryCompanyId,
    officeId: queryOfficeId,
    departmentId: req.query.departmentId as string,
    status: req.query.status as any,
    currentUserId: req.user!.userId,
    isSuperHR: isSuperOrTenant,
    hasEmployeeView,
    scopedCompanyIds: perms.companyIds || [],
    scopedOfficeIds: perms.officeIds || [],
  });
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});


// POST /api/employees - Create employee
router.post('/', requirePermission('employee:create'), validate(createEmployeeSchema), async (req, res) => {
  const perms = (req as any).permissions;
  const body = req.body;
  
  // Enforce implicit scope on creation for Demo/Scoped users
  if (!perms.isSuperHR && !perms.tenantScoped) {
     if (perms.officeIds && perms.officeIds.length > 0 && (!body.officeId || !perms.officeIds.includes(body.officeId))) {
        body.officeId = perms.officeIds[0];
     }
     if (perms.companyIds && perms.companyIds.length > 0 && (!body.primaryCompanyId || !perms.companyIds.includes(body.primaryCompanyId))) {
        body.primaryCompanyId = perms.companyIds[0];
     }
  }

  const employee = await employeeService.create(req.user!.tenantId, body);
  sendCreated(res, employee);
});

// GET /api/employees/import/template - Download employee import Excel template
router.get('/import/template', requirePermission('employee:create'), async (req, res) => {
  await employeeImportService.generateTemplate(req.user!.tenantId, res);
});

// POST /api/employees/import - Bulk import employees from Excel or CSV
router.post('/import', requirePermission('employee:create'), upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Please upload an Excel or CSV file to import.' });
  }

  const result = await employeeImportService.importEmployees(
    req.user!.tenantId,
    req.file.buffer,
    req.file.originalname
  );

  sendSuccess(res, result, 200, `Import completed: ${result.imported} imported, ${result.skipped} skipped, ${result.failed} failed.`);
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
  const perms = (req as any).permissions;
  const isGlobalViewer = perms.isSuperHR || perms.tenantScoped || perms.roles?.some((r: any) => /admin|super|hr|owner/i.test(r.roleName));

  if (!isGlobalViewer) {
    const currentEmp = await prisma.employee.findUnique({ where: { userId: req.user!.userId } });
    if (!currentEmp) return res.status(403).json({ success: false, message: 'Forbidden' });
    
    // Check if looking at someone else's profile
    if (currentEmp.id !== req.params.id) {
       const descendants = await employeeService.getDescendantEmployeeIds(req.user!.tenantId, currentEmp.id);
       if (!descendants.includes(req.params.id)) {
           return res.status(403).json({ success: false, message: 'You do not have permission to view this employee' });
       }
    }
  }

  const employee = await employeeService.getById(req.user!.tenantId, req.params.id);
  if (!employee) return res.status(404).json({ success: false, message: 'Employee not found' });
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

// GET /api/employees/:id/daily-view - Get comprehensive daily data
router.get('/:id/daily-view', async (req, res) => {
  const perms = (req as any).permissions;
  const isGlobalViewer = perms.isSuperHR || perms.tenantScoped || perms.roles?.some((r: any) => /admin|super|hr|owner/i.test(r.roleName));

  if (!isGlobalViewer) {
    const currentEmp = await prisma.employee.findUnique({ where: { userId: req.user!.userId } });
    if (!currentEmp) return res.status(403).json({ success: false, message: 'Forbidden' });
    
    if (currentEmp.id !== req.params.id) {
       const descendants = await employeeService.getDescendantEmployeeIds(req.user!.tenantId, currentEmp.id);
       if (!descendants.includes(req.params.id)) {
           return res.status(403).json({ success: false, message: 'You do not have permission to view this employee' });
       }
    }
  }

  const tenantId = req.user!.tenantId;
  const employeeId = req.params.id;
  const dStr = req.query.date as string || new Date().toISOString();
  
  const targetDate = new Date(dStr.endsWith('Z') ? dStr : dStr + 'Z');
  const startOfDay = new Date(targetDate);
  startOfDay.setUTCHours(0, 0, 0, 0);
  const endOfDay = new Date(targetDate);
  endOfDay.setUTCHours(23, 59, 59, 999);

  const startOfMonth = new Date(startOfDay.getFullYear(), startOfDay.getMonth(), 1);
  const endOfMonth = new Date(startOfDay.getFullYear(), startOfDay.getMonth() + 1, 0, 23, 59, 59, 999);

  const previousDayStart = new Date(startOfDay);
  previousDayStart.setUTCDate(previousDayStart.getUTCDate() - 1);
  const previousDayEnd = new Date(endOfDay);
  previousDayEnd.setUTCDate(previousDayEnd.getUTCDate() - 1);

  // 1. Employee Info & Remote Checkin
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId, tenantId },
    select: { allowRemoteCheckIn: true, firstName: true, lastName: true, employeeCode: true },
  });
  if (!employee) return res.status(404).json({ success: false, message: 'Employee not found' });

  // 2. Today's Attendance
  const attendanceToday = await prisma.attendance.findFirst({
    where: { tenantId, employeeId, date: { gte: startOfDay, lte: endOfDay } },
    include: { sessions: true },
  });

  // 3. Today's Travel Logs
  const travelLogsToday = await prisma.travelLog.findMany({
    where: { tenantId, employeeId, date: { gte: startOfDay, lte: endOfDay } },
  });

  // 4. Overlapping Leaves
  const leavesToday = await prisma.leaveApplication.findMany({
    where: {
      tenantId, employeeId, workflowStatus: { in: ['HR_APPROVED', 'COMPLETED'] },
      startDate: { lte: endOfDay }, endDate: { gte: startOfDay },
    },
  });

  // 5. Overlapping Travel Requests
  const travelRequestsToday = await prisma.travelRequest.findMany({
    where: {
      tenantId, employeeId, workflowStatus: { in: ['RM_APPROVED', 'HR_APPROVED', 'COMPLETED'] },
      travelStartDate: { lte: endOfDay }, travelEndDate: { gte: startOfDay },
    },
  });

  // 6. Monthly Stats
  const monthlyAttendanceCount = await prisma.attendance.count({
    where: { tenantId, employeeId, status: 'PRESENT', date: { gte: startOfMonth, lte: endOfMonth } },
  });
  const monthlyApprovedTravelLogsCount = await prisma.travelLog.count({
    where: { tenantId, employeeId, workflowStatus: { in: ['HR_APPROVED', 'COMPLETED'] }, date: { gte: startOfMonth, lte: endOfMonth } },
  });

  // 7. Pending Requests Total (Leaves + Travel + Expense)
  const [pendingLeaves, pendingTravels, pendingExpenses] = await Promise.all([
    prisma.leaveApplication.count({ where: { tenantId, employeeId, workflowStatus: 'SUBMITTED' } }),
    prisma.travelRequest.count({ where: { tenantId, employeeId, workflowStatus: 'SUBMITTED' } }),
    prisma.expenseClaim.count({ where: { tenantId, employeeId, workflowStatus: 'SUBMITTED' } }),
  ]);
  const pendingRequestsTotal = pendingLeaves + pendingTravels + pendingExpenses;

  // 8. Previous Day Status
  let prevDayStatus = 'NOT_CHECKED_IN';
  const prevAttendance = await prisma.attendance.findFirst({
    where: { tenantId, employeeId, date: { gte: previousDayStart, lte: previousDayEnd } },
  });
  if (prevAttendance) {
    prevDayStatus = prevAttendance.status;
  } else {
    // Check if was on leave
    const prevLeave = await prisma.leaveApplication.findFirst({
      where: {
        tenantId, employeeId, workflowStatus: { in: ['HR_APPROVED', 'COMPLETED'] },
        startDate: { lte: previousDayEnd }, endDate: { gte: previousDayStart },
      },
    });
    if (prevLeave) prevDayStatus = 'ON_LEAVE';
  }

  sendSuccess(res, {
    allowRemoteCheckin: employee.allowRemoteCheckIn,
    attendanceToday,
    travelLogsToday,
    leavesToday,
    travelRequestsToday,
    monthlyAttendanceCount,
    monthlyApprovedTravelLogsCount,
    pendingRequestsTotal,
    prevDayStatus,
  });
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

// POST /api/employees/:id/avatar - Upload employee profile picture
router.post('/:id/avatar', upload.single('avatar'), async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
  const result = await fileStorage.save(
    req.user!.tenantId,
    req.params.id,
    'PROFILE_PICTURE',
    req.file.originalname,
    req.file.buffer
  );
  const profileImageUrl = `/uploads/${result.filePath}`;

  const employee = await prisma.employee.update({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
    data: { profileImageUrl }
  });

  await prisma.document.create({
    data: {
      tenantId: req.user!.tenantId,
      employeeId: req.params.id,
      documentType: 'PROFILE_PICTURE',
      name: req.file.originalname,
      filePath: result.filePath,
      fileSize: result.fileSize,
      mimeType: req.file.mimetype,
      uploadedBy: req.user!.userId,
    }
  });

  if (employee.userId) {
    await prisma.user.update({
      where: { id: employee.userId },
      data: { profileImageUrl }
    }).catch(() => {});
  }

  sendSuccess(res, { profileImageUrl }, 200, 'Profile picture updated successfully');
});

// DELETE /api/employees/:id - Delete or archive employee & linked user
router.delete('/:id', requirePermission('employee:exit'), async (req, res) => {
  const isPermanent = req.query.permanent === 'true';
  const employee = await employeeService.delete(req.user!.tenantId, req.params.id, isPermanent, req.user!.userId);
  sendSuccess(res, employee, 200, isPermanent ? 'Employee permanently deleted' : 'Employee deactivated and credentials archived');
});

export default router;
