import prisma from '../../config/database';
import { NotFoundError, ConflictError } from '../../utils/errors';
import { PaginationParams } from '../../utils/pagination';

export const orgService = {
  // ─── COMPANY ───────────────────────────────
  async createCompany(tenantId: string, data: any) {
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

  async updateCompany(tenantId: string, id: string, data: any) {
    return prisma.company.update({
      where: { id },
      data,
    });
  },

  async deleteCompany(tenantId: string, id: string) {
    const offices = await prisma.office.count({ where: { companyId: id, isActive: true } });
    const depts = await prisma.department.count({ where: { companies: { some: { id } }, isActive: true } });
    const emps = await prisma.employee.count({ where: { primaryCompanyId: id, isActive: true } });
    
    if (offices > 0 || depts > 0 || emps > 0) {
      throw new ConflictError(`Cannot delete company. It has ${offices} active office(s), ${depts} active department(s), and ${emps} active employee(s) connected to it.`);
    }
    return prisma.company.update({ where: { id }, data: { isActive: false } });
  },

  // ─── OFFICE ────────────────────────────────
  async createOffice(tenantId: string, data: any) {
    // Verify company belongs to tenant
    const company = await prisma.company.findFirst({ where: { id: data.companyId, tenantId } });
    if (!company) throw new NotFoundError('Company');
    
    const { locations, ...officeData } = data;
    return prisma.office.create({ 
      data: {
        ...officeData,
        locations: locations ? { create: locations } : undefined
      },
      include: { locations: true }
    });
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
          company: { 
            select: { 
              id: true, 
              name: true,
              gstin: true,
              panNumber: true,
              cinNumber: true,
              address: true,
              godownAddress: true,
              stateCode: true,
              stateName: true,
              phone: true,
              email: true,
              website: true,
              bankDetails: true,
              defaultTerms: true
            } 
          },
          manager: { select: { id: true, firstName: true, lastName: true } },
          locations: true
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
        locations: true,
      },
    });
    if (!office) throw new NotFoundError('Office');
    return office;
  },

  async updateOffice(tenantId: string, id: string, data: any) {
    const { locations, ...officeData } = data;
    
    return prisma.$transaction(async (tx) => {
      if (locations) {
        // Simple strategy: delete existing and recreate
        await tx.officeLocation.deleteMany({ where: { officeId: id } });
        if (locations.length > 0) {
          await tx.officeLocation.createMany({
            data: locations.map((loc: any) => ({
              officeId: id,
              name: loc.name,
              latitude: loc.latitude,
              longitude: loc.longitude,
              geofenceRadius: loc.geofenceRadius
            }))
          });
        }
      }
      return tx.office.update({ where: { id }, data: officeData, include: { locations: true } });
    });
  },

  async deleteOffice(tenantId: string, id: string) {
    const depts = await prisma.department.count({ where: { officeId: id, isActive: true } });
    const emps = await prisma.employee.count({ where: { officeId: id, isActive: true } });
    
    if (depts > 0 || emps > 0) {
      throw new ConflictError(`Cannot delete office. It has ${depts} active department(s) and ${emps} active employee(s) connected to it.`);
    }
    return prisma.office.update({ where: { id }, data: { isActive: false } });
  },

  // ─── DEPARTMENT ────────────────────────────
  async createDepartment(tenantId: string, data: any) {
    const { companyIds, companyId, ...rest } = data;
    // Support both single companyId and array companyIds
    const ids: string[] = companyIds ?? (companyId ? [companyId] : []);
    if (ids.length === 0) throw new Error('At least one company is required for a department');
    // Verify all companies belong to tenant
    const validCount = await prisma.company.count({ where: { id: { in: ids }, tenantId } });
    if (validCount !== ids.length) throw new Error('One or more companies not found');
    return prisma.department.create({
      data: {
        ...rest,
        companies: { connect: ids.map(id => ({ id })) },
      },
      include: { companies: { select: { id: true, name: true } } },
    });
  },

  async getDepartments(tenantId: string, companyId?: string, officeId?: string, pagination?: PaginationParams, search?: string) {
    const where: any = { companies: { some: { tenantId } }, isActive: true };
    if (companyId) where.companies = { some: { id: companyId, tenantId } };
    if (officeId) where.OR = [{ officeId }, { officeId: null }];
    if (search) where.name = { contains: search, mode: 'insensitive' };

    const [data, total] = await Promise.all([
      prisma.department.findMany({
        where,
        skip: pagination?.skip,
        take: pagination?.take,
        orderBy: { name: 'asc' },
        include: {
          companies: { select: { id: true, name: true } },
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
    const { companyIds, companyId, ...rest } = data;
    const ids: string[] | undefined = companyIds ?? (companyId ? [companyId] : undefined);
    return prisma.department.update({
      where: { id },
      data: {
        ...rest,
        ...(ids ? { companies: { set: ids.map(cid => ({ id: cid })) } } : {}),
      },
      include: { companies: { select: { id: true, name: true } } },
    });
  },

  async deleteDepartment(tenantId: string, id: string) {
    const emps = await prisma.employee.count({ where: { departmentId: id, isActive: true } });
    
    if (emps > 0) {
      throw new ConflictError(`Cannot delete department. It has ${emps} active employee(s) connected to it.`);
    }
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
    const emps = await prisma.employee.count({ where: { designationId: id, isActive: true } });
    
    if (emps > 0) {
      throw new ConflictError(`Cannot delete designation. It has ${emps} active employee(s) connected to it.`);
    }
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
