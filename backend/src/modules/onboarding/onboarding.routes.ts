import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import { encrypt } from '../../utils/encryption';
import prisma from '../../config/database';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { NotFoundError, AppError } from '../../utils/errors';

const router = Router();
router.use(authenticate, loadPermissions);

// ─── SCHEMAS ─────────────────────────────────

const createOnboardingSchema = z.object({
  offerLetterId: z.string().uuid().optional(),
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
});

const updateOnboardingSchema = z.object({
  personalData: z.object({
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    email: z.string().trim().toLowerCase().email().optional(),
    phone: z.string().optional(),
    dateOfBirth: z.string().optional(),
    gender: z.string().optional(),
    maritalStatus: z.string().optional(),
    bloodGroup: z.string().optional(),
    nationality: z.string().optional(),
    currentAddress: z.string().optional(),
    permanentAddress: z.string().optional(),
  }).optional(),
  employmentData: z.object({
    employeeCode: z.string().optional(),
    primaryCompanyId: z.string().uuid().optional(),
    officeId: z.string().uuid().optional(),
    departmentId: z.string().uuid().optional(),
    designationId: z.string().uuid().optional(),
    reportingManagerId: z.string().uuid().optional(),
    employmentType: z.string().optional(),
    joiningDate: z.string().optional(),
    probationEndDate: z.string().optional(),
    noticePeriodDays: z.number().int().optional(),
  }).optional(),
  salaryData: z.object({
    salaryStructureId: z.string().uuid().optional(),
    baseSalary: z.number().optional(),
  }).optional(),
  shiftData: z.object({
    shiftId: z.string().uuid().optional(),
  }).optional(),
  leaveData: z.array(z.object({
    leaveTypeId: z.string().uuid(),
    allocated: z.number(),
  })).optional(),
  status: z.enum(['INITIATED', 'IN_PROGRESS', 'COMPLETED']).optional(),
});

// ─── LIST ONBOARDINGS ────────────────────────

router.get('/', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.status) where.status = req.query.status;

  const [data, total] = await Promise.all([
    prisma.onboarding.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { createdAt: 'desc' },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
        offerLetter: { include: { applicant: { select: { firstName: true, lastName: true, email: true } } } },
      },
    }),
    prisma.onboarding.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

// ─── GET ONBOARDING ──────────────────────────

router.get('/:id', async (req, res) => {
  const onboarding = await prisma.onboarding.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
    include: {
      employee: true,
      offerLetter: { include: { applicant: true } },
    },
  });
  if (!onboarding) throw new NotFoundError('Onboarding');
  sendSuccess(res, onboarding);
});

// ─── CREATE ONBOARDING ──────────────────────

router.post('/', requirePermission('onboarding:manage'), validate(createOnboardingSchema), async (req, res) => {
  const { offerLetterId, firstName, lastName, email } = req.body;

  const personalData: any = {};
  if (firstName) personalData.firstName = firstName;
  if (lastName) personalData.lastName = lastName;
  if (email) personalData.email = email;

  // If from offer letter, populate from applicant data
  if (offerLetterId) {
    const offer = await prisma.offerLetter.findFirst({
      where: { id: offerLetterId, tenantId: req.user!.tenantId },
      include: { applicant: true },
    });
    if (!offer) throw new NotFoundError('Offer Letter');
    if (!personalData.firstName) personalData.firstName = offer.applicant.firstName;
    if (!personalData.lastName) personalData.lastName = offer.applicant.lastName;
    if (!personalData.email) personalData.email = offer.applicant.email;
  }

  const onboarding = await prisma.onboarding.create({
    data: {
      tenantId: req.user!.tenantId,
      offerLetterId,
      status: 'INITIATED',
      personalData,
      createdBy: req.user!.userId,
    },
  });
  sendCreated(res, onboarding);
});

// ─── UPDATE ONBOARDING (save sections) ──────

router.put('/:id', requirePermission('onboarding:manage'), validate(updateOnboardingSchema), async (req, res) => {
  const existing = await prisma.onboarding.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
  });
  if (!existing) throw new NotFoundError('Onboarding');
  if (existing.status === 'COMPLETED') throw new AppError('Onboarding already completed', 400);

  const updateData: any = {};
  if (req.body.personalData) {
    updateData.personalData = { ...(existing.personalData as any || {}), ...req.body.personalData };
  }
  if (req.body.employmentData) {
    updateData.employmentData = { ...(existing.employmentData as any || {}), ...req.body.employmentData };
  }
  if (req.body.salaryData) {
    // Encrypt salary data before storing
    updateData.salaryData = encrypt(JSON.stringify(req.body.salaryData));
  }
  if (req.body.status === 'IN_PROGRESS') {
    updateData.status = 'IN_PROGRESS';
  }

  const updated = await prisma.onboarding.update({
    where: { id: req.params.id },
    data: updateData,
  });
  sendSuccess(res, updated, 200, 'Onboarding updated');
});

// ─── COMPLETE ONBOARDING → Create Employee + User ───

router.post('/:id/complete', requirePermission('onboarding:manage'), async (req, res) => {
  const onboarding = await prisma.onboarding.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
  });
  if (!onboarding) throw new NotFoundError('Onboarding');
  if (onboarding.status === 'COMPLETED') throw new AppError('Already completed', 400);

  const personal = (onboarding.personalData as any) || {};
  const employment = (onboarding.employmentData as any) || {};

  if (!personal.firstName || !personal.lastName) {
    throw new AppError('First name and last name are required', 400);
  }

  // 1. Create User account (if email provided)
  let userId: string | undefined;
  if (personal.email) {
    const existingUser = await prisma.user.findFirst({
      where: { tenantId: req.user!.tenantId, email: personal.email },
    });
    if (existingUser) {
      userId = existingUser.id;
    } else {
      // Create user with default password (employee's email prefix + "123")
      const defaultPassword = personal.email.split('@')[0] + '123';
      const passwordHash = await bcrypt.hash(defaultPassword, 12);
      const newUser = await prisma.user.create({
        data: {
          tenantId: req.user!.tenantId,
          email: personal.email,
          passwordHash,
          firstName: personal.firstName,
          lastName: personal.lastName,
        },
      });
      userId = newUser.id;

      // Assign "Employee" role
      const employeeRole = await prisma.role.findFirst({
        where: { tenantId: req.user!.tenantId, name: 'Employee' },
      });
      if (employeeRole) {
        await prisma.userRole.create({
          data: {
            userId: newUser.id,
            roleId: employeeRole.id,
            companyId: employment.primaryCompanyId || null,
            officeId: employment.officeId || null,
          },
        });
      }
    }
  }

  // 2. Create Employee record
  const employee = await prisma.employee.create({
    data: {
      tenantId: req.user!.tenantId,
      userId,
      employeeCode: employment.employeeCode,
      firstName: personal.firstName,
      lastName: personal.lastName,
      email: personal.email,
      phone: personal.phone,
      dateOfBirth: personal.dateOfBirth ? new Date(personal.dateOfBirth) : undefined,
      gender: personal.gender,
      maritalStatus: personal.maritalStatus,
      bloodGroup: personal.bloodGroup,
      nationality: personal.nationality,
      currentAddress: personal.currentAddress,
      permanentAddress: personal.permanentAddress,
      primaryCompanyId: employment.primaryCompanyId,
      officeId: employment.officeId,
      departmentId: employment.departmentId,
      designationId: employment.designationId,
      reportingManagerId: employment.reportingManagerId,
      employmentType: employment.employmentType || 'FULL_TIME',
      joiningDate: employment.joiningDate ? new Date(employment.joiningDate) : new Date(),
      probationEndDate: employment.probationEndDate ? new Date(employment.probationEndDate) : undefined,
      noticePeriodDays: employment.noticePeriodDays,
      status: 'ACTIVE',
    },
  });

  // 3. Create EmployeeCompany junction
  if (employment.primaryCompanyId) {
    await prisma.employeeCompany.create({
      data: { employeeId: employee.id, companyId: employment.primaryCompanyId, isPrimary: true },
    });
  }

  // 4. Assign shift (if provided in body)
  const shiftData = req.body.shiftData || (onboarding as any).shiftData;
  if (shiftData?.shiftId) {
    await prisma.shiftAssignment.create({
      data: {
        employeeId: employee.id,
        shiftId: shiftData.shiftId,
        startDate: employment.joiningDate ? new Date(employment.joiningDate) : new Date(),
      },
    });
  }

  // 5. Assign salary structure (if provided in body)
  const salaryData = req.body.salaryData;
  if (salaryData?.salaryStructureId && salaryData?.baseSalary) {
    await prisma.salaryStructureAssignment.create({
      data: {
        employeeId: employee.id,
        salaryStructureId: salaryData.salaryStructureId,
        baseSalary: encrypt(String(salaryData.baseSalary)),
        effectiveFrom: employment.joiningDate ? new Date(employment.joiningDate) : new Date(),
      },
    });
  }

  // 6. Create leave allocations (if provided in body)
  const leaveData = req.body.leaveData;
  if (leaveData && Array.isArray(leaveData)) {
    const year = new Date().getFullYear();
    for (const leave of leaveData) {
      await prisma.leaveAllocation.create({
        data: {
          tenantId: req.user!.tenantId,
          employeeId: employee.id,
          leaveTypeId: leave.leaveTypeId,
          year,
          allocated: leave.allocated,
          balance: leave.allocated,
        },
      });
    }
  }

  // 7. Create initial history record
  await prisma.employeeHistory.create({
    data: {
      employeeId: employee.id,
      fieldChanged: 'ONBOARDED',
      newValue: JSON.stringify({ status: 'ACTIVE', onboardingId: onboarding.id }),
      changedBy: req.user!.userId,
    },
  });

  // 8. Update onboarding status
  await prisma.onboarding.update({
    where: { id: req.params.id },
    data: {
      status: 'COMPLETED',
      employeeId: employee.id,
      completedAt: new Date(),
    },
  });

  sendSuccess(res, {
    employee,
    message: 'Onboarding completed. Employee created.',
    loginCredentials: personal.email ? {
      email: personal.email,
      password: `${personal.email.split('@')[0]}123`,
      note: 'Default password — employee should change on first login',
    } : undefined,
  }, 200, 'Onboarding completed');
});

export default router;
