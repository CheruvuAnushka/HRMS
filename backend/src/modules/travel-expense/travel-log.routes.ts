import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import { validateApprovalPermissions } from '../../utils/approval';
import prisma from '../../config/database';
import { z } from 'zod';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

const router = Router();
router.use(authenticate, loadPermissions);

// ─── FILE UPLOAD ─────────────────────────────
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

router.post('/upload', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
  const tenantId = req.user!.tenantId;
  const dir = path.resolve(__dirname, `../../../uploads/${tenantId}/travel-logs`);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const ext = path.extname(req.file.originalname) || '.png';
  const filename = `${uuidv4()}${ext}`;
  fs.writeFileSync(path.join(dir, filename), req.file.buffer);

  const url = `/uploads/${tenantId}/travel-logs/${filename}`;
  sendSuccess(res, { url });
});

// ─── SCHEMAS ─────────────────────────────────

const createLogSchema = z.object({
  travelDate: z.string(),
  fromLocation: z.string().min(1),
  toLocation: z.string().min(1),
  startKm: z.number().min(0),
  endKm: z.number().min(0),
  purpose: z.string().nullable().optional().or(z.literal("")),
  startPhotoUrl: z.string().min(1, "Start photo is required"),
  endPhotoUrl: z.string().min(1, "End photo is required"),
});

const approveLogSchema = z.object({
  status: z.enum(['MANAGER_APPROVED', 'APPROVED', 'REJECTED']),
  rejectionReason: z.string().optional(),
});

// ─── GET TRAVEL LOGS ─────────────────────────

// ─── GET MY TRAVEL LOGS ──────────────────────
router.get('/my', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  
  const employee = await prisma.employee.findUnique({
    where: { userId: req.user!.userId }
  });
  if (!employee) return sendPaginated(res, [], 0, pagination.page, pagination.pageSize);

  const where: any = { tenantId: req.user!.tenantId, employeeId: employee.id };
  if (req.query.status) where.workflowStatus = req.query.status;

  const [data, total] = await Promise.all([
    prisma.travelLog.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { date: 'desc' },
      include: { employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, perKmRate: true } } }
    }),
    prisma.travelLog.count({ where })
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

// ─── GET TEAM TRAVEL LOGS ────────────────────
router.get('/team', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) where.employeeId = req.query.employeeId;
  if (req.query.status) where.workflowStatus = req.query.status;

  const perms = (req as any).permissions;
  const currentUserEmployee = await prisma.employee.findUnique({
    where: { userId: req.user!.userId },
    select: { id: true }
  });

  if (!perms.isSuperHR && !perms.tenantScoped) {
    if (currentUserEmployee) {
       // Regular employee sees their direct reports' logs
       where.employee = { reportingManagerId: currentUserEmployee.id };
    } else {
       where.employeeId = 'NO_ACCESS';
    }
  }

  const [data, total] = await Promise.all([
    prisma.travelLog.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { date: 'desc' },
      include: { employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, perKmRate: true } } }
    }),
    prisma.travelLog.count({ where })
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

// ─── CREATE TRAVEL LOG ───────────────────────

router.post('/', validate(createLogSchema), async (req, res) => {
  const currentUserEmployee = await prisma.employee.findUnique({
    where: { userId: req.user!.userId }
  });
  if (!currentUserEmployee) return res.status(403).json({ success: false, message: 'You must be an employee to log travel' });

  const { travelDate, fromLocation, toLocation, startKm, endKm, purpose, startPhotoUrl, endPhotoUrl } = req.body;
  if (endKm < startKm) return res.status(400).json({ success: false, message: 'End KM must be greater than or equal to Start KM' });
  
  const totalKm = endKm - startKm;

  const log = await prisma.travelLog.create({
    data: {
      tenantId: req.user!.tenantId,
      employeeId: currentUserEmployee.id,
      date: new Date(travelDate),
      fromLocation,
      toLocation,
      startKm,
      endKm,
      totalKm,
      purpose,
      startPhotoUrl,
      endPhotoUrl,
      workflowStatus: 'SUBMITTED'
    }
  });

  sendCreated(res, log);
});

// ─── APPROVE/REJECT TRAVEL LOG ────────────────

router.put('/:id/status', validate(approveLogSchema), async (req, res) => {
  const { status, rejectionReason } = req.body;
  
  const log = await prisma.travelLog.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
    include: { employee: true }
  });
  if (!log) return res.status(404).json({ success: false, message: 'Travel log not found' });

  const currentUserEmployee = await prisma.employee.findUnique({
    where: { userId: req.user!.userId },
    select: { id: true }
  });

  const perms = (req as any).permissions;
  
  validateApprovalPermissions(
    perms,
    currentUserEmployee,
    log.employeeId,
    log.employee.reportingManagerId
  );

  const updatedLog = await prisma.travelLog.update({
    where: { id: log.id },
    data: {
      workflowStatus: status,
      rejectionReason: status === 'REJECTED' ? rejectionReason : null,
      approvedBy: currentUserEmployee?.id || req.user!.userId,
      approvedAt: status === 'APPROVED' ? new Date() : null
    }
  });

  sendSuccess(res, updatedLog);
});

export default router;
