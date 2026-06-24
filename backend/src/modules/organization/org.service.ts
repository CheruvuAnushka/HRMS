import prisma from '../../config/database';
import { NotFoundError, ConflictError } from '../../utils/errors';
import { PaginationParams } from '../../utils/pagination';

export const orgService = {
  // ─── COMPANY ───────────────────────────────
  async createCompany(tenantId: string, data: { name: string; code?: string; address?: string }) {
    return prisma.company.create({
      data: { tenantId, ...data },
    });
  },

  async getCompanies(tenantId: string, pagination: PaginationParams, search?: string) {
    const where: any = { tenantId, isActive: true };
    if (search) where.name = { contains: search, mode: 'insensitive' };

    const [data, total] = await Promise.all([
      prisma.company.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: { name: 'asc' },
        include: { 
          _count: { select: { offices: true, departments: true } },
          manager: { select: { id: true, firstName: true, lastName: true } }
        },
      }),
      prisma.company.count({ where }),
    ]);
    return { data, total };
  },

  async getCompanyById(tenantId: string, id: string) {
    const company = await prisma.company.findFirst({
      where: { id, tenantId },
      include: {
        manager: { select: { id: true, firstName: true, lastName: true } },
        offices: { where: { isActive: true }, orderBy: { name: 'asc' }, include: { manager: { select: { id: true, firstName: true, lastName: true } } } },
        departments: { where: { isActive: true, officeId: null }, orderBy: { name: 'asc' }, include: { manager: { select: { id: true, firstName: true, lastName: true } } } },
      },
    });
    if (!company) throw new NotFoundError('Company');
    return company;
  },

  async updateCompany(tenantId: string, id: string, data: Partial<{ name: string; code: string; address: string }>) {
    return prisma.company.update({
      where: { id },
      data,
    });
  },

  async deleteCompany(tenantId: string, id: string) {
    return prisma.company.update({ where: { id }, data: { isActive: false } });
  },

  // ─── OFFICE ────────────────────────────────
  async createOffice(tenantId: string, data: any) {
    // Verify company belongs to tenant
    const company = await prisma.company.findFirst({ where: { id: data.companyId, tenantId } });
    if (!company) throw new NotFoundError('Company');
    return prisma.office.create({ data });
  },

  async getOffices(tenantId: string, companyId: string | undefined, pagination: PaginationParams, search?: string) {
    const where: any = { company: { tenantId }, isActive: true };
    if (companyId) where.companyId = companyId;
    if (search) where.name = { contains: search, mode: 'insensitive' };

    const [data, total] = await Promise.all([
      prisma.office.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: { name: 'asc' },
        include: { 
          company: { select: { id: true, name: true } },
          manager: { select: { id: true, firstName: true, lastName: true } }
        },
      }),
      prisma.office.count({ where }),
    ]);
    return { data, total };
  },

  async getOfficeById(tenantId: string, id: string) {
    const office = await prisma.office.findFirst({
      where: { id, company: { tenantId } },
      include: {
        company: true,
        manager: { select: { id: true, firstName: true, lastName: true } },
        departments: { where: { isActive: true }, orderBy: { name: 'asc' }, include: { manager: { select: { id: true, firstName: true, lastName: true } } } },
      },
    });
    if (!office) throw new NotFoundError('Office');
    return office;
  },

  async updateOffice(tenantId: string, id: string, data: any) {
    return prisma.office.update({ where: { id }, data });
  },

  async deleteOffice(tenantId: string, id: string) {
    return prisma.office.update({ where: { id }, data: { isActive: false } });
  },

  // ─── DEPARTMENT ────────────────────────────
  async createDepartment(tenantId: string, data: any) {
    const company = await prisma.company.findFirst({ where: { id: data.companyId, tenantId } });
    if (!company) throw new NotFoundError('Company');
    return prisma.department.create({ data });
  },

  async getDepartments(tenantId: string, companyId?: string, officeId?: string, pagination?: PaginationParams, search?: string) {
    const where: any = { company: { tenantId }, isActive: true };
    if (companyId) where.companyId = companyId;
    if (officeId) where.OR = [{ officeId }, { officeId: null }];
    if (search) where.name = { contains: search, mode: 'insensitive' };

    const [data, total] = await Promise.all([
      prisma.department.findMany({
        where,
        skip: pagination?.skip,
        take: pagination?.take,
        orderBy: { name: 'asc' },
        include: {
          company: { select: { id: true, name: true } },
          office: { select: { id: true, name: true } },
          manager: { select: { id: true, firstName: true, lastName: true } },
          _count: { select: { employees: true } },
        },
      }),
      prisma.department.count({ where }),
    ]);
    return { data, total };
  },

  async updateDepartment(tenantId: string, id: string, data: any) {
    return prisma.department.update({ where: { id }, data });
  },

  async deleteDepartment(tenantId: string, id: string) {
    return prisma.department.update({ where: { id }, data: { isActive: false } });
  },

  // ─── DESIGNATION ───────────────────────────
  async createDesignation(tenantId: string, data: { name: string; level?: number }) {
    return prisma.designation.create({ data: { tenantId, ...data } });
  },

  async getDesignations(tenantId: string, search?: string) {
    const where: any = { tenantId, isActive: true };
    if (search) where.name = { contains: search, mode: 'insensitive' };
    return prisma.designation.findMany({ where, orderBy: { level: 'asc' } });
  },

  async updateDesignation(tenantId: string, id: string, data: Partial<{ name: string; level: number }>) {
    return prisma.designation.update({ where: { id }, data });
  },

  async deleteDesignation(tenantId: string, id: string) {
    return prisma.designation.update({ where: { id }, data: { isActive: false } });
  },

  // ─── TENANT SETTINGS ──────────────────────
  async getTenant(tenantId: string) {
    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundError('Tenant');
    return tenant;
  },

  async updateTenantSettings(tenantId: string, settings: any) {
    return prisma.tenant.update({ where: { id: tenantId }, data: { settings } });
  },
};
