import prisma from '../../config/database';
import { 
  getDispatchRoleLevels, 
  getDispatchSubordinateIds, 
  canUserManageStock,
  ensureDefaultDispatchRoles
} from './dispatch-hierarchy.helper';
import { BadRequestError, NotFoundError, UnauthorizedError } from '../../utils/errors';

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
};

export class DispatchService {
  /**
   * Helper: Ensure tenant has SalesModuleConfig
   */
  private async getSalesConfig(tenantId: string) {
    let config = await prisma.salesModuleConfig.findUnique({
      where: { tenantId },
    });
    if (!config) {
      config = await prisma.salesModuleConfig.create({
        data: {
          tenantId,
          ...KALYAN_DEFAULTS,
        },
      });
    }
    return config;
  }

  /**
   * Helper: Resolve dispatch office dynamically: Assigned Office -> Jaipur Office Fallback -> Defaults
   */
  private formatDispatchOffice(
    order: any,
    jaipurOffice: any,
    salesConfig: any
  ) {
    const fallbackComp = salesConfig?.companyName || KALYAN_DEFAULTS.companyName;
    const fallbackAddr = salesConfig?.companyAddress || KALYAN_DEFAULTS.companyAddress;
    const fallbackGodown = salesConfig?.godownAddress || KALYAN_DEFAULTS.godownAddress;
    const fallbackGstin = salesConfig?.gstin || KALYAN_DEFAULTS.gstin;
    const fallbackEmail = salesConfig?.companyEmail || KALYAN_DEFAULTS.companyEmail;
    const fallbackPhone = '+91 141-2800000';

    const resolvedOffice = 
      order.quotation?.office || 
      order.quotation?.createdBy?.employee?.office || 
      order.assignedTo?.employee?.office || 
      jaipurOffice;

    const officeDisplayName = resolvedOffice?.name && resolvedOffice.name !== 'HQ'
      ? resolvedOffice.name
      : `${resolvedOffice?.company?.name || fallbackComp} (Jaipur Office)`;

    return {
      id: resolvedOffice?.id || 'jaipur-hq',
      name: officeDisplayName,
      companyName: resolvedOffice?.company?.name || fallbackComp,
      address: resolvedOffice?.address || fallbackAddr,
      godownAddress: resolvedOffice?.godownAddress || fallbackGodown,
      city: resolvedOffice?.city || 'Jaipur',
      state: resolvedOffice?.state || resolvedOffice?.stateName || 'Rajasthan',
      stateCode: resolvedOffice?.stateCode || '08',
      gstin: resolvedOffice?.gstin || resolvedOffice?.company?.gstin || fallbackGstin,
      phone: resolvedOffice?.phone || resolvedOffice?.company?.phone || fallbackPhone,
      email: resolvedOffice?.email || resolvedOffice?.company?.email || fallbackEmail,
      cinNumber: resolvedOffice?.cinNumber || resolvedOffice?.company?.cinNumber || salesConfig?.cinNumber || KALYAN_DEFAULTS.cinNumber,
      isAssignedOffice: !!(order.quotation?.office || order.quotation?.createdBy?.employee?.office),
    };
  }

  /**
   * Helper: Format an office option for the delivery challan
   */
  private formatOfficeOption(office: any, salesConfig: any) {
    const fallbackComp = salesConfig?.companyName || KALYAN_DEFAULTS.companyName;
    const displayName = office.name && office.name !== 'HQ' 
      ? office.name 
      : `${office.company?.name || fallbackComp} (Jaipur Office)`;

    return {
      id: office.id || 'jaipur-hq',
      name: displayName,
      companyName: office.company?.name || fallbackComp,
      address: office.address || office.company?.address || salesConfig?.companyAddress || KALYAN_DEFAULTS.companyAddress,
      godownAddress: office.godownAddress || office.company?.godownAddress || salesConfig?.godownAddress || KALYAN_DEFAULTS.godownAddress,
      city: office.city || 'Jaipur',
      state: office.state || office.stateName || 'Rajasthan',
      stateCode: office.stateCode || '08',
      gstin: office.gstin || office.company?.gstin || salesConfig?.gstin || KALYAN_DEFAULTS.gstin,
      phone: office.phone || office.company?.phone || '+91 141-2800000',
      email: office.email || office.company?.email || salesConfig?.companyEmail || KALYAN_DEFAULTS.companyEmail,
      cinNumber: office.cinNumber || office.company?.cinNumber || salesConfig?.cinNumber || KALYAN_DEFAULTS.cinNumber,
    };
  }

  /**
   * Automatically initializes a DispatchOrder for an ACCEPTED Quotation if not yet created
   */
  async ensureDispatchOrderForQuotation(quotationId: string, tenantId: string) {
    const quotation = await prisma.quotation.findFirst({
      where: { id: quotationId },
      include: {
        dealer: true,
        lineItems: {
          orderBy: { order: 'asc' },
        },
        createdBy: true,
      },
    });

    if (!quotation) {
      throw new NotFoundError('Quotation not found');
    }

    // Verify tenant
    const qTenantId = quotation.dealer?.tenantId || quotation.createdBy.tenantId;
    if (qTenantId !== tenantId) {
      throw new UnauthorizedError('Quotation does not belong to this tenant');
    }

    // Check if order already exists
    let dispatchOrder = await prisma.dispatchOrder.findUnique({
      where: { quotationId },
      include: { items: true },
    });

    if (dispatchOrder) {
      return dispatchOrder;
    }

    // Generate readable order number
    const baseCode = quotation.quotationNumber.replace(/^Q-?/i, '');
    let orderNumber = `DSP-${baseCode}`;
    const existingNum = await prisma.dispatchOrder.findUnique({ where: { orderNumber } });
    if (existingNum) {
      orderNumber = `DSP-${baseCode}-${Date.now().toString().slice(-4)}`;
    }

    // Create Dispatch Order and copy line items
    dispatchOrder = await prisma.dispatchOrder.create({
      data: {
        tenantId,
        quotationId: quotation.id,
        dealerId: quotation.dealerId,
        orderNumber,
        status: 'PENDING',
        shippingAddress: quotation.consigneeAddress || quotation.buyerAddress,
        destination: quotation.destination,
        dispatchedThrough: quotation.dispatchedThrough,
        invoiceNumber: quotation.voucherNumber || undefined,
        items: {
          create: quotation.lineItems.map((item: any) => ({
            productId: item.productId,
            description: item.description,
            orderedQuantity: item.quantity,
            dispatchedQuantity: item.quantity,
            unit: item.unit || 'Nos',
            unitRate: item.unitRate,
            totalAmount: item.totalAmount,
          })),
        },
      },
      include: {
        items: true,
      },
    });

    return dispatchOrder;
  }

  /**
   * Syncs all accepted quotations in the tenant that don't have dispatch orders yet
   */
  async syncAcceptedQuotations(tenantId: string) {
    const acceptedQuotes = await prisma.quotation.findMany({
      where: {
        status: 'ACCEPTED',
        dispatchOrder: null,
        OR: [
          { dealer: { tenantId } },
          { createdBy: { tenantId } },
        ],
      },
      select: { id: true },
    });

    for (const q of acceptedQuotes) {
      try {
        await this.ensureDispatchOrderForQuotation(q.id, tenantId);
      } catch (err) {
        console.error(`Failed to auto-create dispatch order for quote ${q.id}:`, err);
      }
    }
  }

  /**
   * List Dispatch Orders with hierarchical scoping, filters & metrics
   */
  async getDispatchOrders(
    tenantId: string,
    currentUser: { id: string; roles: any[]; dispatchRole?: string },
    query?: {
      status?: string;
      search?: string;
      dealerId?: string;
      assignedToId?: string;
      startDate?: string;
      endDate?: string;
    }
  ) {
    // 1. Sync any newly accepted quotes
    await this.syncAcceptedQuotations(tenantId);

    // 2. Build permission & hierarchy scope
    const isSuper = currentUser.roles?.some(
      (r: any) => r.name === 'Super Admin' || r.name === 'SuperAdmin' || r.isSuperHR
    );

    const where: any = { tenantId };

    if (!isSuper) {
      const roleCode = currentUser.dispatchRole?.toUpperCase();
      if (roleCode === 'DISPATCH_HEAD' || roleCode === 'DISPATCH_MANAGER') {
        // Warehouse / Logistics managers see all tenant orders
      } else if (roleCode === 'DISPATCH_COORDINATOR') {
        // Coordinator sees assigned orders, coordinator role orders, or downline orders
        const downlineIds = await getDispatchSubordinateIds(currentUser.id, tenantId);
        where.OR = [
          { coordinatorId: currentUser.id },
          { managerId: currentUser.id },
          { assignedToId: currentUser.id },
          { assignedToId: { in: downlineIds } },
        ];
      } else {
        // Executive or Delivery Agent sees orders assigned to them
        where.assignedToId = currentUser.id;
      }
    }

    // 3. Apply filters
    if (query?.status && query.status !== 'ALL') {
      where.status = query.status;
    }

    if (query?.dealerId) {
      where.dealerId = query.dealerId;
    }

    if (query?.assignedToId) {
      where.assignedToId = query.assignedToId;
    }

    if (query?.startDate || query?.endDate) {
      where.createdAt = {};
      if (query.startDate) where.createdAt.gte = new Date(query.startDate);
      if (query.endDate) where.createdAt.lte = new Date(query.endDate);
    }

    if (query?.search && query.search.trim()) {
      const q = query.search.trim();
      where.OR = [
        { orderNumber: { contains: q, mode: 'insensitive' } },
        { invoiceNumber: { contains: q, mode: 'insensitive' } },
        { deliveryChallanNumber: { contains: q, mode: 'insensitive' } },
        { deliveryNoteNumber: { contains: q, mode: 'insensitive' } },
        { transporterName: { contains: q, mode: 'insensitive' } },
        { vehicleNumber: { contains: q, mode: 'insensitive' } },
        { driverName: { contains: q, mode: 'insensitive' } },
        { quotation: { quotationNumber: { contains: q, mode: 'insensitive' } } },
        { quotation: { buyerName: { contains: q, mode: 'insensitive' } } },
        { quotation: { consigneeName: { contains: q, mode: 'insensitive' } } },
        { dealer: { name: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const orders = await prisma.dispatchOrder.findMany({
      where,
      include: {
        quotation: {
          select: {
            id: true,
            quotationNumber: true,
            grandTotal: true,
            status: true,
            date: true,
            buyerName: true,
            buyerAddress: true,
            buyerGst: true,
            buyerState: true,
            buyerStateCode: true,
            consigneeName: true,
            consigneeAddress: true,
            consigneeGst: true,
            consigneeState: true,
            consigneeStateCode: true,
            dispatchedThrough: true,
            destination: true,
            office: {
              select: {
                id: true,
                name: true,
                code: true,
                address: true,
                city: true,
                state: true,
                stateName: true,
                stateCode: true,
                gstin: true,
                phone: true,
                email: true,
                godownAddress: true,
                cinNumber: true,
                panNumber: true,
                company: {
                  select: {
                    id: true,
                    name: true,
                    address: true,
                    gstin: true,
                    phone: true,
                    email: true,
                    godownAddress: true,
                  },
                },
              },
            },
            company: {
              select: {
                id: true,
                name: true,
                address: true,
                gstin: true,
                phone: true,
                email: true,
                godownAddress: true,
              },
            },
            createdBy: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                employee: {
                  select: {
                    office: {
                      select: {
                        id: true,
                        name: true,
                        code: true,
                        address: true,
                        city: true,
                        state: true,
                        stateName: true,
                        stateCode: true,
                        gstin: true,
                        phone: true,
                        email: true,
                        godownAddress: true,
                        cinNumber: true,
                        panNumber: true,
                      },
                    },
                  },
                },
              },
            },
            payments: {
              select: {
                id: true,
                amount: true,
                paymentDate: true,
                paymentMode: true,
                referenceNumber: true,
              },
            },
          },
        },
        dealer: {
          select: {
            id: true,
            name: true,
            phone: true,
            state: true,
            district: true,
            area: true,
          },
        },
        assignedTo: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            dispatchRole: true,
            employee: {
              select: {
                office: {
                  select: {
                    id: true,
                    name: true,
                    address: true,
                    city: true,
                    stateName: true,
                    gstin: true,
                    phone: true,
                    email: true,
                    godownAddress: true,
                  },
                },
              },
            },
          },
        },
        coordinator: {
          select: { id: true, firstName: true, lastName: true, email: true, dispatchRole: true },
        },
        items: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    // Resolve fallback Jaipur Office and salesConfig for dynamic challan generation
    const [jaipurOffice, salesConfig, rawTenantOffices] = await Promise.all([
      prisma.office.findFirst({
        where: {
          company: { tenantId },
          isActive: true,
          OR: [
            { name: { contains: 'Jaipur', mode: 'insensitive' } },
            { city: { contains: 'Jaipur', mode: 'insensitive' } },
            { address: { contains: 'Jaipur', mode: 'insensitive' } },
            { name: { equals: 'HQ', mode: 'insensitive' } },
          ],
        },
        include: { company: true },
      }).then(async (found) => {
        if (found) return found;
        return prisma.office.findFirst({
          where: { company: { tenantId }, isActive: true },
          include: { company: true },
        });
      }),
      prisma.salesModuleConfig.findUnique({
        where: { tenantId },
      }),
      prisma.office.findMany({
        where: { company: { tenantId }, isActive: true },
        include: { company: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    const formattedOffices = rawTenantOffices.length > 0
      ? rawTenantOffices.map((off) => this.formatOfficeOption(off, salesConfig))
      : [this.formatOfficeOption(jaipurOffice || { name: 'Jaipur Office', address: 'Jaipur, Rajasthan' }, salesConfig)];

    // Format and calculate paid / remaining balance
    return orders.map((o: any) => {
      const grandTotal = o.quotation.grandTotal || 0;
      const totalPaid = o.quotation.payments.reduce((sum: number, p: any) => sum + p.amount, 0);
      const balanceDue = Math.max(0, grandTotal - totalPaid);
      const isFullyPaid = balanceDue <= 0.01;
      const dispatchOffice = this.formatDispatchOffice(o, jaipurOffice, salesConfig);

      return {
        ...o,
        grandTotal,
        totalPaid,
        balanceDue,
        isFullyPaid,
        dispatchOffice,
        availableOffices: formattedOffices,
      };
    });
  }

  /**
   * Get single dispatch order by ID with line items, product stocks, and payments
   */
  async getDispatchOrderById(tenantId: string, id: string) {
    const order = await prisma.dispatchOrder.findFirst({
      where: { id, tenantId },
      include: {
        quotation: {
          include: {
            office: {
              include: {
                company: true,
              },
            },
            company: true,
            createdBy: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                employee: {
                  include: {
                    office: {
                      include: {
                        company: true,
                      },
                    },
                  },
                },
              },
            },
            payments: {
              include: {
                receivedBy: {
                  select: { id: true, firstName: true, lastName: true },
                },
              },
              orderBy: { paymentDate: 'desc' },
            },
          },
        },
        dealer: true,
        assignedTo: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            dispatchRole: true,
            employee: {
              include: {
                office: {
                  include: {
                    company: true,
                  },
                },
              },
            },
          },
        },
        coordinator: {
          select: { id: true, firstName: true, lastName: true, email: true, dispatchRole: true },
        },
        manager: {
          select: { id: true, firstName: true, lastName: true, email: true, dispatchRole: true },
        },
        head: {
          select: { id: true, firstName: true, lastName: true, email: true, dispatchRole: true },
        },
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                itemCode: true,
                stockQuantity: true,
                minStockLevel: true,
                unit: true,
              },
            },
          },
        },
        stockMovements: {
          include: {
            createdBy: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!order) {
      throw new NotFoundError('Dispatch order not found');
    }

    const [jaipurOffice, salesConfig, rawTenantOffices] = await Promise.all([
      prisma.office.findFirst({
        where: {
          company: { tenantId },
          isActive: true,
          OR: [
            { name: { contains: 'Jaipur', mode: 'insensitive' } },
            { city: { contains: 'Jaipur', mode: 'insensitive' } },
            { address: { contains: 'Jaipur', mode: 'insensitive' } },
            { name: { equals: 'HQ', mode: 'insensitive' } },
          ],
        },
        include: { company: true },
      }).then(async (found) => {
        if (found) return found;
        return prisma.office.findFirst({
          where: { company: { tenantId }, isActive: true },
          include: { company: true },
        });
      }),
      prisma.salesModuleConfig.findUnique({
        where: { tenantId },
      }),
      prisma.office.findMany({
        where: { company: { tenantId }, isActive: true },
        include: { company: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    const formattedOffices = rawTenantOffices.length > 0
      ? rawTenantOffices.map((off) => this.formatOfficeOption(off, salesConfig))
      : [this.formatOfficeOption(jaipurOffice || { name: 'Jaipur Office', address: 'Jaipur, Rajasthan' }, salesConfig)];

    const grandTotal = order.quotation.grandTotal || 0;
    const totalPaid = order.quotation.payments.reduce((sum: number, p: any) => sum + p.amount, 0);
    const balanceDue = Math.max(0, grandTotal - totalPaid);
    const dispatchOffice = this.formatDispatchOffice(order, jaipurOffice, salesConfig);

    return {
      ...order,
      grandTotal,
      totalPaid,
      balanceDue,
      isFullyPaid: balanceDue <= 0.01,
      dispatchOffice,
      availableOffices: formattedOffices,
    };
  }

  /**
   * Update Dispatch Order Logistics, Transporter & Document Info
   */
  async updateDispatchOrder(tenantId: string, id: string, data: any, _userId: string) {
    const order = await prisma.dispatchOrder.findFirst({ where: { id, tenantId } });
    if (!order) throw new NotFoundError('Dispatch order not found');

    return prisma.dispatchOrder.update({
      where: { id },
      data: {
        dispatchedThrough: data.dispatchedThrough !== undefined ? data.dispatchedThrough : order.dispatchedThrough,
        transporterName: data.transporterName !== undefined ? data.transporterName : order.transporterName,
        vehicleNumber: data.vehicleNumber !== undefined ? data.vehicleNumber : order.vehicleNumber,
        driverName: data.driverName !== undefined ? data.driverName : order.driverName,
        driverPhone: data.driverPhone !== undefined ? data.driverPhone : order.driverPhone,
        trackingNumber: data.trackingNumber !== undefined ? data.trackingNumber : order.trackingNumber,
        shippingAddress: data.shippingAddress !== undefined ? data.shippingAddress : order.shippingAddress,
        destination: data.destination !== undefined ? data.destination : order.destination,
        dispatchNotes: data.dispatchNotes !== undefined ? data.dispatchNotes : order.dispatchNotes,
        invoiceNumber: data.invoiceNumber !== undefined ? data.invoiceNumber : order.invoiceNumber,
        invoiceDate: data.invoiceDate ? new Date(data.invoiceDate) : order.invoiceDate,
        invoiceUrl: data.invoiceUrl !== undefined ? data.invoiceUrl : order.invoiceUrl,
        deliveryNoteNumber: data.deliveryNoteNumber !== undefined ? data.deliveryNoteNumber : order.deliveryNoteNumber,
        deliveryNoteUrl: data.deliveryNoteUrl !== undefined ? data.deliveryNoteUrl : order.deliveryNoteUrl,
        deliveryChallanNumber: data.deliveryChallanNumber !== undefined ? data.deliveryChallanNumber : order.deliveryChallanNumber,
        deliveryChallanUrl: data.deliveryChallanUrl !== undefined ? data.deliveryChallanUrl : order.deliveryChallanUrl,
        eWayBillNumber: data.eWayBillNumber !== undefined ? data.eWayBillNumber : order.eWayBillNumber,
        eWayBillUrl: data.eWayBillUrl !== undefined ? data.eWayBillUrl : order.eWayBillUrl,
      },
    });
  }

  /**
   * Update Status of Dispatch Order (Auto-deducts stock upon DISPATCHED / DELIVERED)
   */
  async updateDispatchStatus(
    tenantId: string,
    id: string,
    newStatus: 'PENDING' | 'PREPARING' | 'READY_FOR_DISPATCH' | 'DISPATCHED' | 'DELIVERED' | 'CANCELLED',
    metadata: any = {},
    userId: string
  ) {
    const order = await prisma.dispatchOrder.findFirst({
      where: { id, tenantId },
      include: {
        items: true,
        quotation: true,
      },
    });

    if (!order) throw new NotFoundError('Dispatch order not found');

    const shouldDeductStock = (newStatus === 'DISPATCHED' || newStatus === 'DELIVERED') && !order.isStockDeducted;

    return prisma.$transaction(async (tx: any) => {
      // Deduct stock if transitioning to DISPATCHED or DELIVERED for the first time
      if (shouldDeductStock) {
        for (const item of order.items) {
          if (item.productId && item.dispatchedQuantity > 0) {
            const product = await tx.productCatalogItem.findUnique({
              where: { id: item.productId },
            });

            if (product) {
              const previousStock = product.stockQuantity || 0;
              const newStock = previousStock - item.dispatchedQuantity;

              await tx.productCatalogItem.update({
                where: { id: product.id },
                data: { stockQuantity: newStock },
              });

              await tx.itemStockMovement.create({
                data: {
                  tenantId,
                  productId: product.id,
                  dispatchOrderId: order.id,
                  changeType: 'DISPATCH',
                  quantity: -item.dispatchedQuantity,
                  previousStock,
                  newStock,
                  reason: `Dispatched order #${order.orderNumber} to ${order.quotation.buyerName || 'Customer'}`,
                  createdById: userId,
                },
              });
            }
          }
        }
      }

      // Update timestamps
      const updateData: any = {
        status: newStatus,
        isStockDeducted: shouldDeductStock ? true : order.isStockDeducted,
      };

      if (newStatus === 'DISPATCHED') {
        updateData.dispatchedAt = new Date();
      } else if (newStatus === 'DELIVERED') {
        if (!order.dispatchedAt) updateData.dispatchedAt = new Date();
        updateData.deliveredAt = new Date();

        // Also sync Quotation status to DELIVERED
        await tx.quotation.update({
          where: { id: order.quotationId },
          data: { status: 'DELIVERED' },
        });
      }

      // Optional metadata updates (invoice/challan passed during status change)
      if (metadata.invoiceNumber) updateData.invoiceNumber = metadata.invoiceNumber;
      if (metadata.deliveryChallanNumber) updateData.deliveryChallanNumber = metadata.deliveryChallanNumber;
      if (metadata.transporterName) updateData.transporterName = metadata.transporterName;
      if (metadata.vehicleNumber) updateData.vehicleNumber = metadata.vehicleNumber;
      if (metadata.driverName) updateData.driverName = metadata.driverName;
      if (metadata.driverPhone) updateData.driverPhone = metadata.driverPhone;

      const updated = await tx.dispatchOrder.update({
        where: { id },
        data: updateData,
        include: {
          items: true,
          quotation: true,
        },
      });

      return updated;
    });
  }

  /**
   * Assign Dispatch Order hierarchically
   */
  async assignDispatchOrder(
    tenantId: string,
    id: string,
    assignments: {
      assignedToId?: string | null;
      coordinatorId?: string | null;
      managerId?: string | null;
      headId?: string | null;
    },
    _userId: string
  ) {
    const order = await prisma.dispatchOrder.findFirst({ where: { id, tenantId } });
    if (!order) throw new NotFoundError('Dispatch order not found');

    return prisma.dispatchOrder.update({
      where: { id },
      data: {
        assignedToId: assignments.assignedToId !== undefined ? assignments.assignedToId : order.assignedToId,
        coordinatorId: assignments.coordinatorId !== undefined ? assignments.coordinatorId : order.coordinatorId,
        managerId: assignments.managerId !== undefined ? assignments.managerId : order.managerId,
        headId: assignments.headId !== undefined ? assignments.headId : order.headId,
      },
    });
  }

  /**
   * Add payment towards quotation from Dispatch order
   */
  async addDispatchPayment(
    tenantId: string,
    orderId: string,
    data: {
      amount: number;
      paymentDate?: string;
      paymentMode?: string;
      referenceNumber?: string;
      notes?: string;
    },
    userId: string
  ) {
    const order = await prisma.dispatchOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { quotation: true },
    });

    if (!order) throw new NotFoundError('Dispatch order not found');

    const amount = Number(data.amount);
    if (!amount || amount <= 0) {
      throw new BadRequestError('Payment amount must be greater than zero');
    }

    const validModes = ['UPI', 'CASH', 'BANK_TRANSFER', 'CHEQUE', 'CREDIT_CARD', 'DEBIT_CARD', 'OTHER'];
    const mode = data.paymentMode && validModes.includes(data.paymentMode.toUpperCase())
      ? (data.paymentMode.toUpperCase() as any)
      : 'UPI';

    const payment = await prisma.quotationPayment.create({
      data: {
        tenantId,
        quotationId: order.quotationId,
        amount,
        paymentDate: data.paymentDate ? new Date(data.paymentDate) : new Date(),
        paymentMode: mode,
        referenceNumber: data.referenceNumber?.trim() || null,
        notes: data.notes?.trim() || null,
        receivedById: userId,
      },
      include: {
        receivedBy: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });

    return payment;
  }

  // =========================================================================
  // INVENTORY & STOCK MANAGEMENT
  // =========================================================================

  /**
   * Get all products with live stock quantity and low stock indicators
   */
  async getInventory(
    tenantId: string,
    query?: { category?: string; search?: string; lowStockOnly?: boolean | string }
  ) {
    const config = await this.getSalesConfig(tenantId);
    const where: any = { configId: config.id, isActive: true };

    if (query?.category && query.category.trim() !== '') {
      where.category = { equals: query.category.trim(), mode: 'insensitive' };
    }

    if (query?.search && query.search.trim() !== '') {
      const q = query.search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { itemCode: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
      ];
    }

    const items = await prisma.productCatalogItem.findMany({
      where,
      orderBy: { name: 'asc' },
    });

    const enriched = items.map((item: any) => {
      const min = item.minStockLevel || 0;
      const isLowStock = item.stockQuantity <= min;
      const isOutOfStock = item.stockQuantity <= 0;
      return {
        ...item,
        isLowStock,
        isOutOfStock,
      };
    });

    if (query?.lowStockOnly === true || query?.lowStockOnly === 'true') {
      return enriched.filter((i: any) => i.isLowStock);
    }

    return enriched;
  }

  /**
   * Adjust stock manually (Stock In / Stock Out) with MANDATORY REASON
   */
  async adjustStock(
    tenantId: string,
    productId: string,
    data: {
      changeType: 'MANUAL_ADD' | 'MANUAL_DEDUCT' | 'RETURN' | 'ADJUSTMENT';
      quantity: number;
      reason: string;
      referenceId?: string;
    },
    userId: string,
    userRoles: any[]
  ) {
    const allowed = await canUserManageStock(userId, userRoles, tenantId);
    if (!allowed) {
      throw new UnauthorizedError('You do not have permission to manage stock. Contact Dispatch Coordinator or Super Admin.');
    }

    const reason = data.reason?.trim();
    if (!reason || reason.length < 3) {
      throw new BadRequestError('A specific reason (minimum 3 characters) is mandatory for manual stock adjustments.');
    }

    const qty = Math.abs(Number(data.quantity));
    if (!qty || qty <= 0) {
      throw new BadRequestError('Quantity must be greater than zero.');
    }

    const config = await this.getSalesConfig(tenantId);
    const product = await prisma.productCatalogItem.findFirst({
      where: { id: productId, configId: config.id },
    });

    if (!product) throw new NotFoundError('Product item not found in catalog');

    return prisma.$transaction(async (tx: any) => {
      const previousStock = product.stockQuantity || 0;
      let newStock = previousStock;
      let effectiveChange = qty;

      if (data.changeType === 'MANUAL_ADD' || data.changeType === 'RETURN') {
        newStock = previousStock + qty;
        effectiveChange = qty;
      } else if (data.changeType === 'MANUAL_DEDUCT') {
        newStock = Math.max(0, previousStock - qty);
        effectiveChange = -qty;
      } else if (data.changeType === 'ADJUSTMENT') {
        newStock = qty;
        effectiveChange = qty - previousStock;
      }

      const updatedProduct = await tx.productCatalogItem.update({
        where: { id: product.id },
        data: { stockQuantity: newStock },
      });

      const movement = await tx.itemStockMovement.create({
        data: {
          tenantId,
          productId: product.id,
          changeType: data.changeType,
          quantity: effectiveChange,
          previousStock,
          newStock,
          reason,
          createdById: userId,
        },
        include: {
          createdBy: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      });

      return {
        product: updatedProduct,
        movement,
      };
    });
  }

  /**
   * Create a new Product Item (visible in both Dispatch and CRM, as required)
   */
  async createInventoryProduct(tenantId: string, data: any, userId: string, userRoles: any[]) {
    const allowed = await canUserManageStock(userId, userRoles, tenantId);
    if (!allowed) {
      throw new UnauthorizedError('You do not have permission to create items. Contact Dispatch Coordinator or Super Admin.');
    }

    const config = await this.getSalesConfig(tenantId);
    const initialStock = Math.max(0, Number(data.initialStock) || 0);

    return prisma.$transaction(async (tx: any) => {
      const product = await tx.productCatalogItem.create({
        data: {
          configId: config.id,
          itemCode: data.itemCode?.trim() || null,
          name: data.name.trim(),
          category: data.category?.trim() || null,
          subCategory: data.subCategory?.trim() || null,
          description: data.description?.trim() || null,
          hsnSacCode: data.hsnSacCode?.trim() || null,
          unit: data.unit || 'Nos',
          sellingRate: Number(data.sellingRate) || 0,
          gstPercentage: Number(data.gstPercentage) || 18,
          stockQuantity: initialStock,
          minStockLevel: Number(data.minStockLevel) || 0,
        },
      });

      if (initialStock > 0) {
        await tx.itemStockMovement.create({
          data: {
            tenantId,
            productId: product.id,
            changeType: 'MANUAL_ADD',
            quantity: initialStock,
            previousStock: 0,
            newStock: initialStock,
            reason: data.reason?.trim() || 'Initial inventory intake',
            createdById: userId,
          },
        });
      }

      return product;
    });
  }

  /**
   * Get Stock Movement Ledger / Audit History
   */
  async getStockMovements(
    tenantId: string,
    query?: { productId?: string; changeType?: string; limit?: number }
  ) {
    const where: any = { tenantId };
    if (query?.productId) where.productId = query.productId;
    if (query?.changeType && query.changeType !== 'ALL') where.changeType = query.changeType;

    return prisma.itemStockMovement.findMany({
      where,
      include: {
        product: {
          select: { id: true, name: true, itemCode: true, unit: true, category: true },
        },
        dispatchOrder: {
          select: { id: true, orderNumber: true },
        },
        createdBy: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: query?.limit ? Number(query.limit) : 100,
    });
  }

  // =========================================================================
  // DYNAMIC DISPATCH ROLES & HIERARCHY
  // =========================================================================

  /**
   * Get all Dispatch Roles sorted by rank level with active assigned user counts
   */
  async getDispatchRoles(tenantId: string) {
    await ensureDefaultDispatchRoles(tenantId);

    const roles = await prisma.dispatchRoleDefinition.findMany({
      where: { tenantId },
      orderBy: { level: 'asc' },
    });

    const userCounts = await prisma.user.groupBy({
      by: ['dispatchRole'],
      where: {
        tenantId,
        isActive: true,
        dispatchRole: { not: null },
      },
      _count: { id: true },
    });

    const countMap: { [code: string]: number } = {};
    for (const item of userCounts) {
      if (item.dispatchRole) {
        countMap[item.dispatchRole.toUpperCase()] = item._count.id;
      }
    }

    return roles.map((r: any) => ({
      ...r,
      userCount: countMap[r.code.toUpperCase()] || 0,
    }));
  }

  /**
   * Create a new Custom Dispatch Role
   */
  async createDispatchRole(tenantId: string, data: { name: string; code?: string; level?: number; description?: string }) {
    await ensureDefaultDispatchRoles(tenantId);

    const code = (data.code?.trim() || data.name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_')).toUpperCase();
    if (!code) throw new BadRequestError('Role code is required');

    const existing = await prisma.dispatchRoleDefinition.findFirst({
      where: { tenantId, code },
    });
    if (existing) {
      throw new BadRequestError(`Dispatch role with code "${code}" already exists.`);
    }

    const currentRoles = await prisma.dispatchRoleDefinition.findMany({
      where: { tenantId },
      orderBy: { level: 'asc' },
    });

    const targetLevel = data.level && data.level > 0 ? Number(data.level) : currentRoles.length + 1;

    return prisma.$transaction(async (tx: any) => {
      // Shift any existing roles at or below targetLevel down by 1
      await tx.dispatchRoleDefinition.updateMany({
        where: { tenantId, level: { gte: targetLevel } },
        data: { level: { increment: 1 } },
      });

      return tx.dispatchRoleDefinition.create({
        data: {
          tenantId,
          code,
          name: data.name.trim(),
          level: targetLevel,
          description: data.description?.trim() || null,
          isSystem: false,
          isActive: true,
        },
      });
    });
  }

  /**
   * Update Dispatch Role details
   */
  async updateDispatchRole(tenantId: string, roleId: string, data: { name?: string; description?: string; isActive?: boolean }) {
    const role = await prisma.dispatchRoleDefinition.findFirst({
      where: { id: roleId, tenantId },
    });
    if (!role) throw new NotFoundError('Dispatch role not found');

    return prisma.dispatchRoleDefinition.update({
      where: { id: roleId },
      data: {
        name: data.name?.trim() || role.name,
        description: data.description !== undefined ? (data.description?.trim() || null) : role.description,
        isActive: data.isActive !== undefined ? Boolean(data.isActive) : role.isActive,
      },
    });
  }

  /**
   * Reorder Dispatch Roles hierarchy sequentially
   */
  async reorderDispatchRoles(tenantId: string, roleIds: string[]) {
    if (!Array.isArray(roleIds) || roleIds.length === 0) {
      throw new BadRequestError('roleIds array is required for reordering');
    }

    const existingRoles = await prisma.dispatchRoleDefinition.findMany({
      where: { tenantId, id: { in: roleIds } },
    });

    if (existingRoles.length !== roleIds.length) {
      throw new BadRequestError('One or more role IDs are invalid or belong to another tenant');
    }

    return prisma.$transaction(async (tx: any) => {
      // Step 1: Assign temporary negative levels to avoid unique level index collisions
      for (let i = 0; i < roleIds.length; i++) {
        await tx.dispatchRoleDefinition.update({
          where: { id: roleIds[i] },
          data: { level: -(i + 1) },
        });
      }

      // Step 2: Assign sequential 1-based ranks
      const updated: any[] = [];
      for (let i = 0; i < roleIds.length; i++) {
        const r = await tx.dispatchRoleDefinition.update({
          where: { id: roleIds[i] },
          data: { level: i + 1 },
        });
        updated.push(r);
      }

      return updated;
    });
  }

  /**
   * Delete a custom Dispatch Role (guards system roles and active users)
   */
  async deleteDispatchRole(tenantId: string, roleId: string) {
    const role = await prisma.dispatchRoleDefinition.findFirst({
      where: { id: roleId, tenantId },
    });
    if (!role) throw new NotFoundError('Dispatch role not found');

    if (role.isSystem) {
      throw new BadRequestError('Base system dispatch roles cannot be deleted.');
    }

    const activeUsers = await prisma.user.count({
      where: { tenantId, dispatchRole: role.code, isActive: true },
    });
    if (activeUsers > 0) {
      throw new BadRequestError(
        `Cannot delete role "${role.name}" because ${activeUsers} active user(s) currently have this role assigned. Reassign them first.`
      );
    }

    await prisma.dispatchRoleDefinition.delete({ where: { id: roleId } });
    return { success: true, message: `Role "${role.name}" successfully deleted.` };
  }

  /**
   * Update User's Dispatch Role, Hierarchy Reporting Line, and Stock Permission
   */
  async updateUserDispatchRole(
    tenantId: string,
    userId: string,
    data: {
      dispatchRole?: string | null;
      dispatchReportsToId?: string | null;
      isDispatchOnly?: boolean;
      canManageStock?: boolean;
    }
  ) {
    const user = await prisma.user.findFirst({
      where: { id: userId, tenantId },
    });
    if (!user) throw new NotFoundError('User not found');

    if (data.dispatchRole) {
      const code = data.dispatchRole.trim().toUpperCase();
      const roleDef = await prisma.dispatchRoleDefinition.findFirst({
        where: { tenantId, code, isActive: true },
      });
      if (!roleDef) {
        throw new BadRequestError(`Invalid dispatch role: "${data.dispatchRole}"`);
      }
    }

    if (data.dispatchReportsToId) {
      if (data.dispatchReportsToId === userId) {
        throw new BadRequestError('A user cannot report to themselves.');
      }
      const mgr = await prisma.user.findFirst({
        where: { id: data.dispatchReportsToId, tenantId, isActive: true },
      });
      if (!mgr) {
        throw new BadRequestError('Selected reporting manager not found in tenant.');
      }
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        dispatchRole: data.dispatchRole ? data.dispatchRole.trim().toUpperCase() : null,
        dispatchReportsToId: data.dispatchReportsToId !== undefined ? data.dispatchReportsToId : user.dispatchReportsToId,
        isDispatchUser: Boolean(data.dispatchRole || data.isDispatchOnly || user.isDispatchUser),
        isDispatchOnly: data.isDispatchOnly !== undefined ? Boolean(data.isDispatchOnly) : user.isDispatchOnly,
        canManageStock: data.canManageStock !== undefined ? Boolean(data.canManageStock) : user.canManageStock,
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        isDispatchUser: true,
        dispatchRole: true,
        dispatchReportsToId: true,
        isDispatchOnly: true,
        canManageStock: true,
      },
    });

    return updated;
  }

  /**
   * Fetch all users who have Dispatch module access or a dispatch role
   */
  async getDispatchTeamUsers(tenantId: string) {
    return prisma.user.findMany({
      where: {
        tenantId,
        OR: [
          { isDispatchUser: true },
          { isDispatchOnly: true },
          { dispatchRole: { not: null } },
        ],
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        isDispatchUser: true,
        isDispatchOnly: true,
        dispatchRole: true,
        dispatchReportsToId: true,
        canManageStock: true,
        dispatchReportsTo: {
          select: { id: true, firstName: true, lastName: true, dispatchRole: true },
        },
        employee: {
          select: {
            employeeCode: true,
            officeId: true,
            office: { select: { id: true, name: true, city: true, stateName: true } },
            designation: { select: { name: true } },
            department: { select: { name: true } },
          },
        },
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });
  }

  /**
   * Fetch all active organization users to allow granting Dispatch access
   */
  async getAllPortalUsersForDispatch(tenantId: string) {
    return prisma.user.findMany({
      where: { tenantId, isActive: true },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        isDispatchUser: true,
        isDispatchOnly: true,
        dispatchRole: true,
        dispatchReportsToId: true,
        canManageStock: true,
        dispatchReportsTo: {
          select: { id: true, firstName: true, lastName: true, dispatchRole: true },
        },
        employee: {
          select: {
            employeeCode: true,
            officeId: true,
            office: { select: { id: true, name: true, city: true, stateName: true } },
            designation: { select: { name: true } },
            department: { select: { name: true } },
          },
        },
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });
  }

  /**
   * Toggle (grant or revoke) Dispatch module access for a user
   */
  async toggleDispatchUserAccess(
    tenantId: string,
    userId: string,
    grant: boolean,
    isDispatchOnly?: boolean
  ) {
    const user = await prisma.user.findFirst({ where: { id: userId, tenantId } });
    if (!user) throw new NotFoundError('User not found in tenant');

    return prisma.user.update({
      where: { id: userId },
      data: {
        isDispatchUser: grant,
        ...(grant
          ? {
              ...(isDispatchOnly !== undefined ? { isDispatchOnly: Boolean(isDispatchOnly) } : {}),
            }
          : {
              isDispatchOnly: false,
              dispatchRole: null,
              dispatchReportsToId: null,
              canManageStock: false,
            }),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        isDispatchUser: true,
        isDispatchOnly: true,
        dispatchRole: true,
        canManageStock: true,
      },
    });
  }

  // =========================================================================
  // DISPATCH DASHBOARD OVERVIEW
  // =========================================================================

  /**
   * Comprehensive Dispatch Dashboard Overview
   */
  async getDispatchDashboardOverview(
    tenantId: string,
    currentUser: { id: string; roles: any[]; dispatchRole?: string }
  ) {
    await this.syncAcceptedQuotations(tenantId);

    const orders = await this.getDispatchOrders(tenantId, currentUser);
    const inventory = await this.getInventory(tenantId);

    const totalOrders = orders.length;
    const pendingOrders = orders.filter((o: any) => o.status === 'PENDING').length;
    const preparingOrders = orders.filter((o: any) => o.status === 'PREPARING').length;
    const readyOrders = orders.filter((o: any) => o.status === 'READY_FOR_DISPATCH').length;
    const dispatchedOrders = orders.filter((o: any) => o.status === 'DISPATCHED').length;
    const deliveredOrders = orders.filter((o: any) => o.status === 'DELIVERED').length;

    const totalOrderValue = orders.reduce((sum: number, o: any) => sum + (o.grandTotal || 0), 0);
    const totalPaymentsCollected = orders.reduce((sum: number, o: any) => sum + (o.totalPaid || 0), 0);
    const totalPendingBalance = orders.reduce((sum: number, o: any) => sum + (o.balanceDue || 0), 0);

    const totalSkus = inventory.length;
    const lowStockCount = inventory.filter((i: any) => i.isLowStock).length;
    const outOfStockCount = inventory.filter((i: any) => i.isOutOfStock).length;

    // Recent 10 orders
    const recentOrders = orders.slice(0, 10);

    return {
      kpis: {
        totalOrders,
        pendingOrders,
        preparingOrders,
        readyOrders,
        dispatchedOrders,
        deliveredOrders,
        totalOrderValue,
        totalPaymentsCollected,
        totalPendingBalance,
        totalSkus,
        lowStockCount,
        outOfStockCount,
      },
      recentOrders,
      lowStockItems: inventory.filter((i: any) => i.isLowStock).slice(0, 8),
    };
  }
}

export const dispatchService = new DispatchService();
