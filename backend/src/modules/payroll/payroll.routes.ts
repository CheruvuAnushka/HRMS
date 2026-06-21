import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import prisma from '../../config/database';

const router = Router();
router.use(authenticate, loadPermissions);

// ─── SALARY STRUCTURES ────────────────────────────────────

router.get('/structures', async (req, res) => {
  const structures = await prisma.salaryStructure.findMany({
    where: { tenantId: req.user!.tenantId },
    orderBy: { createdAt: 'desc' }
  });
  sendSuccess(res, structures);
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
  
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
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
  const runs = await prisma.payrollRun.findMany({
    where: { tenantId: req.user!.tenantId },
    orderBy: { month: 'desc' }
  });
  sendSuccess(res, runs);
});

router.post('/runs/process', requirePermission('salary:process'), async (req, res) => {
  const { month } = req.body; // YYYY-MM
  const tenantId = req.user!.tenantId;

  // Check if run exists
  let run = await prisma.payrollRun.findFirst({
    where: { tenantId, month }
  });

  if (!run) {
    run = await prisma.payrollRun.create({
      data: { tenantId, month, status: 'PROCESSING', processedBy: req.user!.userId }
    });
  } else if (run.status === 'COMPLETED') {
    return sendSuccess(res, null, 400, 'Payroll for this month is already completed.');
  }

  // Get active assignments
  const assignments = await prisma.salaryStructureAssignment.findMany({
    where: { 
      employee: { tenantId },
      isActive: true 
    },
    include: { salaryStructure: true, employee: true }
  });

  let totalEarnings = 0;
  let totalDeductions = 0;

  for (const assign of assignments) {
    const baseNum = parseFloat(assign.baseSalary);
    const struct = assign.salaryStructure;
    let componentsList = struct.components as any[];
    
    // Legacy support if components has earnings/deductions (from seed.ts fallback)
    if (!Array.isArray(componentsList)) {
      componentsList = [
        ...(struct.components as any).earnings?.map((c: any) => ({ ...c, type: 'earning' })) || [],
        ...(struct.components as any).deductions?.map((c: any) => ({ ...c, type: 'deduction' })) || []
      ];
    }

    const earningsMap: Record<string, number> = {};
    const deductionsMap: Record<string, number> = {};
    let empEarnings = 0;
    let empDeductions = 0;

    for (const comp of componentsList) {
      let amount = 0;
      if (comp.calcType === 'percentage') {
        amount = (baseNum * parseFloat(comp.value)) / 100;
      } else if (comp.calcType === 'fixed') {
        amount = parseFloat(comp.value);
      } else if (comp.calcType === 'conditional_percentage') {
        let conditionBase = baseNum; // Simplified for this demo
        if (conditionBase <= comp.conditionThreshold) {
          amount = (conditionBase * parseFloat(comp.value)) / 100;
        }
      }

      if (comp.type === 'earning') {
        earningsMap[comp.name] = amount;
        empEarnings += amount;
      } else {
        deductionsMap[comp.name] = amount;
        empDeductions += amount;
      }
    }

    // Upsert salary slip
    await prisma.salarySlip.upsert({
      where: { payrollRunId_employeeId: { payrollRunId: run.id, employeeId: assign.employeeId } },
      update: {
        earnings: JSON.stringify(earningsMap),
        deductions: JSON.stringify(deductionsMap),
        grossSalary: empEarnings.toString(),
        totalDeductions: empDeductions.toString(),
        netSalary: (empEarnings - empDeductions).toString(),
      },
      create: {
        tenantId,
        payrollRunId: run.id,
        employeeId: assign.employeeId,
        month,
        earnings: JSON.stringify(earningsMap),
        deductions: JSON.stringify(deductionsMap),
        grossSalary: empEarnings.toString(),
        totalDeductions: empDeductions.toString(),
        netSalary: (empEarnings - empDeductions).toString(),
      }
    });

    totalEarnings += empEarnings;
    totalDeductions += empDeductions;
  }

  // Finalize run
  run = await prisma.payrollRun.update({
    where: { id: run.id },
    data: {
      status: 'COMPLETED',
      processedAt: new Date(),
      totalEarnings: totalEarnings.toString(),
      totalDeductions: totalDeductions.toString(),
      totalNetPay: (totalEarnings - totalDeductions).toString(),
      employeeCount: assignments.length
    }
  });

  sendSuccess(res, run);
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
        employee: { select: { firstName: true, lastName: true, employeeCode: true } }
      }
    }),
    prisma.salarySlip.count({ where })
  ]);

  // Parse JSONs
  const parsed = data.map(s => ({
    ...s,
    earnings: JSON.parse(s.earnings),
    deductions: JSON.parse(s.deductions)
  }));

  sendPaginated(res, parsed, total, pagination.page, pagination.pageSize);
});

export default router;
