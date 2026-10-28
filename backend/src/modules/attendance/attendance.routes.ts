import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requirePermission, loadPermissions, getTenantFilter, UserPermissions } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import prisma from '../../config/database';
import { z } from 'zod';
import multer from 'multer';
import { fileStorage } from '../../services/fileStorage';

/**
 * Returns midnight of today in IST (UTC+5:30) as a UTC Date.
 * This ensures attendance records are always anchored to the employee's
 * local calendar day, not the server's UTC date.
 */
function getISTDateMidnight(refDate?: Date): Date {
  const now = refDate ?? new Date();
  // Format date components in IST timezone
  const istFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const istDateStr = istFormatter.format(now); // e.g. "2026-08-01"
  // Parse as IST midnight: append IST offset so it is correctly converted to UTC internally
  return new Date(`${istDateStr}T00:00:00Z`);
}
import { validateApprovalPermissions } from '../../utils/approval';

function getDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // metres
  const phi1 = lat1 * Math.PI / 180;
  const phi2 = lat2 * Math.PI / 180;
  const deltaPhi = (lat2 - lat1) * Math.PI / 180;
  const deltaLambda = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) *
    Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c; // in metres
}

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });
const router = Router();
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
  earlyExitThresholdMin: z.number().int().optional(),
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
    include: {
      shiftAssignments: {
        where: { endDate: null },
        orderBy: { startDate: 'desc' },
        take: 1,
        include: { shift: true }
      },
      office: { include: { locations: true } }
    }
  });
  if (!employee) return res.status(400).json({ success: false, message: 'No employee record found' });

  const today = getISTDateMidnight(); // IST midnight → correct date for Indian employees

  // Removed strict pre-shift check-in boundaries to allow flexible 24-hour checkins

  let isPendingRemoteApproval = false;
  const lat = req.body.latitude ? parseFloat(req.body.latitude) : null;
  const lng = req.body.longitude ? parseFloat(req.body.longitude) : null;

  if (!employee.allowRemoteCheckIn) {
    if (!lat || !lng) {
      return res.status(400).json({ success: false, message: 'Location is required for check-in.' });
    }

    let isWithinGeofence = false;

    if (employee.office) {
      if (employee.office.latitude && employee.office.longitude) {
        const dist = getDistance(lat, lng, employee.office.latitude, employee.office.longitude);
        if (dist <= (employee.office.geofenceRadius || 500)) {
          isWithinGeofence = true;
        }
      }

      if (!isWithinGeofence && employee.office.locations) {
        for (const loc of employee.office.locations) {
          const dist = getDistance(lat, lng, loc.latitude, loc.longitude);
          if (dist <= (loc.geofenceRadius || 500)) {
            isWithinGeofence = true;
            break;
          }
        }
      }
    }

    if (!isWithinGeofence) {
      isPendingRemoteApproval = true;
    }
  }

  const existing = await prisma.attendance.findUnique({
    where: { employeeId_date: { employeeId: employee.id, date: today } }
  });

  if (existing) {
    if (existing.checkInTime && !existing.checkOutTime) {
      return res.status(400).json({ success: false, message: 'You are already checked in. Please check out first.' });
    }
    if (existing.checkOutTime && !employee.allowMultipleCheckIn) {
      return res.status(400).json({ success: false, message: 'Multiple check-ins are not allowed for your profile.' });
    }
  }

  // Auto-close any open sessions from previous days
  const previousOpenAttendances = await prisma.attendance.findMany({
    where: { employeeId: employee.id, checkOutTime: null, date: { lt: today } }
  });

  if (previousOpenAttendances.length > 0) {
    for (const prev of previousOpenAttendances) {
      const autoCheckOutTime = new Date(prev.date);
      autoCheckOutTime.setUTCHours(18, 29, 59, 999); // 23:59:59 IST

      await prisma.attendance.update({
        where: { id: prev.id },
        data: {
          checkOutTime: autoCheckOutTime,
          remarks: prev.remarks ? `${prev.remarks} (Auto-checked out)` : 'Auto-checked out by system'
        }
      });

      await prisma.attendanceSession.updateMany({
        where: { attendanceId: prev.id, checkOutTime: null },
        data: { checkOutTime: autoCheckOutTime }
      });
    }
  }

  let lateMinutes = 0;
  let initialStatus: 'PRESENT' | 'HALF_DAY' | 'ABSENT' = isPendingRemoteApproval ? 'ABSENT' : 'PRESENT';

  // Resolve employee's active shift with dynamic fallback hierarchy
  let shift: any = employee.shiftAssignments?.[0]?.shift;
  if (!shift) {
    // 1. Fall back to tenant default shift
    shift = await prisma.shift.findFirst({
      where: { tenantId: employee.tenantId, isActive: true, isDefault: true }
    });
  }
  if (!shift && employee.officeId) {
    // 2. Fall back to office shift
    shift = await prisma.shift.findFirst({
      where: { officeId: employee.officeId, isActive: true }
    });
  }
  if (!shift) {
    // 3. Fall back to any active shift in tenant
    shift = await prisma.shift.findFirst({
      where: { tenantId: employee.tenantId, isActive: true },
      orderBy: { createdAt: 'asc' }
    });
  }

  if (shift) {
    const [shiftHr, shiftMin] = shift.startTime.split(':').map(Number);
    const shiftStartMinutes = shiftHr * 60 + shiftMin;
    const lateThresholdMin = shift.lateThresholdMin || 0;

    // Evaluate check-in time in IST (Asia/Kolkata)
    const istTimeStr = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(new Date());
    const [nowHr, nowMin] = istTimeStr.split(':').map(Number);
    const currentMinutes = nowHr * 60 + nowMin;

    if (currentMinutes > shiftStartMinutes + lateThresholdMin) {
      lateMinutes = currentMinutes - shiftStartMinutes;
    }
  }

  let imagePath: string | undefined;
  if (req.file) {
    const result = await fileStorage.save(
      req.user!.tenantId, employee.id, 'attendance', req.file.originalname, req.file.buffer
    );
    imagePath = result.filePath;
  }

  let newRemarks = existing?.remarks || '';
  if (req.body.remarks) {
    const timeStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    const remarkEntry = `[Check In ${timeStr}]: ${req.body.remarks}`;
    newRemarks = newRemarks ? `${newRemarks} | ${remarkEntry}` : remarkEntry;
  }

  const attendance = await prisma.attendance.upsert({
    where: { employeeId_date: { employeeId: employee.id, date: today } },
    create: {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      date: today,
      status: initialStatus,
      lateMinutes: lateMinutes > 0 ? lateMinutes : undefined,
      checkInTime: new Date(),
      checkInLat: req.body.latitude ? parseFloat(req.body.latitude) : undefined,
      checkInLng: req.body.longitude ? parseFloat(req.body.longitude) : undefined,
      checkInImage: imagePath,
      deviceInfo: req.body.deviceInfo,
      totalTimerSec: 0,
      remarks: newRemarks || undefined,
      isPendingRemoteApproval,
    },
    update: {
      // Just clear checkOutTime to mark the overall attendance as active again
      checkOutTime: null,
      status: initialStatus,
      lateMinutes: lateMinutes > 0 ? lateMinutes : undefined,
      remarks: newRemarks || undefined,
      isPendingRemoteApproval,
      ...(existing?.checkInTime ? {} : {
        checkInTime: new Date(),
        checkInLat: req.body.latitude ? parseFloat(req.body.latitude) : undefined,
        checkInLng: req.body.longitude ? parseFloat(req.body.longitude) : undefined,
        checkInImage: imagePath,
      }),
    },
  });

  const session = await prisma.attendanceSession.create({
    data: {
      attendanceId: attendance.id,
      checkInTime: new Date(),
      checkInLat: req.body.latitude ? parseFloat(req.body.latitude) : undefined,
      checkInLng: req.body.longitude ? parseFloat(req.body.longitude) : undefined,
      checkInImage: imagePath,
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
    include: {
      shiftAssignments: {
        where: { endDate: null },
        orderBy: { startDate: 'desc' },
        take: 1,
        include: { shift: true }
      }
    }
  });
  if (!employee) return res.status(400).json({ success: false, message: 'No employee record found' });

  const today = getISTDateMidnight(); // IST midnight → correct date for Indian employees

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

  let openSession = await prisma.attendanceSession.findFirst({
    where: { attendanceId: existing.id, checkOutTime: null },
    orderBy: { checkInTime: 'desc' }
  });

  if (!openSession) {
    return res.status(400).json({ success: false, message: 'No open check-in session found. Please check in first.' });
  }

  const checkIn = openSession.checkInTime;
  const checkOut = new Date();

  // If the session is older than 16 hours, it's a forgotten checkout. Auto-close it.
  const hoursSinceCheckIn = (checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60);
  if (hoursSinceCheckIn > 16) {
    const autoCheckOutTime = new Date(existing.date);
    autoCheckOutTime.setUTCHours(18, 29, 59, 999); // 23:59:59 IST

    await prisma.attendance.update({
      where: { id: existing.id },
      data: {
        checkOutTime: autoCheckOutTime,
        remarks: existing.remarks ? `${existing.remarks} (Auto-closed due to forgotten checkout)` : 'Auto-closed due to forgotten checkout'
      }
    });

    await prisma.attendanceSession.updateMany({
      where: { attendanceId: existing.id, checkOutTime: null },
      data: { checkOutTime: autoCheckOutTime }
    });

    return res.status(400).json({ success: false, message: 'Your previous session was auto-closed because you forgot to check out. No active session to check out from.' });
  }

  const assignment = employee.shiftAssignments[0];

  let imagePath: string | undefined;
  if (req.file) {
    const result = await fileStorage.save(
      req.user!.tenantId, employee.id, 'attendance', req.file.originalname, req.file.buffer
    );
    imagePath = result.filePath;
  }

  // (Moved openSession and checkIn/checkOut init above)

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
  let shift: any = employee.shiftAssignments?.[0]?.shift;
  if (!shift) {
    shift = await prisma.shift.findFirst({
      where: { tenantId: employee.tenantId, isActive: true, isDefault: true }
    });
  }
  if (!shift && employee.officeId) {
    shift = await prisma.shift.findFirst({
      where: { officeId: employee.officeId, isActive: true }
    });
  }

  if (shift) {
    const [shiftHr, shiftMin] = shift.endTime.split(':').map(Number);
    const shiftEndMinutes = shiftHr * 60 + shiftMin;
    const earlyExitThresholdMin = shift.earlyExitThresholdMin || 0;

    const istTimeStr = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(checkOut);
    const [nowHr, nowMin] = istTimeStr.split(':').map(Number);
    const currentMinutes = nowHr * 60 + nowMin;

    if (currentMinutes < shiftEndMinutes - earlyExitThresholdMin) {
      earlyLeaveMin = shiftEndMinutes - currentMinutes;
    } else {
      earlyLeaveMin = 0; // Cleared if they eventually check out after shift ends
    }
  }

  // Close the open session
  await prisma.attendanceSession.update({
    where: { id: openSession.id },
    data: {
      checkOutTime: checkOut,
      checkOutLat: req.body.latitude ? parseFloat(req.body.latitude) : undefined,
      checkOutLng: req.body.longitude ? parseFloat(req.body.longitude) : undefined,
      checkOutImage: imagePath,
    }
  });

  let newRemarks = existing.remarks || '';
  if (req.body.remarks) {
    const timeStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    const remarkEntry = `[Check Out ${timeStr}]: ${req.body.remarks}`;
    newRemarks = newRemarks ? `${newRemarks} | ${remarkEntry}` : remarkEntry;
  }

  const attendance = await prisma.attendance.update({
    where: { id: existing.id },
    data: {
      status: newStatus as any,
      earlyLeaveMin: earlyLeaveMin > 0 ? earlyLeaveMin : null,
      checkOutTime: checkOut,
      checkOutLat: req.body.latitude ? parseFloat(req.body.latitude) : undefined,
      checkOutLng: req.body.longitude ? parseFloat(req.body.longitude) : undefined,
      checkOutImage: imagePath,
      totalTimerSec: newTotalSeconds,
      workingHours: Math.round(workingHours * 100) / 100,
      remarks: newRemarks || null,
    },
    include: { sessions: true }
  });

  sendSuccess(res, attendance, 200, 'Checked out successfully');
});

// ─── ATTENDANCE LIST ─────────────────────────

router.get('/', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) {
    where.employeeId = req.query.employeeId;
  } else {
    where.employee = { ...where.employee, isActive: true };
  }
  if (req.query.officeId) {
    where.employee = { ...where.employee, officeId: req.query.officeId as string };
  } else if (req.query.companyId) {
    where.employee = {
      ...where.employee,
      OR: [
        { primaryCompanyId: req.query.companyId as string },
        { office: { companyId: req.query.companyId as string } },
        { employeeCompanies: { some: { companyId: req.query.companyId as string } } }
      ]
    };
  }
  if (req.query.date) {
    const dStr = (req.query.date as string).split('T')[0];
    where.date = new Date(`${dStr}T00:00:00.000Z`);
  }
  if (req.query.startDate && req.query.endDate) {
    const sStr = (req.query.startDate as string).split('T')[0];
    const eStr = (req.query.endDate as string).split('T')[0];
    where.date = {
      gte: new Date(`${sStr}T00:00:00.000Z`),
      lte: new Date(`${eStr}T00:00:00.000Z`),
    };
  }
  if (req.query.status) {
    if (req.query.status === 'LATE') {
      where.lateMinutes = { gt: 0 };
    } else if (req.query.status !== 'NOT_CHECKED_IN' && req.query.status !== 'ON_LEAVE' && req.query.status !== 'ON_TRAVEL') {
      where.status = req.query.status;
    }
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

  if (req.query.status === 'NOT_CHECKED_IN' || req.query.status === 'ON_LEAVE' || req.query.status === 'ON_TRAVEL') {
    const targetDate = req.query.date ? new Date(req.query.date as string) : getISTDateMidnight();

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

    if (req.query.status === 'ON_TRAVEL') {
      const travels = await prisma.travelRequest.findMany({
        where: { tenantId: req.user!.tenantId, workflowStatus: { in: ['HR_APPROVED', 'COMPLETED'] }, travelStartDate: { lte: targetDate }, travelEndDate: { gte: targetDate } },
        include: { employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } } }
      });
      let data = travels.map(travel => ({
        id: `travel-${travel.id}`,
        employeeId: travel.employeeId,
        date: targetDate,
        status: 'ON_TRAVEL',
        employee: travel.employee
      }));
      if (where.employee && where.employee.OR) {
        const allowedIds = new Set(where.employee.OR.map((o: any) => o.id || o.reportingManagerId));
        data = data.filter(d => allowedIds.has(d.employeeId)); // rough permission filter
      }
      return sendPaginated(res, data, data.length, pagination.page, pagination.pageSize);
    }

    if (req.query.status === 'NOT_CHECKED_IN') {
      const missingWhere: any = { tenantId: req.user!.tenantId, isActive: true };
      if (req.query.officeId) {
        missingWhere.officeId = req.query.officeId as string;
      } else if (req.query.companyId) {
        missingWhere.OR = [
          { primaryCompanyId: req.query.companyId as string },
          { office: { companyId: req.query.companyId as string } },
          { employeeCompanies: { some: { companyId: req.query.companyId as string } } }
        ];
      }
      if (where.employee && where.employee.OR) {
        missingWhere.AND = [{ OR: where.employee.OR }];
      }
      const missingEmployees = await prisma.employee.findMany({
        where: { ...missingWhere, isActive: true },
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
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            primaryCompanyId: true,
            officeId: true,
            office: { select: { id: true, name: true, companyId: true, company: { select: { id: true, name: true } } } },
            employeeCompanies: { select: { companyId: true } }
          }
        },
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
    const sStr = (req.query.startDate as string).split('T')[0];
    const eStr = (req.query.endDate as string).split('T')[0];
    where.date = {
      gte: new Date(`${sStr}T00:00:00.000Z`),
      lte: new Date(`${eStr}T00:00:00.000Z`),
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
      tenantId: employee.tenantId,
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
  if (req.query.employeeId) {
    where.employeeId = req.query.employeeId;
  } else {
    where.employee = { ...where.employee, isActive: true };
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
          include: {
            shiftAssignments: {
              where: { endDate: null },
              orderBy: { startDate: 'desc' },
              take: 1,
              include: { shift: true }
            }
          }
        });
        let shift: any = emp?.shiftAssignments?.[0]?.shift;
        if (!shift) {
          shift = await tx.shift.findFirst({
            where: { tenantId: req.user!.tenantId, isActive: true, isDefault: true }
          });
        }
        if (!shift && emp?.officeId) {
          shift = await tx.shift.findFirst({
            where: { officeId: emp.officeId, isActive: true }
          });
        }

        if (shift) {
          const [sHr, sMin] = shift.startTime.split(':').map(Number);
          const shiftStartMinutes = sHr * 60 + sMin;
          const lateThresholdMin = shift.lateThresholdMin || 0;

          if (checkIn) {
            const checkInISTStr = new Intl.DateTimeFormat('en-GB', {
              timeZone: 'Asia/Kolkata',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false
            }).format(checkIn);
            const [cHr, cMin] = checkInISTStr.split(':').map(Number);
            const checkInMinutes = cHr * 60 + cMin;

            if (checkInMinutes > shiftStartMinutes + lateThresholdMin) {
              lateMinutes = checkInMinutes - shiftStartMinutes;
            }
          }

          if (checkOut) {
            const [eHr, eMin] = shift.endTime.split(':').map(Number);
            const shiftEndMinutes = eHr * 60 + eMin;
            const earlyExitThresholdMin = shift.earlyExitThresholdMin || 0;

            const checkOutISTStr = new Intl.DateTimeFormat('en-GB', {
              timeZone: 'Asia/Kolkata',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false
            }).format(checkOut);
            const [coHr, coMin] = checkOutISTStr.split(':').map(Number);
            const checkOutMinutes = coHr * 60 + coMin;

            if (checkOutMinutes < shiftEndMinutes - earlyExitThresholdMin) {
              earlyLeaveMin = shiftEndMinutes - checkOutMinutes;
            }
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
  if (req.query.startDate && req.query.endDate) {
    const start = getISTDateMidnight(new Date(req.query.startDate as string));
    const end = getISTDateMidnight(new Date(req.query.endDate as string));
    end.setUTCDate(end.getUTCDate() + 1);
    where.date = { gte: start, lt: end };
  }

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
  const isHR = userRoles.some(ur => ur.role.isSuperHR || ur.role.name.toLowerCase().includes('hr'));

  const where: any = { tenantId: req.user!.tenantId };
  if (employee) {
    if (!isHR) {
      where.employee = { reportingManagerId: employee.id, id: { not: employee.id } };
    } else {
      where.employee = { id: { not: employee.id } };
    }
  }
  if (req.query.status) where.workflowStatus = req.query.status;
  if (req.query.startDate && req.query.endDate) {
    const start = getISTDateMidnight(new Date(req.query.startDate as string));
    const end = getISTDateMidnight(new Date(req.query.endDate as string));
    end.setUTCDate(end.getUTCDate() + 1);
    where.date = { gte: start, lt: end };
  }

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

  sendSuccess(res, { ...request, approvedByName, rejectedByName });
});

// ─── SUPER ADMIN MANUAL OVERRIDE ─────────────

const manualUpdateSchema = z.object({
  employeeId: z.string().uuid(),
  records: z.array(z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
    status: z.enum(['PRESENT', 'ABSENT', 'HALF_DAY', 'ON_LEAVE', 'HOLIDAY', 'WEEK_OFF']),
    remarks: z.string().optional(),
    checkInTime: z.string().optional(),
    checkOutTime: z.string().optional()
  })).min(1, 'At least one record is required')
});

router.put('/manual-update', requirePermission('attendance:manage'), validate(manualUpdateSchema), async (req, res) => {
  // Strict Super Admin Check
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

    // Parse times properly if provided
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
      sessions: { orderBy: { checkInTime: 'asc' } },
    },
  });
  if (!attendance) return res.status(404).json({ success: false, message: 'Attendance not found' });
  sendSuccess(res, attendance);
});

export default router;

// Remote Check-In Approvals
router.put('/:id/approve-remote', requirePermission('attendance:write'), async (req, res) => {
  try {
    const record = await prisma.attendance.findUnique({
      where: { id: req.params.id },
      include: { employee: true }
    });
    if (!record) return res.status(404).json({ success: false, message: 'Not found' });

    // Ensure only authorized people approve
    const perms = (req as any).permissions as UserPermissions;
    const isManager = record.employee.reportingManagerId === req.user!.userId;
    const isAuthorizedAdmin = perms.isSuperHR || perms.tenantScoped || perms.roles?.some((r: any) => ['SuperAdmin', 'Super Admin', 'Admin', 'admin'].includes(r.roleName));
    if (!isManager && !isAuthorizedAdmin) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    // Determine status: if there's checkout and workinghours, we can calculate PRESENT or HALF_DAY
    // Otherwise we just mark it PRESENT for now.
    let statusToSet = 'PRESENT';
    if (record.checkOutTime && record.workingHours) {
      statusToSet = record.workingHours >= 8 ? 'PRESENT' : 'HALF_DAY';
    }

    await prisma.attendance.update({
      where: { id: req.params.id },
      data: {
        isPendingRemoteApproval: false,
        status: statusToSet as any
      }
    });
    res.json({ success: true, message: 'Remote check-in approved' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/:id/reject-remote', requirePermission('attendance:write'), async (req, res) => {
  try {
    const { reason } = req.body;
    const record = await prisma.attendance.findUnique({
      where: { id: req.params.id },
      include: { employee: true }
    });
    if (!record) return res.status(404).json({ success: false, message: 'Not found' });

    const perms = (req as any).permissions as UserPermissions;
    const isManager = record.employee.reportingManagerId === req.user!.userId;
    const isAuthorizedAdmin = perms.isSuperHR || perms.tenantScoped || perms.roles?.some((r: any) => ['SuperAdmin', 'Super Admin', 'Admin', 'admin'].includes(r.roleName));
    if (!isManager && !isAuthorizedAdmin) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const remarks = record.remarks ? `${record.remarks} | Rejected Remote: ${reason}` : `Rejected Remote: ${reason}`;

    await prisma.attendance.update({
      where: { id: req.params.id },
      data: {
        isPendingRemoteApproval: false,
        status: 'ABSENT',
        remarks
      }
    });
    res.json({ success: true, message: 'Remote check-in rejected' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});
