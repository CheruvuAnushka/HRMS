import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import prisma from '../../config/database';
import { processPayrollForMonth, reversePayroll } from './payrollService';
import { encrypt, decrypt, decryptJson } from '../../utils/encryption';
import { exportSalarySheet } from './salarySheetExportService';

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

  if (req.query.employeeId) {
    where.employeeId = req.query.employeeId;
  } else {
    where.employee = { ...(where.employee || {}), isActive: true };
  }
  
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
      baseSalary: encrypt(baseSalary.toString()),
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

  const decryptedRuns = runs.map(r => {
    let earnings = r.totalEarnings ? decrypt(r.totalEarnings) : '0';
    let deductions = r.totalDeductions ? decrypt(r.totalDeductions) : '0';
    let net = r.totalNetPay ? decrypt(r.totalNetPay) : '0';
    earnings = Math.round(Number(earnings) || 0).toString();
    deductions = Math.round(Number(deductions) || 0).toString();
    net = Math.round(Number(net) || 0).toString();

    return {
      ...r,
      totalEarnings: earnings,
      totalDeductions: deductions,
      totalNetPay: net,
    };
  });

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

router.get('/runs/:id/export', requirePermission('payroll:manage'), async (req, res) => {
  const runId = req.params.id;
  const tenantId = req.user!.tenantId;

  try {
    await exportSalarySheet(tenantId, runId, res);
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
});

router.get('/export-monthly-summary-excel', requirePermission('payroll:manage'), async (req, res) => {
  const tenantId = req.user!.tenantId;
  const { month, companyId, officeId } = req.query;

  try {
    await exportSalarySheet({
      tenantId,
      month: (month as string) || new Date().toISOString().slice(0, 7),
      companyId: typeof companyId === 'string' && companyId.trim() !== '' ? companyId.trim() : undefined,
      officeId: typeof officeId === 'string' && officeId.trim() !== '' ? officeId.trim() : undefined,
      res
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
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

  if (req.query.employeeId) {
    where.employeeId = req.query.employeeId;
  } else {
    where.employee = { ...(where.employee || {}), isActive: true };
  }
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

  const [data, total, tenantCompanies, tenantOffices] = await Promise.all([
    prisma.salarySlip.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: [{ month: 'desc' }],
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            joiningDate: true,
            dateOfBirth: true,
            gender: true,
            panNumber: true,
            aadharNumber: true,
            bankName: true,
            bankAccountNumber: true,
            bankIfsc: true,
            pfNumber: true,
            esiNumber: true,
            primaryCompanyId: true,
            officeId: true,
            designation: { select: { id: true, name: true } },
            department: { select: { id: true, name: true } },
            office: {
              select: {
                id: true,
                name: true,
                code: true,
                address: true,
                city: true,
                state: true,
                logoUrl: true,
                gstin: true,
                panNumber: true,
                company: {
                  select: {
                    id: true,
                    name: true,
                    logoUrl: true,
                    address: true,
                    gstin: true,
                    panNumber: true,
                  },
                },
              },
            },
            employeeCompanies: {
              select: {
                isPrimary: true,
                company: {
                  select: {
                    id: true,
                    name: true,
                    logoUrl: true,
                    address: true,
                    gstin: true,
                    panNumber: true,
                  },
                },
              },
            },
          },
        },
      },
    }),
    prisma.salarySlip.count({ where }),
    prisma.company.findMany({
      where: { tenantId: req.user!.tenantId },
      select: {
        id: true,
        name: true,
        logoUrl: true,
        address: true,
        gstin: true,
        panNumber: true,
      },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.office.findMany({
      where: { isActive: true },
      select: {
        id: true,
        companyId: true,
        name: true,
        code: true,
        address: true,
        city: true,
        state: true,
        logoUrl: true,
        gstin: true,
        panNumber: true,
      },
      orderBy: { createdAt: 'asc' },
    }),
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

    try { 
      metadata = s.metadata ? (typeof s.metadata === 'object' ? s.metadata : decryptJson(s.metadata)) : {}; 
    } catch(e) {
      try { metadata = JSON.parse(s.metadata || '{}'); } catch(err) {}
    }
    
    if (canSee) {
      try { 
        earnings = typeof s.earnings === 'object' ? s.earnings : (decryptJson(s.earnings || '') || {}); 
      } catch(e) {
        try { earnings = JSON.parse(s.earnings || '{}'); } catch(err) {}
      }
      try { 
        deductions = typeof s.deductions === 'object' ? s.deductions : (decryptJson(s.deductions || '') || {}); 
      } catch(e) {
        try { deductions = JSON.parse(s.deductions || '{}'); } catch(err) {}
      }
      try { grossSalary = decrypt(s.grossSalary || ''); } catch(e) {}
      try { netSalary = decrypt(s.netSalary || ''); } catch(e) {}
      try { totalDeductions = decrypt(s.totalDeductions || ''); } catch(e) {}

      if (earnings && typeof earnings === 'object') {
        const roundedEarnings: Record<string, number> = {};
        for (const [k, v] of Object.entries(earnings)) {
          roundedEarnings[k] = Math.round(Number(v) || 0);
        }
        earnings = roundedEarnings;
      }
      if (deductions && typeof deductions === 'object') {
        const roundedDeductions: Record<string, number> = {};
        for (const [k, v] of Object.entries(deductions)) {
          roundedDeductions[k] = Math.round(Number(v) || 0);
        }
        deductions = roundedDeductions;
      }

      grossSalary = Math.round(Number(grossSalary) || 0).toString();
      netSalary = Math.round(Number(netSalary) || 0).toString();
      totalDeductions = Math.round(Number(totalDeductions) || 0).toString();
    }

    const emp: any = s.employee;
    if (emp) {
      const empOffice =
        emp.office ||
        tenantOffices.find((o) => o.id === emp.officeId) ||
        tenantOffices.find((o) => o.address) ||
        tenantOffices[0] ||
        null;

      const empCompany =
        emp.employeeCompanies?.find((ec: any) => ec.isPrimary)?.company ||
        empOffice?.company ||
        tenantCompanies.find((c) => c.id === emp.primaryCompanyId) ||
        tenantCompanies.find((c) => c.id === empOffice?.companyId) ||
        emp.employeeCompanies?.[0]?.company ||
        tenantCompanies[0] ||
        null;

      emp.resolvedOffice = empOffice;
      emp.resolvedCompany = empCompany;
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
