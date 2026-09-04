import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export class QuotationService {
  async getQuotationsByLead(leadId: string) {
    return prisma.quotation.findMany({
      where: { leadId },
      include: {
        lineItems: true,
        template: true,
        createdBy: {
          select: { id: true, firstName: true, lastName: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  async getQuotationById(id: string) {
    return prisma.quotation.findUnique({
      where: { id },
      include: {
        lineItems: true,
        template: true,
        createdBy: {
          select: { id: true, firstName: true, lastName: true }
        },
        lead: {
          include: {
            contact: true
          }
        }
      }
    });
  }

  async generateQuotationNumber(tenantId: string): Promise<string> {
    const config = await prisma.salesModuleConfig.findUnique({
      where: { tenantId }
    });
    if (!config) throw new Error('Sales config not found');

    const nextNumber = config.nextQuotationNumber;
    
    // Update config for next time
    await prisma.salesModuleConfig.update({
      where: { tenantId },
      data: { nextQuotationNumber: nextNumber + 1 }
    });

    const paddedNumber = String(nextNumber).padStart(4, '0');
    return `${config.quotationPrefix}-${new Date().getFullYear()}-${paddedNumber}`;
  }

  async createQuotation(leadId: string, tenantId: string, userId: string, data: any) {
    const { lineItems, templateId, validUntil, clientNotes, termsConditions, internalNotes } = data;

    const quotationNumber = await this.generateQuotationNumber(tenantId);

    // Calculate totals
    let subTotal = 0;
    let totalDiscount = 0;
    let totalTax = 0;

    const processedLineItems = lineItems.map((item: any) => {
      const amount = item.quantity * item.unitRate;
      const amountAfterDiscount = amount - (item.discount || 0);
      const taxAmount = amountAfterDiscount * ((item.taxPercentage || 0) / 100);
      const totalAmount = amountAfterDiscount + taxAmount;

      subTotal += amount;
      totalDiscount += (item.discount || 0);
      totalTax += taxAmount;

      return {
        ...item,
        taxAmount,
        totalAmount
      };
    });

    const grandTotal = subTotal - totalDiscount + totalTax;

    return prisma.quotation.create({
      data: {
        leadId,
        templateId,
        createdById: userId,
        quotationNumber,
        validUntil: new Date(validUntil),
        subTotal,
        totalDiscount,
        totalTax,
        grandTotal,
        clientNotes,
        termsConditions,
        internalNotes,
        lineItems: {
          create: processedLineItems
        }
      },
      include: {
        lineItems: true
      }
    });
  }

  async updateQuotationStatus(id: string, status: any) {
    return prisma.quotation.update({
      where: { id },
      data: { status }
    });
  }
}

export const quotationService = new QuotationService();
