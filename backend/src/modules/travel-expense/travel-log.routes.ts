import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import { validateApprovalPermissions } from '../../utils/approval';
import { resolveEmployeePerKmRate } from '../../utils/india-geo';
import prisma from '../../config/database';
import { z } from 'zod';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

const router = Router();
router.use(authenticate, loadPermissions);

function checkIsSuperAdmin(req: any): boolean {
  const perms = req.permissions || {};
  return Boolean(
    req.user?.isSuperAdmin ||
    perms.isSuperAdmin ||
    perms.isSuperHR ||
    perms.tenantScoped ||
    perms.roles?.some((r: any) => /super\s*admin|system\s*admin|admin/i.test(r.roleName || '')) ||
    req.user?.roles?.some((r: any) => /super\s*admin|system\s*admin/i.test(r.name || ''))
  );
}

// ─── FILE UPLOAD ─────────────────────────────
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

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

// Start Trip: only fromLocation + startKm required; coords + photo optional
const checkInSchema = z.object({
  travelDate: z.string(),
  fromLocation: z.string().min(1, 'From location is required'),
  startKm: z.number().min(0),
  purpose: z.string().nullable().optional().or(z.literal('')),
  startPhotoUrl: z.string().optional(),
  startLat: z.number().optional(),
  startLng: z.number().optional(),
  // Legacy support: if endKm is provided, treat as a completed log
  toLocation: z.string().optional(),
  endKm: z.number().min(0).optional(),
  endPhotoUrl: z.string().optional(),
  endLat: z.number().optional(),
  endLng: z.number().optional(),
  employeeId: z.string().optional(),
});

// End Trip: toLocation + endKm required
const checkOutSchema = z.object({
  toLocation: z.string().min(1, 'To location is required'),
  endKm: z.number().min(0),
  endPhotoUrl: z.string().optional(),
  endLat: z.number().optional(),
  endLng: z.number().optional(),
});

const approveLogSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'COMPLETED']),
  rejectionReason: z.string().optional(),
});

// ─── GET MONTHLY TRAVEL LOGS SUMMARY (For Export & Reporting) ────────
router.get('/monthly-summary', async (req, res) => {
  const tenantId = req.user!.tenantId;
  const now = new Date();
  const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const targetMonth = (req.query.month as string) || (req.query.startDate && req.query.endDate ? `${req.query.startDate} to ${req.query.endDate}` : currentMonthStr);

  let startDate: Date;
  let endDate: Date;

  if (req.query.startDate && req.query.endDate) {
    startDate = new Date(req.query.startDate as string);
    endDate = new Date((req.query.endDate as string) + 'T23:59:59.999Z');
  } else {
    const [yearStr, monthStr] = targetMonth.split('-');
    const year = parseInt(yearStr, 10);
    const monthNum = parseInt(monthStr, 10);

    if (isNaN(year) || isNaN(monthNum) || monthNum < 1 || monthNum > 12) {
      return res.status(400).json({ success: false, message: 'Invalid month format. Use YYYY-MM' });
    }

    startDate = new Date(Date.UTC(year, monthNum - 1, 1, 0, 0, 0, 0));
    endDate = new Date(Date.UTC(year, monthNum, 0, 23, 59, 59, 999));
  }

  const perms = (req as any).permissions || {};
  const currentUserEmployee = await prisma.employee.findUnique({
    where: { userId: req.user!.userId },
    select: { id: true }
  });

  const userRoles = await prisma.userRole.findMany({
    where: { userId: req.user!.userId },
    include: { role: true },
  });
  const isHR = userRoles.some(ur => ur.role.isSuperHR || ur.role.name.toLowerCase().includes('hr') || ur.role.name.toLowerCase().includes('admin'));

  const where: any = {
    tenantId,
    workflowStatus: { in: ['COMPLETED', 'HR_APPROVED', 'RM_APPROVED'] },
    date: {
      gte: startDate,
      lte: endDate,
    }
  };

  if (req.query.employeeId) {
    where.employeeId = req.query.employeeId as string;
  }

  if (req.query.companyId || req.query.officeId) {
    where.employee = where.employee || {};
    if (req.query.officeId) {
      where.employee.officeId = req.query.officeId as string;
    } else if (req.query.companyId) {
      where.employee.OR = [
        { primaryCompanyId: req.query.companyId as string },
        { office: { companyId: req.query.companyId as string } },
        { employeeCompanies: { some: { companyId: req.query.companyId as string } } }
      ];
    }
  }

  const isSuperAdmin = checkIsSuperAdmin(req);
  if (!perms.isSuperHR && !perms.tenantScoped && !isHR && !isSuperAdmin) {
    if (currentUserEmployee) {
      where.employee = {
        ...(where.employee || {}),
        OR: [
          { reportingManagerId: currentUserEmployee.id },
          { id: currentUserEmployee.id }
        ]
      };
    } else {
      where.employeeId = 'NO_ACCESS';
    }
  }

  const logs = await prisma.travelLog.findMany({
    where,
    include: {
      employee: {
        select: {
          id: true,
          employeeCode: true,
          firstName: true,
          lastName: true,
          perKmRate: true,
          office: { select: { name: true, company: { select: { name: true } } } },
          department: { select: { name: true } },
          designation: { select: { name: true } }
        }
      }
    },
    orderBy: { date: 'asc' }
  });

  const empMap = new Map<string, {
    employeeId: string;
    employeeCode: string;
    employeeName: string;
    department: string;
    designation: string;
    perKmRate: number;
    totalTrips: number;
    totalKm: number;
    totalAmount: number;
    month: string;
  }>();

  // If includeAll=true is requested, seed with all active employees in scope
  if (req.query.includeAll === 'true') {
    const empWhere: any = { tenantId, status: 'ACTIVE' };
    if (req.query.employeeId) empWhere.id = req.query.employeeId as string;
    if (req.query.officeId) empWhere.officeId = req.query.officeId as string;
    else if (req.query.companyId) empWhere.office = { companyId: req.query.companyId as string };
    
    if (!perms.isSuperHR && !perms.tenantScoped && !isHR) {
      if (currentUserEmployee) {
        empWhere.OR = [
          { reportingManagerId: currentUserEmployee.id },
          { id: currentUserEmployee.id }
        ];
      } else {
        empWhere.id = 'NO_ACCESS';
      }
    }

    const allEmployees = await prisma.employee.findMany({
      where: { ...empWhere, isActive: true },
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        perKmRate: true,
        office: { select: { name: true, company: { select: { name: true } } } },
        department: { select: { name: true } },
        designation: { select: { name: true } }
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }]
    });

    for (const emp of allEmployees) {
      empMap.set(emp.id, {
        employeeId: emp.id,
        employeeCode: emp.employeeCode || 'N/A',
        employeeName: `${emp.firstName} ${emp.lastName || ''}`.trim(),
        department: emp.department?.name || '-',
        designation: emp.designation?.name || '-',
        perKmRate: resolveEmployeePerKmRate(emp),
        totalTrips: 0,
        totalKm: 0,
        totalAmount: 0,
        month: targetMonth,
      });
    }
  }

  for (const log of logs) {
    const emp = log.employee;
    if (!emp) continue;

    if (!empMap.has(emp.id)) {
      empMap.set(emp.id, {
        employeeId: emp.id,
        employeeCode: emp.employeeCode || 'N/A',
        employeeName: `${emp.firstName} ${emp.lastName || ''}`.trim(),
        department: emp.department?.name || '-',
        designation: emp.designation?.name || '-',
        perKmRate: resolveEmployeePerKmRate(emp),
        totalTrips: 0,
        totalKm: 0,
        totalAmount: 0,
        month: targetMonth,
      });
    }

    const record = empMap.get(emp.id)!;
    record.totalTrips += 1;
    const km = Number(log.totalKm ?? (log.endKm !== null && log.endKm !== undefined && log.startKm !== null && log.startKm !== undefined ? log.endKm - log.startKm : 0));
    record.totalKm += km;
  }

  const result = Array.from(empMap.values()).map(r => {
    r.totalKm = Math.round(r.totalKm * 100) / 100;
    r.totalAmount = Math.round((r.totalKm * r.perKmRate) * 100) / 100;
    return r;
  });

  // Sort by total KM descending, then name ascending
  result.sort((a, b) => b.totalKm - a.totalKm || a.employeeName.localeCompare(b.employeeName));

  sendSuccess(res, {
    month: targetMonth,
    totalEmployees: result.length,
    totalApprovedKm: Math.round(result.reduce((acc, curr) => acc + curr.totalKm, 0) * 100) / 100,
    totalAmount: Math.round(result.reduce((acc, curr) => acc + curr.totalAmount, 0) * 100) / 100,
    items: result,
  });
});

// ─── GET MY TRAVEL LOGS ──────────────────────
router.get('/my', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  
  const employee = await prisma.employee.findUnique({
    where: { userId: req.user!.userId }
  });
  if (!employee) return sendPaginated(res, [], 0, pagination.page, pagination.pageSize);

  const where: any = { tenantId: req.user!.tenantId, employeeId: employee.id };
  if (req.query.status) where.workflowStatus = req.query.status;
  if (req.query.logStatus) where.logStatus = req.query.logStatus;
  if (req.query.startDate && req.query.endDate) {
    where.date = {
      gte: new Date(req.query.startDate as string),
      lte: new Date((req.query.endDate as string) + 'T23:59:59.999Z')
    };
  } else if (req.query.month && typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)) {
    const [yearStr, monthStr] = (req.query.month as string).split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const startOfMonth = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    const endOfMonth = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
    where.date = { gte: startOfMonth, lte: endOfMonth };
  } else if (req.query.startDate) {
    where.date = { gte: new Date(req.query.startDate as string) };
  } else if (req.query.endDate) {
    where.date = { lte: new Date((req.query.endDate as string) + 'T23:59:59.999Z') };
  } else if (req.query.date) {
    const queryDate = new Date(req.query.date as string);
    if (!isNaN(queryDate.getTime())) {
      const nextDay = new Date(queryDate);
      nextDay.setDate(queryDate.getDate() + 1);
      where.date = { gte: queryDate, lt: nextDay };
    }
  }

  const [data, total] = await Promise.all([
    prisma.travelLog.findMany({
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
            perKmRate: true,
            department: { select: { name: true } },
            designation: { select: { name: true } }
          }
        }
      }
    }),
    prisma.travelLog.count({ where })
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

// ─── GET TEAM TRAVEL LOGS ────────────────────
router.get('/team', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) {
    where.employeeId = req.query.employeeId;
  } else {
    where.employee = { ...(where.employee || {}), isActive: true };
  }
  if (req.query.status) where.workflowStatus = req.query.status;
  if (req.query.logStatus) where.logStatus = req.query.logStatus;
  if (req.query.companyId || req.query.officeId) {
    where.employee = where.employee || {};
    if (req.query.officeId) {
      where.employee.officeId = req.query.officeId as string;
    } else if (req.query.companyId) {
      where.employee.OR = [
        { primaryCompanyId: req.query.companyId as string },
        { office: { companyId: req.query.companyId as string } },
        { employeeCompanies: { some: { companyId: req.query.companyId as string } } }
      ];
    }
  }
  if (req.query.startDate && req.query.endDate) {
    where.date = {
      gte: new Date(req.query.startDate as string),
      lte: new Date((req.query.endDate as string) + 'T23:59:59.999Z')
    };
  } else if (req.query.month && typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)) {
    const [yearStr, monthStr] = (req.query.month as string).split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const startOfMonth = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    const endOfMonth = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
    where.date = { gte: startOfMonth, lte: endOfMonth };
  } else if (req.query.startDate) {
    where.date = { gte: new Date(req.query.startDate as string) };
  } else if (req.query.endDate) {
    where.date = { lte: new Date((req.query.endDate as string) + 'T23:59:59.999Z') };
  } else if (req.query.date) {
    const queryDate = new Date(req.query.date as string);
    if (!isNaN(queryDate.getTime())) {
      const nextDay = new Date(queryDate);
      nextDay.setDate(queryDate.getDate() + 1);
      where.date = { gte: queryDate, lt: nextDay };
    }
  }

  const perms = (req as any).permissions || {};
  const currentUserEmployee = await prisma.employee.findUnique({
    where: { userId: req.user!.userId },
    select: { id: true }
  });

  const isSuperAdmin = checkIsSuperAdmin(req);
  if (!perms.isSuperHR && !perms.tenantScoped && !isSuperAdmin) {
    const orConditions: any[] = [];
    if (currentUserEmployee) {
      orConditions.push({ reportingManagerId: currentUserEmployee.id });
    }
    if (perms.companyIds?.length) {
      orConditions.push({ primaryCompanyId: { in: perms.companyIds } });
      orConditions.push({ office: { companyId: { in: perms.companyIds } } });
      orConditions.push({ employeeCompanies: { some: { companyId: { in: perms.companyIds } } } });
    }
    if (perms.officeIds?.length) {
      orConditions.push({ officeId: { in: perms.officeIds } });
    }
    if (orConditions.length > 0) {
      where.employee = { ...(where.employee || {}), OR: orConditions };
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
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            perKmRate: true,
            primaryCompanyId: true,
            officeId: true,
            department: { select: { name: true } },
            designation: { select: { name: true } },
            office: { select: { id: true, name: true, companyId: true } },
            employeeCompanies: { select: { companyId: true } }
          }
        }
      }
    }),
    prisma.travelLog.count({ where })
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

// ─── GET ALL TRAVEL LOGS (HR/Super Admin/Managers) ──────
router.get(['/', '/all', '/logs', '/logs/all'], async (req, res) => {
  const perms = (req as any).permissions || {};
  const isSuperAdmin = checkIsSuperAdmin(req);
  const isHR = Boolean(
    perms.isSuperHR ||
    perms.tenantScoped ||
    perms.roles?.some((r: any) => r.isSuperHR || /hr|admin/i.test(r.roleName || ''))
  );

  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };

  if (!perms.isSuperHR && !perms.tenantScoped && !isHR && !isSuperAdmin) {
    const currentUserEmployee = await prisma.employee.findUnique({
      where: { userId: req.user!.userId },
      select: { id: true }
    });
    const orConditions: any[] = [];
    if (currentUserEmployee) {
      orConditions.push({ reportingManagerId: currentUserEmployee.id });
    }
    if (perms.companyIds?.length) {
      orConditions.push({ primaryCompanyId: { in: perms.companyIds } });
      orConditions.push({ office: { companyId: { in: perms.companyIds } } });
      orConditions.push({ employeeCompanies: { some: { companyId: { in: perms.companyIds } } } });
    }
    if (perms.officeIds?.length) {
      orConditions.push({ officeId: { in: perms.officeIds } });
    }
    if (orConditions.length > 0) {
      where.employee = { ...(where.employee || {}), OR: orConditions };
    } else {
      return res.status(403).json({ success: false, message: 'Unauthorized. Only HR, Super Admin, or Managers can view logs.' });
    }
  }

  if (req.query.employeeId) {
    where.employeeId = req.query.employeeId;
  } else {
    where.employee = { ...(where.employee || {}), isActive: true };
  }
  if (req.query.status) where.workflowStatus = req.query.status;
  if (req.query.logStatus) where.logStatus = req.query.logStatus;
  if (req.query.companyId || req.query.officeId) {
    where.employee = where.employee || {};
    if (req.query.officeId) {
      where.employee.officeId = req.query.officeId as string;
    } else if (req.query.companyId) {
      where.employee.OR = [
        { primaryCompanyId: req.query.companyId as string },
        { office: { companyId: req.query.companyId as string } },
        { employeeCompanies: { some: { companyId: req.query.companyId as string } } }
      ];
    }
  }
  if (req.query.startDate && req.query.endDate) {
    where.date = {
      gte: new Date(req.query.startDate as string),
      lte: new Date((req.query.endDate as string) + 'T23:59:59.999Z')
    };
  } else if (req.query.month && typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)) {
    const [yearStr, monthStr] = (req.query.month as string).split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const startOfMonth = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    const endOfMonth = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
    where.date = { gte: startOfMonth, lte: endOfMonth };
  } else if (req.query.startDate) {
    where.date = { gte: new Date(req.query.startDate as string) };
  } else if (req.query.endDate) {
    where.date = { lte: new Date((req.query.endDate as string) + 'T23:59:59.999Z') };
  } else if (req.query.date) {
    const queryDate = new Date(req.query.date as string);
    if (!isNaN(queryDate.getTime())) {
      const nextDay = new Date(queryDate);
      nextDay.setDate(queryDate.getDate() + 1);
      where.date = { gte: queryDate, lt: nextDay };
    }
  }

  const [data, total] = await Promise.all([
    prisma.travelLog.findMany({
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
            perKmRate: true,
            primaryCompanyId: true,
            officeId: true,
            department: { select: { name: true } },
            designation: { select: { name: true } },
            office: { select: { id: true, name: true, companyId: true } },
            employeeCompanies: { select: { companyId: true } }
          }
        }
      }
    }),
    prisma.travelLog.count({ where })
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

// ─── START TRIP (CHECK-IN) ───────────────────
router.post('/', validate(checkInSchema), async (req, res) => {
  const {
    travelDate, fromLocation, startKm, purpose, startPhotoUrl,
    startLat, startLng, toLocation, endKm, endPhotoUrl, endLat, endLng, employeeId
  } = req.body;

  let targetEmployeeId = '';
  
  const currentUserEmployee = await prisma.employee.findUnique({
    where: { userId: req.user!.userId }
  });

  const perms = (req as any).permissions || {};
  const isSuperAdmin = checkIsSuperAdmin(req);
  const isSuperHR = Boolean(perms.isSuperHR);

  if (employeeId && (isSuperAdmin || isSuperHR)) {
    targetEmployeeId = employeeId;
  } else {
    if (!currentUserEmployee) return res.status(403).json({ success: false, message: 'You must be an employee to log travel' });
    targetEmployeeId = currentUserEmployee.id;
  }

  // Prevent starting a new trip if one is already active
  const activeLog = await prisma.travelLog.findFirst({
    where: {
      tenantId: req.user!.tenantId,
      employeeId: targetEmployeeId,
      logStatus: 'CHECKED_IN',
    }
  });

  if (activeLog) {
    return res.status(400).json({
      success: false,
      message: 'You have an active trip that has not been ended. Please end your current journey first.',
      activeLogId: activeLog.id,
    });
  }

  // Legacy / complete-at-once mode: if endKm is also provided, create a completed log
  const isCompleteLog = endKm !== undefined && toLocation;

  if (isCompleteLog && endKm! < startKm) {
    return res.status(400).json({ success: false, message: 'End KM must be greater than or equal to Start KM' });
  }

  const log = await prisma.travelLog.create({
    data: {
      tenantId: req.user!.tenantId,
      employeeId: targetEmployeeId,
      date: new Date(travelDate),
      fromLocation,
      startKm,
      purpose,
      startPhotoUrl,
      startLat,
      startLng,
      checkInTime: new Date(),

      ...(isCompleteLog ? {
        toLocation,
        endKm,
        totalKm: endKm! - startKm,
        endPhotoUrl,
        endLat,
        endLng,
        checkOutTime: new Date(),
        logStatus: 'COMPLETED',
        workflowStatus: 'SUBMITTED',
      } : {
        logStatus: 'CHECKED_IN',
        workflowStatus: 'DRAFT',
      }),
    }
  });

  sendCreated(res, log);
});

// ─── END TRIP (CHECK-OUT) ────────────────────

router.put('/:id/checkout', validate(checkOutSchema), async (req, res) => {
  const log = await prisma.travelLog.findUnique({
    where: { id: req.params.id },
    include: { employee: true }
  });
  if (!log) return res.status(404).json({ success: false, message: 'Travel log not found' });
  if (log.logStatus !== 'CHECKED_IN') {
    return res.status(400).json({ success: false, message: 'This trip has already been ended or does not exist in an active state.' });
  }

  const isSuperAdmin = checkIsSuperAdmin(req);

  if (!isSuperAdmin && log.employee.userId !== req.user!.userId) {
    return res.status(403).json({ success: false, message: 'You can only end your own trips.' });
  }

  const { toLocation, endKm, endPhotoUrl, endLat, endLng } = req.body;

  if (endKm < log.startKm) {
    return res.status(400).json({ success: false, message: 'End KM must be greater than or equal to Start KM' });
  }

  const totalKm = endKm - log.startKm;

  const updatedLog = await prisma.travelLog.update({
    where: { id: req.params.id },
    data: {
      toLocation,
      endKm,
      totalKm,
      endPhotoUrl,
      endLat,
      endLng,
      checkOutTime: new Date(),
      logStatus: 'CHECKED_OUT',
      workflowStatus: 'SUBMITTED', // Now ready for approval
    }
  });

  sendSuccess(res, updatedLog);
});

// ─── UPDATE TRAVEL LOG (Admin / Owner Edit) ──────────

router.put('/:id', async (req, res) => {
  const log = await prisma.travelLog.findUnique({
    where: { id: req.params.id },
    include: { employee: true }
  });
  if (!log) return res.status(404).json({ success: false, message: 'Travel log not found' });

  const isSuperAdmin = checkIsSuperAdmin(req);

  if (!isSuperAdmin) {
    if (log.employee.userId !== req.user!.userId) {
      return res.status(403).json({ success: false, message: 'You can only edit your own travel logs.' });
    }
    if (log.workflowStatus !== 'DRAFT' && log.workflowStatus !== 'SUBMITTED') {
      return res.status(403).json({ success: false, message: 'You cannot edit a travel log that has already been processed.' });
    }
  }

  const {
    travelDate,
    fromLocation,
    toLocation,
    startKm,
    endKm,
    purpose,
    startPhotoUrl,
    endPhotoUrl,
    startLat,
    startLng,
    endLat,
    endLng,
    workflowStatus,
    logStatus,
    rejectionReason
  } = req.body;

  const newStartKm = startKm !== undefined ? Number(startKm) : log.startKm;
  const newEndKm = endKm !== undefined ? (endKm !== null ? Number(endKm) : null) : log.endKm;
  const totalKm = (newEndKm !== undefined && newEndKm !== null) ? Math.max(0, newEndKm - newStartKm) : log.totalKm;

  if (newEndKm !== undefined && newEndKm !== null && newEndKm < newStartKm) {
    return res.status(400).json({ success: false, message: 'End KM must be greater than or equal to Start KM' });
  }

  const updateData: any = {
    date: travelDate ? new Date(travelDate) : log.date,
    fromLocation: fromLocation !== undefined ? fromLocation : log.fromLocation,
    toLocation: toLocation !== undefined ? toLocation : log.toLocation,
    startKm: newStartKm,
    endKm: newEndKm,
    totalKm,
    purpose: purpose !== undefined ? purpose : log.purpose,
    startPhotoUrl: startPhotoUrl !== undefined ? startPhotoUrl : log.startPhotoUrl,
    endPhotoUrl: endPhotoUrl !== undefined ? endPhotoUrl : log.endPhotoUrl,
    startLat: startLat !== undefined ? startLat : log.startLat,
    startLng: startLng !== undefined ? startLng : log.startLng,
    endLat: endLat !== undefined ? endLat : log.endLat,
    endLng: endLng !== undefined ? endLng : log.endLng,
  };

  if (isSuperAdmin) {
    if (workflowStatus) {
      updateData.workflowStatus = workflowStatus;
      if (workflowStatus === 'COMPLETED') {
        updateData.logStatus = logStatus || 'COMPLETED';
        updateData.approvedAt = log.approvedAt || new Date();
        updateData.approvedBy = log.approvedBy || req.user!.userId;
      } else if (workflowStatus === 'REJECTED') {
        updateData.rejectionReason = rejectionReason || log.rejectionReason;
      }
    }
    if (logStatus) {
      updateData.logStatus = logStatus;
    }
    if (rejectionReason !== undefined) {
      updateData.rejectionReason = rejectionReason;
    }
  }

  const updatedLog = await prisma.travelLog.update({
    where: { id: req.params.id },
    data: updateData,
    include: {
      employee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          employeeCode: true,
          perKmRate: true
        }
      }
    }
  });

  sendSuccess(res, updatedLog);
});

// ─── DELETE TRAVEL LOG ───────────────────────
router.delete('/:id', async (req, res) => {
  const log = await prisma.travelLog.findUnique({
    where: { id: req.params.id },
    include: { employee: true }
  });
  if (!log) return res.status(404).json({ success: false, message: 'Travel log not found' });

  const isSuperAdmin = checkIsSuperAdmin(req);

  if (!isSuperAdmin) {
    if (log.employee.userId !== req.user!.userId) {
      return res.status(403).json({ success: false, message: 'You can only delete your own travel logs.' });
    }
    if (log.workflowStatus !== 'DRAFT' && log.workflowStatus !== 'SUBMITTED') {
      return res.status(403).json({ success: false, message: 'You cannot delete a processed travel log.' });
    }
  }

  await prisma.travelLog.delete({ where: { id: req.params.id } });
  sendSuccess(res, { deleted: true });
});

// ─── APPROVE/REJECT TRAVEL LOG ────────────────
// Single-step approval: reporting manager, super HR, or super admin

router.put('/:id/status', validate(approveLogSchema), async (req, res) => {
  const { status, rejectionReason } = req.body;
  const isApproved = status === 'APPROVED' || status === 'COMPLETED';
  
  const log = await prisma.travelLog.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
    include: { employee: true }
  });
  if (!log) return res.status(404).json({ success: false, message: 'Travel log not found' });

  // Only SUBMITTED logs can be approved/rejected (or complete logs that were created directly)
  if (log.workflowStatus !== 'SUBMITTED' && !(isApproved && log.logStatus === 'COMPLETED' && log.workflowStatus === 'DRAFT')) {
    if (log.workflowStatus === 'COMPLETED') {
      return res.status(400).json({ success: false, message: 'This travel log has already been approved.' });
    }
    if (log.workflowStatus === 'REJECTED') {
      return res.status(400).json({ success: false, message: 'This travel log has already been rejected.' });
    }
    return res.status(400).json({ success: false, message: `Cannot act on a log with status: ${log.workflowStatus}` });
  }

  const currentUserEmployee = await prisma.employee.findUnique({
    where: { userId: req.user!.userId },
    select: { id: true }
  });

  const perms = (req as any).permissions || {};
  const isSuperAdmin = checkIsSuperAdmin(req);
  
  // Single-step: reporting manager, super HR, or super admin can approve
  if (!isSuperAdmin) {
    validateApprovalPermissions(
      perms,
      currentUserEmployee,
      log.employeeId,
      log.employee.reportingManagerId,
      'travel:approve'
    );
  }

  const data: any = {
    workflowStatus: isApproved ? 'COMPLETED' : 'REJECTED',
    rejectionReason: !isApproved ? (rejectionReason || 'Rejected') : null,
    approvedBy: isApproved ? (currentUserEmployee?.id || req.user!.userId) : null,
    approvedAt: isApproved ? new Date() : null,
    // Update logStatus to COMPLETED on approval
    ...(isApproved ? { logStatus: 'COMPLETED' } : {}),
  };

  const updatedLog = await prisma.travelLog.update({
    where: { id: log.id },
    data,
  });

  sendSuccess(res, updatedLog);
});

export default router;
