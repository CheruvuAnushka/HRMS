import prisma from '../../config/database';

export interface DealerFilters {
  state?: string;
  district?: string;
  area?: string;
  pincode?: string;
  search?: string;
  assignedToId?: string;
  category?: string;
  isActive?: boolean | string;
  page?: number;
  limit?: number;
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
}

class DealerService {
  /**
   * Get dealers with multi-criteria geographic filtering and search
   */
  async getDealers(
    tenantId: string,
    filters: DealerFilters,
    userContext: { isSuperAdmin: boolean; userId: string }
  ) {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(filters.limit) || 100)); // Default generous limit for area selection
    const skip = (page - 1) * limit;

    const where: any = { tenantId };

    if (filters.isActive !== undefined && filters.isActive !== '') {
      where.isActive = filters.isActive === 'true' || filters.isActive === true;
    }

    if (filters.state && filters.state.trim() !== '') {
      where.state = { equals: filters.state.trim(), mode: 'insensitive' };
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

    if (filters.assignedToId && filters.assignedToId.trim() !== '') {
      where.assignedToId = filters.assignedToId.trim();
    }

    if (filters.search && filters.search.trim() !== '') {
      const q = filters.search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { contactPerson: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q } },
        { altPhone: { contains: q } },
        { gstin: { contains: q, mode: 'insensitive' } },
        { area: { contains: q, mode: 'insensitive' } },
        { pincode: { contains: q } },
      ];
    }

    const [total, dealers] = await Promise.all([
      prisma.dealer.count({ where }),
      prisma.dealer.findMany({
        where,
        skip,
        take: limit,
        orderBy: [
          { state: 'asc' },
          { district: 'asc' },
          { area: 'asc' },
          { name: 'asc' }
        ],
        include: {
          assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } },
          createdBy: { select: { id: true, firstName: true, lastName: true } },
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
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    };
  }

  /**
   * Returns distinct states, districts for a state, and areas for cascading dropdowns
   */
  async getGeoHierarchy(tenantId: string) {
    const rawDealers = await prisma.dealer.findMany({
      where: { tenantId, isActive: true },
      select: {
        state: true,
        district: true,
        area: true,
        pincode: true
      },
      distinct: ['state', 'district', 'area']
    });

    // Build hierarchy map: State -> Set of Districts -> { areas: string[], pincodes: string[] }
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

    // Convert to sorted structured array for front-end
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
        assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } },
        createdBy: { select: { id: true, firstName: true, lastName: true } },
        meetings: {
          orderBy: { scheduledDate: 'desc' },
          take: 10,
          include: {
            assignedTo: { select: { id: true, firstName: true, lastName: true } },
            scheduledBy: { select: { id: true, firstName: true, lastName: true } }
          }
        },
        quotations: {
          orderBy: { createdAt: 'desc' },
          take: 5,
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
   * Create a single dealer
   */
  async createDealer(tenantId: string, data: CreateDealerInput, createdById: string) {
    if (!data.name || !data.phone || !data.state || !data.district) {
      throw new Error('Dealer Firm Name, Phone, State, and District are mandatory.');
    }

    return prisma.dealer.create({
      data: {
        tenantId,
        name: data.name.trim(),
        contactPerson: data.contactPerson?.trim() || null,
        phone: data.phone.trim(),
        altPhone: data.altPhone?.trim() || null,
        email: data.email?.trim() || null,
        gstin: data.gstin?.trim() || null,
        address: data.address?.trim() || null,
        state: data.state.trim(),
        district: data.district.trim(),
        area: data.area?.trim() || null,
        pincode: data.pincode?.trim() || null,
        category: data.category?.trim() || 'Dealer',
        notes: data.notes?.trim() || null,
        assignedToId: data.assignedToId || null,
        createdById
      },
      include: {
        assignedTo: { select: { id: true, firstName: true, lastName: true } }
      }
    });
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

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNumber = i + 1;

      // Extract and clean fields from flexible column names
      const name = String(row.name || row.firmName || row['Firm Name'] || row['Dealer Name'] || '').trim();
      const phone = String(row.phone || row.mobile || row['Mobile'] || row['Phone'] || row['Contact Number'] || '').trim();
      const state = String(row.state || row['State'] || 'Rajasthan').trim();
      const district = String(row.district || row.city || row['District'] || row['City'] || '').trim();
      const area = String(row.area || row.tehsil || row.taluk || row['Area'] || row['Tehsil'] || '').trim();
      const pincode = String(row.pincode || row.zip || row['Pincode'] || row['Pin Code'] || '').trim();
      const contactPerson = String(row.contactPerson || row['Contact Person'] || row['Person'] || '').trim();
      const gstin = String(row.gstin || row.gst || row['GSTIN'] || row['GST'] || '').trim();
      const address = String(row.address || row['Address'] || '').trim();
      const email = String(row.email || row['Email'] || '').trim();
      const category = String(row.category || row['Category'] || row['Type'] || 'Dealer').trim();
      const notes = String(row.notes || row['Notes'] || row['Remarks'] || '').trim();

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
        // Upsert by phone + tenantId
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
              assignedToId: defaultAssignedToId || existing.assignedToId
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
              assignedToId: defaultAssignedToId || null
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
      errors: errors.slice(0, 50) // Return first 50 errors
    };
  }

  /**
   * Update dealer details
   */
  async updateDealer(id: string, tenantId: string, data: Partial<CreateDealerInput>) {
    const updateData: any = { ...data };
    delete updateData.id;
    delete updateData.tenantId;

    return prisma.dealer.update({
      where: { id },
      data: updateData,
      include: {
        assignedTo: { select: { id: true, firstName: true, lastName: true } }
      }
    });
  }

  /**
   * Delete dealer (Super Admin only)
   */
  async deleteDealer(id: string, tenantId: string) {
    return prisma.dealer.delete({
      where: { id }
    });
  }
}

export const dealerService = new DealerService();
