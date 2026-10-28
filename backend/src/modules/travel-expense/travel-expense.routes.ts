import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import { z } from 'zod';
import { validateApprovalPermissions } from '../../utils/approval';
import prisma from '../../config/database';

const router = Router();
router.use(authenticate, loadPermissions);

// ─── FILE UPLOAD ─────────────────────────────
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

router.post('/upload', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
  const tenantId = req.user!.tenantId;
  const dir = path.resolve(__dirname, `../../../uploads/${tenantId}/expenses`);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const ext = path.extname(req.file.originalname);
  const filename = `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`;
  fs.writeFileSync(path.join(dir, filename), req.file.buffer);
  const url = `/uploads/${tenantId}/expenses/${filename}`;
  sendSuccess(res, { url });
});

// ─── TRAVEL REQUESTS ────────────────────────

router.get('/travel-requests', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) {
    where.employeeId = req.query.employeeId;
  } else {
    where.employee = { ...(where.employee || {}), isActive: true };
  }
  if (req.query.status) where.workflowStatus = req.query.status;

  const perms = (req as any).permissions;
  if (!perms.isSuperHR && !perms.tenantScoped) {
    const currentUserEmployee = await prisma.employee.findUnique({
      where: { userId: req.user!.userId },
      select: { id: true }
    });
    if (currentUserEmployee) {
       where.employee = { OR: [{ id: currentUserEmployee.id }, { reportingManagerId: currentUserEmployee.id }] };
    } else {
       where.employeeId = 'NO_ACCESS';
    }
  }

  const [data, total] = await Promise.all([
    prisma.travelRequest.findMany({
      where, skip: pagination.skip, take: pagination.take,
      orderBy: { createdAt: 'desc' },
      include: { employee: { select: { id: true, firstName: true, lastName: true } } },
    }),
    prisma.travelRequest.count({ where }),
  ]);

  const parsedData = data.map(r => ({ ...r, attachmentUrl: parseAttachmentUrl(r.attachmentUrl) }));

  sendPaginated(res, parsedData, total, pagination.page, pagination.pageSize);
});

router.post('/travel-requests', async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });
  if (!employee) return res.status(400).json({ success: false, message: 'No employee record found' });

  // attachmentUrls is an array from the frontend; store as JSON string in the single attachmentUrl field
  const { attachmentUrls, ...bodyRest } = req.body;
  const attachmentUrl = attachmentUrls && attachmentUrls.length > 0
    ? JSON.stringify(attachmentUrls)
    : undefined;

  const request = await prisma.travelRequest.create({
    data: {
      tenantId: req.user!.tenantId,
      employeeId: employee.id,
      ...bodyRest,
      ...(attachmentUrl ? { attachmentUrl } : {}),
      travelStartDate: new Date(req.body.travelStartDate),
      travelEndDate: new Date(req.body.travelEndDate),
      workflowStatus: 'SUBMITTED',
    },
  });
  sendCreated(res, request);
});

const parseAttachmentUrl = (url: string | null) => {
  if (url && url.startsWith('[')) {
    try {
      const arr = JSON.parse(url);
      return arr.length > 0 ? arr[0] : null;
    } catch (e) {}
  }
  return url;
};

router.get('/travel-requests/my', async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });
  if (!employee) return sendSuccess(res, []);

  const data = await prisma.travelRequest.findMany({
    where: { employeeId: employee.id },
    orderBy: { createdAt: 'desc' },
  });
  
  const parsedData = data.map(r => ({ ...r, attachmentUrl: parseAttachmentUrl(r.attachmentUrl) }));
  sendSuccess(res, parsedData);
});

router.get('/travel-requests/team', async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });

  const userRoles = await prisma.userRole.findMany({
    where: { userId: req.user!.userId },
    include: { role: true },
  });
  const isHR = userRoles.some(ur => {
    const n = (ur.role.name || '').toUpperCase();
    return ur.role.isSuperHR || n.includes('HR') || n.includes('ADMIN');
  });

  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) {
    where.employeeId = req.query.employeeId as string;
  }
  if (employee) {
    if (!isHR) {
      where.employee = { reportingManagerId: employee.id, id: { not: employee.id } };
    } else {
      if (!req.query.employeeId && !req.query.includeSelf && req.query.teamOnly === 'true') {
        where.employee = { id: { not: employee.id } };
      }
    }
  }
  if (req.query.companyId) {
    where.employee = where.employee || {};
    where.employee.primaryCompanyId = req.query.companyId;
  }
  if (req.query.officeId) {
    where.employee = where.employee || {};
    where.employee.officeId = req.query.officeId;
  }
  if (req.query.startDate && req.query.endDate) {
    where.travelStartDate = { lte: new Date((req.query.endDate as string) + 'T23:59:59.999Z') };
    where.travelEndDate = { gte: new Date(req.query.startDate as string) };
  } else if (req.query.month) {
    const [year, month] = (req.query.month as string).split('-');
    const startDate = new Date(Date.UTC(Number(year), Number(month) - 1, 1, 0, 0, 0, 0));
    const endDate = new Date(Date.UTC(Number(year), Number(month), 0, 23, 59, 59, 999));
    where.travelStartDate = { lte: endDate };
    where.travelEndDate = { gte: startDate };
  }
  if (req.query.status) where.workflowStatus = req.query.status;

  const data = await prisma.travelRequest.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, department: { select: { name: true } } } },
    },
  });
  const parsedData = data.map(r => ({ ...r, attachmentUrl: parseAttachmentUrl(r.attachmentUrl) }));
  sendSuccess(res, parsedData);
});

router.get('/travel-requests/:id', async (req, res) => {
  const request = await prisma.travelRequest.findUnique({
    where: { id: req.params.id },
    include: {
      employee: {
        select: {
          id: true, firstName: true, lastName: true, employeeCode: true,
          department: { select: { name: true } },
          office: { select: { name: true } },
        },
      },
      expenseClaims: true,
    },
  });
  if (!request) return res.status(404).json({ success: false, message: 'Request not found' });
  
  let approvedByName = null;
  let rejectedByName = null;
  if (request.approvedBy) {
    const approver = await prisma.user.findUnique({ where: { id: request.approvedBy }, select: { firstName: true, lastName: true } });
    if (approver) approvedByName = `${approver.firstName} ${approver.lastName}`;
  }
  if (request.rejectedBy) {
    const rejecter = await prisma.user.findUnique({ where: { id: request.rejectedBy }, select: { firstName: true, lastName: true } });
    if (rejecter) rejectedByName = `${rejecter.firstName} ${rejecter.lastName}`;
  }

  const parsedRequest = { ...request, attachmentUrl: parseAttachmentUrl(request.attachmentUrl), approvedByName, rejectedByName };
  sendSuccess(res, parsedRequest);
});

router.put('/travel-requests/:id', async (req, res) => {
  const reqInfo = await prisma.travelRequest.findUnique({ where: { id: req.params.id } });
  if (!reqInfo) return res.status(404).json({ success: false, message: 'Request not found' });

  const employee = await prisma.employee.findUnique({ where: { userId: req.user!.userId } });
  const isCreator = employee && employee.id === reqInfo.employeeId;

  const userRoles = await prisma.userRole.findMany({
    where: { userId: req.user!.userId },
    include: { role: true },
  });
  const isHR = userRoles.some(ur => ur.role.isSuperHR || ur.role.name === 'HR Manager');

  // Safety net logic
  if (!isCreator && !isHR) {
    return res.status(403).json({ success: false, message: 'Forbidden' });
  }
  if (!isHR && reqInfo.workflowStatus !== 'SUBMITTED') {
    return res.status(403).json({ success: false, message: 'Cannot edit request after it has been approved or rejected. Contact HR.' });
  }

  const { attachmentUrls, ...bodyRest } = req.body;
  const attachmentUrl = attachmentUrls && attachmentUrls.length > 0
    ? JSON.stringify(attachmentUrls)
    : undefined;

  const dataToUpdate: any = { ...bodyRest };
  if (attachmentUrl !== undefined) dataToUpdate.attachmentUrl = attachmentUrl;
  if (req.body.travelStartDate) dataToUpdate.travelStartDate = new Date(req.body.travelStartDate);
  if (req.body.travelEndDate) dataToUpdate.travelEndDate = new Date(req.body.travelEndDate);

  const updated = await prisma.travelRequest.update({
    where: { id: req.params.id },
    data: dataToUpdate,
  });
  sendSuccess(res, updated);
});

router.delete('/travel-requests/:id', async (req, res) => {
  const reqInfo = await prisma.travelRequest.findUnique({ where: { id: req.params.id } });
  if (!reqInfo) return res.status(404).json({ success: false, message: 'Request not found' });

  const employee = await prisma.employee.findUnique({ where: { userId: req.user!.userId } });
  const isCreator = employee && employee.id === reqInfo.employeeId;

  const userRoles = await prisma.userRole.findMany({
    where: { userId: req.user!.userId },
    include: { role: true },
  });
  const isHR = userRoles.some(ur => ur.role.isSuperHR || ur.role.name === 'HR Manager');

  // Safety net logic
  if (!isCreator && !isHR) {
    return res.status(403).json({ success: false, message: 'Forbidden' });
  }
  if (!isHR && reqInfo.workflowStatus !== 'SUBMITTED') {
    return res.status(403).json({ success: false, message: 'Cannot delete request after it has been approved or rejected. Contact HR.' });
  }

  // Also delete related expense claims first to avoid foreign key constraints
  await prisma.expenseClaim.deleteMany({
    where: { travelRequestId: req.params.id }
  });

  await prisma.travelRequest.delete({ where: { id: req.params.id } });
  sendSuccess(res, { deleted: true });
});

router.put('/travel-requests/:id/status', async (req, res) => {
  const reqInfo = await prisma.travelRequest.findUnique({ 
    where: { id: req.params.id },
    include: { employee: true }
  });
  if (!reqInfo) return res.status(404).json({ success: false, message: 'Request not found' });

  // Load current user employee
  const currentUserEmployee = await prisma.employee.findUnique({
    where: { userId: req.user!.userId },
    select: { id: true }
  });

  // Validate approval permissions
  const perms = (req as any).permissions;
  const { isHR } = validateApprovalPermissions(
    perms,
    currentUserEmployee,
    reqInfo.employeeId,
    reqInfo.employee.reportingManagerId,
    'travel:approve'
  );

  const status = req.body.status || req.body.workflowStatus;
  const approvedAmount = req.body.approvedAmount;
  const rejectionReason = req.body.rejectionReason;

  // Build update payload
  const data: any = {};

  if (status === 'REJECTED') {
    if (!isHR && reqInfo.workflowStatus !== 'SUBMITTED') {
      return res.status(400).json({ success: false, message: 'Managers can only reject SUBMITTED requests' });
    }
    // RM or HR reject → immediately REJECTED
    data.workflowStatus = 'REJECTED';
    data.rejectedBy = req.user!.userId;
    data.rejectionReason = rejectionReason || null;
  } else if (status === 'APPROVED' || status === 'HR_APPROVED' || status === 'RM_APPROVED') {
    if (isHR) {
      // HR approves → final approval, mark COMPLETED
      data.workflowStatus = 'COMPLETED';
      data.approvedBy = req.user!.userId;
      data.approvedAt = new Date();
      if (approvedAmount) data.approvedAmount = approvedAmount;
    } else {
      // RM approves → move to RM_APPROVED stage
      data.workflowStatus = 'RM_APPROVED';
      data.approvedBy = req.user!.userId;
      data.approvedAt = new Date();
    }
  } else {
    // fallthrough: set whatever status was passed
    data.workflowStatus = status;
  }

  const updated = await prisma.travelRequest.update({ where: { id: req.params.id }, data });
  sendSuccess(res, updated);
});

// ─── EXPENSE TYPES ──────────────────────────

router.get('/expense-types', async (req, res) => {
  const types = await prisma.expenseType.findMany({
    where: { tenantId: req.user!.tenantId, isActive: true },
  });
  sendSuccess(res, types);
});

router.post('/expense-types', requirePermission('expense:manage'), async (req, res) => {
  const type = await prisma.expenseType.create({
    data: { tenantId: req.user!.tenantId, ...req.body },
  });
  sendCreated(res, type);
});

// ─── EXPENSE CLAIMS ─────────────────────────

// ─── GET MY EXPENSE CLAIMS ─────────────────────────
router.get('/expense-claims', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  
  const currentUserEmployee = await prisma.employee.findUnique({
    where: { userId: req.user!.userId }
  });
  if (!currentUserEmployee) return sendPaginated(res, [], 0, pagination.page, pagination.pageSize);

  const where: any = { tenantId: req.user!.tenantId, employeeId: currentUserEmployee.id };
  if (req.query.status) where.workflowStatus = req.query.status;

  const [data, total] = await Promise.all([
    prisma.expenseClaim.findMany({
      where, skip: pagination.skip, take: pagination.take,
      orderBy: { createdAt: 'desc' },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true } },
        items: { include: { expenseType: true } },
      },
    }),
    prisma.expenseClaim.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

// ─── GET TEAM EXPENSE CLAIMS / ALL CLAIMS ────────────────────────
router.get(['/expense-claims/team', '/expense-claims/all', '/claims', '/claims/all'], async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) {
    where.employeeId = req.query.employeeId;
  } else {
    where.employee = { ...(where.employee || {}), isActive: true };
  }
  if (req.query.status) where.workflowStatus = req.query.status;

  const perms = (req as any).permissions || {};
  const isSuperHR = perms.isSuperHR || perms.tenantScoped || (perms.roles || []).some((r: any) => {
    const n = (r.roleName || r.name || '').toUpperCase();
    return n.includes('ADMIN') || n.includes('HR');
  });
  const currentUserEmployee = await prisma.employee.findUnique({
    where: { userId: req.user!.userId },
    select: { id: true }
  });

  if (!isSuperHR) {
    if (currentUserEmployee) {
       where.employee = { reportingManagerId: currentUserEmployee.id, id: { not: currentUserEmployee.id } };
    } else {
       where.employeeId = 'NO_ACCESS';
    }
  } else if (currentUserEmployee) {
    if (!req.query.employeeId && !req.query.includeSelf && req.query.teamOnly === 'true') {
      where.employee = { id: { not: currentUserEmployee.id } };
    }
  }

  if (req.query.companyId) {
    where.employee = where.employee || {};
    where.employee.primaryCompanyId = req.query.companyId;
  }
  if (req.query.officeId) {
    where.employee = where.employee || {};
    where.employee.officeId = req.query.officeId;
  }
  if (req.query.startDate && req.query.endDate) {
    where.createdAt = {
      gte: new Date(req.query.startDate as string),
      lte: new Date(req.query.endDate as string)
    };
  } else if (req.query.month) {
    const [year, month] = (req.query.month as string).split('-');
    const startDate = new Date(Date.UTC(Number(year), Number(month) - 1, 1, 0, 0, 0, 0));
    const endDate = new Date(Date.UTC(Number(year), Number(month), 0, 23, 59, 59, 999));
    where.createdAt = { gte: startDate, lte: endDate };
  }

  const [data, total] = await Promise.all([
    prisma.expenseClaim.findMany({
      where, skip: pagination.skip, take: pagination.take,
      orderBy: { createdAt: 'desc' },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true } },
        items: { include: { expenseType: true } },
      },
    }),
    prisma.expenseClaim.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

router.post('/expense-claims', async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });
  if (!employee) return res.status(400).json({ success: false, message: 'No employee record found' });

  const { items, ...claimData } = req.body;
  
  if (items && items.length > 0) {
    const expenseTypeIds = [...new Set(items.map((i: any) => i.expenseTypeId))];
    const types = await prisma.expenseType.findMany({ where: { id: { in: expenseTypeIds as string[] } } });
    const typeMap = new Map(types.map(t => [t.id, t]));

    for (const item of items) {
      const type = typeMap.get(item.expenseTypeId);
      if (!type) return res.status(400).json({ success: false, message: `Invalid expense type ID: ${item.expenseTypeId}` });
      
      if (type.maxAmount !== null && item.amount > type.maxAmount) {
        return res.status(400).json({ success: false, message: `Amount for ${type.name} exceeds the maximum limit of ${type.maxAmount}` });
      }
      if (type.requiresReceipt && (!item.receiptUrls || item.receiptUrls.length === 0)) {
        return res.status(400).json({ success: false, message: `Receipt is required for ${type.name}` });
      }
    }
  }

  const totalAmount = items?.reduce((sum: number, item: any) => sum + item.amount, 0) || 0;

  const claim = await prisma.expenseClaim.create({
    data: {
      tenantId: req.user!.tenantId,
      employeeId: employee.id,
      ...claimData,
      totalAmount,
      workflowStatus: 'SUBMITTED',
      items: items ? {
        create: items.map((item: any) => ({
          ...item,
          date: new Date(item.date),
        })),
      } : undefined,
    },
    include: { items: true },
  });
  sendCreated(res, claim);
});

// ─── GET SINGLE EXPENSE CLAIM ────────────────

router.get('/expense-claims/:id', async (req, res) => {
  const claim = await prisma.expenseClaim.findUnique({
    where: { id: req.params.id },
    include: {
      employee: {
        select: {
          id: true, firstName: true, lastName: true, employeeCode: true,
          department: { select: { name: true } },
        },
      },
      items: { include: { expenseType: true } },
      travelRequest: { select: { id: true, purpose: true, destination: true } },
    },
  });
  if (!claim) return res.status(404).json({ success: false, message: 'Expense claim not found' });

  let approvedByName = null;
  let rejectedByName = null;
  if (claim.approvedBy) {
    const approver = await prisma.user.findUnique({ where: { id: claim.approvedBy }, select: { firstName: true, lastName: true } });
    if (approver) approvedByName = `${approver.firstName} ${approver.lastName}`;
  }
  if (claim.rejectedBy) {
    const rejecter = await prisma.user.findUnique({ where: { id: claim.rejectedBy }, select: { firstName: true, lastName: true } });
    if (rejecter) rejectedByName = `${rejecter.firstName} ${rejecter.lastName}`;
  }

  sendSuccess(res, { ...claim, approvedByName, rejectedByName });
});

// ─── APPROVE / REJECT EXPENSE CLAIM ─────────

router.put('/expense-claims/:id/status', async (req, res) => {
  const reqInfo = await prisma.expenseClaim.findUnique({ 
    where: { id: req.params.id },
    include: { employee: true }
  });
  if (!reqInfo) return res.status(404).json({ success: false, message: 'Expense claim not found' });

  // Load current user employee
  const currentUserEmployee = await prisma.employee.findUnique({
    where: { userId: req.user!.userId },
    select: { id: true }
  });

  // Validate approval permissions
  const perms = (req as any).permissions;
  const { isHR } = validateApprovalPermissions(
    perms,
    currentUserEmployee,
    reqInfo.employeeId,
    reqInfo.employee.reportingManagerId,
    'expense:approve'
  );

  const status = req.body.status || req.body.workflowStatus;
  const approvedItems = req.body.approvedItems;
  const rejectionReason = req.body.rejectionReason;
  const data: any = {};

  let newTotalApprovedAmount = reqInfo.approvedAmount;

  if (approvedItems && Array.isArray(approvedItems)) {
    let total = 0;
    for (const ai of approvedItems) {
      await prisma.expenseClaimItem.update({
        where: { id: ai.itemId },
        data: { approvedAmount: ai.approvedAmount }
      });
      total += ai.approvedAmount;
    }
    newTotalApprovedAmount = total;
  } else if (reqInfo.approvedAmount == null && status !== 'REJECTED') {
    newTotalApprovedAmount = reqInfo.totalAmount;
  }

  if (status === 'REJECTED') {
    if (!isHR && reqInfo.workflowStatus !== 'SUBMITTED') {
      return res.status(400).json({ success: false, message: 'Managers can only reject SUBMITTED requests' });
    }
    // RM or HR reject → immediately REJECTED
    data.workflowStatus = 'REJECTED';
    data.rejectedBy = req.user!.userId;
    data.rejectionReason = rejectionReason || null;
  } else if (status === 'APPROVED' || status === 'HR_APPROVED' || status === 'RM_APPROVED') {
    if (isHR) {
      // HR approves → final approval
      data.workflowStatus = 'HR_APPROVED';
      data.approvedBy = req.user!.userId;
      data.approvedAt = new Date();
      data.approvedAmount = newTotalApprovedAmount;
    } else {
      // RM approves → move to RM_APPROVED stage
      data.workflowStatus = 'RM_APPROVED';
      data.approvedBy = req.user!.userId;
      data.approvedAt = new Date();
      data.approvedAmount = newTotalApprovedAmount;
    }
  } else {
    data.workflowStatus = status;
  }

  const updated = await prisma.expenseClaim.update({ where: { id: req.params.id }, data });
  sendSuccess(res, updated);
});

export default router;
