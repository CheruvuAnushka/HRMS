import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export function inferStageType(name: string, index: number = 0): 'NEW' | 'IN_PROGRESS' | 'WON' | 'LOST' {
  const lower = (name || '').toLowerCase().trim();
  if (lower.includes('won') || lower.includes('win') || lower.includes('closed won') || lower.includes('finalized') || lower.includes('success')) {
    return 'WON';
  }
  if (lower.includes('lost') || lower.includes('drop') || lower.includes('reject') || lower.includes('closed lost') || lower.includes('cancel')) {
    return 'LOST';
  }
  if (lower.includes('new') || lower.includes('inquiry') || lower.includes('enquiry') || lower.includes('lead in') || index === 0) {
    return 'NEW';
  }
  return 'IN_PROGRESS';
}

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
   * Get or create config for a tenant
   */
  async getConfig(tenantId: string) {
    let config = await prisma.salesModuleConfig.findUnique({
      where: { tenantId },
      include: {
        pipelineStages: {
          orderBy: { order: 'asc' }
        },
        products: true,
        quotationTemplates: true
      }
    });

    if (!config) {
      // Initialize default config if it doesn't exist
      config = await prisma.salesModuleConfig.create({
        data: {
          tenantId,
          ...KALYAN_DEFAULTS,
          pipelineStages: {
            create: [
              { name: 'Lead in', colorCode: '#3b82f6', stageType: 'NEW', order: 1 },
              { name: 'Contact Made', colorCode: '#8b5cf6', stageType: 'IN_PROGRESS', order: 2 },
              { name: 'Site Survey', colorCode: '#eab308', stageType: 'IN_PROGRESS', order: 3 },
              { name: 'Proposal Sent', colorCode: '#f97316', stageType: 'IN_PROGRESS', order: 4 },
              { name: 'Negotiation', colorCode: '#ef4444', stageType: 'IN_PROGRESS', order: 5 },
              { name: 'Won', colorCode: '#22c55e', stageType: 'WON', order: 6 },
              { name: 'Lost', colorCode: '#64748b', stageType: 'LOST', order: 7 }
            ]
          },
          quotationTemplates: {
            create: [
              { templateKey: 'solar_standard', name: 'Standard Solar System' },
              { templateKey: 'solar_commercial', name: 'Commercial Solar System' }
            ]
          }
        },
        include: {
          pipelineStages: {
            orderBy: { order: 'asc' }
          },
          products: true,
          quotationTemplates: true
        }
      });
    } else if (!config.companyName || !config.defaultTerms || !config.cinNumber || !config.godownAddress || !config.bankDetails) {
      // Backfill missing company defaults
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
            pipelineStages: { orderBy: { order: 'asc' } },
            products: true,
            quotationTemplates: true
          }
        });
      }
    }

    // Ensure all returned stages have a valid stageType
    if (config?.pipelineStages) {
      config.pipelineStages = config.pipelineStages.map((stage, idx) => {
        const inferred = inferStageType(stage.name, idx);
        const resolvedType = (stage.stageType && stage.stageType !== 'IN_PROGRESS') ? stage.stageType : inferred;
        return {
          ...stage,
          stageType: resolvedType
        };
      });
    }

    return config;
  }

  /**
   * Update config general fields + pipeline stages in one transaction
   */
  async updateConfig(tenantId: string, data: any) {
    const { pipelineStages, ...configData } = data;

    // Only update allowed scalar fields (strip relations that aren't direct config scalars)
    const allowedFields = [
      'quotationPrefix', 'nextQuotationNumber', 'defaultValidityDays',
      'companyName', 'companyAddress', 'companyPhone', 'companyEmail',
      'companyWebsite', 'companyLogoUrl', 'gstin', 'panNumber',
      'cinNumber', 'godownAddress', 'stateCode', 'stateName',
      'bankDetails', 'defaultTerms', 'isActive', 'itemCategories'
    ];
    const safeConfigData: Record<string, any> = {};
    for (const key of allowedFields) {
      if (configData[key] !== undefined) safeConfigData[key] = configData[key];
    }

    // Get current config id
    const config = await this.getConfig(tenantId);

    return prisma.$transaction(async (tx) => {
      // Update the main config record
      const updated = await tx.salesModuleConfig.update({
        where: { tenantId },
        data: safeConfigData,
      });

      // Handle pipeline stages if provided
      if (Array.isArray(pipelineStages)) {
        // Delete stages that were removed (not in the new list)
        const incomingIds = pipelineStages.filter(s => s.id).map((s: any) => s.id);
        await tx.salesPipelineStage.deleteMany({
          where: { configId: config.id, id: { notIn: incomingIds } }
        });

        // Upsert each stage
        for (let i = 0; i < pipelineStages.length; i++) {
          const stage = pipelineStages[i];
          const calculatedType = stage.stageType || inferStageType(stage.name, i);
          if (stage.id) {
            await tx.salesPipelineStage.update({
              where: { id: stage.id },
              data: { 
                name: stage.name, 
                colorCode: stage.colorCode, 
                stageType: calculatedType as any,
                order: i 
              }
            });
          } else {
            await tx.salesPipelineStage.create({
              data: { 
                name: stage.name, 
                colorCode: stage.colorCode, 
                stageType: calculatedType as any,
                order: i, 
                configId: config.id 
              }
            });
          }
        }
      }

      return updated;
    });
  }

  /**
   * Pipeline Stages
   */
  async createPipelineStage(tenantId: string, data: any) {
    const config = await this.getConfig(tenantId);
    const stageType = data.stageType || inferStageType(data.name);
    return prisma.salesPipelineStage.create({
      data: {
        ...data,
        stageType: stageType as any,
        configId: config.id
      }
    });
  }

  async updatePipelineStage(id: string, data: any) {
    return prisma.salesPipelineStage.update({
      where: { id },
      data
    });
  }

  /**
   * Product Catalog
   */
  async createProduct(tenantId: string, data: any) {
    const config = await this.getConfig(tenantId);
    return prisma.productCatalogItem.create({
      data: {
        ...data,
        configId: config.id
      }
    });
  }

  async updateProduct(id: string, data: any) {
    return prisma.productCatalogItem.update({
      where: { id },
      data
    });
  }

  async deleteProduct(id: string) {
    return prisma.productCatalogItem.delete({
      where: { id }
    });
  }
}

export const salesConfigService = new SalesConfigService();
