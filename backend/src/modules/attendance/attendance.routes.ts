import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import prisma from '../../config/database';
import { z } from 'zod';
import multer from 'multer';
import { fileStorage } from '../../services/fileStorage';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const router = Router();
router.use(authenticate, loadPermissions);

// ─── SHIFTS ──────────────────────────────────

const createShiftSchema = z.object({
  officeId: z.string().uuid().optional(),
  name: z.string().min(1),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  checkInBufferMin: z.number().int().optional(),
  checkOutBufferMin: z.number().int().optional(),
  lateThresholdMin: z.number().int().optional(),
  isDefault: z.boolean().optional(),
});

router.get('/shifts', async (req, res) => {
  const shifts = await prisma.shift.findMany({
    where: { tenantId: req.user!.tenantId, isActive: true },
    include: { office: { select: { id: true, name: true } } },
    orderBy: { name: 'asc' },
  });
  sendSuccess(res, shifts);
});

router.post('/shifts', requirePermission('attendance:manage'), validate(createShiftSchema), async (req, res) => {
  const shift = await prisma.shift.create({
    data: { tenantId: req.user!.tenantId, ...req.body },
  });
  sendCreated(res, shift);
});

router.put('/shifts/:id', requirePermission('attendance:manage'), async (req, res) => {
  const shift = await prisma.shift.update({ where: { id: req.params.id }, data: req.body });
  sendSuccess(res, shift);
});

// ─── SHIFT ASSIGNMENTS ──────────────────────

router.post('/shift-assignments', requirePermission('attendance:manage'), async (req, res) => {
  const assignment = await prisma.shiftAssignment.create({ data: req.body });
  sendCreated(res, assignment);
});

// ─── CHECK IN / CHECK OUT ───────────────────

router.post('/check-in', upload.single('selfie'), async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });
  if (!employee) return res.status(400).json({ success: false, message: 'No employee record found' });

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let imagePath: string | undefined;
  if (req.file) {
    const result = await fileStorage.save(
      req.user!.tenantId, employee.id, 'attendance', req.file.originalname, req.file.buffer
    );
    imagePath = result.filePath;
  }

  const attendance = await prisma.attendance.upsert({
    where: { employeeId_date: { employeeId: employee.id, date: today } },
    create: {
      tenantId: req.user!.tenantId,
      employeeId: employee.id,
      date: today,
      status: 'PRESENT',
      checkInTime: new Date(),
      checkInLat: req.body.latitude ? parseFloat(req.body.latitude) : undefined,
      checkInLng: req.body.longitude ? parseFloat(req.body.longitude) : undefined,
      checkInImage: imagePath,
      deviceInfo: req.body.deviceInfo,
    },
    update: {
      // If already checked in, this is an additional check-in (update if needed)
      checkInTime: new Date(),
      checkInLat: req.body.latitude ? parseFloat(req.body.latitude) : undefined,
      checkInLng: req.body.longitude ? parseFloat(req.body.longitude) : undefined,
      checkInImage: imagePath,
    },
  });

  sendSuccess(res, attendance, 200, 'Checked in successfully');
});

router.post('/check-out', upload.single('selfie'), async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });
  if (!employee) return res.status(400).json({ success: false, message: 'No employee record found' });

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const existing = await prisma.attendance.findUnique({
    where: { employeeId_date: { employeeId: employee.id, date: today } },
  });
  if (!existing) return res.status(400).json({ success: false, message: 'No check-in found for today' });

  let imagePath: string | undefined;
  if (req.file) {
    const result = await fileStorage.save(
      req.user!.tenantId, employee.id, 'attendance', req.file.originalname, req.file.buffer
    );
    imagePath = result.filePath;
  }

  // Calculate working hours
  const checkIn = existing.checkInTime!;
  const checkOut = new Date();
  const workingHours = (checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60);

  const attendance = await prisma.attendance.update({
    where: { id: existing.id },
    data: {
      checkOutTime: checkOut,
      checkOutLat: req.body.latitude ? parseFloat(req.body.latitude) : undefined,
      checkOutLng: req.body.longitude ? parseFloat(req.body.longitude) : undefined,
      checkOutImage: imagePath,
      workingHours: Math.round(workingHours * 100) / 100,
    },
  });

  sendSuccess(res, attendance, 200, 'Checked out successfully');
});

// ─── ATTENDANCE LIST ─────────────────────────

router.get('/', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) where.employeeId = req.query.employeeId;
  if (req.query.date) where.date = new Date(req.query.date as string);
  if (req.query.startDate && req.query.endDate) {
    where.date = {
      gte: new Date(req.query.startDate as string),
      lte: new Date(req.query.endDate as string),
    };
  }
  if (req.query.status) where.status = req.query.status;

  const [data, total] = await Promise.all([
    prisma.attendance.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { date: 'desc' },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
      },
    }),
    prisma.attendance.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

// Get my attendance for a date range
router.get('/my-attendance', async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });
  if (!employee) return sendSuccess(res, []);

  const where: any = { employeeId: employee.id };
  if (req.query.startDate && req.query.endDate) {
    where.date = {
      gte: new Date(req.query.startDate as string),
      lte: new Date(req.query.endDate as string),
    };
  }

  const data = await prisma.attendance.findMany({
    where,
    orderBy: { date: 'desc' },
  });
  sendSuccess(res, data);
});

// ─── ATTENDANCE REQUESTS ─────────────────────

router.post('/requests', async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });
  if (!employee) return res.status(400).json({ success: false, message: 'No employee record found' });

  const request = await prisma.attendanceRequest.create({
    data: {
      tenantId: req.user!.tenantId,
      employeeId: employee.id,
      date: new Date(req.body.date),
      requestType: req.body.requestType,
      requestedStatus: req.body.requestedStatus,
      checkInTime: req.body.checkInTime ? new Date(req.body.checkInTime) : undefined,
      checkOutTime: req.body.checkOutTime ? new Date(req.body.checkOutTime) : undefined,
      reason: req.body.reason,
      workflowStatus: 'SUBMITTED',
    },
  });
  sendCreated(res, request);
});

router.get('/requests', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) where.employeeId = req.query.employeeId;
  if (req.query.status) where.workflowStatus = req.query.status;

  const [data, total] = await Promise.all([
    prisma.attendanceRequest.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { createdAt: 'desc' },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
      },
    }),
    prisma.attendanceRequest.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

router.put('/requests/:id/status', requirePermission('attendance:approve'), async (req, res) => {
  const { status, rejectionReason } = req.body;
  const data: any = { workflowStatus: status };
  if (status === 'REJECTED') {
    data.rejectedBy = req.user!.userId;
    data.rejectedAt = new Date();
    data.rejectionReason = rejectionReason;
  } else {
    data.approvedBy = req.user!.userId;
    data.approvedAt = new Date();
  }

  const updated = await prisma.attendanceRequest.update({
    where: { id: req.params.id },
    data,
    include: { employee: { select: { id: true, firstName: true, lastName: true } } },
  });
  sendSuccess(res, updated);
});

export default router;
