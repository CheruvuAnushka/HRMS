import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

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
          pipelineStages: {
            create: [
              { name: 'Lead in', colorCode: '#3b82f6', order: 1 },
              { name: 'Contact Made', colorCode: '#8b5cf6', order: 2 },
              { name: 'Site Survey', colorCode: '#eab308', order: 3 },
              { name: 'Proposal Sent', colorCode: '#f97316', order: 4 },
              { name: 'Negotiation', colorCode: '#ef4444', order: 5 },
              { name: 'Won', colorCode: '#22c55e', order: 6 }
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
    }

    return config;
  }

  /**
   * Update config
   */
  async updateConfig(tenantId: string, data: any) {
    return prisma.salesModuleConfig.update({
      where: { tenantId },
      data
    });
  }

  /**
   * Pipeline Stages
   */
  async createPipelineStage(tenantId: string, data: any) {
    const config = await this.getConfig(tenantId);
    return prisma.salesPipelineStage.create({
      data: {
        ...data,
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
