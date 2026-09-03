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
import { validateApprovalPermissions } from '../../utils/approval';
import axios from 'axios';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const router = Router();

async function reverseGeocode(lat?: number, lng?: number): Promise<string | undefined> {
  if (!lat || !lng) return undefined;
  try {
    const apiKey = process.env.GOOGLE_MAPS_API_KEY;
    if (apiKey) {
      const { data } = await axios.get(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${apiKey}`);
      if (data.status === 'OK' && data.results.length > 0) {
        return data.results[0].formatted_address;
      }
    }
    // Fallback to Nominatim OSM
    const { data } = await axios.get(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`, {
      headers: { 'User-Agent': 'Cityscene-HRMS' }
    });
    if (data.display_name) {
      return data.display_name;
    }
  } catch (err) {
    console.error('Geocoding error:', err);
  }
  return undefined;
}

const getISTDateMidnight = () => {
  const now = new Date();
  const istTime = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  const todayStr = `${istTime.getFullYear()}-${String(istTime.getMonth() + 1).padStart(2, '0')}-${String(istTime.getDate()).padStart(2, '0')}`;
  return new Date(todayStr + "T00:00:00Z");
};

router.use(authenticate, loadPermissions);

// ─── SHIFTS ──────────────────────────────────

const createShiftSchema = z.object({
  companyIds: z.array(z.string().uuid()).optional(), // many-to-many
  officeId: z.string().uuid().optional(),
  name: z.string().min(1),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  checkInBufferMin: z.number().int().optional(),
  checkOutBufferMin: z.number().int().optional(),
  lateThresholdMin: z.number().int().optional(),
  workingDays: z.array(z.number().int().min(0).max(6)).optional(),
  isDefault: z.boolean().optional(),
});

router.get('/shifts', async (req, res) => {
  const { companyId } = req.query;
  const filter: any = { tenantId: req.user!.tenantId, isActive: true };
  if (companyId) filter.companies = { some: { id: companyId as string } };

  const shifts = await prisma.shift.findMany({
    where: filter,
    include: {
      companies: { select: { id: true, name: true } },
      office: { select: { id: true, name: true } },
    },
    orderBy: { name: 'asc' },
  });
  sendSuccess(res, shifts);
});

router.post('/shifts', requirePermission('attendance:manage'), validate(createShiftSchema), async (req, res) => {
  const { companyIds, ...rest } = req.body;
  const shift = await prisma.shift.create({
    data: {
      tenantId: req.user!.tenantId,
      ...rest,
      ...(companyIds && companyIds.length > 0
        ? { companies: { connect: companyIds.map((id: string) => ({ id })) } }
        : {}),
    },
    include: { companies: { select: { id: true, name: true } } },
  });
  sendCreated(res, shift);
});

router.put('/shifts/:id', requirePermission('attendance:manage'), async (req, res) => {
  const { companyIds, ...rest } = req.body;
  const shift = await prisma.shift.update({
    where: { id: req.params.id },
    data: {
      ...rest,
      ...(companyIds ? { companies: { set: companyIds.map((id: string) => ({ id })) } } : {}),
    },
    include: { companies: { select: { id: true, name: true } } },
  });
  sendSuccess(res, shift);
});

router.delete('/shifts/:id', requirePermission('attendance:manage'), async (req, res) => {
  const emps = await prisma.shiftAssignment.count({ where: { shiftId: req.params.id, employee: { isActive: true } } });
  if (emps > 0) {
    return res.status(409).json({ success: false, message: `Cannot delete shift. It is assigned to ${emps} active employee(s).` });
  }
  await prisma.shift.update({ where: { id: req.params.id }, data: { isActive: false } });
  sendSuccess(res, null, 200, 'Shift deactivated');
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
    include: { shiftAssignments: { include: { shift: true } } }
  });
  if (!employee) return res.status(400).json({ success: false, message: 'No employee record found' });

  const today = getISTDateMidnight();

  // Removed strict pre-shift check-in boundaries to allow flexible 24-hour checkins

  const existing = await prisma.attendance.findUnique({
    where: { employeeId_date: { employeeId: employee.id, date: today } }
  });

  if (existing && existing.checkOutTime) {
      if (!employee.allowMultipleCheckIn) {
         return res.status(400).json({ success: false, message: 'Multiple check-ins are not allowed for your profile.' });
      }
  }

  let lateMinutes = 0;
  let initialStatus: 'PRESENT' | 'HALF_DAY' | 'ABSENT' = 'PRESENT';
  
  const assignment = employee.shiftAssignments[0];
  if (assignment?.shift) {
    const [shiftHr, shiftMin] = assignment.shift.startTime.split(':').map(Number);
    // Use the local checkIn Date to construct shift start time for comparison
    const shiftStart = new Date();
    shiftStart.setHours(shiftHr, shiftMin, 0, 0);
    const lateThresholdMin = assignment.shift.lateThresholdMin || 0;
    
    // Check if check-in is late
    if (new Date() > new Date(shiftStart.getTime() + lateThresholdMin * 60000)) {
      lateMinutes = Math.floor((new Date().getTime() - shiftStart.getTime()) / 60000);
      // We ONLY flag lateMinutes. Status defaults to PRESENT, actual final status is evaluated at check-out based on total worked hours.
    }
  }

  let imagePath: string | undefined;
  if (req.file) {
    const result = await fileStorage.save(
      req.user!.tenantId, employee.id, 'attendance', req.file.originalname, req.file.buffer
    );
    imagePath = result.filePath;
  }

  const checkInLat = req.body.latitude ? parseFloat(req.body.latitude) : undefined;
  const checkInLng = req.body.longitude ? parseFloat(req.body.longitude) : undefined;
  const checkInAddress = await reverseGeocode(checkInLat, checkInLng);
  const checkInRemarks = req.body.remarks || undefined;

  const attendance = await prisma.attendance.upsert({
    where: { employeeId_date: { employeeId: employee.id, date: today } },
    create: {
      tenantId: req.user!.tenantId,
      employeeId: employee.id,
      date: today,
      status: initialStatus,
      lateMinutes: lateMinutes > 0 ? lateMinutes : undefined,
      checkInTime: new Date(),
      checkInLat,
      checkInLng,
      checkInAddress,
      checkInImage: imagePath,
      checkInRemarks,
      deviceInfo: req.body.deviceInfo,
      totalTimerSec: 0,
    },
    update: {
      checkOutTime: null,
      status: 'PRESENT',
      ...(existing?.checkInTime ? {} : {
        checkInTime: new Date(),
        checkInLat,
        checkInLng,
        checkInAddress,
        checkInImage: imagePath,
        checkInRemarks,
      }),
    },
  });

  const session = await prisma.attendanceSession.create({
    data: {
      attendanceId: attendance.id,
      checkInTime: new Date(),
      checkInLat,
      checkInLng,
      checkInAddress,
      checkInImage: imagePath,
      checkInRemarks,
    }
  });

  const attendanceWithSessions = await prisma.attendance.findUnique({
    where: { id: attendance.id },
    include: { sessions: true }
  });

  sendSuccess(res, attendanceWithSessions, 200, 'Checked in successfully');
});

router.post('/check-out', upload.single('selfie'), async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
    include: { shiftAssignments: { include: { shift: true } } }
  });
  if (!employee) return res.status(400).json({ success: false, message: 'No employee record found' });

  const today = getISTDateMidnight();

  // To support overnight checkouts, find the latest active session across dates
  const existing = await prisma.attendance.findFirst({
    where: { employeeId: employee.id, checkOutTime: null },
    orderBy: { date: 'desc' },
  });

  if (!existing) {
    // Verify if they just tried to check out twice today
    const currentDay = await prisma.attendance.findUnique({ where: { employeeId_date: { employeeId: employee.id, date: today } } });
    if (currentDay?.checkOutTime) {
      return res.status(400).json({ success: false, message: 'Already checked out for the current session' });
    }
    return res.status(400).json({ success: false, message: 'No open check-in session found' });
  }

  const assignment = employee.shiftAssignments[0];

  let imagePath: string | undefined;
  if (req.file) {
    const result = await fileStorage.save(
      req.user!.tenantId, employee.id, 'attendance', req.file.originalname, req.file.buffer
    );
    imagePath = result.filePath;
  }

  let openSession = await prisma.attendanceSession.findFirst({
    where: { attendanceId: existing.id, checkOutTime: null },
    orderBy: { checkInTime: 'desc' }
  });

  if (!openSession) {
    // Graceful fallback: If we have an active attendance record but no session (due to HR manual override or similar), create a fallback session.
    openSession = await prisma.attendanceSession.create({
      data: {
        attendanceId: existing.id,
        checkInTime: existing.checkInTime || new Date(),
      }
    });
  }

  // Calculate working hours and add to total time
  const checkIn = openSession.checkInTime;
  const checkOut = new Date();
  
  // Calculate seconds for current session
  const sessionSeconds = Math.floor((checkOut.getTime() - checkIn.getTime()) / 1000);
  const newTotalSeconds = (existing.totalTimerSec || 0) + sessionSeconds;
  
  const workingHours = newTotalSeconds / 3600;

  // Fetch Tenant Settings for Dynamic Hour Thresholds
  const tenant = await prisma.tenant.findUnique({ where: { id: req.user!.tenantId }, select: { settings: true } });
  const settings = (tenant?.settings || {}) as any;
  const FULL_DAY_HOURS = settings.fullDayHours || 7;
  const HALF_DAY_HOURS = settings.halfDayHours || 4;

  let newStatus = existing.status;
  if (workingHours >= FULL_DAY_HOURS) {
    newStatus = 'PRESENT';
  } else if (workingHours >= HALF_DAY_HOURS) {
    newStatus = 'HALF_DAY';
  } else {
    newStatus = 'ABSENT';
  }

  // Record earlyLeaveMin if applicable based on the session's date
  let earlyLeaveMin = existing.earlyLeaveMin || 0;
  if (assignment?.shift) {
    const [shiftHr, shiftMin] = assignment.shift.endTime.split(':').map(Number);
    const shiftEnd = new Date(existing.date);
    shiftEnd.setHours(shiftHr, shiftMin, 0, 0);
    
    const earlyExitThresholdMin = assignment.shift.earlyExitThresholdMin || 0;
    if (checkOut < new Date(shiftEnd.getTime() - earlyExitThresholdMin * 60000)) {
      earlyLeaveMin = Math.floor((shiftEnd.getTime() - checkOut.getTime()) / 60000);
    } else {
      earlyLeaveMin = 0; // Cleared if they eventually check out after shift ends
    }
  }

  // Close the open session
  const checkOutLat = req.body.latitude ? parseFloat(req.body.latitude) : undefined;
  const checkOutLng = req.body.longitude ? parseFloat(req.body.longitude) : undefined;
  const checkOutAddress = await reverseGeocode(checkOutLat, checkOutLng);
  const checkOutRemarks = req.body.remarks || undefined;

  await prisma.attendanceSession.update({
    where: { id: openSession.id },
    data: {
      checkOutTime: checkOut,
      checkOutLat,
      checkOutLng,
      checkOutAddress,
      checkOutImage: imagePath,
      checkOutRemarks,
    }
  });

  const attendance = await prisma.attendance.update({
    where: { id: existing.id },
    data: {
      status: newStatus as any,
      earlyLeaveMin: earlyLeaveMin > 0 ? earlyLeaveMin : null,
      checkOutTime: checkOut,
      checkOutLat,
      checkOutLng,
      checkOutAddress,
      checkOutImage: imagePath,
      checkOutRemarks,
      totalTimerSec: newTotalSeconds,
      workingHours: Math.round(workingHours * 100) / 100,
    },
    include: { sessions: true }
  });

  sendSuccess(res, attendance, 200, 'Checked out successfully');
});

// ─── ATTENDANCE LIST ─────────────────────────

router.get('/', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) where.employeeId = req.query.employeeId;
    if (req.query.date) {
    where.date = new Date(req.query.date as string);
  } else if (req.query.startDate && req.query.endDate) {
    where.date = {
      gte: new Date(req.query.startDate as string),
      lte: new Date(req.query.endDate as string),
    };
  }
  if (req.query.status) where.status = req.query.status;
  
  if (req.query.companyId || req.query.officeId) {
    where.employee = {};
    if (req.query.companyId) where.employee.companyId = req.query.companyId;
    if (req.query.officeId) where.employee.officeId = req.query.officeId;
  }

  const perms = (req as any).permissions;
  if (!perms.isSuperHR && !perms.tenantScoped) {
    const currentUserEmployee = await prisma.employee.findUnique({
      where: { userId: req.user!.userId },
      select: { id: true }
    });
    if (currentUserEmployee) {
       where.employee = { ...where.employee, OR: [{ id: currentUserEmployee.id }, { reportingManagerId: currentUserEmployee.id }] };
    } else {
       where.employeeId = 'NO_ACCESS';
    }
  }

  if (!req.query.status && req.query.date) {
    let targetDate = new Date(req.query.date as string);
    const attendanceRecords = await prisma.attendance.findMany({
      where,
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
        sessions: true,
      },
      orderBy: { date: 'desc' }
    });
    const employeesWithRecords = new Set(attendanceRecords.map(a => a.employeeId));

    const leaves = await prisma.leaveApplication.findMany({ 
      where: { tenantId: req.user!.tenantId, workflowStatus: { in: ['HR_APPROVED', 'COMPLETED'] }, startDate: { lte: targetDate }, endDate: { gte: targetDate } },
      include: { employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } } }
    });
    const employeesOnLeave = new Set(leaves.map(l => l.employeeId));

    const missingWhere: any = { tenantId: req.user!.tenantId, isActive: true };
    if (where.employee) missingWhere.OR = where.employee.OR;
    const missingEmployees = await prisma.employee.findMany({ 
      where: missingWhere,
      select: { id: true, firstName: true, lastName: true, employeeCode: true }
    });
    
    let combinedData: any[] = [...attendanceRecords];

    const actuallyMissing = missingEmployees.filter(emp => !employeesWithRecords.has(emp.id) && !employeesOnLeave.has(emp.id));
    const missingData = actuallyMissing.map(emp => ({
       id: `missing-${emp.id}`,
       employeeId: emp.id,
       date: targetDate,
       status: 'NOT_CHECKED_IN',
       employee: emp
    }));
    combinedData = combinedData.concat(missingData);

    let leaveData = leaves.map(leave => ({
       id: `leave-${leave.id}`,
       employeeId: leave.employeeId,
       date: targetDate,
       status: 'ON_LEAVE',
       employee: leave.employee
    }));
    if (where.employee && where.employee.OR) {
       const allowedIds = new Set(where.employee.OR.map((o: any) => o.id || o.reportingManagerId));
       leaveData = leaveData.filter(d => allowedIds.has(d.employeeId));
    }
    leaveData = leaveData.filter(d => !employeesWithRecords.has(d.employeeId));
    combinedData = combinedData.concat(leaveData);

    const total = combinedData.length;
    combinedData = combinedData.slice(pagination.skip, pagination.skip + pagination.take);

    return sendPaginated(res, combinedData, total, pagination.page, pagination.pageSize);
  }

  if (req.query.status === 'NOT_CHECKED_IN' || req.query.status === 'ON_LEAVE') {
    let targetDate: Date;
    if (req.query.date) {
      targetDate = new Date(req.query.date as string);
    } else {
      targetDate = getISTDateMidnight();
    }
    
    const records = await prisma.attendance.findMany({ where: { tenantId: req.user!.tenantId, date: targetDate }, select: { employeeId: true } });
    const employeesWithRecords = new Set(records.map(a => a.employeeId));
    
    const leaves = await prisma.leaveApplication.findMany({ 
      where: { tenantId: req.user!.tenantId, workflowStatus: { in: ['HR_APPROVED', 'COMPLETED'] }, startDate: { lte: targetDate }, endDate: { gte: targetDate } },
      include: { employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } } }
    });
    const employeesOnLeave = new Set(leaves.map(l => l.employeeId));
    
    if (req.query.status === 'ON_LEAVE') {
      let data = leaves.map(leave => ({
         id: `leave-${leave.id}`,
         employeeId: leave.employeeId,
         date: targetDate,
         status: 'ON_LEAVE',
         employee: leave.employee
      }));
      if (where.employee && where.employee.OR) {
         const allowedIds = new Set(where.employee.OR.map((o: any) => o.id || o.reportingManagerId));
         data = data.filter(d => allowedIds.has(d.employeeId)); // rough permission filter
      }
      return sendPaginated(res, data, data.length, pagination.page, pagination.pageSize);
    }
    
    if (req.query.status === 'NOT_CHECKED_IN') {
      const missingWhere: any = { tenantId: req.user!.tenantId, isActive: true };
      if (where.employee) missingWhere.OR = where.employee.OR;
      const missingEmployees = await prisma.employee.findMany({ 
        where: missingWhere,
        select: { id: true, firstName: true, lastName: true, employeeCode: true }
      });
      const actuallyMissing = missingEmployees.filter(emp => !employeesWithRecords.has(emp.id) && !employeesOnLeave.has(emp.id));
      const data = actuallyMissing.map(emp => ({
         id: `missing-${emp.id}`,
         employeeId: emp.id,
         date: targetDate,
         status: 'NOT_CHECKED_IN',
         employee: emp
      }));
      return sendPaginated(res, data, data.length, pagination.page, pagination.pageSize);
    }
  }

  const [data, total] = await Promise.all([
    prisma.attendance.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { date: 'desc' },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
        sessions: true,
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
    include: { sessions: true },
  });
  sendSuccess(res, data);
});

// ─── ATTENDANCE REQUESTS ─────────────────────

router.post('/requests', async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });
  if (!employee) return res.status(400).json({ success: false, message: 'No employee record found' });

  const targetDate = new Date(req.body.date);
  
  // Check for existing pending/approved request
  const existingRequest = await prisma.attendanceRequest.findFirst({
    where: {
      employeeId: employee.id,
      date: targetDate,
      workflowStatus: { in: ['SUBMITTED', 'HR_APPROVED', 'RM_APPROVED'] }
    }
  });

  if (existingRequest) {
    return res.status(400).json({ success: false, message: 'You already have an active request for this date.' });
  }

  const request = await prisma.attendanceRequest.create({
    data: {
      tenantId: req.user!.tenantId,
      employeeId: employee.id,
      date: targetDate,
      requestType: req.body.requestType,
      requestedStatus: req.body.requestedStatus,
      checkInTime: req.body.checkInTime ? new Date(req.body.checkInTime) : undefined,
      checkOutTime: req.body.checkOutTime ? new Date(req.body.checkOutTime) : undefined,
      reason: req.body.reason,
      attachmentUrl: req.body.attachmentUrl,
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

router.put('/requests/:id/status', async (req, res) => {
  const reqInfo = await prisma.attendanceRequest.findUnique({ 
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
    'attendance:approve'
  );

  // Payroll Lock Check
  const monthStr = reqInfo.date.getFullYear() + '-' + String(reqInfo.date.getMonth() + 1).padStart(2, '0');
  const payrollLock = await prisma.payrollRun.findFirst({
    where: { tenantId: req.user!.tenantId, month: monthStr, status: 'COMPLETED' }
  });

  if (payrollLock) {
    return res.status(400).json({ success: false, message: 'Payroll for the requested period is already processed. Cannot modify request.' });
  }

  const status = req.body.status || req.body.workflowStatus;
  const rejectionReason = req.body.rejectionReason;
  const data: any = {};
  
  if (status === 'REJECTED') {
    data.workflowStatus = 'REJECTED';
    data.rejectedBy = req.user!.userId;
    data.rejectedAt = new Date();
    data.rejectionReason = rejectionReason;
  } else if (status === 'APPROVED' || status === 'HR_APPROVED' || status === 'RM_APPROVED') {
    if (isHR) {
      data.workflowStatus = 'HR_APPROVED';
      data.approvedBy = req.user!.userId;
      data.approvedAt = new Date();
    } else {
      data.workflowStatus = 'RM_APPROVED';
      data.approvedBy = req.user!.userId;
      data.approvedAt = new Date();
    }
  } else {
    data.workflowStatus = status;
  }

  const { updatedRequest } = await prisma.$transaction(async (tx) => {
    const updated = await tx.attendanceRequest.update({
      where: { id: req.params.id },
      data,
      include: { employee: { select: { id: true, firstName: true, lastName: true } } },
    });

    if (status === 'HR_APPROVED' || status === 'RM_APPROVED') {
      const existingAtt = await tx.attendance.findUnique({
         where: { employeeId_date: { employeeId: updated.employeeId, date: updated.date } }
      });
      
      const checkIn = updated.checkInTime || existingAtt?.checkInTime;
      const checkOut = updated.checkOutTime || existingAtt?.checkOutTime;
      
      let finalStatus = updated.requestedStatus || 'PRESENT';
      let workingHours = 0;
      let lateMinutes = 0;
      let earlyLeaveMin = 0;

      if (checkIn && checkOut) {
        const sessionSeconds = Math.floor((checkOut.getTime() - checkIn.getTime()) / 1000);
        workingHours = sessionSeconds / 3600;
        
        const tenant = await tx.tenant.findUnique({ where: { id: req.user!.tenantId }, select: { settings: true } });
        const settings = (tenant?.settings || {}) as any;
        const FULL_DAY_HOURS = settings.fullDayHours || 7;
        const HALF_DAY_HOURS = settings.halfDayHours || 4;

        if (workingHours >= FULL_DAY_HOURS) finalStatus = 'PRESENT';
        else if (workingHours >= HALF_DAY_HOURS) finalStatus = 'HALF_DAY';
        else finalStatus = 'ABSENT';

        const emp = await tx.employee.findUnique({
          where: { id: updated.employeeId },
          include: { shiftAssignments: { include: { shift: true } } }
        });
        const shift = emp?.shiftAssignments[0]?.shift;
        
        if (shift) {
          const [sHr, sMin] = shift.startTime.split(':').map(Number);
          const shiftStart = new Date(updated.date);
          shiftStart.setHours(sHr, sMin, 0, 0);
          
          const lateThresholdMin = shift.lateThresholdMin || 0;
          if (checkIn > new Date(shiftStart.getTime() + lateThresholdMin * 60000)) {
             lateMinutes = Math.floor((checkIn.getTime() - shiftStart.getTime()) / 60000);
          }
          
          const [eHr, eMin] = shift.endTime.split(':').map(Number);
          const shiftEnd = new Date(updated.date);
          shiftEnd.setHours(eHr, eMin, 0, 0);
          
          const earlyExitThresholdMin = shift.earlyExitThresholdMin || 0;
          if (checkOut < new Date(shiftEnd.getTime() - earlyExitThresholdMin * 60000)) {
             earlyLeaveMin = Math.floor((shiftEnd.getTime() - checkOut.getTime()) / 60000);
          }
        }
      }

      const remarksMsg = `Auto-updated via approved request: ${updated.requestType}`;

      const updateData: any = {
        isManual: true,
        remarks: remarksMsg,
        status: finalStatus as any,
        workingHours: Math.round(workingHours * 100) / 100,
      };
      if (lateMinutes > 0) updateData.lateMinutes = lateMinutes;
      if (earlyLeaveMin > 0) updateData.earlyLeaveMin = earlyLeaveMin;
      if (checkIn) updateData.checkInTime = checkIn;
      if (checkOut) updateData.checkOutTime = checkOut;

      const createData = {
        tenantId: updated.tenantId,
        employeeId: updated.employeeId,
        date: updated.date,
        status: finalStatus as any,
        checkInTime: checkIn,
        checkOutTime: checkOut,
        workingHours: Math.round(workingHours * 100) / 100,
        lateMinutes: lateMinutes > 0 ? lateMinutes : undefined,
        earlyLeaveMin: earlyLeaveMin > 0 ? earlyLeaveMin : undefined,
        isManual: true,
        remarks: remarksMsg,
      };

      await tx.attendance.upsert({
        where: { 
          employeeId_date: { 
            employeeId: updated.employeeId, 
            date: updated.date 
          } 
        },
        create: createData,
        update: updateData,
      });

      if (updated.requestType === 'COMPENSATORY_OFF') {
        const compOffType = await tx.leaveType.findFirst({
          where: { tenantId: updated.tenantId, isCompOff: true }
        });
        
        if (compOffType) {
          const currentYear = new Date().getFullYear();
          await tx.leaveAllocation.upsert({
            where: {
              employeeId_leaveTypeId_year: {
                employeeId: updated.employeeId,
                leaveTypeId: compOffType.id,
                year: currentYear
              }
            },
            update: {
              allocated: { increment: 1 },
              balance: { increment: 1 }
            },
            create: {
              tenantId: updated.tenantId,
              employeeId: updated.employeeId,
              leaveTypeId: compOffType.id,
              year: currentYear,
              allocated: 1,
              balance: 1
            }
          });
        }
      }
    }

    return { updatedRequest: updated };
  });

  sendSuccess(res, updatedRequest);
});
// Get my attendance requests
router.get('/requests/my', async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });
  if (!employee) return sendSuccess(res, []);

  const where: any = { employeeId: employee.id };
  if (req.query.status) where.workflowStatus = req.query.status;

  const data = await prisma.attendanceRequest.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
    },
  });
  sendSuccess(res, data);
});

// Get team attendance requests (reportees + HR sees all)
router.get('/requests/team', async (req, res) => {
  const employee = await prisma.employee.findFirst({
    where: { userId: req.user!.userId, tenantId: req.user!.tenantId },
  });

  // Check if user is HR/Super Admin
  const userRoles = await prisma.userRole.findMany({
    where: { userId: req.user!.userId },
    include: { role: true },
  });
  const isHR = userRoles.some(ur => ur.role.isSuperHR || ur.role.name === 'HR Manager');

  const where: any = { tenantId: req.user!.tenantId };
  if (employee) {
    if (!isHR) {
      where.employee = { reportingManagerId: employee.id, id: { not: employee.id } };
    } else {
      where.employee = { id: { not: employee.id } };
    }
  }
  if (req.query.status) where.workflowStatus = req.query.status;

  const data = await prisma.attendanceRequest.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, department: { select: { name: true } } } },
    },
  });
  sendSuccess(res, data);
});

// Get single attendance request detail
router.get('/requests/:id', async (req, res) => {
  const request = await prisma.attendanceRequest.findUnique({
    where: { id: req.params.id },
    include: {
      employee: {
        select: {
          id: true, firstName: true, lastName: true, employeeCode: true,
          department: { select: { name: true } },
          office: { select: { name: true } },
        },
      },
    },
  });
  if (!request) return res.status(404).json({ success: false, message: 'Request not found' });
  sendSuccess(res, request);
});

// Get single attendance record detail
router.get('/:id', async (req, res) => {
  // Avoid matching "requests", "my-attendance", "shifts" etc.
  if (['requests', 'my-attendance', 'shifts', 'shift-assignments', 'check-in', 'check-out'].includes(req.params.id)) {
    return res.status(404).json({ success: false, message: 'Not found' });
  }
  const attendance = await prisma.attendance.findUnique({
    where: { id: req.params.id },
    include: {
      employee: {
        select: {
          id: true, firstName: true, lastName: true, employeeCode: true,
          department: { select: { name: true } },
          office: { select: { name: true } },
        },
      },
    },
  });
  if (!attendance) return res.status(404).json({ success: false, message: 'Attendance not found' });
  sendSuccess(res, attendance);
});


const manualUpdateSchema = z.object({
  employeeId: z.string().uuid(),
  records: z.array(z.object({
    date: z.string(),
    status: z.enum(['PRESENT', 'ABSENT', 'HALF_DAY', 'ON_LEAVE', 'HOLIDAY', 'WEEK_OFF', 'NOT_CHECKED_IN', 'LATE']),
    remarks: z.string().optional(),
    checkInTime: z.string().optional(),
    checkOutTime: z.string().optional()
  })).min(1, 'At least one record is required')
});

router.put('/manual-update', requirePermission('attendance:manage'), validate(manualUpdateSchema), async (req, res) => {
  const perms = (req as any).permissions;
  const isSuperAdmin = perms.roles?.some((r: any) => r.roleName === 'Super Admin' || r.roleName === 'SuperAdmin');
  
  if (!isSuperAdmin) {
    return res.status(403).json({ success: false, message: 'Only Super Admins can perform manual overrides.' });
  }

  const { employeeId, records } = req.body;
  const tenantId = req.user!.tenantId;
  
  const updatedRecords = [];

  for (const record of records) {
    const { date, status, remarks, checkInTime, checkOutTime } = record;
    const targetDate = new Date(`${date}T00:00:00Z`);
    
    let parsedCheckInTime = null;
    let parsedCheckOutTime = null;
    
    if (checkInTime) {
       parsedCheckInTime = new Date(`${date}T${checkInTime}:00`);
    }
    if (checkOutTime) {
       parsedCheckOutTime = new Date(`${date}T${checkOutTime}:00`);
    }

    let workingHours = null;
    if (parsedCheckInTime && parsedCheckOutTime) {
      workingHours = Number(((parsedCheckOutTime.getTime() - parsedCheckInTime.getTime()) / (1000 * 60 * 60)).toFixed(2));
    }

    const existingRecord = await prisma.attendance.findUnique({
      where: { employeeId_date: { employeeId, date: targetDate } }
    });
    
    let baseRemarks = existingRecord?.remarks || '';
    let adminRemark = remarks ? `${remarks} (Updated manually by Super Admin)` : 'Updated manually by Super Admin';
    let finalRemarks = baseRemarks ? `${baseRemarks} | [Admin]: ${adminRemark}` : `[Admin]: ${adminRemark}`;

    const updated = await prisma.attendance.upsert({
      where: {
        employeeId_date: {
          employeeId,
          date: targetDate,
        },
      },
      update: {
        status,
        remarks: finalRemarks,
        isManual: true,
        checkInTime: parsedCheckInTime,
        checkOutTime: parsedCheckOutTime,
        workingHours
      },
      create: {
        tenantId,
        employeeId,
        date: targetDate,
        status,
        remarks: finalRemarks,
        isManual: true,
        checkInTime: parsedCheckInTime,
        checkOutTime: parsedCheckOutTime,
        workingHours
      },
    });
    
    updatedRecords.push(updated);
  }

  sendSuccess(res, updatedRecords, 200, 'Attendance updated successfully');
});
export default router;
