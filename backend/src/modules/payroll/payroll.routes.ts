import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import prisma from '../../config/database';
import { processPayrollForMonth } from './payrollService';
import { decrypt, decryptJson } from '../../utils/encryption';

const router = Router();
router.use(authenticate, loadPermissions);

const safeDecrypt = (val: string | null) => {
  if (!val) return '0';
  try {
    return decrypt(val);
  } catch (e) {
    return val;
  }
};

// ─── SALARY STRUCTURES ────────────────────────────────────

router.get('/structures', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const [structures, total] = await Promise.all([
    prisma.salaryStructure.findMany({
      where: { tenantId: req.user!.tenantId },
      orderBy: { createdAt: 'desc' },
      skip: pagination.skip,
      take: pagination.take
    }),
    prisma.salaryStructure.count({ where: { tenantId: req.user!.tenantId } })
  ]);
  sendPaginated(res, structures, total, pagination.page, pagination.pageSize);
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

router.get('/assignments', requirePermission('salary:view'), async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { employee: { tenantId: req.user!.tenantId } };

  if (req.query.employeeId) where.employeeId = req.query.employeeId;
  
  // If not HR/Admin, only view own salary
  const isHR = (req as any).permissions?.isSuperHR || (req as any).permissions?.permissions?.includes('payroll:manage');
  if (!isHR) {
    const me = await prisma.employee.findUnique({ where: { userId: req.user!.userId } });
    where.employeeId = me?.id;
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
  const decryptedData = data.map(d => ({
    ...d,
    baseSalary: safeDecrypt(d.baseSalary)
  }));
  
  sendPaginated(res, decryptedData, total, pagination.page, pagination.pageSize);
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
    totalEarnings: safeDecrypt(r.totalEarnings),
    totalDeductions: safeDecrypt(r.totalDeductions),
    totalNetPay: safeDecrypt(r.totalNetPay),
  }));

  sendPaginated(res, decryptedRuns, total, pagination.page, pagination.pageSize);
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

  // Filter for employee if not HR
  const isHR = (req as any).permissions?.isSuperHR || (req as any).permissions?.permissions?.includes('payroll:manage');
  if (!isHR) {
    const me = await prisma.employee.findUnique({ where: { userId: req.user!.userId } });
    where.employeeId = me?.id;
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

  // Parse JSONs
  const parsed = data.map(s => {
    let earnings = {};
    let deductions = {};
    try { earnings = JSON.parse(safeDecrypt(s.earnings)); } catch(e) {}
    try { deductions = JSON.parse(safeDecrypt(s.deductions)); } catch(e) {}

    return {
      ...s,
      earnings,
      deductions,
      grossSalary: safeDecrypt(s.grossSalary),
      totalDeductions: safeDecrypt(s.totalDeductions),
      netSalary: safeDecrypt(s.netSalary),
    };
  });

  sendPaginated(res, parsed, total, pagination.page, pagination.pageSize);
});

export default router;
