import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import prisma from '../../config/database';
import { processPayrollForMonth, reversePayroll } from './payrollService';
import { decrypt, decryptJson } from '../../utils/encryption';

const router = Router();
router.use(authenticate, loadPermissions);

// ─── SALARY STRUCTURES ────────────────────────────────────

router.get('/structures', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const isSuperHR = (req as any).permissions?.isSuperHR;
  const [structures, total] = await Promise.all([
    prisma.salaryStructure.findMany({
      where: { tenantId: req.user!.tenantId },
      orderBy: { createdAt: 'desc' },
      skip: pagination.skip,
      take: pagination.take
    }),
    prisma.salaryStructure.count({ where: { tenantId: req.user!.tenantId } })
  ]);
  
  const parsedStructures = structures.map(s => {
    return isSuperHR ? s : { ...s, components: [] };
  });

  sendPaginated(res, parsedStructures, total, pagination.page, pagination.pageSize);
});

router.post('/structures', requirePermission('salary:manage_structure'), async (req, res) => {
  const { name, description, components } = req.body;
  const structure = await prisma.salaryStructure.create({
    data: {
      tenantId: req.user!.tenantId,
      name,
      description,
      components: components || []
    }
  });
  sendCreated(res, structure);
});

router.put('/structures/:id', requirePermission('salary:manage_structure'), async (req, res) => {
  const { name, description, components, isActive } = req.body;
  const structure = await prisma.salaryStructure.update({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
    data: { name, description, components, isActive }
  });
  sendSuccess(res, structure);
});

router.delete('/structures/:id', requirePermission('salary:manage_structure'), async (req, res) => {
  // Instead of hard delete, maybe check if assignments exist. Let's just delete or set inactive.
  const assignmentsCount = await prisma.salaryStructureAssignment.count({
    where: { salaryStructureId: req.params.id }
  });

  if (assignmentsCount > 0) {
    // Soft delete/deactivate if assigned
    const structure = await prisma.salaryStructure.update({
      where: { id: req.params.id, tenantId: req.user!.tenantId },
      data: { isActive: false }
    });
    return sendSuccess(res, structure, 200, 'Structure deactivated as it has existing employee assignments.');
  }

  await prisma.salaryStructure.delete({
    where: { id: req.params.id, tenantId: req.user!.tenantId }
  });
  sendSuccess(res, { deleted: true });
});

// ─── SALARY ASSIGNMENTS (Employee Salaries) ───────────────

router.get('/assignments', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { employee: { tenantId: req.user!.tenantId } };

  if (req.query.employeeId) where.employeeId = req.query.employeeId;
  
  // If not Super HR, only view own salary and reportees
  const isSuperHR = (req as any).permissions?.isSuperHR;
  let myEmployeeId: string | undefined;
  let myReporteeIds: string[] = [];
  
  const me = await prisma.employee.findUnique({ 
    where: { userId: req.user!.userId },
    include: { directReports: { select: { id: true } } }
  });
  if (me) {
    myEmployeeId = me.id;
    myReporteeIds = me.directReports.map((r: any) => r.id);
  }

  const [data, total] = await Promise.all([
    prisma.salaryStructureAssignment.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { createdAt: 'desc' },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, designation: true } },
        salaryStructure: true
      }
    }),
    prisma.salaryStructureAssignment.count({ where })
  ]);
  
  const parsedData = data.map(assignment => {
    let baseSalary = '0';
    const canSee = isSuperHR || assignment.employeeId === myEmployeeId || myReporteeIds.includes(assignment.employeeId);

    if (canSee) {
      try {
        baseSalary = decrypt(assignment.baseSalary || '');
      } catch(e) {}
    }
    
    return {
      ...assignment,
      baseSalary,
      salaryStructure: canSee ? assignment.salaryStructure : { ...assignment.salaryStructure, components: [] }
    };
  });
  
  sendPaginated(res, parsedData, total, pagination.page, pagination.pageSize);
});

router.post('/assignments', requirePermission('payroll:manage'), async (req, res) => {
  const { employeeId, salaryStructureId, baseSalary, effectiveFrom } = req.body;
  
  // Disable current active assignment
  await prisma.salaryStructureAssignment.updateMany({
    where: { employeeId, isActive: true },
    data: { isActive: false, effectiveTo: new Date() }
  });

  const assignment = await prisma.salaryStructureAssignment.create({
    data: {
      employeeId,
      salaryStructureId,
      baseSalary: baseSalary.toString(),
      effectiveFrom: new Date(effectiveFrom || Date.now()),
      isActive: true
    }
  });
  sendCreated(res, assignment);
});

// ─── PAYROLL RUNS ─────────────────────────────────────────

router.get('/runs', requirePermission('payroll:manage'), async (req, res) => {
  const pagination = parsePagination(req.query as any);
  
  const [runs, total] = await Promise.all([
    prisma.payrollRun.findMany({
      where: { tenantId: req.user!.tenantId },
      orderBy: { month: 'desc' },
      skip: pagination.skip,
      take: pagination.take
    }),
    prisma.payrollRun.count({ where: { tenantId: req.user!.tenantId } })
  ]);

  const decryptedRuns = runs.map(r => ({
    ...r,
    totalEarnings: r.totalEarnings ? decrypt(r.totalEarnings) : '0',
    totalDeductions: r.totalDeductions ? decrypt(r.totalDeductions) : '0',
    totalNetPay: r.totalNetPay ? decrypt(r.totalNetPay) : '0',
  }));

  sendPaginated(res, decryptedRuns, total, pagination.page, pagination.pageSize);
});

router.delete('/runs/:id', requirePermission('payroll:manage'), async (req, res) => {
  const runId = req.params.id;
  const tenantId = req.user!.tenantId;

  try {
    await reversePayroll(tenantId, runId);
    sendSuccess(res, { deleted: true });
  } catch (err: any) {
    sendSuccess(res, null, 400, err.message);
  }
});

router.post('/runs/process', requirePermission('salary:process'), async (req, res) => {
  const { month } = req.body; // YYYY-MM
  const tenantId = req.user!.tenantId;

  try {
    const run = await processPayrollForMonth(tenantId, month, req.user!.userId);
    sendSuccess(res, run);
  } catch (err: any) {
    sendSuccess(res, null, 400, err.message);
  }
});

router.get('/slips', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };

  if (req.query.employeeId) where.employeeId = req.query.employeeId;
  if (req.query.month) where.month = req.query.month;

  // Filter for employee if not Super HR
  const isSuperHR = (req as any).permissions?.isSuperHR;
  let myEmployeeId: string | undefined;
  let myReporteeIds: string[] = [];
  
  const me = await prisma.employee.findUnique({ 
    where: { userId: req.user!.userId },
    include: { directReports: { select: { id: true } } }
  });
  if (me) {
    myEmployeeId = me.id;
    myReporteeIds = me.directReports.map((r: any) => r.id);
  }

  const [data, total] = await Promise.all([
    prisma.salarySlip.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: [{ month: 'desc' }],
      include: {
        employee: { select: { firstName: true, lastName: true, employeeCode: true, designation: { select: { name: true } }, joiningDate: true } }
      }
    }),
    prisma.salarySlip.count({ where })
  ]);

  // Parse JSONs and Decrypt
  const parsed = data.map(s => {
    let earnings = {};
    let deductions = {};
    let metadata = {};
    let grossSalary = '0';
    let netSalary = '0';
    let totalDeductions = '0';
    
    const canSee = isSuperHR || s.employeeId === myEmployeeId || myReporteeIds.includes(s.employeeId);

    try { metadata = s.metadata ? decryptJson(s.metadata) : {}; } catch(e) {}
    
    if (canSee) {
      try { earnings = decryptJson(s.earnings || ''); } catch(e) {}
      try { deductions = decryptJson(s.deductions || ''); } catch(e) {}
      try { grossSalary = decrypt(s.grossSalary || ''); } catch(e) {}
      try { netSalary = decrypt(s.netSalary || ''); } catch(e) {}
      try { totalDeductions = decrypt(s.totalDeductions || ''); } catch(e) {}
    }

    return {
      ...s,
      earnings,
      deductions,
      metadata,
      grossSalary,
      netSalary,
      totalDeductions
    };
  });

  sendPaginated(res, parsed, total, pagination.page, pagination.pageSize);
});

export default router;
