import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Convert number to Indian Currency Words (Lakhs / Crores)
function convertNumberToWords(amount: number): string {
  if (!amount || amount === 0) return 'INR Zero Only';
  const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const inWords = (num: number): string => {
    if (num < 20) return a[num];
    if (num < 100) return b[Math.floor(num / 10)] + (num % 10 !== 0 ? ' ' + a[num % 10] : ' ');
    if (num < 1000) return inWords(Math.floor(num / 100)) + 'Hundred ' + (num % 100 !== 0 ? inWords(num % 100) : '');
    if (num < 100000) return inWords(Math.floor(num / 1000)) + 'Thousand ' + (num % 1000 !== 0 ? inWords(num % 1000) : '');
    if (num < 10000000) return inWords(Math.floor(num / 100000)) + 'Lakh ' + (num % 100000 !== 0 ? inWords(num % 100000) : '');
    return inWords(Math.floor(num / 10000000)) + 'Crore ' + (num % 10000000 !== 0 ? inWords(num % 10000000) : '');
  };

  const whole = Math.floor(amount);
  const fraction = Math.round((amount - whole) * 100);
  let res = 'INR ' + inWords(whole).trim();
  if (fraction > 0) {
    res += ' and ' + inWords(fraction).trim() + ' Paise';
  }
  return res + ' Only';
}

export class QuotationService {
  async getQuotationsByLead(leadId: string) {
    return prisma.quotation.findMany({
      where: { leadId },
      include: {
        lineItems: true,
        template: true,
        company: true,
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
        lineItems: {
          orderBy: { order: 'asc' }
        },
        template: true,
        company: true,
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
    const {
      companyId: explicitCompanyId,
      lineItems = [],
      templateId,
      date,
      validUntil,
      clientNotes,
      termsConditions,
      internalNotes,
      voucherNumber,
      buyersOrderNo,
      paymentTerms,
      otherReferences,
      dispatchedThrough,
      destination,
      termsOfDelivery,
      consigneeName,
      consigneeAddress,
      consigneeGst,
      consigneeState,
      consigneeStateCode = '08',
      buyerName,
      buyerAddress,
      buyerGst,
      buyerState,
      buyerStateCode = '08',
      bankHolderName,
      bankName,
      bankAccountNo,
      bankIfsc,
      bankBranch,
    } = data;

    const config = await prisma.salesModuleConfig.findUnique({ where: { tenantId } });
    const quotationNumber = await this.generateQuotationNumber(tenantId);

    // Resolve issuing Company:
    // 1. Explicitly selected companyId
    // 2. Logged-in employee's primaryCompanyId or assigned company
    // 3. Fallback to null (uses tenant-wide config defaults)
    let company: any = null;
    if (explicitCompanyId) {
      company = await prisma.company.findFirst({ where: { id: explicitCompanyId, tenantId, isActive: true } });
    }
    if (!company) {
      const employee = await prisma.employee.findFirst({ where: { userId, tenantId } });
      if (employee?.primaryCompanyId) {
        company = await prisma.company.findFirst({ where: { id: employee.primaryCompanyId, tenantId, isActive: true } });
      }
      if (!company && employee) {
        const empComp = await prisma.employeeCompany.findFirst({
          where: { employeeId: employee.id },
          include: { company: true }
        });
        if (empComp?.company && empComp.company.isActive) {
          company = empComp.company;
        }
      }
    }

    const compBank = (company?.bankDetails as any) || (config?.bankDetails as any) || {};
    const compTerms = company?.defaultTerms || config?.defaultTerms || 'Payment: 50% advance, 50% on delivery.\nWarranty: As per manufacturer terms.';
    const sellerStateCode = company?.stateCode || config?.stateCode || '08';

    // Calculate totals
    let subTotal = 0;
    let totalDiscount = 0;
    let totalTax = 0;

    const processedLineItems = lineItems.map((item: any, idx: number) => {
      const qty = Number(item.quantity) || 0;
      const rate = Number(item.unitRate) || 0;
      const discPct = Number(item.discountPercentage) || 0;
      const baseAmount = qty * rate;
      const discount = discPct > 0 ? (baseAmount * (discPct / 100)) : (Number(item.discount) || 0);
      const amountAfterDiscount = Math.max(0, baseAmount - discount);
      const taxPercentage = Number(item.taxPercentage) || 0;
      const taxAmount = amountAfterDiscount * (taxPercentage / 100);
      const totalAmount = amountAfterDiscount + taxAmount;

      subTotal += amountAfterDiscount;
      totalDiscount += discount;
      totalTax += taxAmount;

      return {
        order: idx + 1,
        productId: item.productId || null,
        description: item.description || 'Solar Goods',
        hsnSacCode: item.hsnSacCode || null,
        dueOn: item.dueOn ? new Date(item.dueOn) : null,
        quantity: qty,
        unit: item.unit || 'Nos',
        unitRate: rate,
        discount,
        discountPercentage: discPct,
        taxPercentage,
        taxAmount,
        totalAmount
      };
    });

    const grandTotal = Math.round((subTotal + totalTax) * 100) / 100;

    // Intra-state vs Inter-state calculation
    const isIntraState = !buyerStateCode || buyerStateCode === sellerStateCode;
    const cgstAmount = isIntraState ? Math.round((totalTax / 2) * 100) / 100 : 0;
    const sgstAmount = isIntraState ? Math.round((totalTax / 2) * 100) / 100 : 0;
    const igstAmount = !isIntraState ? Math.round(totalTax * 100) / 100 : 0;

    const amountInWords = convertNumberToWords(grandTotal);

    return prisma.quotation.create({
      data: {
        leadId,
        templateId,
        companyId: company?.id || null,
        createdById: userId,
        quotationNumber,
        date: date ? new Date(date) : new Date(),
        validUntil: validUntil ? new Date(validUntil) : new Date(Date.now() + 15 * 86400000),
        subTotal: Math.round(subTotal * 100) / 100,
        totalDiscount: Math.round(totalDiscount * 100) / 100,
        totalTax: Math.round(totalTax * 100) / 100,
        grandTotal,
        voucherNumber: voucherNumber || quotationNumber,
        buyersOrderNo: buyersOrderNo || null,
        paymentTerms: paymentTerms || 'Payment as agreed',
        otherReferences: otherReferences || null,
        dispatchedThrough: dispatchedThrough || null,
        destination: destination || null,
        termsOfDelivery: termsOfDelivery || null,
        consigneeName: consigneeName || null,
        consigneeAddress: consigneeAddress || null,
        consigneeGst: consigneeGst || null,
        consigneeState: consigneeState || 'Rajasthan',
        consigneeStateCode: consigneeStateCode || '08',
        buyerName: buyerName || null,
        buyerAddress: buyerAddress || null,
        buyerGst: buyerGst || null,
        buyerState: buyerState || 'Rajasthan',
        buyerStateCode: buyerStateCode || '08',
        cgstAmount,
        sgstAmount,
        igstAmount,
        amountInWords,
        bankHolderName: bankHolderName || compBank.accountHolder || company?.name || config?.companyName || 'SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED',
        bankName: bankName || compBank.bankName || 'ICICI BANK LTD.',
        bankAccountNo: bankAccountNo || compBank.accountNumber || '777705514441',
        bankIfsc: bankIfsc || compBank.branchAndIfsc || 'Vaishali Nagar & ICIC0005422',
        bankBranch: bankBranch || 'Vaishali Nagar, Jaipur',
        clientNotes: clientNotes || null,
        termsConditions: termsConditions || compTerms,
        internalNotes: internalNotes || null,
        lineItems: {
          create: processedLineItems
        }
      },
      include: {
        lineItems: true,
        template: true,
        company: true,
        createdBy: {
          select: { id: true, firstName: true, lastName: true }
        },
        lead: {
          include: { contact: true }
        }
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
