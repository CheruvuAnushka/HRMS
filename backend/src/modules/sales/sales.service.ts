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
  async getContacts(tenantId: string, userContext?: { isSuperAdmin: boolean; userId: string }) {
    const where: any = { tenantId, isActive: true };

    if (userContext && !userContext.isSuperAdmin) {
      where.OR = [
        { createdById: userContext.userId },
        { leads: { some: { OR: [{ assignedToId: userContext.userId }, { createdById: userContext.userId }] } } }
      ];
    }

    const contacts = await prisma.salesContact.findMany({
      where,
      include: {
        createdBy: {
          select: { id: true, firstName: true, lastName: true }
        },
        leads: {
          select: {
            id: true,
            title: true,
            status: true,
            budgetOffered: true,
            stage: {
              select: { id: true, name: true, colorCode: true, stageType: true }
            },
            assignedTo: {
              select: { id: true, firstName: true, lastName: true }
            },
            activities: {
              where: { nextFollowUp: { not: null } },
              orderBy: { nextFollowUp: 'asc' },
              select: {
                id: true,
                type: true,
                subject: true,
                nextFollowUp: true,
                performedBy: {
                  select: { id: true, firstName: true, lastName: true }
                }
              }
            }
          },
          orderBy: { createdAt: 'desc' }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return contacts.map(c => {
      let upcomingFollowUp: any = null;
      for (const lead of c.leads) {
        if (lead.activities && lead.activities.length > 0) {
          for (const act of lead.activities) {
            if (act.nextFollowUp) {
              const actDate = new Date(act.nextFollowUp);
              if (!upcomingFollowUp || actDate < new Date(upcomingFollowUp.nextFollowUp)) {
                upcomingFollowUp = {
                  ...act,
                  leadId: lead.id,
                  leadTitle: lead.title
                };
              }
            }
          }
        }
      }

      return {
        ...c,
        leadCount: c.leads.length,
        upcomingFollowUp
      };
    });
  }

  async getContactById(id: string, tenantId: string) {
    return prisma.salesContact.findFirst({
      where: { id, tenantId },
      include: {
        leads: {
          include: {
            stage: true,
            assignedTo: { select: { id: true, firstName: true, lastName: true } }
          }
        },
        createdBy: { select: { id: true, firstName: true, lastName: true } }
      }
    });
  }

  async createContact(tenantId: string, data: any, userId?: string) {
    return prisma.salesContact.create({
      data: {
        ...data,
        tenantId,
        createdById: userId || data.createdById || null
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
  async getLeads(tenantId: string, filters?: { status?: string; stageId?: string; assignedToId?: string; priority?: string }, userContext?: { isSuperAdmin: boolean; userId: string }) {
    const where: any = { tenantId };
    if (filters?.status) where.status = filters.status;
    if (filters?.stageId) where.stageId = filters.stageId;
    if (filters?.assignedToId) where.assignedToId = filters.assignedToId;
    if (filters?.priority) where.priority = filters.priority;

    if (userContext && !userContext.isSuperAdmin) {
      where.OR = [
        { assignedToId: userContext.userId },
        { createdById: userContext.userId }
      ];
    }

    return prisma.salesLead.findMany({
      where,
      include: {
        contact: true,
        assignedTo: {
          select: { id: true, firstName: true, lastName: true, email: true }
        },
        createdBy: {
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
        createdBy: {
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

  async createLead(tenantId: string, data: any, userId?: string) {
    let contactId = data.contactId;

    // If contactId not provided, or newContact provided, or inline client info provided
    if (!contactId) {
      const phone = data.phone || data.newContact?.phone || '';
      const clientName = data.clientName || data.newContact?.firstName || 'Valued Client';
      const firmName = data.firmName || data.newContact?.companyName || null;
      const email = data.email || data.newContact?.email || null;
      const gstNumber = data.gstNumber || data.newContact?.gstin || null;
      const billingAddress = data.billingAddress || data.newContact?.address || null;

      // Try to find by phone if phone is provided and not empty
      let contact = null;
      if (phone && phone.trim().length > 0) {
        contact = await prisma.salesContact.findFirst({
          where: { tenantId, phone: phone.trim() }
        });
      }

      if (!contact) {
        const nameParts = clientName.trim().split(' ');
        const firstName = nameParts[0] || 'Client';
        const lastName = nameParts.slice(1).join(' ') || null;

        contact = await prisma.salesContact.create({
          data: {
            tenantId,
            firstName,
            lastName,
            companyName: firmName,
            phone: phone ? phone.trim() : 'N/A',
            email: email ? email.trim() : null,
            gstin: gstNumber ? gstNumber.trim() : null,
            address: billingAddress ? billingAddress.trim() : null,
            createdById: userId || null
          }
        });
      }
      contactId = contact.id;
    }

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

    // Clean up auxiliary fields before passing to prisma
    const {
      phone,
      email,
      newContact,
      ...leadFields
    } = data;

    // Convert coordinates and numeric values if present
    if (leadFields.siteLatitude !== undefined && leadFields.siteLatitude !== null && leadFields.siteLatitude !== '') {
      leadFields.siteLatitude = parseFloat(leadFields.siteLatitude);
    } else {
      leadFields.siteLatitude = null;
    }
    if (leadFields.siteLongitude !== undefined && leadFields.siteLongitude !== null && leadFields.siteLongitude !== '') {
      leadFields.siteLongitude = parseFloat(leadFields.siteLongitude);
    } else {
      leadFields.siteLongitude = null;
    }
    if (leadFields.siteLocationAccuracy !== undefined && leadFields.siteLocationAccuracy !== null && leadFields.siteLocationAccuracy !== '') {
      leadFields.siteLocationAccuracy = parseFloat(leadFields.siteLocationAccuracy);
    } else {
      leadFields.siteLocationAccuracy = null;
    }

    if (leadFields.sanctionedLoad !== undefined && leadFields.sanctionedLoad !== null && leadFields.sanctionedLoad !== '') {
      leadFields.sanctionedLoad = parseFloat(leadFields.sanctionedLoad);
    }
    if (leadFields.requiredCapacity !== undefined && leadFields.requiredCapacity !== null && leadFields.requiredCapacity !== '') {
      leadFields.requiredCapacity = parseFloat(leadFields.requiredCapacity);
    }
    if (leadFields.roofArea !== undefined && leadFields.roofArea !== null && leadFields.roofArea !== '') {
      leadFields.roofArea = parseFloat(leadFields.roofArea);
    }
    if (leadFields.budgetOffered !== undefined && leadFields.budgetOffered !== null && leadFields.budgetOffered !== '') {
      leadFields.budgetOffered = parseFloat(leadFields.budgetOffered);
    }
    if (leadFields.electricityBillAmount !== undefined && leadFields.electricityBillAmount !== null && leadFields.electricityBillAmount !== '') {
      leadFields.electricityBillAmount = parseFloat(leadFields.electricityBillAmount);
    }

    return prisma.salesLead.create({
      data: {
        ...leadFields,
        contactId,
        stageId: finalStageId,
        status: finalStatus,
        tenantId,
        createdById: userId || data.createdById || null
      },
      include: {
        contact: true,
        stage: true,
        assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } },
        createdBy: { select: { id: true, firstName: true, lastName: true, email: true } }
      }
    });
  }

  async updateLead(id: string, tenantId: string, data: any) {
    const existing = await prisma.salesLead.findFirst({ where: { id, tenantId }, include: { stage: true } });
    if (!existing) throw new Error('Lead not found');

    const updateData = { ...data };

    // Format coordinates if passed
    if (updateData.siteLatitude !== undefined) {
      updateData.siteLatitude = (updateData.siteLatitude !== null && updateData.siteLatitude !== '') ? parseFloat(updateData.siteLatitude) : null;
    }
    if (updateData.siteLongitude !== undefined) {
      updateData.siteLongitude = (updateData.siteLongitude !== null && updateData.siteLongitude !== '') ? parseFloat(updateData.siteLongitude) : null;
    }
    if (updateData.siteLocationAccuracy !== undefined) {
      updateData.siteLocationAccuracy = (updateData.siteLocationAccuracy !== null && updateData.siteLocationAccuracy !== '') ? parseFloat(updateData.siteLocationAccuracy) : null;
    }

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
      include: {
        contact: true,
        stage: true,
        assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } },
        createdBy: { select: { id: true, firstName: true, lastName: true, email: true } }
      }
    });
  }

  async deleteLead(id: string, tenantId: string) {
    const existing = await prisma.salesLead.findFirst({ where: { id, tenantId } });
    if (!existing) throw new Error('Lead not found');

    return prisma.salesLead.delete({
      where: { id }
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
      include: {
        contact: true,
        stage: true,
        assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } },
        createdBy: { select: { id: true, firstName: true, lastName: true, email: true } }
      }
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

  async getActivities(
    tenantId: string,
    filters?: { type?: string; outcome?: string; leadId?: string; startDate?: string; endDate?: string },
    userContext?: { isSuperAdmin: boolean; userId: string }
  ) {
    const where: any = {
      lead: { tenantId }
    };
    if (filters?.type && filters.type !== 'ALL') where.type = filters.type;
    if (filters?.outcome && filters.outcome !== 'ALL') where.outcome = filters.outcome;
    if (filters?.leadId) where.leadId = filters.leadId;
    if (filters?.startDate || filters?.endDate) {
      where.date = {};
      if (filters.startDate) where.date.gte = new Date(filters.startDate);
      if (filters.endDate) where.date.lte = new Date(filters.endDate);
    }

    if (userContext && !userContext.isSuperAdmin) {
      where.OR = [
        { performedById: userContext.userId },
        { lead: { assignedToId: userContext.userId } },
        { lead: { createdById: userContext.userId } }
      ];
    }

    return prisma.salesActivity.findMany({
      where,
      include: {
        performedBy: {
          select: { id: true, firstName: true, lastName: true, email: true }
        },
        lead: {
          select: {
            id: true,
            title: true,
            status: true,
            priority: true,
            clientName: true,
            firmName: true,
            billingAddress: true,
            deliveryAddress: true,
            siteLatitude: true,
            siteLongitude: true,
            contact: {
              select: { id: true, firstName: true, lastName: true, phone: true, companyName: true, email: true }
            },
            stage: {
              select: { id: true, name: true, colorCode: true, stageType: true }
            }
          }
        }
      },
      orderBy: { date: 'desc' }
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
  async getDashboardStats(tenantId: string, userContext?: { isSuperAdmin: boolean; userId: string }) {
    const { start: todayStart, end: todayEnd } = todayRange();
    const { start: weekStart, end: weekEnd } = weekRange();

    const leadWhere: any = { tenantId };
    const activityWhere: any = { lead: { tenantId } };
    const quotationWhere: any = { lead: { tenantId } };

    if (userContext && !userContext.isSuperAdmin) {
      leadWhere.OR = [
        { assignedToId: userContext.userId },
        { createdById: userContext.userId }
      ];
      activityWhere.lead.OR = [
        { assignedToId: userContext.userId },
        { createdById: userContext.userId }
      ];
      quotationWhere.lead.OR = [
        { assignedToId: userContext.userId },
        { createdById: userContext.userId }
      ];
    }

    const [leads, activities, quotations, stages] = await Promise.all([
      prisma.salesLead.findMany({
        where: leadWhere,
        select: { id: true, status: true, stageId: true, createdAt: true, assignedToId: true, priority: true, budgetOffered: true }
      }),
      prisma.salesActivity.findMany({
        where: activityWhere,
        include: {
          lead: {
            select: {
              id: true,
              title: true,
              clientName: true,
              firmName: true,
              status: true,
              priority: true,
              stage: { select: { id: true, name: true, colorCode: true } },
              contact: { select: { firstName: true, lastName: true, phone: true } }
            }
          },
          performedBy: {
            select: { id: true, firstName: true, lastName: true, email: true }
          }
        },
        orderBy: { nextFollowUp: 'asc' }
      }),
      prisma.quotation.findMany({
        where: quotationWhere,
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

    // Format follow-up helper
    const formatFollowUp = (a: any) => ({
      id: a.id,
      type: a.type,
      date: a.date,
      nextFollowUp: a.nextFollowUp,
      subject: a.subject,
      description: a.description,
      location: a.location,
      meetingLink: a.meetingLink,
      leadId: a.leadId,
      leadTitle: a.lead?.title || 'Untitled Lead',
      clientName: a.lead?.clientName || (a.lead?.contact ? `${a.lead.contact.firstName} ${a.lead.contact.lastName}` : 'Valued Client'),
      firmName: a.lead?.firmName || '',
      phone: a.lead?.phone || a.lead?.contact?.phone || '',
      status: a.lead?.status || 'OPEN',
      priority: a.lead?.priority || 'MEDIUM',
      stageName: a.lead?.stage?.name || 'New',
      performedBy: a.performedBy ? `${a.performedBy.firstName} ${a.performedBy.lastName}` : 'Sales Rep',
    });

    // Follow-up / Meeting stats & detailed lists
    const now = new Date();
    const todaysFollowUps = activities.filter(a =>
      a.nextFollowUp &&
      new Date(a.nextFollowUp) >= todayStart &&
      new Date(a.nextFollowUp) <= todayEnd
    );
    const followUpsToday = todaysFollowUps.length;

    const followUpsThisWeek = activities.filter(a =>
      a.nextFollowUp &&
      new Date(a.nextFollowUp) >= weekStart &&
      new Date(a.nextFollowUp) <= weekEnd
    ).length;

    const pendingFollowUps = activities.filter(a =>
      a.nextFollowUp && new Date(a.nextFollowUp) < todayStart
    );
    const followUpsOverdue = pendingFollowUps.length;

    const upcomingFollowUps = activities.filter(a =>
      a.nextFollowUp && new Date(a.nextFollowUp) > todayEnd
    ).slice(0, 15);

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
      followUps: {
        today: followUpsToday,
        thisWeek: followUpsThisWeek,
        overdue: followUpsOverdue,
        todaysList: todaysFollowUps.map(formatFollowUp),
        pendingList: pendingFollowUps.map(formatFollowUp),
        upcomingList: upcomingFollowUps.map(formatFollowUp),
      },
      meetings: { today: meetingsToday },
      quotations: { total: totalQuotations, draft: draftQuotations, sent: sentQuotations, accepted: acceptedQuotations, rejected: rejectedQuotations },
      activities: { total: totalActivities, today: activitiesToday },
    };
  }

  // -----------------------------------------------------
  // Team Performance & Field Movement Tracker (Admin Only)
  // -----------------------------------------------------
  async getTeamPerformance(tenantId: string, timeframe?: string) {
    let dateFilter: any = {};
    const now = new Date();
    if (timeframe === 'today') {
      const { start, end } = todayRange();
      dateFilter = { gte: start, lte: end };
    } else if (timeframe === 'week') {
      const { start, end } = weekRange();
      dateFilter = { gte: start, lte: end };
    } else if (timeframe === 'month') {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      dateFilter = { gte: startOfMonth, lte: endOfMonth };
    }

    const teamUsers = await prisma.user.findMany({
      where: { tenantId, isSalesUser: true },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        employee: {
          select: {
            designation: { select: { name: true } },
            department: { select: { name: true } }
          }
        }
      },
      orderBy: { firstName: 'asc' }
    });

    // Fetch all leads in this tenant
    const leadsWhere: any = { tenantId };
    if (timeframe && timeframe !== 'all' && Object.keys(dateFilter).length > 0) {
      leadsWhere.createdAt = dateFilter;
    }
    const allLeads = await prisma.salesLead.findMany({
      where: leadsWhere,
      select: {
        id: true,
        title: true,
        status: true,
        assignedToId: true,
        createdById: true,
        budgetOffered: true,
        createdAt: true,
      }
    });

    // Fetch all activities in this tenant
    const actWhere: any = { lead: { tenantId } };
    if (timeframe && timeframe !== 'all' && Object.keys(dateFilter).length > 0) {
      actWhere.date = dateFilter;
    }
    const allActivities = await prisma.salesActivity.findMany({
      where: actWhere,
      include: {
        lead: {
          select: {
            id: true,
            title: true,
            clientName: true,
            firmName: true,
            status: true,
            contact: { select: { phone: true } }
          }
        },
        performedBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          }
        }
      },
      orderBy: { date: 'desc' }
    });

    // Fetch all quotations in this tenant
    const quoteWhere: any = { lead: { tenantId } };
    if (timeframe && timeframe !== 'all' && Object.keys(dateFilter).length > 0) {
      quoteWhere.date = dateFilter;
    }
    const allQuotations = await prisma.quotation.findMany({
      where: quoteWhere,
      select: {
        id: true,
        status: true,
        grandTotal: true,
        createdById: true,
        leadId: true,
      }
    });

    // Per-rep performance scorecards
    const repScorecards = teamUsers.map(u => {
      const userLeads = allLeads.filter(l => l.assignedToId === u.id || l.createdById === u.id);
      const wonLeads = userLeads.filter(l => l.status === 'WON');
      const lostLeads = userLeads.filter(l => l.status === 'LOST');
      const openLeads = userLeads.filter(l => l.status === 'OPEN');
      const totalPipelineValue = userLeads.reduce((sum, l) => sum + (l.budgetOffered || 0), 0);
      const closedDeals = wonLeads.length + lostLeads.length;
      const conversionRate = closedDeals > 0 ? Math.round((wonLeads.length / closedDeals) * 100) : 0;

      const userActivities = allActivities.filter(a => a.performedById === u.id);
      const virtualMeetings = userActivities.filter(a => a.type === 'VIRTUAL_MEETING').length;
      const physicalMeetings = userActivities.filter(a => a.type === 'PHYSICAL_MEETING').length;
      const siteSurveys = userActivities.filter(a => a.type === 'SITE_SURVEY').length;
      const calls = userActivities.filter(a => a.type === 'PHONE_CALL' || a.type === 'FOLLOW_UP_CALL').length;
      const userQuotes = allQuotations.filter(q => q.createdById === u.id);

      return {
        user: {
          id: u.id,
          name: `${u.firstName} ${u.lastName}`,
          email: u.email,
          designation: u.employee?.designation?.name || 'Sales Representative',
          department: u.employee?.department?.name || 'Sales',
        },
        leads: {
          total: userLeads.length,
          won: wonLeads.length,
          lost: lostLeads.length,
          open: openLeads.length,
          totalValue: totalPipelineValue,
          conversionRate,
        },
        meetings: {
          total: virtualMeetings + physicalMeetings,
          virtual: virtualMeetings,
          physical: physicalMeetings,
        },
        siteSurveys,
        calls,
        quotationsCount: userQuotes.length,
        quotationsValue: userQuotes.reduce((sum, q) => sum + (q.grandTotal || 0), 0),
      };
    });

    // "Where Did They Go" - Chronological field visits & physical movement logs
    const fieldVisits = allActivities
      .filter(a => a.type === 'PHYSICAL_MEETING' || a.type === 'SITE_SURVEY' || (a.location && a.location.trim().length > 0))
      .map(a => ({
        id: a.id,
        date: a.date,
        type: a.type,
        subject: a.subject,
        description: a.description,
        outcome: a.outcome,
        location: a.location || 'Site Location Not Specified',
        meetingLink: a.meetingLink || null,
        leadId: a.leadId,
        leadTitle: a.lead?.title || 'Lead Opportunity',
        clientName: a.lead?.clientName || 'Valued Client',
        firmName: a.lead?.firmName || '',
        phone: a.lead?.contact?.phone || '',
        rep: {
          id: a.performedById,
          name: a.performedBy ? `${a.performedBy.firstName} ${a.performedBy.lastName}` : 'Sales Rep',
          email: a.performedBy?.email || '',
        }
      }));

    return {
      repScorecards,
      fieldVisits,
      totals: {
        totalReps: teamUsers.length,
        totalLeads: allLeads.length,
        totalPhysicalMeetings: allActivities.filter(a => a.type === 'PHYSICAL_MEETING').length,
        totalVirtualMeetings: allActivities.filter(a => a.type === 'VIRTUAL_MEETING').length,
        totalSiteSurveys: allActivities.filter(a => a.type === 'SITE_SURVEY').length,
      }
    };
  }

  // -----------------------------------------------------
  // Lead Notes
  // -----------------------------------------------------
  async createLeadNote(leadId: string, note: string, userId: string, tenantId: string) {
    const lead = await prisma.salesLead.findFirst({
      where: { id: leadId, tenantId },
      select: { id: true, assignedToId: true, createdById: true }
    });
    if (!lead) {
      throw new Error('Lead not found in this tenant');
    }

    return prisma.salesActivity.create({
      data: {
        leadId,
        performedById: userId,
        type: 'SYSTEM_NOTE',
        subject: 'Internal Note',
        description: note,
        outcome: 'NEUTRAL',
        date: new Date(),
      },
      include: {
        performedBy: {
          select: { id: true, firstName: true, lastName: true, email: true }
        }
      }
    });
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

