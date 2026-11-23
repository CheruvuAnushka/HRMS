import prisma from '../../config/database';
import {
  getReporteeUserIds,
  getUserTerritoryScope,
  autoFindAssigneeForDealer,
  getAssignableSalesUsers,
  resolveUserUplineChain
} from './sales-hierarchy.helper';
import { gstService } from './gst.service';
import { normalizeStateName, normalizeDistrictName } from '../../utils/india-geo';
import { getLocalDateStr } from './meeting.service';

export interface DealerFilters {
  state?: string;
  zoneId?: string;
  district?: string;
  area?: string;
  pincode?: string;
  search?: string;
  assignedToId?: string;
  fieldAssigneeId?: string; // Strictly assignedToId (executive)
  createdById?: string;
  coordinatorId?: string;
  asmId?: string;
  smId?: string;
  rmId?: string;
  gmId?: string;
  category?: string;
  isActive?: boolean | string;
  scope?: 'all' | 'my' | 'team' | 'unassigned';
  sortBy?: 'name' | 'createdAt' | 'updatedAt' | 'state' | string;
  sortOrder?: 'asc' | 'desc' | string;
  page?: number;
  limit?: number | string;
  all?: boolean | string;
  timeframe?: string; // 'today' | 'week' | 'month' | 'custom' | 'date'
  startDate?: string;
  endDate?: string;
  date?: string;
}

export interface CreateDealerInput {
  name: string;
  contactPerson?: string;
  phone: string;
  altPhone?: string;
  email?: string;
  gstin?: string;
  address?: string;
  state: string;
  district: string;
  area?: string;
  pincode?: string;
  category?: string;
  notes?: string;
  assignedToId?: string;
  coordinatorId?: string;

  // Geographic coordinates and location verification tag
  latitude?: number;
  longitude?: number;
  locationAccuracy?: number;
  locationTag?: string; // 'ORIGINAL' (Captured on site) | 'OTHER' (Somewhere else / office / remote)
  locationAddress?: string;

  // Visiting Card & Shop Photo
  visitingCardUrl?: string;
  shopPhotoUrl?: string;
}

class DealerService {
  /**
   * Helper: Build role-based scoping filter for dealers
   * - Super Admin / Admin: global visibility
   * - GM: state-level visibility + downline + created today
   * - RM: district-level visibility + downline + created today
   * - SM/Coordinator/ASM: assigned area/pincodes + downline + created today
   * - Executive: assigned to self + created today (temporary same-day access)
   */
  private async buildScopingWhere(
    tenantId: string,
    userContext: { isSuperAdmin: boolean; userId: string },
    scope?: string
  ): Promise<any> {
    if (userContext.isSuperAdmin) {
      if (scope === 'unassigned') {
        return { assignedToId: null };
      }
      return {};
    }

    const reporteeUserIds = await getReporteeUserIds(tenantId, userContext.userId);
    const territoryScope = await getUserTerritoryScope(tenantId, userContext.userId);

    if (scope === 'my') {
      return {
        OR: [
          { assignedToId: userContext.userId },
          { createdById: userContext.userId },
          { gmId: userContext.userId },
          { rmId: userContext.userId },
          { smId: userContext.userId },
          { coordinatorId: userContext.userId },
          { asmId: userContext.userId }
        ]
      };
    }
    if (scope === 'team') {
      return {
        OR: [
          { assignedToId: { in: reporteeUserIds } },
          { createdById: { in: reporteeUserIds } },
          { gmId: { in: reporteeUserIds } },
          { rmId: { in: reporteeUserIds } },
          { smId: { in: reporteeUserIds } },
          { coordinatorId: { in: reporteeUserIds } },
          { asmId: { in: reporteeUserIds } }
        ]
      };
    }

    const orConditions: any[] = [
      { assignedToId: userContext.userId },
      { createdById: userContext.userId },
      { gmId: userContext.userId },
      { rmId: userContext.userId },
      { smId: userContext.userId },
      { coordinatorId: userContext.userId },
      { asmId: userContext.userId }
    ];

    if (reporteeUserIds.length > 0) {
      orConditions.push({ assignedToId: { in: reporteeUserIds } });
      orConditions.push({ createdById: { in: reporteeUserIds } });
      orConditions.push({ gmId: { in: reporteeUserIds } });
      orConditions.push({ rmId: { in: reporteeUserIds } });
      orConditions.push({ smId: { in: reporteeUserIds } });
      orConditions.push({ coordinatorId: { in: reporteeUserIds } });
      orConditions.push({ asmId: { in: reporteeUserIds } });
    }

    if (territoryScope.wholeStates.length > 0) {
      orConditions.push({ state: { in: territoryScope.wholeStates, mode: 'insensitive' } });
    }

    if (territoryScope.districts.length > 0) {
      orConditions.push({ district: { in: territoryScope.districts, mode: 'insensitive' } });
    }

    if (territoryScope.pincodes.length > 0) {
      orConditions.push({ pincode: { in: territoryScope.pincodes } });
    }

    return { OR: orConditions };
  }

  /**
   * Get dealers with multi-criteria geographic filtering, search, and strict role hierarchy scoping
   */
  async getDealers(
    tenantId: string,
    filters: DealerFilters,
    userContext: { isSuperAdmin: boolean; userId: string }
  ) {
    const page = Math.max(1, Number(filters.page) || 1);
    const isAll = String(filters.limit).toLowerCase() === 'all' || filters.all === true || filters.all === 'true';
    const limit = isAll ? 10000 : Math.min(5000, Math.max(1, Number(filters.limit) || 250));
    const skip = isAll ? 0 : (page - 1) * limit;

    const baseScoping = await this.buildScopingWhere(tenantId, userContext, filters.scope);
    const where: any = {
      tenantId,
      ...baseScoping
    };

    if (filters.isActive !== undefined && filters.isActive !== '') {
      where.isActive = filters.isActive === 'true' || filters.isActive === true;
    }

    if (filters.state && filters.state.trim() !== '') {
      where.state = { equals: filters.state.trim(), mode: 'insensitive' };
    }

    if (filters.zoneId && filters.zoneId.trim() !== '') {
      const zone = await prisma.crmZone.findFirst({
        where: { id: filters.zoneId.trim(), tenantId, isActive: true }
      });
      if (zone && zone.districts && zone.districts.length > 0) {
        where.district = { in: zone.districts, mode: 'insensitive' };
      }
    }

    if (filters.district && filters.district.trim() !== '') {
      where.district = { equals: filters.district.trim(), mode: 'insensitive' };
    }

    if (filters.area && filters.area.trim() !== '') {
      where.area = { equals: filters.area.trim(), mode: 'insensitive' };
    }

    if (filters.pincode && filters.pincode.trim() !== '') {
      where.pincode = { contains: filters.pincode.trim() };
    }

    if (filters.category && filters.category.trim() !== '') {
      where.category = { equals: filters.category.trim(), mode: 'insensitive' };
    }

    // Filter by who created/added the dealer
    if (filters.createdById && filters.createdById.trim() !== '') {
      where.createdById = filters.createdById.trim();
    }

    // Filter by specific coordinator
    if (filters.coordinatorId && filters.coordinatorId.trim() !== '') {
      where.coordinatorId = filters.coordinatorId.trim();
    }

    // Filter by specific Area Sales Manager
    if (filters.asmId && filters.asmId.trim() !== '') {
      where.asmId = filters.asmId.trim();
    }

    // Filter by specific Sales Manager
    if (filters.smId && filters.smId.trim() !== '') {
      where.smId = filters.smId.trim();
    }

    // Filter by specific Regional Manager
    if (filters.rmId && filters.rmId.trim() !== '') {
      where.rmId = filters.rmId.trim();
    }

    // Filter by specific General Manager
    if (filters.gmId && filters.gmId.trim() !== '') {
      where.gmId = filters.gmId.trim();
    }

    // Filter strictly by ground field executive assignee
    if (filters.fieldAssigneeId && filters.fieldAssigneeId.trim() !== '') {
      where.assignedToId = filters.fieldAssigneeId.trim();
    }

    // Specific assignedToId / manager filter check across all hierarchy tiers
    if (filters.assignedToId && filters.assignedToId.trim() !== '') {
      const targetUserId = filters.assignedToId.trim();
      const targetHierarchyCondition = {
        OR: [
          { assignedToId: targetUserId },
          { gmId: targetUserId },
          { rmId: targetUserId },
          { smId: targetUserId },
          { coordinatorId: targetUserId },
          { asmId: targetUserId }
        ]
      };

      if (userContext.isSuperAdmin) {
        where.AND = [...(where.AND || []), targetHierarchyCondition];
      } else {
        const reporteeUserIds = await getReporteeUserIds(tenantId, userContext.userId);
        if (targetUserId === userContext.userId || reporteeUserIds.includes(targetUserId)) {
          where.AND = [...(where.AND || []), targetHierarchyCondition];
        } else {
          // If trying to access non-reportee dealers, scope down to none
          where.assignedToId = 'unauthorized';
        }
      }
    }

    // Timeframe / Date filter (e.g. dealers added today, this week, this month, or custom range)
    if (filters.timeframe || filters.startDate || filters.endDate || filters.date) {
      let start: Date | undefined;
      let end: Date | undefined;
      const todayStr = getLocalDateStr(new Date());

      if (filters.timeframe === 'today' || (!filters.timeframe && filters.date === todayStr)) {
        start = new Date(`${todayStr}T00:00:00.000+05:30`);
        end = new Date(`${todayStr}T23:59:59.999+05:30`);
      } else if (filters.timeframe === 'week' || filters.timeframe === '7day') {
        const now = new Date();
        const day = now.getDay();
        const diff = (day === 0 ? -6 : 1) - day;
        const monday = new Date(now);
        monday.setDate(now.getDate() + diff);
        const monStr = getLocalDateStr(monday);
        start = new Date(`${monStr}T00:00:00.000+05:30`);
        end = new Date(`${todayStr}T23:59:59.999+05:30`);
      } else if (filters.timeframe === 'month') {
        const now = new Date();
        const firstDay = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
        start = new Date(`${firstDay}T00:00:00.000+05:30`);
        end = new Date(`${todayStr}T23:59:59.999+05:30`);
      } else if (filters.date) {
        start = new Date(`${filters.date}T00:00:00.000+05:30`);
        end = new Date(`${filters.date}T23:59:59.999+05:30`);
      } else if (filters.startDate && filters.endDate) {
        start = new Date(`${filters.startDate}T00:00:00.000+05:30`);
        end = new Date(`${filters.endDate}T23:59:59.999+05:30`);
      }

      if (start && end) {
        where.createdAt = { gte: start, lte: end };
      }
    }

    if (filters.search && filters.search.trim() !== '') {
      const q = filters.search.trim();
      const searchConditions: any[] = [
        { name: { contains: q, mode: 'insensitive' } },
        { contactPerson: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q } },
        { altPhone: { contains: q } },
        { gstin: { contains: q, mode: 'insensitive' } },
        { area: { contains: q, mode: 'insensitive' } },
        { pincode: { contains: q } },
        { createdBy: { firstName: { contains: q, mode: 'insensitive' } } },
        { createdBy: { lastName: { contains: q, mode: 'insensitive' } } },
      ];

      if (where.OR) {
        where.AND = [
          { OR: where.OR },
          { OR: searchConditions }
        ];
        delete where.OR;
      } else {
        where.OR = searchConditions;
      }
    }

    const sortOrder: 'asc' | 'desc' = (filters.sortOrder?.toLowerCase() === 'desc') ? 'desc' : 'asc';
    let orderBy: any = [
      { state: 'asc' },
      { district: 'asc' },
      { area: 'asc' },
      { name: 'asc' }
    ];

    if (filters.sortBy === 'name') {
      orderBy = [{ name: sortOrder }, { id: 'asc' }];
    } else if (filters.sortBy === 'createdAt') {
      orderBy = [{ createdAt: sortOrder }, { id: 'asc' }];
    } else if (filters.sortBy === 'updatedAt') {
      orderBy = [{ updatedAt: sortOrder }, { id: 'asc' }];
    } else if (filters.sortBy === 'state') {
      orderBy = [
        { state: sortOrder },
        { district: sortOrder },
        { area: sortOrder },
        { name: 'asc' }
      ];
    }

    // Self-heal: clean up any dealer whose asmId points to an inactive or non-sales user
    const invalidAsmDealers = await prisma.dealer.findMany({
      where: {
        tenantId,
        asmId: { not: null },
        asm: {
          isSalesUser: false,
          crmRole: null
        }
      },
      select: { id: true }
    });
    if (invalidAsmDealers.length > 0) {
      await prisma.dealer.updateMany({
        where: { id: { in: invalidAsmDealers.map((d) => d.id) } },
        data: { asmId: null }
      });
    }

    // Self-heal: re-align any dealer whose asmId points to someone promoted to SM or COORDINATOR
    const misalignedAsmDealers = await prisma.dealer.findMany({
      where: {
        tenantId,
        asmId: { not: null },
        asm: {
          crmRole: { in: ['SM', 'COORDINATOR'] }
        }
      },
      select: { id: true, asmId: true, smId: true, coordinatorId: true, asm: { select: { crmRole: true } } }
    });
    for (const d of misalignedAsmDealers) {
      const uRole = d.asm?.crmRole?.toUpperCase();
      if (uRole === 'SM') {
        await prisma.dealer.update({
          where: { id: d.id },
          data: { asmId: null, ...(d.smId ? {} : { smId: d.asmId }) }
        }).catch(() => {});
      } else if (uRole === 'COORDINATOR') {
        await prisma.dealer.update({
          where: { id: d.id },
          data: { asmId: null, ...(d.coordinatorId ? {} : { coordinatorId: d.asmId }) }
        }).catch(() => {});
      }
    }

    const [total, dealers] = await Promise.all([
      prisma.dealer.count({ where }),
      prisma.dealer.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          assignedTo: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
          gm: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
          rm: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
          sm: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
          coordinator: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
          asm: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
          createdBy: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              crmRole: true,
              employee: {
                select: {
                  designation: { select: { name: true } }
                }
              }
            }
          },
          _count: {
            select: {
              meetings: true,
              quotations: true
            }
          }
        }
      })
    ]);

    return {
      dealers,
      pagination: {
        total,
        page: isAll ? 1 : page,
        limit: isAll ? total : limit,
        totalPages: isAll ? 1 : Math.ceil(total / limit)
      }
    };
  }

  /**
   * Returns distinct states, districts for a state, and areas for cascading dropdowns (role-scoped)
   */
  async getGeoHierarchy(
    tenantId: string,
    userContext?: { isSuperAdmin: boolean; userId: string }
  ) {
    const baseScoping = userContext
      ? await this.buildScopingWhere(tenantId, userContext)
      : {};

    const rawDealers = await prisma.dealer.findMany({
      where: {
        tenantId,
        isActive: true,
        ...baseScoping
      },
      select: {
        state: true,
        district: true,
        area: true,
        pincode: true
      },
      distinct: ['state', 'district', 'area']
    });

    const stateMap: Record<string, Record<string, { areas: string[]; pincodes: string[] }>> = {};

    for (const d of rawDealers) {
      const state = d.state?.trim() || 'Other';
      const district = d.district?.trim() || 'General';
      const area = d.area?.trim();
      const pincode = d.pincode?.trim();

      if (!stateMap[state]) {
        stateMap[state] = {};
      }
      if (!stateMap[state][district]) {
        stateMap[state][district] = { areas: [], pincodes: [] };
      }
      if (area && !stateMap[state][district].areas.includes(area)) {
        stateMap[state][district].areas.push(area);
      }
      if (pincode && !stateMap[state][district].pincodes.includes(pincode)) {
        stateMap[state][district].pincodes.push(pincode);
      }
    }

    const hierarchy = Object.keys(stateMap).sort().map((state) => ({
      state,
      districts: Object.keys(stateMap[state]).sort().map((district) => ({
        district,
        areas: stateMap[state][district].areas.sort(),
        pincodes: stateMap[state][district].pincodes.sort(),
      }))
    }));

    return hierarchy;
  }

  /**
   * Get single dealer with detail and meeting history
   */
  async getDealerById(id: string, tenantId: string) {
    return prisma.dealer.findFirst({
      where: { id, tenantId },
      include: {
        assignedTo: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
        gm: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
        rm: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
        sm: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
        coordinator: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
        asm: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
        createdBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            crmRole: true,
            employee: {
              select: {
                designation: { select: { name: true } }
              }
            }
          }
        },
        meetings: {
          orderBy: { scheduledDate: 'desc' },
          take: 100,
          include: {
            assignedTo: { select: { id: true, firstName: true, lastName: true } },
            scheduledBy: { select: { id: true, firstName: true, lastName: true } }
          }
        },
        quotations: {
          orderBy: { createdAt: 'desc' },
          take: 50,
          select: {
            id: true,
            quotationNumber: true,
            grandTotal: true,
            status: true,
            createdAt: true
          }
        }
      }
    });
  }

  /**
   * Create a single dealer with optional GSTIN, PIN Code, exact location coordinates, and location tag.
   * Enforces independent uniqueness for phone and GSTIN.
   */
  async createDealer(tenantId: string, data: CreateDealerInput, createdById: string, isSuperAdminParam?: boolean) {
    if (!data.name || data.name.trim() === '') {
      throw new Error('Firm / Dealer Name is mandatory.');
    }
    if (!data.phone || data.phone.trim() === '') {
      throw new Error('Contact Phone number is mandatory.');
    }
    if (!data.state || data.state.trim() === '') {
      throw new Error('State is mandatory.');
    }
    if (!data.district || data.district.trim() === '') {
      throw new Error('District is mandatory.');
    }

    // Phone format and uniqueness validation: strictly 10 digits without spaces
    const cleanPhone = (data.phone || '').replace(/\D/g, '').trim();
    if (cleanPhone.length !== 10) {
      throw new Error('Contact Phone number must be exactly 10 digits without spaces.');
    }
    const existingByPhone = await prisma.dealer.findFirst({
      where: { tenantId, phone: cleanPhone }
    });
    if (existingByPhone) {
      throw new Error(`Mobile number "${cleanPhone}" is already registered with dealer "${existingByPhone.name}".`);
    }

    // Optional GSTIN: If provided, validate 15-char format and uniqueness. If not provided, store null.
    let cleanGstin: string | null = null;
    if (data.gstin && data.gstin.trim() !== '') {
      cleanGstin = data.gstin.trim().toUpperCase();
      if (!gstService.validateFormat(cleanGstin)) {
        throw new Error(`Invalid GSTIN format: "${cleanGstin}". It must be 15 alphanumeric characters (e.g. 08AAAAA0000A1Z5).`);
      }
      const existingByGstin = await prisma.dealer.findFirst({
        where: { tenantId, gstin: cleanGstin }
      });
      if (existingByGstin) {
        throw new Error(`GSTIN "${cleanGstin}" is already registered with dealer "${existingByGstin.name}".`);
      }
    }

    if (!data.pincode || data.pincode.trim() === '') {
      throw new Error('PIN Code is mandatory when adding a dealer.');
    }
    const cleanPin = data.pincode.trim();
    if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
      throw new Error(`Invalid Indian PIN code: "${cleanPin}". It must be a 6-digit postal code.`);
    }

    // Check creator roles for permissions (Super Admin, GM, Admin)
    const creator = await prisma.user.findUnique({
      where: { id: createdById },
      select: {
        crmRole: true,
        userRoles: { select: { role: { select: { name: true } } } }
      }
    });

    const isCreatorSuperAdmin =
      Boolean(isSuperAdminParam) ||
      creator?.userRoles?.some((ur) =>
        /super\s*admin/i.test(ur.role.name) || ur.role.name === 'SUPER_ADMIN'
      );

    const isCreatorAdminOrGm =
      isCreatorSuperAdmin ||
      creator?.crmRole === 'GM' ||
      creator?.userRoles?.some((ur) =>
        ur.role.name.toLowerCase().includes('admin')
      );

    // Exact location and location tag (Original vs Somewhere else)
    const lat = data.latitude !== undefined && data.latitude !== null && (data.latitude as any) !== '' ? Number(data.latitude) : null;
    const lng = data.longitude !== undefined && data.longitude !== null && (data.longitude as any) !== '' ? Number(data.longitude) : null;

    if (!isCreatorAdminOrGm) {
      if (lat === null || lng === null || isNaN(lat) || isNaN(lng)) {
        throw new Error('Exact GPS Location (Latitude and Longitude) is required when adding a dealer.');
      }
    }

    // Mandatory image upload when not super admin: Must have storefront photo or visiting card
    if (!isCreatorSuperAdmin) {
      const hasVisitingCard = Boolean(data.visitingCardUrl && data.visitingCardUrl.trim() !== '');
      const hasShopPhoto = Boolean(data.shopPhotoUrl && data.shopPhotoUrl.trim() !== '');
      if (!hasVisitingCard && !hasShopPhoto) {
        throw new Error('Dealer photo upload is mandatory. Please upload a storefront photo or visiting card image.');
      }
    }

    // Normalize location tag: ORIGINAL or OTHER
    let locationTag = (data.locationTag || 'ORIGINAL').trim().toUpperCase();
    if (locationTag !== 'ORIGINAL' && locationTag !== 'OTHER') {
      locationTag = 'ORIGINAL';
    }

    const normState = normalizeStateName(data.state);
    const finalState = normState ? normState.name : data.state.trim();
    const finalDistrict = normalizeDistrictName(data.district, finalState) || data.district.trim();

    // Auto-assignment engine:
    // When a person creates a new dealer, assign it to the creator (or explicit assignedToId),
    // and automatically resolve and assign the entire upline hierarchy chain (ASM, SM, RM, GM).
    const targetAssigneeId = data.assignedToId || createdById;

    let finalAssignedToId: string | null = targetAssigneeId;
    let finalGmId: string | null = null;
    let finalRmId: string | null = null;
    let finalSmId: string | null = null;
    let finalCoordinatorId: string | null = data.coordinatorId || null;
    let finalAsmId: string | null = null;

    if (targetAssigneeId) {
      const chainResult = await resolveUserUplineChain(tenantId, targetAssigneeId, {
        state: finalState,
        district: finalDistrict
      });
      finalAssignedToId = chainResult.assignedToId;
      finalGmId = chainResult.gmId;
      finalRmId = chainResult.rmId;
      finalSmId = chainResult.smId;
      finalCoordinatorId = chainResult.coordinatorId || finalCoordinatorId;
      finalAsmId = chainResult.asmId;
    }

    try {
      const newDealer = await prisma.dealer.create({
        data: {
          tenantId,
          name: data.name.trim(),
          contactPerson: data.contactPerson?.trim() || null,
          phone: cleanPhone,
          altPhone: data.altPhone?.trim() || null,
          email: data.email?.trim() || null,
          gstin: cleanGstin,
          address: data.address?.trim() || null,
          state: finalState,
          district: finalDistrict,
          area: data.area?.trim() || null,
          pincode: cleanPin,
          category: data.category?.trim() || 'Dealer',
          notes: data.notes?.trim() || null,
          assignedToId: finalAssignedToId,
          gmId: finalGmId,
          rmId: finalRmId,
          smId: finalSmId,
          coordinatorId: finalCoordinatorId,
          asmId: finalAsmId,
          createdById,
          latitude: lat,
          longitude: lng,
          locationAccuracy: data.locationAccuracy ? Number(data.locationAccuracy) : null,
          locationTag,
          locationAddress: data.locationAddress?.trim() || null,
          visitingCardUrl: data.visitingCardUrl?.trim() || null,
          shopPhotoUrl: data.shopPhotoUrl?.trim() || null
        },
        include: {
          assignedTo: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
          gm: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
          rm: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
          sm: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
          coordinator: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
          asm: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } }
        }
      });

      // Requirement 2: If user added dealer with exact on-site location, auto-create completed visit & check-in
      if (lat !== null && lng !== null && !isNaN(lat) && !isNaN(lng) && locationTag === 'ORIGINAL') {
        try {
          const now = new Date();
          const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
          await prisma.dealerMeeting.create({
            data: {
              tenantId,
              dealerId: newDealer.id,
              assignedToId: createdById,
              scheduledById: createdById,
              scheduledDate: now,
              scheduledTime: timeStr,
              agenda: 'Initial Dealer Onboarding & Field Verification',
              remarks: 'Auto-verified visit created during dealer on-site onboarding',
              status: 'COMPLETED',
              completedAt: now,
              completionLatitude: lat,
              completionLongitude: lng,
              completionAccuracy: data.locationAccuracy ? Number(data.locationAccuracy) : null,
              googleMapsLink: `https://www.google.com/maps?q=${lat},${lng}`,
              meetingNotes: data.notes?.trim() || 'Dealer verified on-site at exact GPS location during onboarding.',
              outcome: 'POSITIVE'
            }
          });
        } catch (meetingErr) {
          console.error('Failed to auto-create completed dealer visit during onboarding:', meetingErr);
        }
      }

      return newDealer;
    } catch (err: any) {
      if (err.code === 'P2002') {
        const target = (err.meta?.target || []).join(' ');
        if (target.includes('phone')) {
          throw new Error(`Mobile number "${cleanPhone}" is already registered with another dealer.`);
        }
        if (target.includes('gstin') && cleanGstin) {
          throw new Error(`GSTIN "${cleanGstin}" is already registered with another dealer.`);
        }
        throw new Error('A dealer with the same mobile number or GSTIN already exists.');
      }
      throw err;
    }
  }

  /**
   * Unassign / clear assignees from dealers.
   * Mode:
   * - 'ALL' / 'CLEAR_ALL': clears assignedToId, asmId, smId, rmId, gmId (returns dealer to Unassigned Pool)
   * - 'EXECUTIVE_ONLY' / 'EXECUTIVE': clears dedicated field executive assignment; falls back to ASM/SM/RM/GM
   * - 'ASM_ONLY': clears only asmId; leaves SM, RM, GM and executive intact
   * - 'SM_ONLY': clears only smId; leaves ASM, RM, GM and executive intact
   * - 'RM_ONLY': clears only rmId; leaves GM, SM, ASM, and executive intact
   * - 'GM_ONLY': clears only gmId; leaves RM, SM, ASM, and executive intact
   * - 'ASM' / 'ASM_AND_BELOW': clears ASM & field executive; leaves SM, RM, GM
   * - 'SM' / 'SM_AND_BELOW': clears SM, ASM & field executive; leaves RM, GM
   * - 'RM' / 'RM_AND_BELOW': clears RM, SM, ASM & field executive; leaves GM
   */
  async unassignDealers(
    tenantId: string,
    dealerIds: string[],
    currentUserId: string,
    isSuperAdmin: boolean,
    mode: string = 'ALL'
  ) {
    if (!Array.isArray(dealerIds) || dealerIds.length === 0) {
      throw new Error('Please select at least one dealer to unassign.');
    }

    if (!isSuperAdmin) {
      const assignable = await getAssignableSalesUsers(tenantId, currentUserId, false);
      if (!assignable.canAssign) {
        throw new Error('Permission denied: You do not have permission to unassign dealers.');
      }
    }

    const existingDealers = await prisma.dealer.findMany({
      where: { id: { in: dealerIds }, tenantId },
      select: { id: true, gmId: true, rmId: true, smId: true, coordinatorId: true, asmId: true, assignedToId: true }
    });

    if (existingDealers.length === 0) {
      throw new Error('No matching dealers found to unassign.');
    }

    const m = (mode || 'ALL').toUpperCase();

    const updatePromises = existingDealers.map((d) => {
      let finalGmId: string | null = d.gmId;
      let finalRmId: string | null = d.rmId;
      let finalSmId: string | null = d.smId;
      let finalCoordinatorId: string | null = d.coordinatorId;
      let finalAsmId: string | null = d.asmId;
      let finalAssignedToId: string | null = d.assignedToId;

      if (m === 'ALL' || m === 'CLEAR_ALL') {
        finalGmId = null;
        finalRmId = null;
        finalSmId = null;
        finalCoordinatorId = null;
        finalAsmId = null;
        finalAssignedToId = null;
      } else if (m === 'EXECUTIVE_ONLY' || m === 'EXECUTIVE') {
        // Remove dedicated field executive; fallback to lowest active manager
        if (
          finalAssignedToId &&
          finalAssignedToId !== finalAsmId &&
          finalAssignedToId !== finalCoordinatorId &&
          finalAssignedToId !== finalSmId &&
          finalAssignedToId !== finalRmId &&
          finalAssignedToId !== finalGmId
        ) {
          finalAssignedToId = finalAsmId || finalCoordinatorId || finalSmId || finalRmId || finalGmId || null;
        }
      } else if (m === 'ASM_ONLY') {
        finalAsmId = null;
        if (finalAssignedToId === d.asmId) {
          finalAssignedToId = finalCoordinatorId || finalSmId || finalRmId || finalGmId || null;
        }
      } else if (m === 'COORDINATOR_ONLY') {
        finalCoordinatorId = null;
        if (finalAssignedToId === d.coordinatorId) {
          finalAssignedToId = finalSmId || finalRmId || finalGmId || null;
        }
      } else if (m === 'SM_ONLY') {
        finalSmId = null;
        if (finalAssignedToId === d.smId) {
          finalAssignedToId = finalRmId || finalGmId || null;
        }
      } else if (m === 'RM_ONLY') {
        finalRmId = null;
        if (finalAssignedToId === d.rmId) {
          finalAssignedToId = finalGmId || null;
        }
      } else if (m === 'GM_ONLY') {
        finalGmId = null;
        if (finalAssignedToId === d.gmId) {
          finalAssignedToId = finalRmId || finalSmId || finalCoordinatorId || finalAsmId || null;
        }
      } else if (m === 'ASM' || m === 'ASM_AND_BELOW') {
        finalAsmId = null;
        finalAssignedToId = finalCoordinatorId || finalSmId || finalRmId || finalGmId || null;
      } else if (m === 'COORDINATOR' || m === 'COORDINATOR_AND_BELOW') {
        finalCoordinatorId = null;
        finalAsmId = null;
        finalAssignedToId = finalSmId || finalRmId || finalGmId || null;
      } else if (m === 'SM' || m === 'SM_AND_BELOW') {
        finalSmId = null;
        finalCoordinatorId = null;
        finalAsmId = null;
        finalAssignedToId = finalRmId || finalGmId || null;
      } else if (m === 'RM' || m === 'RM_AND_BELOW') {
        finalRmId = null;
        finalSmId = null;
        finalCoordinatorId = null;
        finalAsmId = null;
        finalAssignedToId = finalGmId || null;
      } else {
        // Default fallback to Clear All
        finalGmId = null;
        finalRmId = null;
        finalSmId = null;
        finalCoordinatorId = null;
        finalAsmId = null;
        finalAssignedToId = null;
      }

      return prisma.dealer.update({
        where: { id: d.id },
        data: {
          gmId: finalGmId,
          rmId: finalRmId,
          smId: finalSmId,
          coordinatorId: finalCoordinatorId,
          asmId: finalAsmId,
          assignedToId: finalAssignedToId
        }
      });
    });

    await Promise.all(updatePromises);

    const modeLabels: Record<string, string> = {
      ALL: 'moved to Unassigned Pool (all hierarchy cleared)',
      CLEAR_ALL: 'moved to Unassigned Pool (all hierarchy cleared)',
      EXECUTIVE_ONLY: 'Field Executive removed',
      EXECUTIVE: 'Field Executive removed',
      ASM_ONLY: 'ASM removed (Coordinator/SM/RM/GM and executive preserved)',
      COORDINATOR_ONLY: 'Coordinator removed',
      SM_ONLY: 'SM removed (RM/GM and downline preserved)',
      RM_ONLY: 'RM removed (GM and downline preserved)',
      GM_ONLY: 'GM removed (downline preserved)',
      ASM_AND_BELOW: 'ASM & Executive removed',
      ASM: 'ASM & Executive removed',
      COORDINATOR_AND_BELOW: 'Coordinator & downline removed',
      COORDINATOR: 'Coordinator & downline removed',
      SM_AND_BELOW: 'SM & below removed',
      SM: 'SM & below removed',
      RM_AND_BELOW: 'RM & below removed',
      RM: 'RM & below removed'
    };

    return {
      updatedCount: existingDealers.length,
      mode: m,
      message: `Successfully unassigned ${existingDealers.length} dealer(s) (${modeLabels[m] || m}).`
    };
  }

  /**
   * Assign dealers across the sales hierarchy:
   * When an Admin assigns a dealer to GM, GM is saved.
   * When GM assigns to RM, RM is saved while preserving GM.
   * When RM assigns to SM, SM is saved while preserving GM and RM.
   * When SM assigns to an Executive (lowest person), Executive is saved as active field rep,
   * while GM, RM, SM, and ASM remain intact and fully visible!
   */
  async assignDealers(
    tenantId: string,
    dealerIds: string[],
    targetUserId: string,
    currentUserId: string,
    isSuperAdmin: boolean,
    targetRoleOverride?: string
  ) {
    if (!Array.isArray(dealerIds) || dealerIds.length === 0) {
      throw new Error('Please select at least one dealer to assign.');
    }

    // Support explicit unassignment through assignDealers endpoint
    const cleanTarget = String(targetUserId || '').trim().toLowerCase();
    if (cleanTarget === 'unassign' || cleanTarget === 'none' || cleanTarget === 'clear' || cleanTarget === '') {
      const mode = (targetRoleOverride?.toUpperCase() as any) || 'ALL';
      return this.unassignDealers(tenantId, dealerIds, currentUserId, isSuperAdmin, mode);
    }

    // Verify target user exists and is active
    const targetUser = await prisma.user.findFirst({
      where: { id: targetUserId, tenantId, isActive: true },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        isSalesUser: true,
        crmRole: true,
        crmReportsToId: true
      }
    });

    if (!targetUser) {
      throw new Error('The selected sales representative could not be found or is inactive.');
    }

    const currentUser = await prisma.user.findFirst({
      where: { id: currentUserId, tenantId },
      select: { id: true, crmRole: true }
    });

    if (!isSuperAdmin) {
      const assignable = await getAssignableSalesUsers(tenantId, currentUserId, false);
      const allowedTargetIds = assignable.users.map((u) => u.id);
      if (!allowedTargetIds.includes(targetUserId)) {
        throw new Error('Permission denied: You can only assign dealers to subordinates within your sales hierarchy or territory downline.');
      }
    }

    const effectiveRole = targetRoleOverride || targetUser.crmRole || 'EXECUTIVE';

    // Resolve target user's full upline hierarchy chain (Executive -> ASM -> SM -> RM -> GM)
    const hierarchy = await resolveUserUplineChain(tenantId, targetUserId);

    // If current logged-in manager is higher up, ensure their tier is honored
    if (currentUser?.crmRole === 'GM' && !hierarchy.gmId) hierarchy.gmId = currentUser.id;
    if (currentUser?.crmRole === 'RM' && !hierarchy.rmId) hierarchy.rmId = currentUser.id;
    if (currentUser?.crmRole === 'SM' && !hierarchy.smId) hierarchy.smId = currentUser.id;
    if (currentUser?.crmRole === 'COORDINATOR' && !hierarchy.coordinatorId) hierarchy.coordinatorId = currentUser.id;
    if (currentUser?.crmRole === 'ASM' && !hierarchy.asmId) hierarchy.asmId = currentUser.id;

    // Fetch existing dealers to assign
    const existingDealers = await prisma.dealer.findMany({
      where: { id: { in: dealerIds }, tenantId },
      select: { id: true, state: true, district: true, gmId: true, rmId: true, smId: true, coordinatorId: true, asmId: true, assignedToId: true }
    });

    const stateTerritories = await prisma.crmTerritoryAssignment.findMany({
      where: {
        tenantId,
        state: { in: existingDealers.map((d) => d.state).filter(Boolean) }
      },
      include: {
        user: { select: { id: true, crmRole: true } }
      }
    });

    // Update each dealer while auto-linking all levels of the sales hierarchy
    const updatePromises = existingDealers.map((d) => {
      let finalGmId = hierarchy.gmId;
      let finalRmId = hierarchy.rmId;
      let finalSmId = hierarchy.smId;
      let finalCoordinatorId = hierarchy.coordinatorId;
      let finalAsmId = hierarchy.asmId;
      const finalAssignedToId = hierarchy.assignedToId;

      // Territory fallbacks if GM or RM are not present in personal upline
      if (!finalGmId && d.state) {
        const stateGm = stateTerritories.find(
          (t) => t.state.toLowerCase() === d.state.toLowerCase() && t.user?.crmRole === 'GM'
        );
        if (stateGm) finalGmId = stateGm.user.id;
      }
      if (!finalRmId && d.state) {
        const stateRm = stateTerritories.find(
          (t) => t.state.toLowerCase() === d.state.toLowerCase() && t.user?.crmRole === 'RM'
        );
        if (stateRm) finalRmId = stateRm.user.id;
      }

      return prisma.dealer.update({
        where: { id: d.id },
        data: {
          gmId: finalGmId,
          rmId: finalRmId,
          smId: finalSmId,
          coordinatorId: finalCoordinatorId,
          asmId: finalAsmId,
          assignedToId: finalAssignedToId
        }
      });
    });

    await Promise.all(updatePromises);

    return {
      updatedCount: existingDealers.length,
      targetUser: {
        id: targetUser.id,
        name: `${targetUser.firstName} ${targetUser.lastName}`.trim(),
        email: targetUser.email,
        crmRole: effectiveRole
      },
      hierarchyChain: hierarchy,
      message: `Successfully assigned ${existingDealers.length} dealer(s) to ${targetUser.firstName} ${targetUser.lastName} (${effectiveRole}) with full upline chain auto-linked.`
    };
  }

  /**
   * Get resolved hierarchy chain preview for a sales representative
   */
  async getHierarchyChain(tenantId: string, userId: string) {
    return resolveUserUplineChain(tenantId, userId);
  }

  /**
   * Bulk import dealers from parsed spreadsheet/JSON rows
   */
  async bulkImportDealers(
    tenantId: string,
    rows: Array<Record<string, any>>,
    createdById: string,
    defaultAssignedToId?: string
  ) {
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error('No dealer data provided for import.');
    }

    let createdCount = 0;
    let updatedCount = 0;
    const errors: Array<{ rowNumber: number; reason: string; data?: any }> = [];

    const targetAssigneeId = defaultAssignedToId || createdById;
    let bulkGmId: string | null = null;
    let bulkRmId: string | null = null;
    let bulkSmId: string | null = null;
    let bulkCoordinatorId: string | null = null;
    let bulkAsmId: string | null = null;
    let bulkAssignedToId: string | null = targetAssigneeId;

    if (targetAssigneeId) {
      const chain = await resolveUserUplineChain(tenantId, targetAssigneeId);
      bulkAssignedToId = chain.assignedToId;
      bulkGmId = chain.gmId;
      bulkRmId = chain.rmId;
      bulkSmId = chain.smId;
      bulkCoordinatorId = chain.coordinatorId;
      bulkAsmId = chain.asmId;
    }

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNumber = i + 1;

      const name = String(row.name || row.firmName || row['Firm Name'] || row['Dealer Name'] || '').trim();
      const phone = String(row.phone || row.mobile || row['Mobile'] || row['Phone'] || row['Contact Number'] || '').trim();
      const rawState = String(row.state || row['State'] || 'Rajasthan').trim();
      const rawDistrict = String(row.district || row.city || row['District'] || row['City'] || '').trim();
      const normState = normalizeStateName(rawState);
      const state = normState ? normState.name : rawState;
      const district = normalizeDistrictName(rawDistrict, state);
      const area = String(row.area || row.tehsil || row.taluk || row['Area'] || row['Tehsil'] || '').trim();
      const pincode = String(row.pincode || row.zip || row['Pincode'] || row['Pin Code'] || '').trim();
      const contactPerson = String(row.contactPerson || row['Contact Person'] || row['Person'] || '').trim();
      const gstin = String(row.gstin || row.gst || row['GSTIN'] || row['GST'] || '').trim();
      const address = String(row.address || row['Address'] || '').trim();
      const email = String(row.email || row['Email'] || '').trim();
      const category = String(row.category || row['Category'] || row['Type'] || 'Dealer').trim();
      const notes = String(row.notes || row['Notes'] || row['Remarks'] || '').trim();
      const lat = row.latitude || row.lat ? Number(row.latitude || row.lat) : null;
      const lng = row.longitude || row.lng || row.long ? Number(row.longitude || row.lng || row.long) : null;
      const locationTag = String(row.locationTag || 'ORIGINAL').trim().toUpperCase();

      if (!name || !phone) {
        errors.push({
          rowNumber,
          reason: 'Missing required Firm Name or Phone number',
          data: { name, phone }
        });
        continue;
      }

      if (!district) {
        errors.push({
          rowNumber,
          reason: 'Missing required District',
          data: { name, phone }
        });
        continue;
      }

      try {
        const existing = await prisma.dealer.findFirst({
          where: { tenantId, phone }
        });

        if (existing) {
          await prisma.dealer.update({
            where: { id: existing.id },
            data: {
              name,
              contactPerson: contactPerson || existing.contactPerson,
              state: state || existing.state,
              district: district || existing.district,
              area: area || existing.area,
              pincode: pincode || existing.pincode,
              gstin: gstin || existing.gstin,
              address: address || existing.address,
              email: email || existing.email,
              category: category || existing.category,
              notes: notes ? `${existing.notes ? existing.notes + ' | ' : ''}${notes}` : existing.notes,
              assignedToId: defaultAssignedToId || existing.assignedToId,
              latitude: lat ?? existing.latitude,
              longitude: lng ?? existing.longitude,
              locationTag: locationTag || existing.locationTag
            }
          });
          updatedCount++;
        } else {
          await prisma.dealer.create({
            data: {
              tenantId,
              name,
              contactPerson: contactPerson || null,
              phone,
              state,
              district,
              area: area || null,
              pincode: pincode || null,
              gstin: gstin || null,
              address: address || null,
              email: email || null,
              category: category || 'Dealer',
              notes: notes || null,
              createdById,
              assignedToId: bulkAssignedToId,
              gmId: bulkGmId,
              rmId: bulkRmId,
              smId: bulkSmId,
              coordinatorId: bulkCoordinatorId,
              asmId: bulkAsmId,
              latitude: lat,
              longitude: lng,
              locationTag: locationTag === 'OTHER' ? 'OTHER' : 'ORIGINAL'
            }
          });
          createdCount++;
        }
      } catch (err: any) {
        errors.push({
          rowNumber,
          reason: err.message || 'Database error during insertion',
          data: { name, phone }
        });
      }
    }

    return {
      totalProcessed: rows.length,
      createdCount,
      updatedCount,
      errorsCount: errors.length,
      errors: errors.slice(0, 50)
    };
  }

  /**
   * Check whether a phone number or GSTIN is already registered to a dealer in the tenant.
   * Can be used for early validation as user types or on blur.
   */
  async checkDuplicate(
    tenantId: string,
    params: { phone?: string; gstin?: string; excludeDealerId?: string }
  ) {
    let phoneError: string | null = null;
    let gstinError: string | null = null;
    let existingDealer: any = null;

    if (params.phone && params.phone.trim() !== '') {
      const cleanPhone = params.phone.trim();
      const wherePhone: any = { tenantId, phone: cleanPhone };
      if (params.excludeDealerId) {
        wherePhone.id = { not: params.excludeDealerId };
      }
      const duplicatePhone = await prisma.dealer.findFirst({
        where: wherePhone,
        select: { id: true, name: true, phone: true, gstin: true }
      });
      if (duplicatePhone) {
        phoneError = `Mobile number "${cleanPhone}" is already registered with dealer "${duplicatePhone.name}".`;
        existingDealer = duplicatePhone;
      }
    }

    if (params.gstin && params.gstin.trim() !== '') {
      const cleanGstin = params.gstin.trim().toUpperCase();
      const whereGstin: any = { tenantId, gstin: cleanGstin };
      if (params.excludeDealerId) {
        whereGstin.id = { not: params.excludeDealerId };
      }
      const duplicateGstin = await prisma.dealer.findFirst({
        where: whereGstin,
        select: { id: true, name: true, phone: true, gstin: true }
      });
      if (duplicateGstin) {
        gstinError = `GSTIN "${cleanGstin}" is already registered with dealer "${duplicateGstin.name}".`;
        if (!existingDealer) {
          existingDealer = duplicateGstin;
        }
      }
    }

    return {
      isDuplicate: Boolean(phoneError || gstinError),
      phoneError,
      gstinError,
      existingDealer
    };
  }

  /**
   * Update dealer details
   */
  async updateDealer(id: string, tenantId: string, data: Partial<CreateDealerInput>) {
    const updateData: any = { ...data };
    delete updateData.id;
    delete updateData.tenantId;

    if (updateData.phone !== undefined) {
      const cleanPhone = updateData.phone.trim();
      if (!cleanPhone) {
        throw new Error('Contact Phone number cannot be empty.');
      }
      const existingByPhone = await prisma.dealer.findFirst({
        where: { tenantId, phone: cleanPhone, id: { not: id } }
      });
      if (existingByPhone) {
        throw new Error(`Mobile number "${cleanPhone}" is already registered with dealer "${existingByPhone.name}".`);
      }
      updateData.phone = cleanPhone;
    }

    if (updateData.gstin !== undefined) {
      if (updateData.gstin && updateData.gstin.trim() !== '') {
        const cleanGstin = updateData.gstin.trim().toUpperCase();
        if (!gstService.validateFormat(cleanGstin)) {
          throw new Error(`Invalid GSTIN format: "${cleanGstin}". It must be 15 alphanumeric characters (e.g. 08AAAAA0000A1Z5).`);
        }
        const existingByGstin = await prisma.dealer.findFirst({
          where: { tenantId, gstin: cleanGstin, id: { not: id } }
        });
        if (existingByGstin) {
          throw new Error(`GSTIN "${cleanGstin}" is already registered with dealer "${existingByGstin.name}".`);
        }
        updateData.gstin = cleanGstin;
      } else {
        updateData.gstin = null;
      }
    }

    if (updateData.pincode !== undefined) {
      const cleanPin = updateData.pincode.trim();
      if (cleanPin && !/^[1-9][0-9]{5}$/.test(cleanPin)) {
        throw new Error(`Invalid Indian PIN code: "${cleanPin}". It must be a 6-digit postal code.`);
      }
      updateData.pincode = cleanPin || null;
    }

    if (updateData.state !== undefined) {
      const normState = normalizeStateName(updateData.state);
      updateData.state = normState ? normState.name : (updateData.state ? updateData.state.trim() : updateData.state);
    }

    if (updateData.district !== undefined) {
      let stateForDist = updateData.state;
      if (!stateForDist) {
        const currentDealer = await prisma.dealer.findUnique({ where: { id }, select: { state: true } });
        stateForDist = currentDealer?.state;
      }
      updateData.district = normalizeDistrictName(updateData.district, stateForDist);
    }

    if (updateData.locationTag) {
      updateData.locationTag = updateData.locationTag.trim().toUpperCase() === 'OTHER' ? 'OTHER' : 'ORIGINAL';
    }
    if (updateData.visitingCardUrl !== undefined) {
      updateData.visitingCardUrl = updateData.visitingCardUrl ? updateData.visitingCardUrl.trim() : null;
    }
    if (updateData.shopPhotoUrl !== undefined) {
      updateData.shopPhotoUrl = updateData.shopPhotoUrl ? updateData.shopPhotoUrl.trim() : null;
    }

    try {
      return await prisma.dealer.update({
        where: { id },
        data: updateData,
        include: {
          assignedTo: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
          gm: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
          rm: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
          sm: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
          coordinator: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
          asm: { select: { id: true, firstName: true, lastName: true, crmRole: true } }
        }
      });
    } catch (err: any) {
      if (err.code === 'P2002') {
        const target = (err.meta?.target || []).join(' ');
        if (target.includes('phone')) {
          throw new Error('Mobile number is already registered with another dealer.');
        }
        if (target.includes('gstin')) {
          throw new Error('GSTIN is already registered with another dealer.');
        }
        throw new Error('A dealer with the same mobile number or GSTIN already exists.');
      }
      throw err;
    }
  }

  /**
   * Delete dealer (Super Admin only)
   */
  async deleteDealer(id: string, tenantId: string) {
    const existing = await prisma.dealer.findFirst({
      where: { id, tenantId }
    });
    if (!existing) {
      throw new Error('Dealer not found or does not belong to this tenant');
    }
    return prisma.dealer.delete({
      where: { id }
    });
  }
}

export const dealerService = new DealerService();
