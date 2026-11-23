import prisma from '../../config/database';
import { getReporteeUserIds } from './sales-hierarchy.helper';
import { normalizeStateName } from '../../utils/india-geo';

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

// Get GST State Code from GSTIN or intelligently from state name
function getGstStateCode(stateName: string, gstin?: string | null): string {
  // 1. If GSTIN is provided, it's the ultimate source of truth (first 2 digits)
  if (gstin && gstin.length >= 2) {
    const code = gstin.substring(0, 2);
    if (!isNaN(Number(code))) {
      return code;
    }
  }

  // 2. Centralized intelligent state name matching
  if (!stateName) return '08'; // Default to Rajasthan
  const normalized = normalizeStateName(stateName);
  if (normalized) {
    return normalized.code;
  }

  return '08';
}

export class QuotationService {
  async getQuotationsByLead(leadId: string) {
    const quotes = await prisma.quotation.findMany({
      where: { leadId },
      include: {
        lineItems: true,
        template: true,
        company: true,
        office: { include: { company: true } },
        dealer: true,
        payments: true,
        createdBy: {
          select: { id: true, firstName: true, lastName: true }
        },
        updatedBy: {
          select: { id: true, firstName: true, lastName: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return quotes.map(quote => {
      const totalPaid = (quote.payments || []).reduce((sum, p) => sum + p.amount, 0);
      const balanceDue = Math.max(0, quote.grandTotal - totalPaid);
      const paymentStatus = totalPaid >= quote.grandTotal && quote.grandTotal > 0
        ? 'FULLY_PAID'
        : totalPaid > 0
        ? 'PARTIALLY_PAID'
        : 'UNPAID';
      const canEdit = quote.grandTotal === 0 || totalPaid < quote.grandTotal;

      return {
        ...quote,
        totalPaid,
        balanceDue,
        paymentStatus,
        canEdit
      };
    });
  }

  async getQuotationsByDealer(dealerId: string) {
    const quotes = await prisma.quotation.findMany({
      where: { dealerId },
      include: {
        lineItems: true,
        template: true,
        company: true,
        office: { include: { company: true } },
        dealer: true,
        payments: true,
        createdBy: {
          select: { id: true, firstName: true, lastName: true }
        },
        updatedBy: {
          select: { id: true, firstName: true, lastName: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return quotes.map(quote => {
      const totalPaid = (quote.payments || []).reduce((sum, p) => sum + p.amount, 0);
      const balanceDue = Math.max(0, quote.grandTotal - totalPaid);
      const paymentStatus = totalPaid >= quote.grandTotal && quote.grandTotal > 0
        ? 'FULLY_PAID'
        : totalPaid > 0
        ? 'PARTIALLY_PAID'
        : 'UNPAID';
      const canEdit = quote.grandTotal === 0 || totalPaid < quote.grandTotal;

      return {
        ...quote,
        totalPaid,
        balanceDue,
        paymentStatus,
        canEdit
      };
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
        updatedBy: {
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
    const canEdit = quote.grandTotal === 0 || totalPaid < quote.grandTotal;

    return {
      ...quote,
      totalPaid,
      balanceDue,
      paymentStatus,
      canEdit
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
    if (!office) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { allowedOfficeIds: true }
      });
      if (user?.allowedOfficeIds && user.allowedOfficeIds.length > 0) {
        office = await prisma.office.findFirst({
          where: { id: { in: user.allowedOfficeIds }, company: { tenantId }, isActive: true },
          include: { company: true }
        });
      }
    }
    if (!office) {
      office = await prisma.office.findFirst({
        where: { company: { tenantId }, isActive: true },
        include: { company: true }
      });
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
    // For GST Calculation
    const sellerStateCode = getGstStateCode(office?.state || company?.state || 'Rajasthan');
    buyerStateCode = getGstStateCode(buyerState || 'Rajasthan', buyerGst);
    const isInterState = sellerStateCode !== buyerStateCode;

    // Calculate totals
    let subTotal = 0;
    let totalDiscount = 0;
    let totalTax = 0;
    let grandTotal = 0;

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

    const rawFreight = Math.max(0, Number(data.freightCharges) || 0);
    const freightGstRate = Math.max(0, Number(data.freightGstRate) || 0);
    const isFreightInclusive = Boolean(data.isFreightInclusive);

    let baseFreight = 0;
    let freightGstAmount = 0;

    if (rawFreight > 0) {
      if (freightGstRate > 0) {
        if (isFreightInclusive) {
          baseFreight = Math.round((rawFreight / (1 + freightGstRate / 100)) * 100) / 100;
          freightGstAmount = Math.round((rawFreight - baseFreight) * 100) / 100;
        } else {
          baseFreight = Math.round(rawFreight * 100) / 100;
          freightGstAmount = Math.round((baseFreight * (freightGstRate / 100)) * 100) / 100;
        }
      } else {
        baseFreight = Math.round(rawFreight * 100) / 100;
        freightGstAmount = 0;
      }
    }

    const totalTaxWithFreight = totalTax + freightGstAmount;
    const rawTotal = subTotal + baseFreight + totalTaxWithFreight;
    grandTotal = Math.round(rawTotal);
    const roundOff = Math.round((grandTotal - rawTotal) * 100) / 100;

    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;

    if (isInterState) {
      igstAmount = Math.round(totalTaxWithFreight * 100) / 100;
    } else {
      cgstAmount = Math.round((totalTaxWithFreight / 2) * 100) / 100;
      sgstAmount = Math.round((totalTaxWithFreight / 2) * 100) / 100;
    }

    const amountInWords = convertNumberToWords(grandTotal);

    const quotation = await prisma.quotation.create({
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
        totalTax: Math.round(totalTaxWithFreight * 100) / 100,
        freightCharges: rawFreight,
        freightGstRate,
        freightGstAmount,
        isFreightInclusive,
        roundOff,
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
        },
        updatedBy: {
          select: { id: true, firstName: true, lastName: true }
        }
      }
    });

    // Auto-create initial Dispatch Order for the quotation in the designated Office/Godown
    try {
      const { dispatchService } = await import('../dispatch/dispatch.service');
      await dispatchService.ensureDispatchOrderForQuotation(quotation.id, tenantId);
    } catch (err) {
      console.error('Failed to auto-create dispatch order upon quotation creation:', err);
    }

    return quotation;
  }

  async updateQuotationStatus(id: string, status: any, updatedById?: string) {
    const data: any = { status };
    if (updatedById) {
      data.updatedById = updatedById;
    }
    const updated = await prisma.quotation.update({
      where: { id },
      data,
      include: {
        dealer: true,
        createdBy: true,
        updatedBy: true,
      },
    });

    if (status === 'ACCEPTED') {
      try {
        const tenantId = updated.dealer?.tenantId || updated.createdBy?.tenantId;
        if (tenantId) {
          const { dispatchService } = await import('../dispatch/dispatch.service');
          await dispatchService.ensureDispatchOrderForQuotation(id, tenantId);
        }
      } catch (err) {
        console.error('Failed to auto-create dispatch order upon quotation acceptance:', err);
      }
    }

    return updated;
  }

  /**
   * Update / Edit a Quotation
   * Allowed ONLY if total payments received < grandTotal (all money not received)
   * Allowed for: Creator, Manager of creator, or Super Admin
   */
  async updateQuotation(
    id: string,
    tenantId: string,
    userId: string,
    userRoles: any[],
    isSuperAdmin: boolean,
    data: any
  ) {
    const existing = await prisma.quotation.findUnique({
      where: { id },
      include: {
        payments: true,
        lineItems: true
      }
    });

    if (!existing) {
      throw new Error('Quotation not found');
    }

    // 1. Permission check: creator, manager, or super admin
    const isCreator = existing.createdById === userId;
    const isManagerRole = isSuperAdmin || userRoles?.some((r: any) =>
      /super\s*admin|admin|director|manager|head|lead/i.test(r.roleName || r.name || '')
    );
    let isReportee = false;
    if (!isSuperAdmin && !isCreator && !isManagerRole) {
      const reporteeIds = await getReporteeUserIds(tenantId, userId);
      isReportee = reporteeIds.includes(existing.createdById);
    }

    if (!isSuperAdmin && !isCreator && !isManagerRole && !isReportee) {
      throw new Error('Permission denied: Only the quotation creator, their reporting manager, or Super Admin can edit this quotation.');
    }

    // 2. Payment check: allowed "until all money is not received"
    const totalPaid = (existing.payments || []).reduce((sum, p) => sum + p.amount, 0);
    if (existing.grandTotal > 0 && totalPaid >= existing.grandTotal) {
      throw new Error('This quotation cannot be edited because all money has already been received in full (Fully Paid).');
    }

    // 3. Freight resolution
    const rawFreight = data.freightCharges !== undefined 
      ? Math.max(0, Number(data.freightCharges) || 0) 
      : (existing.freightCharges || 0);
    const freightGstRate = data.freightGstRate !== undefined 
      ? Math.max(0, Number(data.freightGstRate) || 0) 
      : (existing.freightGstRate || 0);
    const isFreightInclusive = data.isFreightInclusive !== undefined 
      ? Boolean(data.isFreightInclusive) 
      : Boolean(existing.isFreightInclusive);

    let baseFreight = 0;
    let freightGstAmount = 0;

    if (rawFreight > 0) {
      if (freightGstRate > 0) {
        if (isFreightInclusive) {
          baseFreight = Math.round((rawFreight / (1 + freightGstRate / 100)) * 100) / 100;
          freightGstAmount = Math.round((rawFreight - baseFreight) * 100) / 100;
        } else {
          baseFreight = Math.round(rawFreight * 100) / 100;
          freightGstAmount = Math.round((baseFreight * (freightGstRate / 100)) * 100) / 100;
        }
      } else {
        baseFreight = Math.round(rawFreight * 100) / 100;
        freightGstAmount = 0;
      }
    }

    // 4. Recalculate if line items or freight are updated
    let lineItemsToCreate: any[] | undefined = undefined;
    let subTotal = existing.subTotal;
    let totalDiscount = existing.totalDiscount;
    let totalTax = existing.totalTax;
    let grandTotal = existing.grandTotal;
    let roundOff = existing.roundOff || 0;
    let cgstAmount = existing.cgstAmount || 0;
    let sgstAmount = existing.sgstAmount || 0;
    let igstAmount = existing.igstAmount || 0;
    let amountInWords = existing.amountInWords;

    if (Array.isArray(data.lineItems) && data.lineItems.length > 0) {
      subTotal = 0;
      totalDiscount = 0;
      totalTax = 0;
      let rawGrandTotal = 0;

      const currentBuyerStateCode = getGstStateCode(data.buyerState || existing.buyerState || 'Rajasthan', data.buyerGst || existing.buyerGst);
      let sellerState = 'Rajasthan';
      const targetOfficeId = data.officeId !== undefined ? data.officeId : existing.officeId;
      if (targetOfficeId) {
        const off = await prisma.office.findUnique({ where: { id: targetOfficeId } });
        if (off?.state) sellerState = off.state;
      }
      const isInterState = getGstStateCode(sellerState) !== currentBuyerStateCode;

      lineItemsToCreate = data.lineItems.map((item: any, idx: number) => {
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
        rawGrandTotal += itemTotal;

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

      // Roundoff rule: 0.5 is 1, lesser is 0, greater is 1
      const totalTaxWithFreight = totalTax + freightGstAmount;
      const rawTotal = subTotal + baseFreight + totalTaxWithFreight;
      grandTotal = Math.round(rawTotal);
      roundOff = Math.round((grandTotal - rawTotal) * 100) / 100;

      if (totalPaid > grandTotal) {
        throw new Error(`The updated quotation amount (₹${grandTotal.toLocaleString('en-IN')}) cannot be less than the payments already received (₹${totalPaid.toLocaleString('en-IN')}).`);
      }

      if (isInterState) {
        igstAmount = Math.round(totalTaxWithFreight * 100) / 100;
        cgstAmount = 0;
        sgstAmount = 0;
      } else {
        cgstAmount = Math.round((totalTaxWithFreight / 2) * 100) / 100;
        sgstAmount = Math.round((totalTaxWithFreight / 2) * 100) / 100;
        igstAmount = 0;
      }

      totalTax = Math.round(totalTaxWithFreight * 100) / 100;
      amountInWords = convertNumberToWords(grandTotal);
    } else if (data.freightCharges !== undefined || data.freightGstRate !== undefined || data.isFreightInclusive !== undefined) {
      const currentBuyerStateCode = getGstStateCode(data.buyerState || existing.buyerState || 'Rajasthan', data.buyerGst || existing.buyerGst);
      let sellerState = 'Rajasthan';
      const targetOfficeId = data.officeId !== undefined ? data.officeId : existing.officeId;
      if (targetOfficeId) {
        const off = await prisma.office.findUnique({ where: { id: targetOfficeId } });
        if (off?.state) sellerState = off.state;
      }
      const isInterState = getGstStateCode(sellerState) !== currentBuyerStateCode;

      const existingItemsTax = existing.totalTax - (existing.freightGstAmount || 0);
      const totalTaxWithFreight = Math.max(0, existingItemsTax) + freightGstAmount;
      const rawTotal = existing.subTotal + baseFreight + totalTaxWithFreight;
      grandTotal = Math.round(rawTotal);
      roundOff = Math.round((grandTotal - rawTotal) * 100) / 100;

      if (totalPaid > grandTotal) {
        throw new Error(`The updated quotation amount (₹${grandTotal.toLocaleString('en-IN')}) cannot be less than the payments already received (₹${totalPaid.toLocaleString('en-IN')}).`);
      }

      if (isInterState) {
        igstAmount = Math.round(totalTaxWithFreight * 100) / 100;
        cgstAmount = 0;
        sgstAmount = 0;
      } else {
        cgstAmount = Math.round((totalTaxWithFreight / 2) * 100) / 100;
        sgstAmount = Math.round((totalTaxWithFreight / 2) * 100) / 100;
        igstAmount = 0;
      }

      totalTax = Math.round(totalTaxWithFreight * 100) / 100;
      amountInWords = convertNumberToWords(grandTotal);
    }

    return prisma.$transaction(async (tx) => {
      if (lineItemsToCreate) {
        await tx.quotationLineItem.deleteMany({
          where: { quotationId: id }
        });
      }

      const updated = await tx.quotation.update({
        where: { id },
        data: {
          dealerId: data.dealerId !== undefined ? (data.dealerId || null) : existing.dealerId,
          companyId: data.companyId !== undefined ? (data.companyId || null) : existing.companyId,
          officeId: data.officeId !== undefined ? (data.officeId || null) : existing.officeId,
          voucherNumber: data.voucherNumber || existing.voucherNumber,
          buyersOrderNo: data.buyersOrderNo !== undefined ? data.buyersOrderNo : existing.buyersOrderNo,
          paymentTerms: data.paymentTerms || existing.paymentTerms,
          otherReferences: data.otherReferences !== undefined ? data.otherReferences : existing.otherReferences,
          dispatchedThrough: data.dispatchedThrough !== undefined ? data.dispatchedThrough : existing.dispatchedThrough,
          destination: data.destination !== undefined ? data.destination : existing.destination,
          termsOfDelivery: data.termsOfDelivery !== undefined ? data.termsOfDelivery : existing.termsOfDelivery,
          consigneeName: data.consigneeName !== undefined ? data.consigneeName : existing.consigneeName,
          consigneeAddress: data.consigneeAddress !== undefined ? data.consigneeAddress : existing.consigneeAddress,
          consigneeGst: data.consigneeGst !== undefined ? data.consigneeGst : existing.consigneeGst,
          consigneeState: data.consigneeState || existing.consigneeState,
          consigneeStateCode: data.consigneeStateCode || existing.consigneeStateCode,
          buyerName: data.buyerName !== undefined ? data.buyerName : existing.buyerName,
          buyerAddress: data.buyerAddress !== undefined ? data.buyerAddress : existing.buyerAddress,
          buyerGst: data.buyerGst !== undefined ? data.buyerGst : existing.buyerGst,
          buyerState: data.buyerState || existing.buyerState,
          buyerStateCode: data.buyerStateCode || existing.buyerStateCode,
          validUntil: data.validUntil ? new Date(data.validUntil) : existing.validUntil,
          bankHolderName: data.bankHolderName || existing.bankHolderName,
          bankName: data.bankName || existing.bankName,
          bankAccountNo: data.bankAccountNo || existing.bankAccountNo,
          bankIfsc: data.bankIfsc || existing.bankIfsc,
          bankBranch: data.bankBranch || existing.bankBranch,
          clientNotes: data.clientNotes !== undefined ? data.clientNotes : existing.clientNotes,
          termsConditions: data.termsConditions !== undefined ? data.termsConditions : existing.termsConditions,
          internalNotes: data.internalNotes !== undefined ? data.internalNotes : existing.internalNotes,
          freightCharges: rawFreight,
          freightGstRate,
          freightGstAmount,
          isFreightInclusive,
          subTotal: Math.round(subTotal * 100) / 100,
          totalDiscount: Math.round(totalDiscount * 100) / 100,
          totalTax: Math.round(totalTax * 100) / 100,
          roundOff,
          grandTotal,
          cgstAmount,
          sgstAmount,
          igstAmount,
          amountInWords,
          updatedById: userId,
          version: existing.version + 1,
          lineItems: lineItemsToCreate ? {
            create: lineItemsToCreate
          } : undefined
        },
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
          updatedBy: {
            select: { id: true, firstName: true, lastName: true }
          }
        }
      });

      return updated;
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
      referenceNo?: string;
      receiptUrl?: string;
      notes?: string;
    }
  ) {
    const quote = await prisma.quotation.findFirst({
      where: { id: quotationId },
      include: { payments: true }
    });

    if (!quote) throw new Error('Quotation not found');
    const amount = Number(data.amount);
    if (isNaN(amount) || amount <= 0) {
      throw new Error('Payment amount must be a positive number');
    }

    const refNo = (data.referenceNumber || (data as any).referenceNo)?.trim() || null;

    const payment = await prisma.quotationPayment.create({
      data: {
        tenantId,
        quotationId,
        amount,
        paymentDate: data.paymentDate ? new Date(data.paymentDate) : new Date(),
        paymentMode: (data.paymentMode as any) || 'UPI',
        referenceNumber: refNo,
        receiptUrl: data.receiptUrl?.trim() || null,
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
   * Update a recorded payment
   */
  async updatePayment(
    paymentId: string,
    tenantId: string,
    data: {
      amount?: number;
      paymentDate?: string | Date;
      paymentMode?: string;
      referenceNumber?: string;
      referenceNo?: string;
      receiptUrl?: string;
      notes?: string;
    }
  ) {
    const existing = await prisma.quotationPayment.findFirst({
      where: { id: paymentId, tenantId }
    });

    if (!existing) throw new Error('Payment entry not found');

    const updateData: any = {};
    if (data.amount !== undefined) {
      const amount = Number(data.amount);
      if (isNaN(amount) || amount <= 0) {
        throw new Error('Payment amount must be a positive number');
      }
      updateData.amount = amount;
    }
    if (data.paymentDate) {
      updateData.paymentDate = new Date(data.paymentDate);
    }
    if (data.paymentMode) {
      updateData.paymentMode = data.paymentMode as any;
    }
    if (data.referenceNumber !== undefined || (data as any).referenceNo !== undefined) {
      const refNo = (data.referenceNumber !== undefined ? data.referenceNumber : (data as any).referenceNo)?.trim() || null;
      updateData.referenceNumber = refNo;
    }
    if (data.notes !== undefined) {
      updateData.notes = data.notes?.trim() || null;
    }
    if (data.receiptUrl !== undefined) {
      updateData.receiptUrl = data.receiptUrl?.trim() || null;
    }

    const updated = await prisma.quotationPayment.update({
      where: { id: paymentId },
      data: updateData,
      include: {
        receivedBy: { select: { id: true, firstName: true, lastName: true } }
      }
    });

    return updated;
  }

  /**
   * Delete a recorded payment
   */
  async deletePayment(paymentId: string, tenantId: string) {
    const existing = await prisma.quotationPayment.findFirst({
      where: { id: paymentId, tenantId }
    });
    if (!existing) throw new Error('Payment entry not found');

    return prisma.quotationPayment.delete({
      where: { id: paymentId }
    });
  }
}

export const quotationService = new QuotationService();
