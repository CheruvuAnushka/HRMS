import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission, requireSalaryAccess } from '../../middleware/rbac';
import { auditLog } from '../../middleware/audit';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import { encrypt, decrypt, encryptJson, decryptJson } from '../../utils/encryption';
import prisma from '../../config/database';

const router = Router();
router.use(authenticate, loadPermissions);

// ─── SALARY STRUCTURES ──────────────────────

router.get('/salary-structures', requireSalaryAccess, async (req, res) => {
  const structures = await prisma.salaryStructure.findMany({
    where: { tenantId: req.user!.tenantId, isActive: true },
    orderBy: { name: 'asc' },
  });
  sendSuccess(res, structures);
});

router.post('/salary-structures', requirePermission('payroll:manage'), async (req, res) => {
  const structure = await prisma.salaryStructure.create({
    data: { tenantId: req.user!.tenantId, ...req.body },
  });
  sendCreated(res, structure);
});

// ─── SALARY ASSIGNMENTS ─────────────────────

router.post('/salary-assignments', requirePermission('payroll:manage'), auditLog('ASSIGN_SALARY', 'SalaryStructureAssignment'), async (req, res) => {
  const { employeeId, salaryStructureId, baseSalary, effectiveFrom } = req.body;
  const assignment = await prisma.salaryStructureAssignment.create({
    data: {
      employeeId,
      salaryStructureId,
      baseSalary: encrypt(String(baseSalary)),
      effectiveFrom: new Date(effectiveFrom),
    },
  });
  sendCreated(res, { ...assignment, baseSalary: baseSalary });
});

router.get('/salary-assignments/:employeeId', requireSalaryAccess, auditLog('VIEW_SALARY', 'SalaryStructureAssignment'), async (req, res) => {
  const assignments = await prisma.salaryStructureAssignment.findMany({
    where: { employeeId: req.params.employeeId, isActive: true },
    include: { salaryStructure: true },
    orderBy: { effectiveFrom: 'desc' },
  });

  const decrypted = assignments.map((a) => ({
    ...a,
    baseSalary: decrypt(a.baseSalary),
  }));
  sendSuccess(res, decrypted);
});

// ─── PAYROLL RUN ─────────────────────────────

router.post('/run', requirePermission('payroll:manage'), auditLog('PAYROLL_RUN', 'PayrollRun'), async (req, res) => {
  const { companyId, month } = req.body;
  
  const payrollRun = await prisma.payrollRun.create({
    data: {
      tenantId: req.user!.tenantId,
      companyId,
      month,
      status: 'PROCESSING',
      processedBy: req.user!.userId,
    },
  });

  // Get eligible employees
  const employeeFilter: any = { tenantId: req.user!.tenantId, status: 'ACTIVE', isActive: true };
  if (companyId) employeeFilter.primaryCompanyId = companyId;

  const employees = await prisma.employee.findMany({
    where: employeeFilter,
    include: {
      salaryAssignments: {
        where: { isActive: true },
        include: { salaryStructure: true },
        orderBy: { effectiveFrom: 'desc' },
        take: 1,
      },
    },
  });

  let totalEarnings = 0;
  let totalDeductions = 0;
  let totalNetPay = 0;
  let processedCount = 0;

  for (const emp of employees) {
    if (emp.salaryAssignments.length === 0) continue;

    const assignment = emp.salaryAssignments[0];
    const baseSalary = parseFloat(decrypt(assignment.baseSalary));
    const components = assignment.salaryStructure.components as any;

    // Simple salary calculation
    const earnings: Record<string, number> = {};
    const deductions: Record<string, number> = {};
    let gross = 0;

    // Calculate earnings
    if (components.earnings) {
      for (const comp of components.earnings) {
        let amount = 0;
        if (comp.calcType === 'fixed') amount = comp.value;
        else if (comp.calcType === 'percentage') amount = (baseSalary * comp.value) / 100;
        earnings[comp.name] = Math.round(amount);
        gross += Math.round(amount);
      }
    }
    if (!earnings['Basic Pay']) {
      earnings['Basic Pay'] = baseSalary;
      gross = baseSalary;
    }

    // Calculate deductions
    let totalDed = 0;
    if (components.deductions) {
      for (const comp of components.deductions) {
        let amount = 0;
        if (comp.calcType === 'fixed') amount = comp.value;
        else if (comp.calcType === 'percentage') {
          const base = comp.baseComponent === 'GROSS' ? gross : (earnings['Basic Pay'] || baseSalary);
          amount = (base * comp.value) / 100;
        }
        deductions[comp.name] = Math.round(amount);
        totalDed += Math.round(amount);
      }
    }

    const net = gross - totalDed;
    totalEarnings += gross;
    totalDeductions += totalDed;
    totalNetPay += net;

    await prisma.salarySlip.create({
      data: {
        tenantId: req.user!.tenantId,
        payrollRunId: payrollRun.id,
        employeeId: emp.id,
        month,
        earnings: encryptJson(earnings),
        deductions: encryptJson(deductions),
        grossSalary: encrypt(String(gross)),
        totalDeductions: encrypt(String(totalDed)),
        netSalary: encrypt(String(net)),
        workingDays: 30,
        paidDays: 30,
      },
    });
    processedCount++;
  }

  await prisma.payrollRun.update({
    where: { id: payrollRun.id },
    data: {
      status: 'COMPLETED',
      processedAt: new Date(),
      totalEarnings: encrypt(String(totalEarnings)),
      totalDeductions: encrypt(String(totalDeductions)),
      totalNetPay: encrypt(String(totalNetPay)),
      employeeCount: processedCount,
    },
  });

  sendSuccess(res, { id: payrollRun.id, month, employeeCount: processedCount, status: 'COMPLETED' });
});

// List payroll runs
router.get('/runs', requireSalaryAccess, async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const [data, total] = await Promise.all([
    prisma.payrollRun.findMany({
      where: { tenantId: req.user!.tenantId },
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.payrollRun.count({ where: { tenantId: req.user!.tenantId } }),
  ]);

  const decrypted = data.map((r) => ({
    ...r,
    totalEarnings: r.totalEarnings ? decrypt(r.totalEarnings) : null,
    totalDeductions: r.totalDeductions ? decrypt(r.totalDeductions) : null,
    totalNetPay: r.totalNetPay ? decrypt(r.totalNetPay) : null,
  }));
  sendPaginated(res, decrypted, total, pagination.page, pagination.pageSize);
});

// Get salary slips for a payroll run
router.get('/runs/:runId/slips', requireSalaryAccess, auditLog('VIEW_SALARY_SLIPS', 'SalarySlip'), async (req, res) => {
  const slips = await prisma.salarySlip.findMany({
    where: { payrollRunId: req.params.runId, tenantId: req.user!.tenantId },
    include: { employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } } },
  });

  const decrypted = slips.map((s) => ({
    ...s,
    earnings: decryptJson(s.earnings),
    deductions: decryptJson(s.deductions),
    grossSalary: decrypt(s.grossSalary),
    totalDeductions: decrypt(s.totalDeductions),
    netSalary: decrypt(s.netSalary),
  }));
  sendSuccess(res, decrypted);
});

// Salary revision
router.post('/salary-revisions', requirePermission('payroll:manage'), auditLog('SALARY_REVISION', 'SalaryRevision'), async (req, res) => {
  const { employeeId, previousSalary, revisedSalary, effectiveDate, reason, remarks } = req.body;
  const revision = await prisma.salaryRevision.create({
    data: {
      tenantId: req.user!.tenantId,
      employeeId,
      previousSalary: encrypt(String(previousSalary)),
      revisedSalary: encrypt(String(revisedSalary)),
      effectiveDate: new Date(effectiveDate),
      reason,
      revisedBy: req.user!.userId,
      remarks,
    },
  });
  sendCreated(res, revision);
});

export default router;
