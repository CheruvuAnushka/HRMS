import prisma from '../../config/database';
import {
  getDispatchRoleLevels,
  getDispatchSubordinateIds,
  canUserManageStock,
  ensureDefaultDispatchRoles,
  isSuperRole
} from './dispatch-hierarchy.helper';
import { BadRequestError, NotFoundError, UnauthorizedError, ForbiddenError } from '../../utils/errors';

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
      order.office ||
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
        payments: true,
        createdBy: {
          include: {
            employee: true,
          },
        },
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

    // Resolve Office/Godown location for this quotation
    let resolvedOfficeId = quotation.officeId;
    if (!resolvedOfficeId && quotation.createdBy?.employee?.officeId) {
      resolvedOfficeId = quotation.createdBy.employee.officeId;
    }
    if (!resolvedOfficeId) {
      const primaryOffice = await prisma.office.findFirst({
        where: { company: { tenantId }, isActive: true },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      if (primaryOffice) {
        resolvedOfficeId = primaryOffice.id;
      }
    }

    // Find designated Dispatch Head and Dispatch Coordinator for this office
    let headUser: any = null;
    let coordinatorUser: any = null;

    if (resolvedOfficeId) {
      headUser = await prisma.user.findFirst({
        where: {
          tenantId,
          isActive: true,
          dispatchRole: { in: ['DISPATCH_HEAD', 'dispatch_head', 'HEAD', 'head'] },
          AND: [
            {
              OR: [
                { allowedOfficeIds: { has: resolvedOfficeId } },
                { employee: { officeId: resolvedOfficeId } },
                { allowedOfficeIds: { isEmpty: true } },
              ],
            },
          ],
        },
        select: { id: true },
      });

      coordinatorUser = await prisma.user.findFirst({
        where: {
          tenantId,
          isActive: true,
          OR: [
            { dispatchRole: { in: ['DISPATCH_COORDINATOR', 'dispatch_coordinator', 'COORDINATOR', 'coordinator'] } },
          ],
          AND: [
            {
              OR: [
                { allowedOfficeIds: { has: resolvedOfficeId } },
                { employee: { officeId: resolvedOfficeId } },
                { allowedOfficeIds: { isEmpty: true } },
              ],
            },
          ],
        },
        select: { id: true },
      });
    }

    // Check if order already exists
    let dispatchOrder = await prisma.dispatchOrder.findUnique({
      where: { quotationId },
      include: { items: true },
    });

    if (dispatchOrder) {
      // Auto-backfill missing officeId, headId, coordinatorId if needed
      const needsUpdate = (!dispatchOrder.officeId && resolvedOfficeId) ||
        (!dispatchOrder.headId && headUser?.id) ||
        (!dispatchOrder.coordinatorId && coordinatorUser?.id);
      if (needsUpdate) {
        dispatchOrder = await prisma.dispatchOrder.update({
          where: { id: dispatchOrder.id },
          data: {
            officeId: dispatchOrder.officeId || resolvedOfficeId || null,
            headId: dispatchOrder.headId || headUser?.id || null,
            coordinatorId: dispatchOrder.coordinatorId || coordinatorUser?.id || null,
          },
          include: { items: true },
        });
      }
      return dispatchOrder;
    }

    // Generate readable order number
    const baseCode = quotation.quotationNumber.replace(/^Q-?/i, '');
    let orderNumber = `DSP-${baseCode}`;
    const existingNum = await prisma.dispatchOrder.findUnique({ where: { orderNumber } });
    if (existingNum) {
      orderNumber = `DSP-${baseCode}-${Date.now().toString().slice(-4)}`;
    }

    const totalPayments = (quotation.payments || []).reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
    const hasFullPayment = totalPayments > 0 && totalPayments >= (quotation.grandTotal || 0);

    // Create Dispatch Order and copy line items with auto-assignment
    dispatchOrder = await prisma.dispatchOrder.create({
      data: {
        tenantId,
        quotationId: quotation.id,
        dealerId: quotation.dealerId,
        orderNumber,
        status: 'PENDING',
        isPaymentVerified: hasFullPayment,
        officeId: resolvedOfficeId || null,
        headId: headUser?.id || null,
        coordinatorId: coordinatorUser?.id || null,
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
      officeId?: string;
      paymentStatus?: string;
      startDate?: string;
      endDate?: string;
    }
  ) {
    // 1. Sync any newly accepted quotes
    await this.syncAcceptedQuotations(tenantId);

    // 2. Build permission & hierarchy scope
    const isSuper = await this.checkSuperAdmin(currentUser.id, currentUser.roles, tenantId);

    const where: any = { tenantId };

    if (!isSuper) {
      const userRoleDef = currentUser.dispatchRole
        ? await prisma.dispatchRoleDefinition.findFirst({
          where: { tenantId, code: { equals: currentUser.dispatchRole, mode: 'insensitive' }, isActive: true }
        })
        : null;

      const roleCode = (currentUser.dispatchRole || userRoleDef?.code || '').toUpperCase();
      const roleLevel = userRoleDef?.level;

      const isRegionalManager = (roleLevel === 1) || roleCode === 'DISPATCH_RM' || roleCode === 'REGIONAL_MANAGER';
      const isGodownHead = (roleLevel === 2) || roleCode === 'DISPATCH_HEAD' || roleCode === 'HEAD';
      const isCoordinator = userRoleDef?.isCoordinator === true || (roleLevel === 3) || roleCode === 'DISPATCH_COORDINATOR' || roleCode === 'COORDINATOR';

      const user = await prisma.user.findFirst({
        where: { id: currentUser.id, tenantId },
        select: { allowedOfficeIds: true, employee: { select: { officeId: true } } }
      });
      const allowedOfficeIds = user?.allowedOfficeIds || [];
      const userOfficeId = user?.employee?.officeId;
      const targetOfficeIds = allowedOfficeIds.length > 0 ? allowedOfficeIds : (userOfficeId ? [userOfficeId] : []);

      if (isRegionalManager) {
        // Regional Manager sees all orders in their assigned godowns; if no specific godowns assigned, sees all
        if (targetOfficeIds.length > 0) {
          where.OR = [
            { officeId: { in: targetOfficeIds } },
            { officeId: null },
            { managerId: currentUser.id }
          ];
        }
      } else if (isGodownHead) {
        // Godown Head sees all orders in their assigned godown or where they are head
        if (targetOfficeIds.length > 0) {
          where.OR = [
            { officeId: { in: targetOfficeIds } },
            { officeId: null },
            { headId: currentUser.id }
          ];
        } else {
          where.OR = [
            { headId: currentUser.id },
            { officeId: null }
          ];
        }
      } else if (isCoordinator) {
        // Coordinator sees all orders in their assigned godown to verify payments
        if (targetOfficeIds.length > 0) {
          where.OR = [
            { officeId: { in: targetOfficeIds } },
            { officeId: null },
            { coordinatorId: currentUser.id }
          ];
        } else {
          where.OR = [
            { coordinatorId: currentUser.id },
            { officeId: null }
          ];
        }
      } else {
        // Lower-level floor staff / Executive: only see orders that have been assigned to them
        where.assignedToId = currentUser.id;
      }
    }

    // 3. Apply filters
    if (query?.status && query.status !== 'ALL') {
      where.status = query.status;
    }

    if (query?.officeId && query.officeId !== 'ALL') {
      where.officeId = query.officeId;
    }

    if (query?.paymentStatus === 'VERIFIED') {
      where.isPaymentVerified = true;
    } else if (query?.paymentStatus === 'UNVERIFIED') {
      where.isPaymentVerified = false;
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
            totalDiscount: true,
            updatedBy: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                crmRole: true,
              },
            },
            payments: {
              select: {
                id: true,
                amount: true,
                paymentDate: true,
                paymentMode: true,
                referenceNumber: true,
                receiptUrl: true,
                notes: true,
                createdAt: true,
                receivedBy: {
                  select: { id: true, firstName: true, lastName: true },
                },
              },
              orderBy: { paymentDate: 'desc' },
            },
          },
        },
        office: {
          select: {
            id: true,
            name: true,
            code: true,
            city: true,
            state: true,
            address: true,
            godownAddress: true,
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
        paymentVerifiedBy: {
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
                crmRole: true,
                dispatchRole: true,
                employee: {
                  select: {
                    phone: true,
                    employeeCode: true,
                    designation: { select: { name: true } },
                  },
                },
              },
            },
            updatedBy: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                crmRole: true,
                dispatchRole: true,
                employee: {
                  select: {
                    phone: true,
                    employeeCode: true,
                    designation: { select: { name: true } },
                  },
                },
              },
            },
            lineItems: {
              include: {
                product: {
                  select: {
                    id: true,
                    name: true,
                    itemCode: true,
                    stockQuantity: true,
                    unit: true,
                  },
                },
              },
              orderBy: { order: 'asc' },
            },
            payments: {
              include: {
                receivedBy: {
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                    crmRole: true,
                    dispatchRole: true,
                    employee: { select: { phone: true } },
                  },
                },
              },
              orderBy: { paymentDate: 'desc' },
            },
          },
        },
        office: {
          select: {
            id: true,
            name: true,
            code: true,
            city: true,
            state: true,
            address: true,
            godownAddress: true,
            gstin: true,
            phone: true,
            email: true,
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
            employee: { select: { phone: true } },
          },
        },
        coordinator: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            dispatchRole: true,
            employee: { select: { phone: true } },
          },
        },
        manager: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            dispatchRole: true,
            employee: { select: { phone: true } },
          },
        },
        head: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            dispatchRole: true,
            employee: { select: { phone: true } },
          },
        },
        paymentVerifiedBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            dispatchRole: true,
            employee: { select: { phone: true } },
          },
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
                officeStocks: {
                  select: {
                    officeId: true,
                    stockQuantity: true,
                  },
                },
              },
            },
          },
        },
        stockMovements: {
          include: {
            office: {
              select: { id: true, name: true, city: true },
            },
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

    const currentFulfillmentOfficeId = order.officeId || order.quotation?.officeId || dispatchOffice?.id;
    const enrichedItems = order.items.map((it: any) => {
      const officeStock = it.product?.officeStocks?.find(
        (os: any) => os.officeId === currentFulfillmentOfficeId
      );
      const availableAtOffice = officeStock ? officeStock.stockQuantity : (it.product?.stockQuantity || 0);
      return {
        ...it,
        availableAtOffice,
        hasSufficientStock: availableAtOffice >= it.dispatchedQuantity,
      };
    });

    return {
      ...order,
      grandTotal,
      totalPaid,
      balanceDue,
      isFullyPaid: balanceDue <= 0.01,
      dispatchOffice,
      availableOffices: formattedOffices,
      items: enrichedItems,
      discountAcceptedBy: order.quotation.updatedBy || order.quotation.createdBy,
      totalDiscount: order.quotation.totalDiscount || 0,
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

    // Strict Rule: Payment verification or authorized credit gate MUST be satisfied before dispatch
    if (newStatus === 'DISPATCHED' && !order.isPaymentVerified) {
      throw new BadRequestError('Cannot dispatch order: Payment verification gate is locked. Dispatch Coordinator or Admin must verify customer payment or authorize credit dispatch first.');
    }

    const shouldDeductStock = (newStatus === 'DISPATCHED' || newStatus === 'DELIVERED') && !order.isStockDeducted;

    // Resolve which office this order is being fulfilled from
    let fulfillmentOfficeId: string | null = order.officeId || order.quotation.officeId || null;
    if (!fulfillmentOfficeId) {
      const defaultOffice = await prisma.office.findFirst({
        where: { company: { tenantId }, isActive: true },
        orderBy: { createdAt: 'asc' },
      });
      fulfillmentOfficeId = defaultOffice?.id || null;
    }

    if (newStatus === 'DISPATCHED' && !fulfillmentOfficeId) {
      throw new BadRequestError('Cannot dispatch order: No fulfillment godown/office is assigned. Please assign an office before dispatching.');
    }

    const office = fulfillmentOfficeId
      ? await prisma.office.findUnique({ where: { id: fulfillmentOfficeId } })
      : null;
    const officeName = office?.name || 'Assigned Fulfillment Office';

    return prisma.$transaction(async (tx: any) => {
      // Deduct stock if transitioning to DISPATCHED or DELIVERED for the first time
      if (shouldDeductStock && fulfillmentOfficeId) {
        // Pass 1: Strict Stock Fulfillment Check across all ordered items
        for (const item of order.items) {
          const qtyNeeded = Number(item.dispatchedQuantity || item.orderedQuantity || 0);
          if (qtyNeeded > 0) {
            let targetProductId = item.productId;
            if (!targetProductId && item.description) {
              const catalogMatch = await tx.productCatalogItem.findFirst({
                where: {
                  tenantId,
                  OR: [
                    { name: { equals: item.description, mode: 'insensitive' } },
                    { itemCode: { equals: item.description, mode: 'insensitive' } },
                  ],
                },
              });
              if (catalogMatch) targetProductId = catalogMatch.id;
            }

            if (targetProductId) {
              const officeStock = await tx.productOfficeStock.findUnique({
                where: {
                  productId_officeId: {
                    productId: targetProductId,
                    officeId: fulfillmentOfficeId,
                  },
                },
              });

              const available = officeStock ? officeStock.stockQuantity : 0;
              if (available < qtyNeeded) {
                throw new BadRequestError(
                  `Cannot dispatch order: Insufficient stock at "${officeName}" for "${item.description}" (Required: ${qtyNeeded}, Available: ${available}). Order cannot be dispatched without stock fulfillment. Please replenish inventory or transfer order to a godown with available stock.`
                );
              }
            }
          }
        }

        // Pass 2: Deduct stock from the office and log movement
        for (const item of order.items) {
          if (item.productId && item.dispatchedQuantity > 0) {
            const officeStock = await tx.productOfficeStock.findUnique({
              where: {
                productId_officeId: {
                  productId: item.productId,
                  officeId: fulfillmentOfficeId,
                },
              },
            });

            const previousOfficeStock = officeStock ? officeStock.stockQuantity : 0;
            const newOfficeStock = Math.max(0, previousOfficeStock - item.dispatchedQuantity);

            await tx.productOfficeStock.update({
              where: {
                productId_officeId: {
                  productId: item.productId,
                  officeId: fulfillmentOfficeId,
                },
              },
              data: { stockQuantity: newOfficeStock },
            });

            // Recalculate catalog item total stock
            const allOfficeStocks = await tx.productOfficeStock.findMany({
              where: { productId: item.productId },
            });
            const totalStock = allOfficeStocks.reduce((sum: number, os: any) => sum + os.stockQuantity, 0);

            await tx.productCatalogItem.update({
              where: { id: item.productId },
              data: { stockQuantity: totalStock },
            });

            await tx.itemStockMovement.create({
              data: {
                tenantId,
                productId: item.productId,
                dispatchOrderId: order.id,
                officeId: fulfillmentOfficeId,
                changeType: 'DISPATCH',
                quantity: -item.dispatchedQuantity,
                previousStock: previousOfficeStock,
                newStock: newOfficeStock,
                reason: `Dispatched order #${order.orderNumber} to ${order.quotation.buyerName || 'Customer'} from ${officeName}`,
                createdById: userId,
              },
            });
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

    if (!order.isPaymentVerified && assignments.assignedToId) {
      throw new BadRequestError('Cannot assign order: Customer payment must be verified by the Godown Coordinator or Admin before delegation to floor dispatch staff.');
    }

    return prisma.dispatchOrder.update({
      where: { id },
      data: {
        assignedToId: assignments.assignedToId !== undefined ? assignments.assignedToId : order.assignedToId,
        coordinatorId: assignments.coordinatorId !== undefined ? assignments.coordinatorId : order.coordinatorId,
        managerId: assignments.managerId !== undefined ? assignments.managerId : order.managerId,
        headId: assignments.headId !== undefined ? assignments.headId : order.headId,
      },
      include: {
        assignedTo: { select: { id: true, firstName: true, lastName: true, email: true, dispatchRole: true } },
        paymentVerifiedBy: { select: { id: true, firstName: true, lastName: true, dispatchRole: true } },
      }
    });
  }

  /**
   * Verify customer payment for a dispatch order (performed by Coordinator, Godown Head, Regional Manager, or Admin)
   * Supports both verified upfront payments and Credit Approvals (dispatched on credit terms)
   */
  async verifyDispatchPayment(
    tenantId: string,
    orderId: string,
    verifierUserId: string,
    data: {
      isCreditApproved?: boolean;
      creditTerms?: string;
      notes?: string;
      amount?: number;
      paymentMode?: string;
      referenceNumber?: string;
      receiptUrl?: string;
    }
  ) {
    const order = await prisma.dispatchOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { quotation: true }
    });
    if (!order) throw new NotFoundError('Dispatch order not found');

    const user = await prisma.user.findFirst({
      where: { id: verifierUserId },
      include: { userRoles: { include: { role: true } } },
    });
    if (!user) throw new NotFoundError('User not found');

    const isSuper = isSuperRole(user) || user.userRoles?.some((ur: any) => isSuperRole(ur.role));
    if (!isSuper) {
      const roleLevels = await getDispatchRoleLevels(tenantId);
      const userLevel = user.dispatchRole ? roleLevels[user.dispatchRole.toUpperCase()] ?? 999 : 999;
      // Allow Rank 1 (RM), Rank 2 (Head), Rank 3 (Coordinator). If coordinator is on leave, Head or RM can verify.
      if (userLevel > 3) {
        throw new ForbiddenError('Only Dispatch Coordinators, Godown Heads, Regional Managers, or Admins can verify payments');
      }
    }

    // If explicit payment data supplied, record as quotation payment
    if (data.amount && Number(data.amount) > 0) {
      await this.addDispatchPayment(
        tenantId,
        orderId,
        {
          amount: Number(data.amount),
          paymentMode: data.paymentMode || 'UPI',
          referenceNumber: data.referenceNumber,
          receiptUrl: data.receiptUrl,
          notes: data.notes || `Verified by ${user.firstName} ${user.lastName}`,
        },
        verifierUserId
      );
    }

    // Format payment notes to clearly document credit authorization vs verified cash/bank payment
    let formattedNotes = data.notes || '';
    if (data.isCreditApproved) {
      const termsLabel = data.creditTerms || 'Net Credit Terms';
      formattedNotes = `[CREDIT_DISPATCH_APPROVED | ${termsLabel}]: ${data.notes || 'Approved for dispatch under credit facility'}`;

      // Also update quotation payment terms if provided
      if (data.creditTerms && order.quotationId) {
        await prisma.quotation.update({
          where: { id: order.quotationId },
          data: { paymentTerms: data.creditTerms }
        });
      }
    }

    const updated = await prisma.dispatchOrder.update({
      where: { id: orderId },
      data: {
        isPaymentVerified: true,
        paymentVerifiedById: verifierUserId,
        paymentVerifiedAt: new Date(),
        paymentNotes: formattedNotes || null,
      },
      include: {
        paymentVerifiedBy: { select: { id: true, firstName: true, lastName: true, dispatchRole: true } },
        assignedTo: { select: { id: true, firstName: true, lastName: true, dispatchRole: true } },
      }
    });

    return updated;
  }

  /**
   * Update or attach Proforma Invoice (PI) / Tax Invoice to a dispatch order
   */
  async updateProformaInvoice(
    tenantId: string,
    orderId: string,
    userId: string,
    data: {
      invoiceNumber?: string;
      invoiceDate?: string;
      invoiceUrl?: string;
      notes?: string;
    }
  ) {
    const order = await prisma.dispatchOrder.findFirst({
      where: { id: orderId, tenantId },
    });
    if (!order) throw new NotFoundError('Dispatch order not found');

    const updateData: any = {};
    if (data.invoiceNumber !== undefined) updateData.invoiceNumber = data.invoiceNumber?.trim() || null;
    if (data.invoiceDate) updateData.invoiceDate = new Date(data.invoiceDate);
    if (data.invoiceUrl !== undefined) updateData.invoiceUrl = data.invoiceUrl;
    if (data.notes !== undefined) updateData.dispatchNotes = data.notes;

    return prisma.dispatchOrder.update({
      where: { id: orderId },
      data: updateData,
      include: {
        paymentVerifiedBy: { select: { id: true, firstName: true, lastName: true, dispatchRole: true } },
        assignedTo: { select: { id: true, firstName: true, lastName: true, dispatchRole: true } },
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
      receiptUrl?: string;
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
        receiptUrl: data.receiptUrl?.trim() || null,
        notes: data.notes?.trim() || `Recorded at Dispatch for Order #${order.orderNumber}`,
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

  /**
   * Central ledger: Get all payments across quotations and dispatch orders
   */
  async getAllPayments(
    tenantId: string,
    filters: {
      search?: string;
      officeId?: string;
      paymentMode?: string;
      timeframe?: string;
      date?: string;
      startDate?: string;
      endDate?: string;
    } = {}
  ) {
    const where: any = {
      tenantId,
    };

    if (filters.paymentMode && filters.paymentMode !== 'ALL') {
      where.paymentMode = filters.paymentMode;
    }

    // Office filter through quotation or linked dispatch order
    if (filters.officeId && filters.officeId !== 'ALL') {
      where.quotation = {
        OR: [
          { officeId: filters.officeId },
          { dispatchOrder: { officeId: filters.officeId } }
        ]
      };
    }

    // Date range filter
    if (filters.date) {
      const d = new Date(filters.date);
      const start = new Date(d);
      start.setHours(0, 0, 0, 0);
      const end = new Date(d);
      end.setHours(23, 59, 59, 999);
      where.paymentDate = { gte: start, lte: end };
    } else if (filters.timeframe === 'today') {
      const now = new Date();
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      const end = new Date(now);
      end.setHours(23, 59, 59, 999);
      where.paymentDate = { gte: start, lte: end };
    } else if (filters.timeframe === 'week' || filters.timeframe === '7day') {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      where.paymentDate = { gte: weekAgo };
    } else if (filters.timeframe === 'month') {
      const monthAgo = new Date();
      monthAgo.setMonth(monthAgo.getMonth() - 1);
      where.paymentDate = { gte: monthAgo };
    } else if (filters.startDate && filters.endDate) {
      const start = new Date(filters.startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(filters.endDate);
      end.setHours(23, 59, 59, 999);
      where.paymentDate = { gte: start, lte: end };
    }

    // Search query filter
    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { referenceNumber: { contains: q, mode: 'insensitive' } },
        { notes: { contains: q, mode: 'insensitive' } },
        { quotation: { quotationNumber: { contains: q, mode: 'insensitive' } } },
        { quotation: { buyerName: { contains: q, mode: 'insensitive' } } },
        { quotation: { dealer: { name: { contains: q, mode: 'insensitive' } } } },
        { quotation: { dispatchOrder: { orderNumber: { contains: q, mode: 'insensitive' } } } },
        { receivedBy: { firstName: { contains: q, mode: 'insensitive' } } },
        { receivedBy: { lastName: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const payments = await prisma.quotationPayment.findMany({
      where,
      include: {
        receivedBy: {
          select: { id: true, firstName: true, lastName: true, email: true, crmRole: true, dispatchRole: true }
        },
        quotation: {
          select: {
            id: true,
            quotationNumber: true,
            buyerName: true,
            buyerAddress: true,
            grandTotal: true,
            status: true,
            date: true,
            paymentTerms: true,
            office: { select: { id: true, name: true, city: true, code: true } },
            dealer: { select: { id: true, name: true, phone: true, state: true, district: true } },
            dispatchOrder: {
              select: {
                id: true,
                orderNumber: true,
                status: true,
                isPaymentVerified: true,
                paymentVerifiedAt: true,
                paymentNotes: true,
                isStockDeducted: true,
                office: { select: { id: true, name: true, city: true } },
                assignedTo: { select: { id: true, firstName: true, lastName: true } },
                paymentVerifiedBy: { select: { id: true, firstName: true, lastName: true } }
              }
            }
          }
        }
      },
      orderBy: { paymentDate: 'desc' }
    });

    const totalAmount = payments.reduce((sum, p) => sum + (p.amount || 0), 0);

    return {
      payments,
      totalAmount,
      count: payments.length,
    };
  }

  // =========================================================================
  // INVENTORY & STOCK MANAGEMENT
  // =========================================================================

  /**
   * Get all products with live office-wise stock and low stock indicators
   */
  async getInventory(
    tenantId: string,
    query?: { category?: string; search?: string; lowStockOnly?: boolean | string; officeId?: string }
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

    const [items, offices] = await Promise.all([
      prisma.productCatalogItem.findMany({
        where,
        include: {
          officeStocks: {
            include: {
              office: { select: { id: true, name: true, city: true, state: true } },
            },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.office.findMany({
        where: { company: { tenantId }, isActive: true },
        select: { id: true, name: true, city: true, state: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    const enriched = items.map((item: any) => {
      const min = item.minStockLevel || 0;

      // Map office-wise stocks
      const officeBreakdown = offices.map((off: any) => {
        const found = item.officeStocks?.find((os: any) => os.officeId === off.id);
        return {
          officeId: off.id,
          officeName: off.name,
          city: off.city,
          state: off.state,
          stockQuantity: found ? found.stockQuantity : 0,
        };
      });

      // Selected office stock if filtered
      let effectiveStock = item.stockQuantity;
      if (query?.officeId && query.officeId !== 'ALL') {
        const os = item.officeStocks?.find((o: any) => o.officeId === query.officeId);
        effectiveStock = os ? os.stockQuantity : 0;
      }

      const isLowStock = effectiveStock <= min;
      const isOutOfStock = effectiveStock <= 0;

      const specText = item.wattsPerPanel ? `${item.wattsPerPanel}W` : '';
      const skuText = item.itemCode ? `[${item.itemCode}]` : '';
      const displayName = [item.name, specText, skuText].filter(Boolean).join(' ');

      return {
        ...item,
        displayName,
        formattedName: displayName,
        officeBreakdown,
        displayStock: effectiveStock,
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
   * Check Low Stock Alerts for Inventory Editable Users (upon visit / login)
   */
  async checkLowStockAlerts(tenantId: string, userId: string, userRoles: any[]) {
    // 1. Verify eligibility: user must have stock UPDATE authority
    const canEdit = await canUserManageStock(userId, userRoles, tenantId, 'UPDATE');
    if (!canEdit) {
      return {
        eligible: false,
        hasLowStock: false,
        totalLowStock: 0,
        outOfStockCount: 0,
        officeName: null,
        alerts: [],
      };
    }

    // 2. Fetch user context & office assignment
    const user = await prisma.user.findFirst({
      where: { id: userId, tenantId },
      include: {
        employee: {
          include: {
            office: true,
          },
        },
      },
    });

    const isSuper = await this.checkSuperAdmin(userId, userRoles, tenantId);
    const assignedOffice = user?.employee?.office || null;

    // 3. Fetch active catalog items with office stocks
    const config = await this.getSalesConfig(tenantId);
    const items = await prisma.productCatalogItem.findMany({
      where: { configId: config.id, isActive: true },
      include: {
        officeStocks: {
          include: {
            office: { select: { id: true, name: true, city: true, state: true } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    // 4. Identify low stock items based on user scope
    const alerts: any[] = [];
    let outOfStockCount = 0;

    for (const item of items) {
      const minThreshold = item.minStockLevel || 0;

      if (!isSuper && assignedOffice) {
        // Scoped to assigned office
        const os = item.officeStocks?.find((o: any) => o.officeId === assignedOffice.id);
        const currentQty = os ? os.stockQuantity : 0;
        if (currentQty <= minThreshold) {
          const isZero = currentQty <= 0;
          if (isZero) outOfStockCount++;
          alerts.push({
            id: item.id,
            name: item.name,
            itemCode: item.itemCode || 'N/A',
            category: item.category,
            unit: item.unit || 'Nos',
            currentStock: currentQty,
            minStockLevel: minThreshold,
            isOutOfStock: isZero,
            officeId: assignedOffice.id,
            officeName: assignedOffice.name,
            deficit: Math.max(1, minThreshold - currentQty),
          });
        }
      } else {
        // Super Admin or unassigned: check total stock or office breakdown
        const isZeroOverall = item.stockQuantity <= 0;
        const isLowOverall = item.stockQuantity <= minThreshold;

        if (isZeroOverall) {
          outOfStockCount++;
          alerts.push({
            id: item.id,
            name: item.name,
            itemCode: item.itemCode || 'N/A',
            category: item.category,
            unit: item.unit || 'Nos',
            currentStock: item.stockQuantity,
            minStockLevel: minThreshold,
            isOutOfStock: true,
            officeId: null,
            officeName: 'All Warehouses (Global Zero)',
            deficit: Math.max(1, minThreshold - item.stockQuantity),
          });
        } else if (isLowOverall) {
          alerts.push({
            id: item.id,
            name: item.name,
            itemCode: item.itemCode || 'N/A',
            category: item.category,
            unit: item.unit || 'Nos',
            currentStock: item.stockQuantity,
            minStockLevel: minThreshold,
            isOutOfStock: false,
            officeId: null,
            officeName: 'All Warehouses (Global Low)',
            deficit: Math.max(1, minThreshold - item.stockQuantity),
          });
        } else if (item.officeStocks && item.officeStocks.length > 0) {
          // Check if specific branch offices have run dry
          for (const os of item.officeStocks) {
            if (os.stockQuantity <= minThreshold) {
              alerts.push({
                id: item.id,
                name: item.name,
                itemCode: item.itemCode || 'N/A',
                category: item.category,
                unit: item.unit || 'Nos',
                currentStock: os.stockQuantity,
                minStockLevel: minThreshold,
                isOutOfStock: os.stockQuantity <= 0,
                officeId: os.officeId,
                officeName: os.office?.name || 'Branch Warehouse',
                deficit: Math.max(1, minThreshold - os.stockQuantity),
              });
            }
          }
        }
      }
    }

    // 5. In-App Notification Record creation (debounced)
    if (alerts.length > 0) {
      try {
        const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60 * 1000);
        const existingNotif = await prisma.notification.findFirst({
          where: {
            tenantId,
            userId,
            isRead: false,
            title: { contains: 'Low Stock Alert' },
            createdAt: { gte: fourHoursAgo },
          },
        });

        if (!existingNotif) {
          const officeLabel = (!isSuper && assignedOffice) ? assignedOffice.name : 'Warehouses';
          const sampleNames = alerts.slice(0, 3).map((a: any) => a.name).join(', ');
          const moreSuffix = alerts.length > 3 ? ` and ${alerts.length - 3} more` : '';

          await prisma.notification.create({
            data: {
              tenantId,
              userId,
              employeeId: user?.employee?.id || null,
              type: 'WARNING',
              title: `Low Stock Alert (${alerts.length} SKU${alerts.length > 1 ? 's' : ''})`,
              message: `Inventory Alert in ${officeLabel}: ${sampleNames}${moreSuffix} are below the minimum threshold. Please inward stock.`,
              link: '/dispatch/inventory?lowStockOnly=true',
            },
          });
        }
      } catch (notifErr) {
        console.error('Failed to log low-stock notification record:', notifErr);
      }
    }

    return {
      eligible: true,
      hasLowStock: alerts.length > 0,
      totalLowStock: alerts.length,
      outOfStockCount,
      officeName: (!isSuper && assignedOffice) ? assignedOffice.name : 'All Warehouses',
      alerts,
    };
  }

  /**
   * Adjust stock manually (Stock In / Stock Out) for a specific office with MANDATORY REASON
   */
  async adjustStock(
    tenantId: string,
    productId: string,
    data: {
      changeType: 'MANUAL_ADD' | 'MANUAL_DEDUCT' | 'RETURN' | 'ADJUSTMENT';
      quantity: number;
      reason: string;
      officeId?: string;
      referenceId?: string;
    },
    userId: string,
    userRoles: any[]
  ) {
    const allowed = await canUserManageStock(userId, userRoles, tenantId, 'UPDATE');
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

    // Resolve target office
    let targetOffice: any = null;
    if (data.officeId) {
      targetOffice = await prisma.office.findFirst({
        where: { id: data.officeId, company: { tenantId } },
      });
      if (!targetOffice) throw new NotFoundError('Selected office not found');
    } else {
      const user = await prisma.user.findFirst({
        where: { id: userId, tenantId },
        include: { employee: { include: { office: true } } },
      });
      targetOffice = user?.employee?.office || await prisma.office.findFirst({
        where: { company: { tenantId }, isActive: true },
        orderBy: { createdAt: 'asc' },
      });
    }

    if (!targetOffice) {
      throw new BadRequestError('No valid office configured for stock adjustment.');
    }

    return prisma.$transaction(async (tx: any) => {
      // Find or create office stock
      const officeStock = await tx.productOfficeStock.findUnique({
        where: {
          productId_officeId: {
            productId: product.id,
            officeId: targetOffice.id,
          },
        },
      });

      const previousOfficeStock = officeStock ? officeStock.stockQuantity : 0;
      let newOfficeStock = previousOfficeStock;
      let effectiveChange = qty;

      if (data.changeType === 'MANUAL_ADD' || data.changeType === 'RETURN') {
        newOfficeStock = previousOfficeStock + qty;
        effectiveChange = qty;
      } else if (data.changeType === 'MANUAL_DEDUCT') {
        newOfficeStock = Math.max(0, previousOfficeStock - qty);
        effectiveChange = -qty;
      } else if (data.changeType === 'ADJUSTMENT') {
        newOfficeStock = qty;
        effectiveChange = qty - previousOfficeStock;
      }

      const updatedOfficeStock = await tx.productOfficeStock.upsert({
        where: {
          productId_officeId: {
            productId: product.id,
            officeId: targetOffice.id,
          },
        },
        create: {
          tenantId,
          productId: product.id,
          officeId: targetOffice.id,
          stockQuantity: newOfficeStock,
        },
        update: {
          stockQuantity: newOfficeStock,
        },
      });

      // Recalculate total stock for catalog item
      const allOfficeStocks = await tx.productOfficeStock.findMany({
        where: { productId: product.id },
      });
      const totalStock = allOfficeStocks.reduce((sum: number, os: any) => sum + os.stockQuantity, 0);

      const updatedProduct = await tx.productCatalogItem.update({
        where: { id: product.id },
        data: { stockQuantity: totalStock },
      });

      const movement = await tx.itemStockMovement.create({
        data: {
          tenantId,
          productId: product.id,
          officeId: targetOffice.id,
          changeType: data.changeType,
          quantity: effectiveChange,
          previousStock: previousOfficeStock,
          newStock: newOfficeStock,
          reason: `[${targetOffice.name}] ${reason}`,
          createdById: userId,
        },
        include: {
          office: {
            select: { id: true, name: true, city: true, state: true },
          },
          createdBy: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      });

      return {
        product: updatedProduct,
        officeStock: updatedOfficeStock,
        movement,
      };
    });
  }

  /**
   * Transfer stock of a product from one office to another (Super Admin only)
   */
  async transferStock(
    tenantId: string,
    data: {
      productId: string;
      fromOfficeId: string;
      toOfficeId: string;
      quantity: number;
      reason: string;
    },
    userId: string,
    userRoles: any[]
  ) {
    const isSuper = await this.checkSuperAdmin(userId, userRoles, tenantId);
    if (!isSuper) {
      throw new UnauthorizedError('Only Super Admin can transfer stock between offices.');
    }

    if (data.fromOfficeId === data.toOfficeId) {
      throw new BadRequestError('Source office and destination office must be different.');
    }

    const qty = Math.abs(Number(data.quantity));
    if (!qty || qty <= 0) {
      throw new BadRequestError('Transfer quantity must be greater than zero.');
    }

    const [product, fromOffice, toOffice] = await Promise.all([
      prisma.productCatalogItem.findFirst({ where: { id: data.productId } }),
      prisma.office.findFirst({ where: { id: data.fromOfficeId, company: { tenantId } } }),
      prisma.office.findFirst({ where: { id: data.toOfficeId, company: { tenantId } } }),
    ]);

    if (!product) throw new NotFoundError('Product not found');
    if (!fromOffice) throw new NotFoundError('Source office not found');
    if (!toOffice) throw new NotFoundError('Destination office not found');

    return prisma.$transaction(async (tx: any) => {
      const sourceStock = await tx.productOfficeStock.findUnique({
        where: {
          productId_officeId: {
            productId: product.id,
            officeId: fromOffice.id,
          },
        },
      });

      const available = sourceStock?.stockQuantity || 0;
      if (available < qty) {
        throw new BadRequestError(
          `Insufficient stock at "${fromOffice.name}" (Available: ${available}, Transfer Request: ${qty}).`
        );
      }

      // Deduct from source office
      const newSourceStock = available - qty;
      await tx.productOfficeStock.upsert({
        where: {
          productId_officeId: {
            productId: product.id,
            officeId: fromOffice.id,
          },
        },
        create: {
          tenantId,
          productId: product.id,
          officeId: fromOffice.id,
          stockQuantity: newSourceStock,
        },
        update: {
          stockQuantity: newSourceStock,
        },
      });

      // Add to destination office
      const destStock = await tx.productOfficeStock.findUnique({
        where: {
          productId_officeId: {
            productId: product.id,
            officeId: toOffice.id,
          },
        },
      });
      const destAvailable = destStock?.stockQuantity || 0;
      const newDestStock = destAvailable + qty;
      await tx.productOfficeStock.upsert({
        where: {
          productId_officeId: {
            productId: product.id,
            officeId: toOffice.id,
          },
        },
        create: {
          tenantId,
          productId: product.id,
          officeId: toOffice.id,
          stockQuantity: newDestStock,
        },
        update: {
          stockQuantity: newDestStock,
        },
      });

      // Log movement for source deduction
      await tx.itemStockMovement.create({
        data: {
          tenantId,
          productId: product.id,
          officeId: fromOffice.id,
          toOfficeId: toOffice.id,
          changeType: 'TRANSFER',
          quantity: -qty,
          previousStock: available,
          newStock: newSourceStock,
          reason: `Stock transfer to ${toOffice.name}: ${data.reason}`,
          createdById: userId,
        },
      });

      // Log movement for destination addition
      await tx.itemStockMovement.create({
        data: {
          tenantId,
          productId: product.id,
          officeId: toOffice.id,
          changeType: 'TRANSFER',
          quantity: qty,
          previousStock: destAvailable,
          newStock: newDestStock,
          reason: `Stock transfer from ${fromOffice.name}: ${data.reason}`,
          createdById: userId,
        },
      });

      return {
        success: true,
        fromOffice: fromOffice.name,
        toOffice: toOffice.name,
        transferredQty: qty,
        newSourceStock,
        newDestStock,
      };
    });
  }

  /**
   * Transfer complete Dispatch Order from one office to another (Super Admin only)
   */
  async transferOrderOffice(
    tenantId: string,
    orderId: string,
    data: {
      toOfficeId: string;
      assignedToId?: string;
      coordinatorId?: string;
      notes?: string;
    },
    userId: string,
    userRoles: any[]
  ) {
    const isSuper = await this.checkSuperAdmin(userId, userRoles, tenantId);
    if (!isSuper) {
      const roleLevels = await getDispatchRoleLevels(tenantId);
      const user = await prisma.user.findFirst({ where: { id: userId, tenantId } });
      const userLevel = user?.dispatchRole ? roleLevels[user.dispatchRole.toUpperCase()] ?? 999 : 999;
      // Only Regional Managers (Rank 1) and Dispatch Heads (Rank 2) can transfer orders between offices
      if (userLevel > 2) {
        throw new ForbiddenError('Only Regional Managers, Dispatch Heads, and Super Admins can transfer orders between offices/godowns.');
      }
    }

    const order = await prisma.dispatchOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { quotation: true },
    });
    if (!order) throw new NotFoundError('Dispatch order not found');

    const toOffice = await prisma.office.findFirst({
      where: { id: data.toOfficeId, company: { tenantId } },
    });
    if (!toOffice) throw new NotFoundError('Destination office not found');

    const updateData: any = {
      officeId: toOffice.id,
    };

    if (data.assignedToId !== undefined) {
      updateData.assignedToId = data.assignedToId || null;
    }
    if (data.coordinatorId !== undefined) {
      updateData.coordinatorId = data.coordinatorId || null;
    }
    if (data.notes) {
      const prevNotes = order.dispatchNotes ? `${order.dispatchNotes}\n` : '';
      updateData.dispatchNotes = `${prevNotes}[Office Transferred to ${toOffice.name} on ${new Date().toLocaleDateString('en-IN')}]: ${data.notes}`;
    }

    // Also update quotation.officeId
    await prisma.quotation.update({
      where: { id: order.quotationId },
      data: { officeId: toOffice.id },
    });

    return prisma.dispatchOrder.update({
      where: { id: order.id },
      data: updateData,
      include: {
        office: true,
        assignedTo: true,
        coordinator: true,
      },
    });
  }

  /**
   * Helper: Check if user is Super Admin
   */
  async checkSuperAdmin(userId: string, userRoles: any[], tenantId: string): Promise<boolean> {
    if (userRoles?.some(isSuperRole)) {
      return true;
    }
    const user = await prisma.user.findFirst({
      where: { id: userId },
      include: { userRoles: { include: { role: true } } },
    });
    return Boolean(
      user?.userRoles?.some((ur) => isSuperRole(ur.role))
    );
  }

  /**
   * Stock Permissions Configuration (Which roles can view/update stock)
   */
  async getStockPermissions(tenantId: string) {
    return prisma.stockRolePermission.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async saveStockPermissions(
    tenantId: string,
    permissions: Array<{ roleCode: string; accessType: 'NONE' | 'VIEW' | 'UPDATE' | 'BOTH'; module?: string }>
  ) {
    const results = [];
    for (const p of permissions) {
      const saved = await prisma.stockRolePermission.upsert({
        where: {
          tenantId_roleCode_module: {
            tenantId,
            roleCode: p.roleCode.toUpperCase(),
            module: p.module || 'GLOBAL',
          },
        },
        create: {
          tenantId,
          roleCode: p.roleCode.toUpperCase(),
          accessType: p.accessType,
          module: p.module || 'GLOBAL',
        },
        update: {
          accessType: p.accessType,
        },
      });
      results.push(saved);
    }
    return results;
  }

  /**
   * Get Current User Stock Access & Assigned Office Context
   */
  async getUserStockAccess(tenantId: string, userId: string) {
    const user = await prisma.user.findFirst({
      where: { id: userId, tenantId },
      include: {
        userRoles: { include: { role: true } },
        employee: {
          include: {
            office: true,
          },
        },
      },
    });

    if (!user) return { canView: false, canUpdate: false, office: null, offices: [] };

    const isSuper = user.userRoles.some(
      (ur) => isSuperRole(ur.role)
    );

    const offices = await prisma.office.findMany({
      where: { company: { tenantId }, isActive: true },
      select: { id: true, name: true, city: true, state: true },
      orderBy: { name: 'asc' },
    });

    if (isSuper) {
      return {
        canView: true,
        canUpdate: true,
        isSuper: true,
        assignedOffice: user.employee?.office || offices[0] || null,
        offices,
      };
    }

    const roleCodes = [
      user.dispatchRole?.toUpperCase(),
      user.crmRole?.toUpperCase(),
      ...user.userRoles.map((ur) => ur.role.name.toUpperCase()),
    ].filter(Boolean) as string[];

    const permissions = await prisma.stockRolePermission.findMany({
      where: {
        tenantId,
        roleCode: { in: roleCodes },
      },
    });

    let canView = user.canManageStock || false;
    let canUpdate = user.canManageStock || false;

    for (const p of permissions) {
      if (p.accessType === 'VIEW') canView = true;
      if (p.accessType === 'UPDATE') canUpdate = true;
      if (p.accessType === 'BOTH') {
        canView = true;
        canUpdate = true;
      }
    }

    const dRole = user.dispatchRole?.toUpperCase();
    if (dRole === 'DISPATCH_HEAD' || dRole === 'DISPATCH_COORDINATOR') {
      canView = true;
      canUpdate = true;
    }

    return {
      canView,
      canUpdate,
      isSuper: false,
      assignedOffice: user.employee?.office || offices[0] || null,
      offices,
    };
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

    const deprecatedCodes = [
      'DISPATCH_MANAGER',
      'DELIVERY_AGENT',
      'dispatch_manager',
      'delivery_agent',
      'DRIVER',
      'driver',
      'DISPATCH_DRIVER',
      'dispatch_driver',
    ];

    const roles = await prisma.dispatchRoleDefinition.findMany({
      where: {
        tenantId,
        code: { notIn: deprecatedCodes },
      },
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
          isCoordinator: Boolean((data as any).isCoordinator),
          isAuditor: Boolean((data as any).isAuditor),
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
        isCoordinator: (data as any).isCoordinator !== undefined ? Boolean((data as any).isCoordinator) : role.isCoordinator,
        isAuditor: (data as any).isAuditor !== undefined ? Boolean((data as any).isAuditor) : role.isAuditor,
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
      allowedOfficeIds?: string[];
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
        ...(Array.isArray(data.allowedOfficeIds) ? { allowedOfficeIds: data.allowedOfficeIds } : {}),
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
        allowedOfficeIds: true,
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
        allowedOfficeIds: true,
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
   * Get configured designated physical stock auditors for each office/godown
   */
  async getGodownAuditors(tenantId: string) {
    const config = await this.getSalesConfig(tenantId);
    const bankDetails = (config.bankDetails as any) || {};
    const auditorsMap: Record<string, string> = bankDetails.godownAuditors || {};

    const auditorUserIds = Object.values(auditorsMap).filter(Boolean);
    const users = await prisma.user.findMany({
      where: { id: { in: auditorUserIds }, tenantId },
      select: { id: true, firstName: true, lastName: true, email: true, dispatchRole: true }
    });
    const userMap = new Map(users.map(u => [u.id, u]));

    const result: Record<string, any> = {};
    for (const [officeId, userId] of Object.entries(auditorsMap)) {
      result[officeId] = {
        auditorUserId: userId,
        user: userMap.get(userId) || null
      };
    }
    return result;
  }

  /**
   * Set designated physical stock auditor for a godown/office
   */
  async setGodownAuditor(tenantId: string, officeId: string, auditorUserId: string | null) {
    const config = await this.getSalesConfig(tenantId);
    const bankDetails = (config.bankDetails as any) || {};
    const auditorsMap: Record<string, string> = { ...(bankDetails.godownAuditors || {}) };

    if (auditorUserId) {
      auditorsMap[officeId] = auditorUserId;
    } else {
      delete auditorsMap[officeId];
    }

    await prisma.salesModuleConfig.update({
      where: { id: config.id },
      data: {
        bankDetails: {
          ...bankDetails,
          godownAuditors: auditorsMap
        }
      }
    });

    return { officeId, auditorUserId, success: true };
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
        allowedOfficeIds: true,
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
    options?: {
      isDispatchOnly?: boolean;
      dispatchRole?: string | null;
      dispatchReportsToId?: string | null;
      canManageStock?: boolean;
      allowedOfficeIds?: string[];
    }
  ) {
    const user = await prisma.user.findFirst({ where: { id: userId, tenantId } });
    if (!user) throw new NotFoundError('User not found in tenant');

    return prisma.user.update({
      where: { id: userId },
      data: {
        isDispatchUser: grant,
        ...(grant
          ? {
            ...(options?.isDispatchOnly !== undefined ? { isDispatchOnly: Boolean(options.isDispatchOnly) } : {}),
            ...(options?.dispatchRole !== undefined ? { dispatchRole: options.dispatchRole ? options.dispatchRole.trim().toUpperCase() : null } : {}),
            ...(options?.dispatchReportsToId !== undefined ? { dispatchReportsToId: options.dispatchReportsToId } : {}),
            ...(options?.canManageStock !== undefined ? { canManageStock: Boolean(options.canManageStock) } : {}),
            ...(Array.isArray(options?.allowedOfficeIds) ? { allowedOfficeIds: options.allowedOfficeIds } : {}),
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
        dispatchReportsToId: true,
        canManageStock: true,
        allowedOfficeIds: true,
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
    const unverifiedPaymentOrders = orders.filter((o: any) => !o.isPaymentVerified).length;
    const verifiedPendingAssignment = orders.filter((o: any) => o.isPaymentVerified && !o.assignedToId).length;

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
        unverifiedPaymentOrders,
        verifiedPendingAssignment,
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

  // =========================================================================
  // DAILY PHYSICAL INVENTORY AUDIT & GODOWN HEAD APPROVAL WORKFLOW
  // =========================================================================

  /**
   * Get the active daily physical inventory audit form for a godown/office
   */
  async getDailyAuditForm(tenantId: string, officeId: string, _userId: string) {
    const office = await prisma.office.findFirst({
      where: { id: officeId, company: { tenantId } },
      select: { id: true, name: true, code: true, godownAddress: true, city: true, state: true }
    });
    if (!office) throw new NotFoundError('Godown / Office location not found');

    // Get all catalog products with current stock for this office
    const products = await prisma.productCatalogItem.findMany({
      where: { config: { tenantId }, isActive: true },
      select: {
        id: true,
        itemCode: true,
        name: true,
        category: true,
        subCategory: true,
        description: true,
        wattsPerPanel: true,
        unit: true,
        sellingRate: true,
        officeStocks: {
          where: { officeId },
          select: { stockQuantity: true }
        }
      },
      orderBy: [{ category: 'asc' }, { name: 'asc' }]
    });

    // Recent dispatches in the last 7 days from this office to help explain variances
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentOrderItems = await prisma.dispatchOrderItem.findMany({
      where: {
        dispatchOrder: {
          tenantId,
          officeId,
          status: { in: ['READY_FOR_DISPATCH', 'DISPATCHED', 'DELIVERED'] },
          updatedAt: { gte: sevenDaysAgo }
        }
      },
      select: {
        productId: true,
        dispatchedQuantity: true,
        dispatchOrder: {
          select: { id: true, orderNumber: true, status: true, updatedAt: true }
        }
      }
    });

    const items = products.map((p) => {
      const stock = p.officeStocks[0]?.stockQuantity || 0;
      const matchingDispatches = recentOrderItems
        .filter((oi) => oi.productId === p.id)
        .map((oi) => ({
          orderId: oi.dispatchOrder.id,
          orderNumber: oi.dispatchOrder.orderNumber,
          quantity: oi.dispatchedQuantity,
          status: oi.dispatchOrder.status,
          date: oi.dispatchOrder.updatedAt
        }));

      const specText = (p as any).wattsPerPanel ? `${(p as any).wattsPerPanel}W` : '';
      const skuText = p.itemCode ? `[${p.itemCode}]` : '';
      const displayName = [p.name, specText, skuText].filter(Boolean).join(' ');

      return {
        productId: p.id,
        itemCode: p.itemCode,
        name: p.name,
        productName: displayName,
        displayName,
        category: p.category,
        subCategory: p.subCategory,
        unit: p.unit || 'Nos',
        systemStock: stock,
        expectedSystemStock: stock,
        recentDispatches: matchingDispatches
      };
    });

    // Check for any rejected audit in the last 48 hours to display alert flyer for the auditor
    const fortyEightHoursAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);
    const rejectedAudit = await prisma.dailyInventoryAudit.findFirst({
      where: {
        tenantId,
        officeId,
        status: 'REJECTED',
        updatedAt: { gte: fortyEightHoursAgo }
      },
      orderBy: { updatedAt: 'desc' },
      include: { reviewedBy: { select: { firstName: true, lastName: true } } }
    });

    const rejectionFlyer = rejectedAudit ? {
      auditId: rejectedAudit.id,
      auditDate: rejectedAudit.auditDate,
      rejectedAt: rejectedAudit.updatedAt,
      rejectionReason: rejectedAudit.rejectionReason,
      reviewedByName: rejectedAudit.reviewedBy
        ? `${rejectedAudit.reviewedBy.firstName} ${rejectedAudit.reviewedBy.lastName}`.trim()
        : 'Godown Head'
    } : null;

    return {
      office,
      auditDate: new Date(),
      items,
      rejectionFlyer,
      recentRejectedAudit: rejectionFlyer,
    };
  }

  /**
   * Submit Daily Physical Inventory Audit for Godown Head review
   */
  async submitDailyAudit(
    tenantId: string,
    officeId: string,
    auditorId: string,
    data: {
      notes?: string;
      items: Array<{
        productId: string;
        expectedSystemStock?: number;
        systemStock?: number;
        physicalCount: number;
        discrepancyReason?: string;
        matchedOrderNumber?: string;
        matchedOrderId?: string;
      }>;
    }
  ) {
    if (!data.items || data.items.length === 0) {
      throw new BadRequestError('At least one item physical count is required');
    }

    const productIds = data.items.map(i => i.productId);
    const officeStocks = await prisma.productOfficeStock.findMany({
      where: { officeId, productId: { in: productIds } }
    });
    const stockMap = new Map(officeStocks.map(os => [os.productId, os.stockQuantity]));

    const audit = await prisma.dailyInventoryAudit.create({
      data: {
        tenantId,
        officeId,
        auditorId,
        status: 'SUBMITTED',
        reviewNotes: data.notes || null,
        items: {
          create: data.items.map((it) => {
            const expStock = it.expectedSystemStock ?? it.systemStock ?? (stockMap.get(it.productId) || 0);
            const phys = Number(it.physicalCount || 0);
            return {
              productId: it.productId,
              expectedSystemStock: expStock,
              physicalCount: phys,
              variance: phys - expStock,
              discrepancyReason: it.discrepancyReason || null,
              matchedOrderNumber: it.matchedOrderNumber || null,
              matchedOrderId: it.matchedOrderId || null
            };
          })
        }
      },
      include: {
        items: true,
        office: true,
        auditor: { select: { id: true, firstName: true, lastName: true } }
      }
    });

    return audit;
  }

  /**
   * Get all Daily Physical Inventory Audits list
   */
  async getDailyAuditsList(
    tenantId: string,
    query?: { officeId?: string; status?: string; startDate?: string; endDate?: string }
  ) {
    const where: any = { tenantId };
    if (query?.officeId && query.officeId !== 'ALL') where.officeId = query.officeId;
    if (query?.status && query.status !== 'ALL') where.status = query.status as any;
    if (query?.startDate || query?.endDate) {
      where.auditDate = {};
      if (query.startDate) where.auditDate.gte = new Date(query.startDate);
      if (query.endDate) where.auditDate.lte = new Date(query.endDate);
    }

    const audits = await prisma.dailyInventoryAudit.findMany({
      where,
      include: {
        office: { select: { id: true, name: true, code: true, godownAddress: true } },
        auditor: { select: { id: true, firstName: true, lastName: true, email: true } },
        reviewedBy: { select: { id: true, firstName: true, lastName: true } },
        items: {
          select: {
            id: true,
            variance: true,
            discrepancyReason: true
          }
        }
      },
      orderBy: { auditDate: 'desc' }
    });

    return audits.map((a: any) => {
      const totalItems = a.items.length;
      const discrepancyCount = a.items.filter((i: any) => i.variance !== 0).length;
      const matchedCount = totalItems - discrepancyCount;
      return {
        id: a.id,
        officeId: a.officeId,
        officeName: a.office.name,
        auditDate: a.auditDate,
        status: a.status,
        auditorName: `${a.auditor.firstName} ${a.auditor.lastName}`.trim(),
        reviewedByName: a.reviewedBy ? `${a.reviewedBy.firstName} ${a.reviewedBy.lastName}`.trim() : null,
        reviewedAt: a.reviewedAt,
        rejectionReason: a.rejectionReason,
        reviewNotes: a.reviewNotes,
        totalItems,
        matchedCount,
        discrepancyCount
      };
    });
  }

  /**
   * Get full details of a specific Daily Inventory Audit
   */
  async getDailyAuditById(tenantId: string, id: string) {
    const audit = await prisma.dailyInventoryAudit.findFirst({
      where: { id, tenantId },
      include: {
        office: true,
        auditor: { select: { id: true, firstName: true, lastName: true, email: true, dispatchRole: true } },
        reviewedBy: { select: { id: true, firstName: true, lastName: true, dispatchRole: true } },
        items: {
          include: {
            product: {
              select: {
                id: true,
                itemCode: true,
                name: true,
                category: true,
                unit: true
              }
            }
          }
        }
      }
    });
    if (!audit) throw new NotFoundError('Daily audit record not found');
    return audit;
  }

  /**
   * Review Daily Physical Inventory Audit (Godown Head / Admin Approval or Rejection)
   */
  async reviewDailyAudit(
    tenantId: string,
    id: string,
    reviewerUserId: string,
    decision: 'APPROVE' | 'REJECT',
    data: { reviewNotes?: string; rejectionReason?: string }
  ) {
    const audit = await prisma.dailyInventoryAudit.findFirst({
      where: { id, tenantId },
      include: { items: true, office: true }
    });
    if (!audit) throw new NotFoundError('Daily audit record not found');
    if (audit.status !== 'SUBMITTED') {
      throw new BadRequestError(`Cannot review audit with status ${audit.status}`);
    }

    if (decision === 'REJECT') {
      const updated = await prisma.dailyInventoryAudit.update({
        where: { id },
        data: {
          status: 'REJECTED',
          reviewedById: reviewerUserId,
          reviewedAt: new Date(),
          rejectionReason: data.rejectionReason || 'Count discrepancy unverified. Please recount physical stock.',
          reviewNotes: data.reviewNotes || null
        }
      });
      return updated;
    }

    // APPROVE
    // Update real ProductOfficeStock and log stock movements for any variance items
    for (const item of audit.items) {
      if (item.variance !== 0) {
        // Upsert stock in ProductOfficeStock
        await prisma.productOfficeStock.upsert({
          where: {
            productId_officeId: {
              productId: item.productId,
              officeId: audit.officeId
            }
          },
          create: {
            tenantId,
            productId: item.productId,
            officeId: audit.officeId,
            stockQuantity: item.physicalCount
          },
          update: {
            stockQuantity: item.physicalCount
          }
        });

        // Log movement in ItemStockMovement
        await prisma.itemStockMovement.create({
          data: {
            tenantId,
            productId: item.productId,
            officeId: audit.officeId,
            changeType: item.variance > 0 ? 'MANUAL_ADD' : 'MANUAL_DEDUCT',
            quantity: Math.abs(item.variance),
            previousStock: item.expectedSystemStock,
            newStock: item.physicalCount,
            reason: `Daily physical audit approval: ${item.discrepancyReason || 'Stock adjusted to verified count'}`,
            createdById: reviewerUserId
          }
        });
      }
    }

    const updated = await prisma.dailyInventoryAudit.update({
      where: { id },
      data: {
        status: 'APPROVED',
        reviewedById: reviewerUserId,
        reviewedAt: new Date(),
        reviewNotes: data.reviewNotes || null
      }
    });

    return updated;
  }
}

export const dispatchService = new DispatchService();
