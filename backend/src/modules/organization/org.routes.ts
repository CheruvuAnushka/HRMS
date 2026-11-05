import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission, getTenantFilter } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import { orgService } from './org.service';
import {
  createCompanySchema, updateCompanySchema,
  createOfficeSchema, updateOfficeSchema,
  createDepartmentSchema, updateDepartmentSchema,
  createDesignationSchema, updateDesignationSchema,
} from './org.validators';

const logoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files (PNG, JPG, SVG, WebP) are allowed'));
    }
  }
});

const router = Router();
router.use(authenticate, loadPermissions);

// ─── TENANT ──────────────────────────────────

router.get('/tenant', async (req, res) => {
  const tenant = await orgService.getTenant(req.user!.tenantId);
  sendSuccess(res, tenant);
});

router.put('/tenant/settings', requirePermission('tenant:manage'), async (req, res) => {
  const tenant = await orgService.updateTenantSettings(req.user!.tenantId, req.body.settings);
  sendSuccess(res, tenant, 200, 'Settings updated');
});

// ─── COMPANIES ───────────────────────────────

router.get('/companies', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const { data, total } = await orgService.getCompanies(req.user!.tenantId, pagination, req.query.search as string);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

router.post('/companies', requirePermission('company:create'), validate(createCompanySchema), async (req, res) => {
  const company = await orgService.createCompany(req.user!.tenantId, req.body);
  sendCreated(res, company);
});

router.post('/companies/upload-logo', requirePermission('company:edit'), logoUpload.single('logo'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No logo file provided' });
  }
  const tenantId = req.user!.tenantId;
  const dir = path.resolve(__dirname, `../../../uploads/${tenantId}/company-logos`);
  await fs.promises.mkdir(dir, { recursive: true });
  const ext = path.extname(req.file.originalname) || '.png';
  const cleanBase = path.basename(req.file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${cleanBase}-${Date.now()}${ext}`;
  const fullPath = path.join(dir, filename);
  await fs.promises.writeFile(fullPath, req.file.buffer);
  const url = `/uploads/${tenantId}/company-logos/${filename}`;
  sendSuccess(res, { url, filename });
});

router.get('/companies/:id', async (req, res) => {
  const company = await orgService.getCompanyById(req.user!.tenantId, req.params.id);
  sendSuccess(res, company);
});

router.put('/companies/:id', requirePermission('company:edit'), validate(updateCompanySchema), async (req, res) => {
  const company = await orgService.updateCompany(req.user!.tenantId, req.params.id, req.body);
  sendSuccess(res, company, 200, 'Company updated');
});

router.delete('/companies/:id', requirePermission('company:delete'), async (req, res) => {
  await orgService.deleteCompany(req.user!.tenantId, req.params.id);
  sendSuccess(res, null, 200, 'Company deactivated');
});

// ─── OFFICES ─────────────────────────────────

router.get('/offices', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const { data, total } = await orgService.getOffices(
    req.user!.tenantId,
    req.query.companyId as string,
    pagination,
    req.query.search as string
  );
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

router.post('/offices', requirePermission('office:create'), validate(createOfficeSchema), async (req, res) => {
  const office = await orgService.createOffice(req.user!.tenantId, req.body);
  sendCreated(res, office);
});

router.get('/offices/:id', async (req, res) => {
  const office = await orgService.getOfficeById(req.user!.tenantId, req.params.id);
  sendSuccess(res, office);
});

router.put('/offices/:id', requirePermission('office:edit'), validate(updateOfficeSchema), async (req, res) => {
  const office = await orgService.updateOffice(req.user!.tenantId, req.params.id, req.body);
  sendSuccess(res, office, 200, 'Office updated');
});

router.delete('/offices/:id', requirePermission('office:delete'), async (req, res) => {
  await orgService.deleteOffice(req.user!.tenantId, req.params.id);
  sendSuccess(res, null, 200, 'Office deactivated');
});

// ─── DEPARTMENTS ─────────────────────────────

router.get('/departments', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const perms = (req as any).permissions;
  
  let queryOfficeId = req.query.officeId as string;
  let queryCompanyId = req.query.companyId as string;

  if (!perms.isSuperHR && !perms.tenantScoped) {
     if (perms.officeIds.length > 0) queryOfficeId = perms.officeIds[0];
     else if (perms.companyIds.length > 0) queryCompanyId = perms.companyIds[0];
  }

  const { data, total } = await orgService.getDepartments(
    req.user!.tenantId,
    queryCompanyId,
    queryOfficeId,
    pagination,
    req.query.search as string
  );
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

router.post('/departments', requirePermission('department:create'), async (req, res) => {
  const perms = (req as any).permissions;
  const body = req.body;
  
  if (!perms.isSuperHR && !perms.tenantScoped) {
     if (perms.officeIds.length > 0) body.officeId = perms.officeIds[0];
     // Enforce scope: override companyIds with the allowed company
     if (perms.companyIds.length > 0) body.companyIds = [perms.companyIds[0]];
  }

  const dept = await orgService.createDepartment(req.user!.tenantId, body);
  sendCreated(res, dept);
});

router.put('/departments/:id', requirePermission('department:edit'), async (req, res) => {
  const dept = await orgService.updateDepartment(req.user!.tenantId, req.params.id, req.body);
  sendSuccess(res, dept, 200, 'Department updated');
});

router.delete('/departments/:id', requirePermission('department:delete'), async (req, res) => {
  await orgService.deleteDepartment(req.user!.tenantId, req.params.id);
  sendSuccess(res, null, 200, 'Department deactivated');
});

// ─── DESIGNATIONS ────────────────────────────

router.get('/designations', async (req, res) => {
  const designations = await orgService.getDesignations(req.user!.tenantId, req.query.search as string);
  sendSuccess(res, designations);
});

router.post('/designations', requirePermission('designation:create'), validate(createDesignationSchema), async (req, res) => {
  const designation = await orgService.createDesignation(req.user!.tenantId, req.body);
  sendCreated(res, designation);
});

router.put('/designations/:id', requirePermission('designation:edit'), validate(updateDesignationSchema), async (req, res) => {
  const designation = await orgService.updateDesignation(req.user!.tenantId, req.params.id, req.body);
  sendSuccess(res, designation, 200, 'Designation updated');
});

router.delete('/designations/:id', requirePermission('designation:delete'), async (req, res) => {
  await orgService.deleteDesignation(req.user!.tenantId, req.params.id);
  sendSuccess(res, null, 200, 'Designation deactivated');
});

// ─── HOLIDAY GROUPS ──────────────────────────

import prisma from '../../config/database';

router.get('/holiday-groups', async (req, res) => {
  const { companyId } = req.query;
  const filter: any = { tenantId: req.user!.tenantId, isActive: true };
  if (companyId) filter.companies = { some: { id: companyId } };

  const groups = await prisma.holidayGroup.findMany({
    where: filter,
    include: {
      companies: { select: { id: true, name: true } },
      _count: { select: { holidays: true } },
    },
    orderBy: { name: 'asc' },
  });
  sendSuccess(res, groups);
});

router.post('/holiday-groups', async (req, res) => {
  const { name, companyIds, description } = req.body;
  if (!name || !companyIds || !Array.isArray(companyIds) || companyIds.length === 0) {
    return res.status(400).json({ success: false, message: 'Name and companyIds (array) are required' });
  }
  
  const group = await prisma.holidayGroup.create({
    data: {
      tenantId: req.user!.tenantId,
      name,
      description,
      companies: { connect: companyIds.map(id => ({ id })) }
    },
    include: { companies: { select: { id: true, name: true } } }
  });
  sendSuccess(res, group, 201, 'Holiday Group created');
});

router.put('/holiday-groups/:id', requirePermission('holiday:manage'), async (req, res) => {
  const { name, companyIds, description } = req.body;
  if (!name || !companyIds || !Array.isArray(companyIds) || companyIds.length === 0) {
    return res.status(400).json({ success: false, message: 'Name and companyIds (array) are required' });
  }
  
  const group = await prisma.holidayGroup.update({
    where: { id: req.params.id },
    data: { 
      name, 
      description,
      companies: { set: companyIds.map(id => ({ id })) }
    },
    include: { companies: { select: { id: true, name: true } } }
  });
  sendSuccess(res, group, 200, 'Holiday Group updated');
});

router.delete('/holiday-groups/:id', requirePermission('holiday:manage'), async (req, res) => {
  const emps = await prisma.employee.count({ where: { holidayGroupId: req.params.id, isActive: true } });
  if (emps > 0) {
    return res.status(409).json({ success: false, message: `Cannot delete holiday group. It is assigned to ${emps} active employee(s).` });
  }
  await prisma.holidayGroup.update({ where: { id: req.params.id }, data: { isActive: false } });
  sendSuccess(res, null, 200, 'Holiday Group deactivated');
});

// ─── ORGANISATION CHART MATRIX ────────────────
router.get('/matrix', async (req, res) => {
  try {
    let tenantId: string | undefined = req.user?.tenantId;
    const { companyId, officeId, departmentId, search } = req.query;

    const user = await prisma.user.findFirst({
      where: { id: req.user!.userId },
      include: { userRoles: { include: { role: true } } }
    });

    const isSuperAdmin = req.user!.email === 'admin@mk.com' || user?.email === 'admin@mk.com' || user?.userRoles?.some((ur: any) => ur.role.name === 'SUPER_ADMIN' || ur.role.name === 'SYSTEM_ADMIN');

    if (isSuperAdmin) {
      if (companyId && companyId !== '') {
        const comp = await prisma.company.findUnique({ where: { id: companyId as string } });
        tenantId = comp ? comp.tenantId : undefined;
      } else {
        tenantId = undefined;
      }
    } else if (!tenantId) {
      if (companyId) {
        const comp = await prisma.company.findUnique({ where: { id: companyId as string } });
        if (comp) tenantId = comp.tenantId;
      }
      if (!tenantId) {
        const firstComp = await prisma.company.findFirst();
        if (firstComp) tenantId = firstComp.tenantId;
      }
    }

    const where: any = {
      status: 'ACTIVE',
      ...(tenantId ? { tenantId } : {}),
      ...(companyId && companyId !== '' ? { primaryCompanyId: companyId as string } : {}),
      ...(officeId && officeId !== '' ? { officeId: officeId as string } : {}),
      ...(departmentId && departmentId !== '' ? { departmentId: departmentId as string } : {})
    };

    if (search && typeof search === 'string' && search.trim() !== '') {
      const q = search.trim();
      where.OR = [
        { firstName: { contains: q, mode: 'insensitive' } },
        { lastName: { contains: q, mode: 'insensitive' } },
        { employeeCode: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } }
      ];
    }

    const employees = await prisma.employee.findMany({
      where,
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        phone: true,
        email: true,
        primaryCompanyId: true,
        officeId: true,
        departmentId: true,
        designationId: true,
        reportingManagerId: true,
        office: {
          select: {
            id: true,
            name: true,
            city: true,
            state: true,
            company: { select: { id: true, name: true, logoUrl: true } }
          }
        },
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true, level: true } },
        reportingManager: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            phone: true,
            designation: { select: { name: true } }
          }
        }
      },
      orderBy: [
        { department: { name: 'asc' } },
        { office: { state: 'asc' } },
        { office: { name: 'asc' } },
        { firstName: 'asc' }
      ]
    });

    sendSuccess(res, employees);
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to fetch organisation matrix' });
  }
});

export default router;
