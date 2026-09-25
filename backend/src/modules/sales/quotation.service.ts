import prisma from '../../config/database';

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
        dealer: true,
        payments: true,
        createdBy: {
          select: { id: true, firstName: true, lastName: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  async getQuotationsByDealer(dealerId: string) {
    return prisma.quotation.findMany({
      where: { dealerId },
      include: {
        lineItems: true,
        template: true,
        company: true,
        dealer: true,
        payments: true,
        createdBy: {
          select: { id: true, firstName: true, lastName: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  async getQuotationById(id: string) {
    const quote = await prisma.quotation.findUnique({
      where: { id },
      include: {
        lineItems: {
          orderBy: { order: 'asc' }
        },
        template: true,
        company: true,
        office: { include: { company: true } },
        dealer: true,
        payments: {
          orderBy: { paymentDate: 'desc' },
          include: {
            receivedBy: { select: { id: true, firstName: true, lastName: true } }
          }
        },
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

    if (!quote) return null;

    const totalPaid = (quote.payments || []).reduce((sum, p) => sum + p.amount, 0);
    const balanceDue = Math.max(0, quote.grandTotal - totalPaid);
    const paymentStatus = totalPaid >= quote.grandTotal && quote.grandTotal > 0
      ? 'FULLY_PAID'
      : totalPaid > 0
      ? 'PARTIALLY_PAID'
      : 'UNPAID';

    return {
      ...quote,
      totalPaid,
      balanceDue,
      paymentStatus
    };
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

  async createQuotation(
    leadIdOrNull: string | null,
    tenantId: string,
    userId: string,
    data: any
  ) {
    const {
      dealerId: explicitDealerId,
      leadId: explicitLeadId,
      companyId: explicitCompanyId,
      officeId: explicitOfficeId,
      lineItems = [],
      templateId,
      date,
      validUntil,
      status = 'DRAFT',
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
      bankHolderName,
      bankName,
      bankAccountNo,
      bankIfsc,
      bankBranch,
    } = data;

    const finalLeadId = explicitLeadId || leadIdOrNull || null;
    const finalDealerId = explicitDealerId || data.dealerId || null;

    // If dealerId is present, auto-populate buyer details if missing
    let buyerName = data.buyerName;
    let buyerAddress = data.buyerAddress;
    let buyerGst = data.buyerGst;
    let buyerState = data.buyerState || 'Rajasthan';
    let buyerStateCode = data.buyerStateCode || '08';

    if (finalDealerId) {
      const dealer = await prisma.dealer.findUnique({ where: { id: finalDealerId } });
      if (dealer) {
        if (!buyerName) buyerName = dealer.name;
        if (!buyerAddress) buyerAddress = dealer.address || `${dealer.area ? dealer.area + ', ' : ''}${dealer.district}, ${dealer.state} ${dealer.pincode || ''}`;
        if (!buyerGst) buyerGst = dealer.gstin || null;
        if (dealer.state) buyerState = dealer.state;
      }
    }

    const config = await prisma.salesModuleConfig.findUnique({ where: { tenantId } });
    const quotationNumber = await this.generateQuotationNumber(tenantId);

    // Resolve default template if templateId not given
    let finalTemplateId = templateId;
    if (!finalTemplateId) {
      const defTemplate = await prisma.quotationTemplate.findFirst({
        where: { config: { tenantId }, isActive: true }
      });
      finalTemplateId = defTemplate?.id;
      if (!finalTemplateId) {
        // Fallback: get or create default template
        const configRecord = await prisma.salesModuleConfig.upsert({
          where: { tenantId },
          create: { tenantId },
          update: {}
        });
        const createdTpl = await prisma.quotationTemplate.create({
          data: {
            configId: configRecord.id,
            templateKey: 'solar_standard',
            name: 'Standard Solar Quotation'
          }
        });
        finalTemplateId = createdTpl.id;
      }
    }

    // Resolve issuing Office & Company (Prioritizing Office as requested):
    let office: any = null;
    if (explicitOfficeId) {
      office = await prisma.office.findFirst({
        where: { id: explicitOfficeId, company: { tenantId }, isActive: true },
        include: { company: true }
      });
    }
    if (!office) {
      const employee = await prisma.employee.findFirst({
        where: { userId, tenantId },
        include: { office: { include: { company: true } } }
      });
      if (employee?.office) {
        office = employee.office;
      }
    }

    let company: any = office?.company || null;
    if (!company && explicitCompanyId) {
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

    // Inherit bank details, terms, and state code (Office -> Company -> Config)
    const compBank = (office?.bankDetails as any) || (company?.bankDetails as any) || (config?.bankDetails as any) || {};
    const compTerms = office?.defaultTerms || company?.defaultTerms || config?.defaultTerms || 'Payment: 50% advance, 50% on delivery.\nWarranty: As per manufacturer terms.';
    const sellerStateCode = office?.stateCode || company?.stateCode || config?.stateCode || '08';

    // Calculate totals
    let subTotal = 0;
    let totalDiscount = 0;
    let totalTax = 0;
    let grandTotal = 0;

    const isInterState = sellerStateCode !== buyerStateCode;

    const processedLineItems = lineItems.map((item: any, idx: number) => {
      const qty = Number(item.quantity) || 1;
      const watts = item.wattsPerPanel !== undefined && item.wattsPerPanel !== null && item.wattsPerPanel !== '' ? Number(item.wattsPerPanel) : null;
      const rateW = item.ratePerWatt !== undefined && item.ratePerWatt !== null && item.ratePerWatt !== '' ? Number(item.ratePerWatt) : null;
      let rate = Number(item.unitRate) || 0;
      if (rate === 0 && watts && rateW) {
        rate = watts * rateW;
      }
      const baseAmount = qty * rate;
      
      let discount = Number(item.discount) || 0;
      let discountPercentage = Number(item.discountPercentage) || 0;

      if (discountPercentage > 0 && discount === 0) {
        discount = (baseAmount * discountPercentage) / 100;
      } else if (discount > 0 && baseAmount > 0) {
        discountPercentage = (discount / baseAmount) * 100;
      }

      const taxableAmount = Math.max(0, baseAmount - discount);
      const taxRate = Number(item.taxPercentage) || 0;
      const taxAmount = (taxableAmount * taxRate) / 100;
      const itemTotal = taxableAmount + taxAmount;

      subTotal += taxableAmount;
      totalDiscount += discount;
      totalTax += taxAmount;
      grandTotal += itemTotal;

      return {
        order: idx,
        productId: item.productId || null,
        description: item.description || 'Solar Product',
        hsnSacCode: item.hsnSacCode || '85414011',
        dueOn: item.dueOn ? new Date(item.dueOn) : null,
        quantity: qty,
        unit: item.unit || 'Nos',
        unitRate: rate,
        wattsPerPanel: watts,
        ratePerWatt: rateW,
        discount,
        discountPercentage,
        taxPercentage: taxRate,
        taxAmount,
        totalAmount: itemTotal
      };
    });

    grandTotal = Math.round(grandTotal);

    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;

    if (isInterState) {
      igstAmount = totalTax;
    } else {
      cgstAmount = Math.round((totalTax / 2) * 100) / 100;
      sgstAmount = Math.round((totalTax / 2) * 100) / 100;
    }

    const amountInWords = convertNumberToWords(grandTotal);

    return prisma.quotation.create({
      data: {
        leadId: finalLeadId,
        dealerId: finalDealerId,
        templateId: finalTemplateId,
        companyId: company?.id || office?.companyId || null,
        officeId: office?.id || null,
        createdById: userId,
        quotationNumber,
        date: date ? new Date(date) : new Date(),
        validUntil: validUntil ? new Date(validUntil) : new Date(Date.now() + 15 * 86400000),
        status: status as any,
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
        bankHolderName: bankHolderName || compBank.accountHolder || office?.name || company?.name || config?.companyName || 'SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED',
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
        office: { include: { company: true } },
        dealer: true,
        createdBy: {
          select: { id: true, firstName: true, lastName: true }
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

  /**
   * Record a payment installment against a quotation
   */
  async recordPayment(
    quotationId: string,
    tenantId: string,
    userId: string,
    data: {
      amount: number;
      paymentDate?: string | Date;
      paymentMode?: string;
      referenceNumber?: string;
      notes?: string;
    }
  ) {
    const quote = await prisma.quotation.findUnique({
      where: { id: quotationId },
      include: { payments: true }
    });

    if (!quote) throw new Error('Quotation not found');
    const amount = Number(data.amount);
    if (isNaN(amount) || amount <= 0) {
      throw new Error('Payment amount must be a positive number');
    }

    const payment = await prisma.quotationPayment.create({
      data: {
        tenantId,
        quotationId,
        amount,
        paymentDate: data.paymentDate ? new Date(data.paymentDate) : new Date(),
        paymentMode: (data.paymentMode as any) || 'UPI',
        referenceNumber: data.referenceNumber?.trim() || null,
        notes: data.notes?.trim() || null,
        receivedById: userId
      },
      include: {
        receivedBy: { select: { id: true, firstName: true, lastName: true } }
      }
    });

    return payment;
  }

  /**
   * Delete a recorded payment
   */
  async deletePayment(paymentId: string, tenantId: string) {
    return prisma.quotationPayment.delete({
      where: { id: paymentId }
    });
  }
}

export const quotationService = new QuotationService();
