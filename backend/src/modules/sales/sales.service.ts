import { PrismaClient } from '@prisma/client';
import { inferStageType } from './sales-config.service';

const prisma = new PrismaClient();

// Helper: start/end of today in UTC aware manner
function todayRange() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

function weekRange() {
  const now = new Date();
  const start = new Date(now);
  start.setDate(now.getDate() - now.getDay());
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

export class SalesService {
  // -----------------------------------------------------
  // Contacts
  // -----------------------------------------------------
  async getContacts(tenantId: string) {
    return prisma.salesContact.findMany({
      where: { tenantId, isActive: true },
      orderBy: { createdAt: 'desc' }
    });
  }

  async getContactById(id: string, tenantId: string) {
    return prisma.salesContact.findFirst({
      where: { id, tenantId },
      include: { leads: true }
    });
  }

  async createContact(tenantId: string, data: any) {
    return prisma.salesContact.create({
      data: {
        ...data,
        tenantId
      }
    });
  }

  async updateContact(id: string, tenantId: string, data: any) {
    // Verify it belongs to tenant first (ideally)
    return prisma.salesContact.update({
      where: { id },
      data
    });
  }

  async deleteContact(id: string) {
    // Soft delete
    return prisma.salesContact.update({
      where: { id },
      data: { isActive: false }
    });
  }

  // -----------------------------------------------------
  // Leads
  // -----------------------------------------------------
  async getLeads(tenantId: string, filters?: { status?: string; stageId?: string; assignedToId?: string; priority?: string }) {
    const where: any = { tenantId };
    if (filters?.status) where.status = filters.status;
    if (filters?.stageId) where.stageId = filters.stageId;
    if (filters?.assignedToId) where.assignedToId = filters.assignedToId;
    if (filters?.priority) where.priority = filters.priority;

    return prisma.salesLead.findMany({
      where,
      include: {
        contact: true,
        assignedTo: {
          select: { id: true, firstName: true, lastName: true, email: true }
        },
        stage: true
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  async getLeadById(id: string, tenantId: string) {
    return prisma.salesLead.findFirst({
      where: { id, tenantId },
      include: {
        contact: true,
        assignedTo: {
          select: { id: true, firstName: true, lastName: true, email: true }
        },
        stage: true,
        activities: {
          include: {
            performedBy: {
              select: { id: true, firstName: true, lastName: true }
            }
          },
          orderBy: { date: 'desc' }
        },
        quotations: {
          orderBy: { createdAt: 'desc' }
        }
      }
    });
  }

  async createLead(tenantId: string, data: any) {
    let finalStageId = data.stageId;
    let finalStatus = data.status || 'OPEN';

    if (finalStageId) {
      const stage = await prisma.salesPipelineStage.findUnique({ where: { id: finalStageId } });
      if (stage) {
        if (stage.stageType === 'WON') {
          finalStatus = 'WON';
          data.closedAt = data.closedAt || new Date();
        } else if (stage.stageType === 'LOST') {
          finalStatus = 'LOST';
          data.closedAt = data.closedAt || new Date();
        } else {
          finalStatus = 'OPEN';
        }
      }
    } else {
      // Find first default stage for tenant
      const defaultStage = await prisma.salesPipelineStage.findFirst({
        where: { config: { tenantId } },
        orderBy: { order: 'asc' }
      });
      if (defaultStage) finalStageId = defaultStage.id;
    }

    return prisma.salesLead.create({
      data: {
        ...data,
        stageId: finalStageId,
        status: finalStatus,
        tenantId
      },
      include: { contact: true, stage: true, assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } } }
    });
  }

  async updateLead(id: string, tenantId: string, data: any) {
    const existing = await prisma.salesLead.findFirst({ where: { id, tenantId }, include: { stage: true } });
    if (!existing) throw new Error('Lead not found');

    const updateData = { ...data };

    // If stageId is provided and changed, synchronize status
    if (updateData.stageId !== undefined && updateData.stageId !== existing.stageId) {
      if (updateData.stageId) {
        const stage = await prisma.salesPipelineStage.findUnique({ where: { id: updateData.stageId } });
        if (stage) {
          if (stage.stageType === 'WON') {
            updateData.status = 'WON';
            updateData.closedAt = updateData.closedAt || new Date();
          } else if (stage.stageType === 'LOST') {
            updateData.status = 'LOST';
            updateData.closedAt = updateData.closedAt || new Date();
          } else {
            updateData.status = 'OPEN';
            updateData.closedAt = null;
          }
        }
      }
    } else if (updateData.status !== undefined && updateData.status !== existing.status && !updateData.stageId) {
      // If status changed without explicit stageId, auto-advance to matching stage type
      if (updateData.status === 'WON') {
        const wonStage = await prisma.salesPipelineStage.findFirst({
          where: { config: { tenantId }, stageType: 'WON' },
          orderBy: { order: 'asc' }
        });
        if (wonStage) updateData.stageId = wonStage.id;
        updateData.closedAt = updateData.closedAt || new Date();
      } else if (updateData.status === 'LOST') {
        const lostStage = await prisma.salesPipelineStage.findFirst({
          where: { config: { tenantId }, stageType: 'LOST' },
          orderBy: { order: 'asc' }
        });
        if (lostStage) updateData.stageId = lostStage.id;
        updateData.closedAt = updateData.closedAt || new Date();
      } else if (updateData.status === 'OPEN') {
        // If reopening from WON or LOST, move to first NEW or IN_PROGRESS stage
        if (existing.status === 'WON' || existing.status === 'LOST') {
          const openStage = await prisma.salesPipelineStage.findFirst({
            where: { config: { tenantId }, stageType: { in: ['NEW', 'IN_PROGRESS'] } },
            orderBy: { order: 'asc' }
          });
          if (openStage) updateData.stageId = openStage.id;
          updateData.closedAt = null;
        }
      }
    }

    return prisma.salesLead.update({
      where: { id },
      data: updateData,
      include: { contact: true, stage: true, assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } } }
    });
  }

  /**
   * Directly update a lead's stage and record a stage-transition activity note.
   */
  async updateLeadStage(id: string, tenantId: string, stageId: string, performedByUserId?: string) {
    const existing = await prisma.salesLead.findFirst({ where: { id, tenantId }, include: { stage: true } });
    if (!existing) throw new Error('Lead not found');

    const targetStage = await prisma.salesPipelineStage.findUnique({ where: { id: stageId } });
    if (!targetStage) throw new Error('Stage not found');

    const updateData: any = { stageId };
    if (targetStage.stageType === 'WON') {
      updateData.status = 'WON';
      updateData.closedAt = existing.closedAt || new Date();
    } else if (targetStage.stageType === 'LOST') {
      updateData.status = 'LOST';
      updateData.closedAt = existing.closedAt || new Date();
    } else {
      updateData.status = 'OPEN';
      updateData.closedAt = null;
    }

    const updated = await prisma.salesLead.update({
      where: { id },
      data: updateData,
      include: { contact: true, stage: true, assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } } }
    });

    if (existing.stageId !== stageId && performedByUserId) {
      const oldStageName = existing.stage?.name || 'Initial';
      await prisma.salesActivity.create({
        data: {
          leadId: id,
          performedById: performedByUserId,
          type: 'OTHER',
          date: new Date(),
          subject: `Stage updated: ${oldStageName} → ${targetStage.name}`,
          description: `Lead moved to stage "${targetStage.name}" (${targetStage.stageType}). Deal status is now ${updateData.status}.`,
          outcome: targetStage.stageType === 'WON' ? 'POSITIVE' : targetStage.stageType === 'LOST' ? 'NEGATIVE' : 'NEUTRAL',
        }
      });
    }

    return updated;
  }

  /**
   * Reassign a lead to a different user and log a history entry as a SYSTEM activity.
   */
  async assignLead(id: string, tenantId: string, assignedToId: string | null, performedByUserId: string) {
    // Fetch current lead to record old assignee in history
    const existing = await prisma.salesLead.findFirst({ where: { id, tenantId }, include: { assignedTo: { select: { firstName: true, lastName: true } } } });
    if (!existing) throw new Error('Lead not found');

    const updated = await prisma.salesLead.update({
      where: { id },
      data: { assignedToId },
      include: { contact: true, stage: true, assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } } }
    });

    // Log history as an activity of type OTHER (system note)
    const oldName = existing.assignedTo ? `${existing.assignedTo.firstName} ${existing.assignedTo.lastName}` : 'Unassigned';
    const newUser = assignedToId ? await prisma.user.findUnique({ where: { id: assignedToId }, select: { firstName: true, lastName: true } }) : null;
    const newName = newUser ? `${newUser.firstName} ${newUser.lastName}` : 'Unassigned';
    await prisma.salesActivity.create({
      data: {
        leadId: id,
        performedById: performedByUserId,
        type: 'OTHER',
        date: new Date(),
        subject: `Lead reassigned: ${oldName} → ${newName}`,
        description: `Lead was reassigned by system action.`,
        outcome: 'NEUTRAL',
      }
    });

    return updated;
  }

  // -----------------------------------------------------
  // Activities
  // -----------------------------------------------------
  async createActivity(leadId: string, userId: string, data: any) {
    return prisma.salesActivity.create({
      data: {
        ...data,
        leadId,
        performedById: userId
      },
      include: {
        performedBy: {
          select: { id: true, firstName: true, lastName: true }
        }
      }
    });
  }

  async updateActivity(id: string, data: any) {
    return prisma.salesActivity.update({
      where: { id },
      data
    });
  }

  async deleteActivity(id: string) {
    return prisma.salesActivity.delete({
      where: { id }
    });
  }

  // -----------------------------------------------------
  // Dashboard Stats
  // -----------------------------------------------------
  async getDashboardStats(tenantId: string) {
    const { start: todayStart, end: todayEnd } = todayRange();
    const { start: weekStart, end: weekEnd } = weekRange();

    const [leads, activities, quotations, stages] = await Promise.all([
      prisma.salesLead.findMany({
        where: { tenantId },
        select: { id: true, status: true, stageId: true, createdAt: true, assignedToId: true, priority: true, budgetOffered: true }
      }),
      prisma.salesActivity.findMany({
        where: { lead: { tenantId } },
        select: { id: true, type: true, date: true, nextFollowUp: true, leadId: true }
      }),
      prisma.quotation.findMany({
        where: { lead: { tenantId } },
        select: { id: true, status: true }
      }),
      prisma.salesPipelineStage.findMany({
        where: { config: { tenantId } },
        orderBy: { order: 'asc' }
      })
    ]);

    // Lead stats
    const totalLeads = leads.length;
    const openLeads = leads.filter(l => l.status === 'OPEN').length;
    const wonLeads = leads.filter(l => l.status === 'WON').length;
    const lostLeads = leads.filter(l => l.status === 'LOST').length;
    const onHoldLeads = leads.filter(l => l.status === 'ON_HOLD').length;
    const disqualifiedLeads = leads.filter(l => l.status === 'DISQUALIFIED').length;
    const urgentLeads = leads.filter(l => l.priority === 'URGENT' && l.status === 'OPEN').length;

    // Build dynamic pipeline funnel
    const pipelineFunnel = stages.map(stage => {
      const stageLeads = leads.filter(l => l.stageId === stage.id);
      const count = stageLeads.length;
      const totalValue = stageLeads.reduce((sum, l) => sum + (l.budgetOffered || 0), 0);
      const inferred = inferStageType(stage.name, stage.order);
      const resolvedStageType = (stage.stageType && stage.stageType !== 'IN_PROGRESS') ? stage.stageType : inferred;
      return {
        id: stage.id,
        name: stage.name,
        colorCode: stage.colorCode || '#3b82f6',
        stageType: resolvedStageType,
        order: stage.order,
        count,
        totalValue,
      };
    });

    // Follow-up / Meeting stats
    const now = new Date();
    const followUpsToday = activities.filter(a =>
      a.nextFollowUp &&
      new Date(a.nextFollowUp) >= todayStart &&
      new Date(a.nextFollowUp) <= todayEnd
    ).length;
    const followUpsThisWeek = activities.filter(a =>
      a.nextFollowUp &&
      new Date(a.nextFollowUp) >= weekStart &&
      new Date(a.nextFollowUp) <= weekEnd
    ).length;
    const followUpsOverdue = activities.filter(a =>
      a.nextFollowUp && new Date(a.nextFollowUp) < todayStart
    ).length;
    const meetingsToday = activities.filter(a =>
      (a.type === 'VIRTUAL_MEETING' || a.type === 'PHYSICAL_MEETING') &&
      new Date(a.date) >= todayStart &&
      new Date(a.date) <= todayEnd
    ).length;

    // Quotation stats
    const totalQuotations = quotations.length;
    const draftQuotations = quotations.filter(q => q.status === 'DRAFT').length;
    const sentQuotations = quotations.filter(q => q.status === 'SENT' || q.status === 'VIEWED').length;
    const acceptedQuotations = quotations.filter(q => q.status === 'ACCEPTED').length;
    const rejectedQuotations = quotations.filter(q => q.status === 'REJECTED').length;

    // Activities stats
    const totalActivities = activities.length;
    const activitiesToday = activities.filter(a =>
      new Date(a.date) >= todayStart && new Date(a.date) <= todayEnd
    ).length;

    return {
      leads: { total: totalLeads, open: openLeads, won: wonLeads, lost: lostLeads, onHold: onHoldLeads, disqualified: disqualifiedLeads, urgent: urgentLeads },
      pipelineFunnel,
      followUps: { today: followUpsToday, thisWeek: followUpsThisWeek, overdue: followUpsOverdue },
      meetings: { today: meetingsToday },
      quotations: { total: totalQuotations, draft: draftQuotations, sent: sentQuotations, accepted: acceptedQuotations, rejected: rejectedQuotations },
      activities: { total: totalActivities, today: activitiesToday },
    };
  }

  // -----------------------------------------------------
  // Sales Team Management (grant/revoke portal user access)
  // -----------------------------------------------------
  async getSalesTeamUsers(tenantId: string) {
    return prisma.user.findMany({
      where: {
        tenantId,
        isSalesUser: true,
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        employee: { select: { designation: { select: { name: true } }, department: { select: { name: true } } } }
      }
    });
  }

  async getAllPortalUsers(tenantId: string) {
    return prisma.user.findMany({
      where: { tenantId, isActive: true },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        isSalesUser: true,
        employee: { select: { designation: { select: { name: true } }, department: { select: { name: true } } } }
      },
      orderBy: { firstName: 'asc' }
    });
  }

  async toggleSalesUserAccess(userId: string, tenantId: string, grant: boolean) {
    // Verify user belongs to tenant
    const user = await prisma.user.findFirst({ where: { id: userId, tenantId } });
    if (!user) throw new Error('User not found in this tenant');

    return prisma.user.update({
      where: { id: userId },
      data: { isSalesUser: grant },
      select: { id: true, firstName: true, lastName: true, email: true, isSalesUser: true }
    });
  }

  // -----------------------------------------------------
  // Product Catalog / Items
  // -----------------------------------------------------
  private async getConfig(tenantId: string) {
    let config = await prisma.salesModuleConfig.findUnique({ where: { tenantId } });
    if (!config) {
      config = await prisma.salesModuleConfig.create({ data: { tenantId } });
    }
    return config;
  }

  async getProducts(tenantId: string) {
    const config = await this.getConfig(tenantId);
    return prisma.productCatalogItem.findMany({
      where: { configId: config.id, isActive: true },
      orderBy: { name: 'asc' }
    });
  }

  async createProduct(tenantId: string, data: any) {
    const config = await this.getConfig(tenantId);
    return prisma.productCatalogItem.create({
      data: {
        configId: config.id,
        itemCode: data.itemCode,
        name: data.name,
        category: data.category?.trim() || null,
        subCategory: data.subCategory?.trim() || null,
        description: data.description,
        hsnSacCode: data.hsnSacCode,
        unit: data.unit || 'Nos',
        sellingRate: Number(data.sellingRate) || 0,
        gstPercentage: Number(data.gstPercentage) || 18,
      }
    });
  }

  async updateProduct(id: string, tenantId: string, data: any) {
    const config = await this.getConfig(tenantId);
    const product = await prisma.productCatalogItem.findFirst({ where: { id, configId: config.id } });
    if (!product) throw new Error('Product item not found');

    return prisma.productCatalogItem.update({
      where: { id },
      data: {
        itemCode: data.itemCode,
        name: data.name,
        category: data.category !== undefined ? (data.category?.trim() || null) : undefined,
        subCategory: data.subCategory !== undefined ? (data.subCategory?.trim() || null) : undefined,
        description: data.description,
        hsnSacCode: data.hsnSacCode,
        unit: data.unit,
        sellingRate: data.sellingRate !== undefined ? Number(data.sellingRate) : undefined,
        gstPercentage: data.gstPercentage !== undefined ? Number(data.gstPercentage) : undefined,
        isActive: data.isActive,
      }
    });
  }

  async deleteProduct(id: string, tenantId: string) {
    const config = await this.getConfig(tenantId);
    const product = await prisma.productCatalogItem.findFirst({ where: { id, configId: config.id } });
    if (!product) throw new Error('Product item not found');

    return prisma.productCatalogItem.update({
      where: { id },
      data: { isActive: false }
    });
  }
}

export const salesService = new SalesService();

