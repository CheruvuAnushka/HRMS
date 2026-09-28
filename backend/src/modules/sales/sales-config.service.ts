import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const KALYAN_DEFAULTS = {
  companyName: 'SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED',
  companyAddress: 'S-1, SECOND FLOOR, SHREE VINAYAK COMPLEX, R-9 RIICO, INDUSTRIAL AREA, JAIPUR- 302041',
  godownAddress: 'Godown:- 76, NA, VIJAYPURA BAS, NANOSAR, PATWAR HALKA, SINWAR POST BINDAYAKA, Jaipur, Rajasthan, 302012',
  cinNumber: 'U43222RJ2024PTC095938',
  gstin: '08ABNCS8715P1ZC',
  panNumber: 'ABNCS8715P',
  stateCode: '08',
  stateName: 'Rajasthan',
  companyEmail: 'sksolarenergy87@gmail.com',
  companyLogoUrl: '/SK LOGO.png',
  defaultTerms: '1. Payment: As per agreed terms.\n2. Goods once sold will not be taken back.\n3. Warranty: As per manufacturer warranty terms.\n4. All disputes subject to Jaipur jurisdiction.',
  bankDetails: {
    accountHolder: 'SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED',
    bankName: 'ICICI BANK LTD.',
    accountNumber: '777705514441',
    branchAndIfsc: 'Vaishali Nagar & ICIC0005422'
  }
};

export class SalesConfigService {
  /**
   * Get or create config for a tenant, resolving the requesting user's assigned organization company
   */
  async getConfig(tenantId: string, userId?: string) {
    let config = await prisma.salesModuleConfig.findUnique({
      where: { tenantId },
      include: {
        products: true,
        quotationTemplates: true
      }
    });

    if (!config) {
      config = await prisma.salesModuleConfig.create({
        data: {
          tenantId,
          ...KALYAN_DEFAULTS,
          quotationTemplates: {
            create: [
              { templateKey: 'solar_standard', name: 'Standard Solar System' },
              { templateKey: 'solar_commercial', name: 'Commercial Solar System' }
            ]
          }
        },
        include: {
          products: true,
          quotationTemplates: true
        }
      });
    } else if (!config.companyName || !config.defaultTerms || !config.cinNumber || !config.godownAddress || !config.bankDetails) {
      const backfillData: any = {};
      if (!config.companyName) backfillData.companyName = KALYAN_DEFAULTS.companyName;
      if (!config.companyAddress) backfillData.companyAddress = KALYAN_DEFAULTS.companyAddress;
      if (!config.godownAddress) backfillData.godownAddress = KALYAN_DEFAULTS.godownAddress;
      if (!config.cinNumber) backfillData.cinNumber = KALYAN_DEFAULTS.cinNumber;
      if (!config.gstin) backfillData.gstin = KALYAN_DEFAULTS.gstin;
      if (!config.panNumber) backfillData.panNumber = KALYAN_DEFAULTS.panNumber;
      if (!config.stateCode) backfillData.stateCode = KALYAN_DEFAULTS.stateCode;
      if (!config.stateName) backfillData.stateName = KALYAN_DEFAULTS.stateName;
      if (!config.companyEmail) backfillData.companyEmail = KALYAN_DEFAULTS.companyEmail;
      if (!config.companyLogoUrl) backfillData.companyLogoUrl = KALYAN_DEFAULTS.companyLogoUrl;
      if (!config.defaultTerms) backfillData.defaultTerms = KALYAN_DEFAULTS.defaultTerms;
      if (!config.bankDetails) backfillData.bankDetails = KALYAN_DEFAULTS.bankDetails;

      if (Object.keys(backfillData).length > 0) {
        config = await prisma.salesModuleConfig.update({
          where: { tenantId },
          data: backfillData,
          include: {
            products: true,
            quotationTemplates: true
          }
        });
      }
    }

    // Fetch active companies for this tenant
    const companies = await prisma.company.findMany({
      where: { tenantId, isActive: true },
      orderBy: { name: 'asc' }
    });

    // Fetch active offices for this tenant with company billing details
    const rawOffices = await prisma.office.findMany({
      where: { company: { tenantId }, isActive: true },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            gstin: true,
            cinNumber: true,
            panNumber: true,
            bankDetails: true,
            defaultTerms: true,
            stateCode: true,
            stateName: true,
            address: true,
            godownAddress: true,
          }
        }
      },
      orderBy: { name: 'asc' }
    });

    // Ensure every office has resilient GST and billing data
    const offices = rawOffices.map(o => ({
      ...o,
      gstin: o.gstin || o.company?.gstin || config.gstin || '08ABNCS8715P1ZC',
      cinNumber: o.cinNumber || o.company?.cinNumber || config.cinNumber || 'U43222RJ2024PTC095938',
      panNumber: o.panNumber || o.company?.panNumber || config.panNumber || 'ABNCS8715P',
      stateCode: o.stateCode || o.company?.stateCode || config.stateCode || '08',
      stateName: o.stateName || o.company?.stateName || config.stateName || 'Rajasthan',
      godownAddress: o.godownAddress || o.company?.godownAddress || config.godownAddress,
      address: o.address || o.company?.address || config.companyAddress,
      bankDetails: o.bankDetails || o.company?.bankDetails || config.bankDetails,
      defaultTerms: o.defaultTerms || o.company?.defaultTerms || config.defaultTerms,
    }));

    // Resolve user's assigned company, office, and allowed offices
    let userCompany: any = null;
    let userOffice: any = null;
    let allowedOffices: any[] = offices;

    if (userId) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: {
          userRoles: { include: { role: true } },
          employee: {
            include: {
              office: {
                include: {
                  company: true
                }
              }
            }
          }
        }
      });

      if (user?.employee?.office) {
        const off = user.employee.office;
        userOffice = offices.find(o => o.id === off.id) || {
          ...off,
          gstin: off.gstin || off.company?.gstin || config.gstin || '08ABNCS8715P1ZC',
          stateCode: off.stateCode || off.company?.stateCode || '08',
          stateName: off.stateName || off.company?.stateName || 'Rajasthan',
        };
      }

      if (user?.employee?.primaryCompanyId) {
        userCompany = companies.find(c => c.id === user.employee!.primaryCompanyId) || null;
      }
      if (!userCompany && userOffice?.company) {
        userCompany = userOffice.company;
      }

      const isSuperAdmin = user?.userRoles?.some((ur: any) =>
        /super\s*admin/i.test(ur.role?.name || '')
      ) || false;

      // Access filter:
      if (!isSuperAdmin) {
        const allowedIds = user?.allowedOfficeIds || [];
        const primaryOfficeId = user?.employee?.officeId;

        if (allowedIds.includes('ALL')) {
          allowedOffices = offices;
        } else if (allowedIds.length > 0) {
          allowedOffices = offices.filter(o => allowedIds.includes(o.id) || (primaryOfficeId && o.id === primaryOfficeId));
        } else if (primaryOfficeId) {
          allowedOffices = offices.filter(o => o.id === primaryOfficeId);
          if (allowedOffices.length === 0) allowedOffices = offices;
        }
      }
    }

    return {
      ...config,
      pipelineStages: [],
      companies,
      offices,
      allowedOffices,
      userCompany,
      userOffice,
    };
  }

  /**
   * Update config general fields
   */
  async updateConfig(tenantId: string, data: any) {
    const allowedFields = [
      'quotationPrefix', 'nextQuotationNumber', 'defaultValidityDays',
      'companyName', 'companyAddress', 'companyPhone', 'companyEmail',
      'companyWebsite', 'companyLogoUrl', 'gstin', 'panNumber',
      'cinNumber', 'godownAddress', 'stateCode', 'stateName',
      'bankDetails', 'defaultTerms', 'isActive', 'itemCategories',
      'gstApiKey', 'gstApiUrl'
    ];
    const safeConfigData: Record<string, any> = {};
    for (const key of allowedFields) {
      if (data[key] !== undefined) safeConfigData[key] = data[key];
    }

    // Ensure config exists
    await this.getConfig(tenantId);

    return prisma.salesModuleConfig.update({
      where: { tenantId },
      data: safeConfigData,
    });
  }

  /**
   * Update allowed offices for a user (Super Admin only)
   */
  async updateUserAllowedOffices(tenantId: string, targetUserId: string, allowedOfficeIds: string[]) {
    const user = await prisma.user.findFirst({
      where: { id: targetUserId, tenantId }
    });
    if (!user) throw new Error('User not found');

    return prisma.user.update({
      where: { id: targetUserId },
      data: {
        allowedOfficeIds: allowedOfficeIds || []
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        allowedOfficeIds: true
      }
    });
  }

  /**
   * Product Catalog
   */
  async createProduct(tenantId: string, data: any) {
    const config = await this.getConfig(tenantId);
    const { wattsPerPanel, ratePerWatt, sellingRate, gstPercentage, ...rest } = data;
    return prisma.productCatalogItem.create({
      data: {
        ...rest,
        sellingRate: Number(sellingRate) || 0,
        gstPercentage: Number(gstPercentage) || 18,
        wattsPerPanel: wattsPerPanel !== undefined && wattsPerPanel !== null && wattsPerPanel !== '' ? Number(wattsPerPanel) : null,
        ratePerWatt: ratePerWatt !== undefined && ratePerWatt !== null && ratePerWatt !== '' ? Number(ratePerWatt) : null,
        configId: config.id
      }
    });
  }

  async updateProduct(id: string, data: any) {
    const { wattsPerPanel, ratePerWatt, sellingRate, gstPercentage, ...rest } = data;
    const cleanData: any = { ...rest };
    if (sellingRate !== undefined) cleanData.sellingRate = Number(sellingRate) || 0;
    if (gstPercentage !== undefined) cleanData.gstPercentage = Number(gstPercentage) || 18;
    if (wattsPerPanel !== undefined) {
      cleanData.wattsPerPanel = wattsPerPanel !== null && wattsPerPanel !== '' ? Number(wattsPerPanel) : null;
    }
    if (ratePerWatt !== undefined) {
      cleanData.ratePerWatt = ratePerWatt !== null && ratePerWatt !== '' ? Number(ratePerWatt) : null;
    }

    return prisma.productCatalogItem.update({
      where: { id },
      data: cleanData
    });
  }

  async deleteProduct(id: string) {
    return prisma.productCatalogItem.delete({
      where: { id }
    });
  }
}

export const salesConfigService = new SalesConfigService();
