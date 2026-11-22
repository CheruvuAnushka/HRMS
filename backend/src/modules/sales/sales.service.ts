import { PrismaClient } from '@prisma/client';
import { getReporteeUserIds, getCrmDownlineUserIds, getUserTerritoryScope, ensureDefaultCrmRoles, getCrmRoleLevels } from './sales-hierarchy.helper';
import { normalizeStateName, normalizeDistrictName } from '../../utils/india-geo';

const prisma = new PrismaClient();

// Helper: start/end of today in UTC aware manner (IST)
function getISTBoundary(date: Date, isStart: boolean): Date {
  const istFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const istDateStr = istFormatter.format(date);
  return new Date(`${istDateStr}T${isStart ? '00:00:00' : '23:59:59.999'}+05:30`);
}

function todayRange() {
  const now = new Date();
  const start = getISTBoundary(now, true);
  const end = getISTBoundary(now, false);
  return { start, end };
}

function weekRange() {
  const now = new Date();
  const start = new Date(now);
  start.setDate(now.getDate() - now.getDay());
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { 
    start: getISTBoundary(start, true), 
    end: getISTBoundary(end, false) 
  };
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
  async getLeads(tenantId: string, filters?: { status?: string; assignedToId?: string; priority?: string }, userContext?: { isSuperAdmin: boolean; userId: string }) {
    const where: any = { tenantId };
    if (filters?.status) where.status = filters.status;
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
        }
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

    let finalStatus = data.status || 'OPEN';
    if (finalStatus === 'WON' || finalStatus === 'LOST') {
      data.closedAt = data.closedAt || new Date();
    }

    // Clean up auxiliary fields before passing to prisma
    const {
      phone,
      email,
      newContact,
      stageId,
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
        status: finalStatus,
        tenantId,
        createdById: userId || data.createdById || null
      },
      include: {
        contact: true,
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

    if (updateData.status) {
      if (updateData.status === 'WON' || updateData.status === 'LOST') {
        updateData.closedAt = updateData.closedAt || new Date();
      } else if (updateData.status === 'OPEN') {
        updateData.closedAt = null;
      }
    }
    delete updateData.stageId;

    return prisma.salesLead.update({
      where: { id },
      data: updateData,
      include: {
        contact: true,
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
   * Directly update a lead's status and record an activity note.
   */
  async updateLeadStatus(id: string, tenantId: string, status: any, performedByUserId?: string) {
    const existing = await prisma.salesLead.findFirst({ where: { id, tenantId } });
    if (!existing) throw new Error('Lead not found');

    const updateData: any = { status };
    if (status === 'WON' || status === 'LOST') {
      updateData.closedAt = existing.closedAt || new Date();
    } else if (status === 'OPEN') {
      updateData.closedAt = null;
    }

    const updated = await prisma.salesLead.update({
      where: { id },
      data: updateData,
      include: {
        contact: true,
        assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } },
        createdBy: { select: { id: true, firstName: true, lastName: true, email: true } }
      }
    });

    if (existing.status !== status && performedByUserId) {
      await prisma.salesActivity.create({
        data: {
          leadId: id,
          performedById: performedByUserId,
          type: 'OTHER',
          date: new Date(),
          subject: `Deal status changed to ${status}`,
          description: `Lead status updated from ${existing.status} to ${status}.`,
          outcome: status === 'WON' ? 'POSITIVE' : status === 'LOST' ? 'NEGATIVE' : 'NEUTRAL',
        }
      });
    }

    return updated;
  }

  async updateLeadStage(id: string, tenantId: string, stageOrStatus: string, performedByUserId?: string) {
    return this.updateLeadStatus(id, tenantId, stageOrStatus, performedByUserId);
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
    const quotationWhere: any = {
      OR: [
        { lead: { tenantId } },
        { dealer: { tenantId } },
        { company: { tenantId } },
        { createdBy: { tenantId } },
        { template: { config: { tenantId } } }
      ]
    };

    if (userContext && !userContext.isSuperAdmin) {
      leadWhere.OR = [
        { assignedToId: userContext.userId },
        { createdById: userContext.userId }
      ];
      activityWhere.lead.OR = [
        { assignedToId: userContext.userId },
        { createdById: userContext.userId }
      ];
      quotationWhere.AND = [
        {
          OR: [
            { createdById: userContext.userId },
            { lead: { assignedToId: userContext.userId } },
            { dealer: { assignedToId: userContext.userId } }
          ]
        }
      ];
    }

    const [leads, activities, quotations] = await Promise.all([
      prisma.salesLead.findMany({
        where: leadWhere,
        select: { id: true, status: true, createdAt: true, assignedToId: true, priority: true, budgetOffered: true }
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

    // Deal Value breakdown by status
    const openValue = leads.filter(l => l.status === 'OPEN').reduce((sum, l) => sum + (l.budgetOffered || 0), 0);
    const wonValue = leads.filter(l => l.status === 'WON').reduce((sum, l) => sum + (l.budgetOffered || 0), 0);
    const lostValue = leads.filter(l => l.status === 'LOST').reduce((sum, l) => sum + (l.budgetOffered || 0), 0);
    const onHoldValue = leads.filter(l => l.status === 'ON_HOLD').reduce((sum, l) => sum + (l.budgetOffered || 0), 0);

    const dealBreakdown = [
      { status: 'OPEN', label: 'Open Deals', count: openLeads, totalValue: openValue, color: '#3b82f6' },
      { status: 'WON', label: 'Won Deals', count: wonLeads, totalValue: wonValue, color: '#22c55e' },
      { status: 'LOST', label: 'Lost Deals', count: lostLeads, totalValue: lostValue, color: '#ef4444' },
      { status: 'ON_HOLD', label: 'On Hold', count: onHoldLeads, totalValue: onHoldValue, color: '#f59e0b' },
    ];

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
      stageName: a.lead?.status || 'Open',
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
      dealBreakdown,
      pipelineFunnel: [],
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
    const quoteWhere: any = {
      OR: [
        { lead: { tenantId } },
        { dealer: { tenantId } },
        { company: { tenantId } },
        { createdBy: { tenantId } },
        { template: { config: { tenantId } } }
      ]
    };
    if (timeframe && timeframe !== 'all' && Object.keys(dateFilter).length > 0) {
      quoteWhere.AND = [
        {
          OR: [
            { date: dateFilter },
            { createdAt: dateFilter }
          ]
        }
      ];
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
  // Sales Team Management (grant/revoke portal user access & CRM roles)
  // -----------------------------------------------------
  async getSalesTeamUsers(tenantId: string) {
    return prisma.user.findMany({
      where: {
        tenantId,
        OR: [
          { isSalesUser: true },
          { crmRole: { not: null } }
        ]
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        isSalesUser: true,
        isSalesOnly: true,
        crmRole: true,
        crmReportsToId: true,
        crmReportsTo: {
          select: { id: true, firstName: true, lastName: true, crmRole: true }
        },
        crmTerritories: true,
        allowedOfficeIds: true,
        employee: {
          select: {
            officeId: true,
            office: { select: { id: true, name: true, city: true, stateName: true } },
            designation: { select: { name: true } },
            department: { select: { name: true } }
          }
        }
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }]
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
        isSalesOnly: true,
        crmRole: true,
        crmReportsToId: true,
        crmReportsTo: {
          select: { id: true, firstName: true, lastName: true, crmRole: true }
        },
        crmTerritories: true,
        allowedOfficeIds: true,
        employee: {
          select: {
            officeId: true,
            office: { select: { id: true, name: true, city: true, stateName: true } },
            designation: { select: { name: true } },
            department: { select: { name: true } }
          }
        }
      },
      orderBy: { firstName: 'asc' }
    });
  }

  async toggleSalesUserAccess(userId: string, tenantId: string, grant: boolean, isSalesOnly?: boolean) {
    // Verify user belongs to tenant
    const user = await prisma.user.findFirst({ where: { id: userId, tenantId } });
    if (!user) throw new Error('User not found in this tenant');

    return prisma.user.update({
      where: { id: userId },
      data: {
        isSalesUser: grant,
        ...(isSalesOnly !== undefined ? { isSalesOnly: Boolean(isSalesOnly) } : grant === false ? { isSalesOnly: false } : {})
      },
      select: { id: true, firstName: true, lastName: true, email: true, isSalesUser: true, isSalesOnly: true, crmRole: true }
    });
  }

  async getCrmRoles(tenantId: string) {
    await ensureDefaultCrmRoles(tenantId);
    const roles = await prisma.crmRoleDefinition.findMany({
      where: { tenantId },
      orderBy: { level: 'asc' }
    });

    // Get count of active users per role in tenant
    const activeUsers = await prisma.user.findMany({
      where: { tenantId, isActive: true, crmRole: { not: null } },
      select: { crmRole: true }
    });

    const userCountMap = new Map<string, number>();
    for (const u of activeUsers) {
      if (u.crmRole) {
        const key = u.crmRole.toUpperCase();
        userCountMap.set(key, (userCountMap.get(key) || 0) + 1);
      }
    }

    return roles.map(r => ({
      ...r,
      userCount: userCountMap.get(r.code.toUpperCase()) || 0
    }));
  }

  async createCrmRole(tenantId: string, data: { name: string; code?: string; level?: number; description?: string }) {
    if (!data.name || !data.name.trim()) {
      throw new Error('Role name is required');
    }
    const cleanName = data.name.trim();
    const cleanCode = (data.code && data.code.trim()) 
      ? data.code.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_')
      : cleanName.toUpperCase().replace(/[^A-Z0-9_]/g, '_');

    if (!cleanCode) {
      throw new Error('Valid role code could not be determined');
    }

    // Check code uniqueness within tenant
    const existing = await prisma.crmRoleDefinition.findFirst({
      where: { tenantId, code: cleanCode }
    });
    if (existing) {
      throw new Error(`A CRM role with code "${cleanCode}" already exists in your organization`);
    }

    // Determine level
    let targetLevel = Number(data.level);
    if (!targetLevel || isNaN(targetLevel) || targetLevel < 1) {
      const highestRole = await prisma.crmRoleDefinition.findFirst({
        where: { tenantId },
        orderBy: { level: 'desc' },
        select: { level: true }
      });
      targetLevel = (highestRole?.level ?? 6) + 1;
    } else {
      // If user specified an explicit level, shift any existing roles with level >= targetLevel up by 1
      await prisma.crmRoleDefinition.updateMany({
        where: { tenantId, level: { gte: targetLevel } },
        data: { level: { increment: 1 } }
      });
    }

    return prisma.crmRoleDefinition.create({
      data: {
        tenantId,
        code: cleanCode,
        name: cleanName,
        level: targetLevel,
        description: data.description?.trim() || null,
        isSystem: false,
        isActive: true
      }
    });
  }

  async updateCrmRole(tenantId: string, roleId: string, data: { name?: string; code?: string; level?: number; description?: string; isActive?: boolean }) {
    const role = await prisma.crmRoleDefinition.findFirst({
      where: { id: roleId, tenantId }
    });
    if (!role) {
      throw new Error('CRM role not found');
    }

    const updates: any = {};
    if (data.name !== undefined) {
      if (!data.name.trim()) throw new Error('Role name cannot be empty');
      updates.name = data.name.trim();
    }
    if (data.description !== undefined) {
      updates.description = data.description?.trim() || null;
    }
    if (data.isActive !== undefined) {
      updates.isActive = Boolean(data.isActive);
    }

    if (data.code !== undefined && data.code.trim().toUpperCase() !== role.code) {
      if (role.isSystem) {
        throw new Error('System base role codes (GM, RM, SM, etc.) cannot be changed');
      }
      const newCode = data.code.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
      const conflict = await prisma.crmRoleDefinition.findFirst({
        where: { tenantId, code: newCode, id: { not: roleId } }
      });
      if (conflict) {
        throw new Error(`A CRM role with code "${newCode}" already exists`);
      }
      updates.code = newCode;

      // Update all users currently having old role code
      await prisma.user.updateMany({
        where: { tenantId, crmRole: role.code },
        data: { crmRole: newCode }
      });
    }

    if (data.level !== undefined && Number(data.level) > 0 && Number(data.level) !== role.level) {
      updates.level = Number(data.level);
    }

    return prisma.crmRoleDefinition.update({
      where: { id: roleId },
      data: updates
    });
  }

  async reorderCrmRoles(tenantId: string, roleIds: string[]) {
    if (!Array.isArray(roleIds) || roleIds.length === 0) {
      throw new Error('roleIds array is required for reordering');
    }

    // In a transaction, assign sequential levels 1..N
    await prisma.$transaction(
      roleIds.map((id, index) =>
        prisma.crmRoleDefinition.updateMany({
          where: { id, tenantId },
          data: { level: index + 1 }
        })
      )
    );

    return this.getCrmRoles(tenantId);
  }

  async deleteCrmRole(tenantId: string, roleId: string) {
    const role = await prisma.crmRoleDefinition.findFirst({
      where: { id: roleId, tenantId }
    });
    if (!role) {
      throw new Error('CRM role not found');
    }

    const assignedUsersCount = await prisma.user.count({
      where: { tenantId, crmRole: role.code, isActive: true }
    });
    if (assignedUsersCount > 0) {
      throw new Error(`Cannot delete CRM role "${role.name}" because ${assignedUsersCount} active user(s) are currently assigned to it. Please reassign those users first.`);
    }

    await prisma.crmRoleDefinition.delete({
      where: { id: roleId }
    });

    return { message: `CRM role "${role.name}" was successfully deleted.` };
  }

  async updateUserCrmRole(tenantId: string, userId: string, crmRole: any, crmReportsToId?: string | null, isSalesOnly?: boolean) {
    const user = await prisma.user.findFirst({ where: { id: userId, tenantId } });
    if (!user) throw new Error('User not found in this tenant');

    const cleanRole = crmRole ? String(crmRole).trim().toUpperCase() : null;

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        crmRole: cleanRole,
        crmReportsToId: crmReportsToId || null,
        ...(cleanRole ? { isSalesUser: true } : {}),
        ...(isSalesOnly !== undefined ? { isSalesOnly: Boolean(isSalesOnly) } : {})
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        crmRole: true,
        crmReportsToId: true,
        isSalesUser: true,
        isSalesOnly: true,
        crmReportsTo: {
          select: { id: true, firstName: true, lastName: true, email: true, crmRole: true }
        }
      }
    });

    // Cascade role migrations to existing dealer assignments
    if (cleanRole === 'SM') {
      await prisma.dealer.updateMany({
        where: { tenantId, asmId: userId },
        data: { asmId: null, smId: userId }
      }).catch(() => {});
    } else if (cleanRole === 'COORDINATOR') {
      await prisma.dealer.updateMany({
        where: { tenantId, asmId: userId },
        data: { asmId: null, coordinatorId: userId }
      }).catch(() => {});
    }

    return updatedUser;
  }

  async getTerritoryAssignments(tenantId: string) {
    return prisma.crmTerritoryAssignment.findMany({
      where: { tenantId },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            crmRole: true
          }
        },
        assignedBy: {
          select: { id: true, firstName: true, lastName: true }
        }
      },
      orderBy: [{ state: 'asc' }, { district: 'asc' }]
    });
  }

  async assignTerritory(
    tenantId: string,
    assignedById: string,
    data: { userId: string; state: string; district?: string | null; pincode?: string | null; area?: string | null }
  ) {
    if (!data.userId || !data.state) {
      throw new Error('User and State are mandatory for territory assignment.');
    }

    const normState = normalizeStateName(data.state);
    const finalState = normState ? normState.name : data.state.trim();
    const finalDistrict = data.district ? normalizeDistrictName(data.district, finalState) : null;
    const finalPin = data.pincode?.trim() || null;
    const finalArea = data.area?.trim() || null;

    // Check if duplicate assignment exists
    const existing = await prisma.crmTerritoryAssignment.findFirst({
      where: {
        tenantId,
        userId: data.userId,
        state: { equals: finalState, mode: 'insensitive' },
        district: finalDistrict ? { equals: finalDistrict, mode: 'insensitive' } : null,
        pincode: finalPin
      }
    });

    if (existing) {
      return existing;
    }

    return prisma.crmTerritoryAssignment.create({
      data: {
        tenantId,
        userId: data.userId,
        state: finalState,
        district: finalDistrict,
        area: finalArea,
        pincode: finalPin,
        assignedById
      },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, crmRole: true } }
      }
    });
  }

  async deleteTerritoryAssignment(tenantId: string, assignmentId: string) {
    return prisma.crmTerritoryAssignment.delete({
      where: { id: assignmentId }
    });
  }

  // -----------------------------------------------------
  // CRM Zones Management
  // -----------------------------------------------------
  async getCrmZones(tenantId: string, state?: string) {
    const where: any = { tenantId, isActive: true };
    if (state && state.trim()) {
      where.state = { equals: state.trim(), mode: 'insensitive' };
    }
    return prisma.crmZone.findMany({
      where,
      orderBy: [{ state: 'asc' }, { name: 'asc' }]
    });
  }

  async createCrmZone(tenantId: string, data: { name: string; state: string; districts: string[] }) {
    if (!data.name || !data.name.trim()) {
      throw new Error('Zone name is required.');
    }
    if (!data.state || !data.state.trim()) {
      throw new Error('State is required.');
    }
    if (!data.districts || !Array.isArray(data.districts) || data.districts.length === 0) {
      throw new Error('Please select at least one district for this zone.');
    }

    const cleanName = data.name.trim();
    const normState = normalizeStateName(data.state);
    const finalState = normState ? normState.name : data.state.trim();
    const cleanDistricts = Array.from(
      new Set(
        data.districts
          .map((d) => String(d || '').trim())
          .filter((d) => d.length > 0)
      )
    ).sort();

    if (cleanDistricts.length === 0) {
      throw new Error('Please specify at least one valid district.');
    }

    const existing = await prisma.crmZone.findFirst({
      where: {
        tenantId,
        state: { equals: finalState, mode: 'insensitive' },
        name: { equals: cleanName, mode: 'insensitive' }
      }
    });

    if (existing) {
      throw new Error(`A zone named "${cleanName}" already exists for ${finalState}.`);
    }

    return prisma.crmZone.create({
      data: {
        tenantId,
        name: cleanName,
        state: finalState,
        districts: cleanDistricts,
        isActive: true
      }
    });
  }

  async updateCrmZone(tenantId: string, zoneId: string, data: { name?: string; state?: string; districts?: string[]; isActive?: boolean }) {
    const existing = await prisma.crmZone.findFirst({
      where: { id: zoneId, tenantId }
    });
    if (!existing) {
      throw new Error('Zone not found.');
    }

    const updates: any = {};
    if (data.name !== undefined) {
      if (!data.name.trim()) throw new Error('Zone name cannot be empty.');
      updates.name = data.name.trim();
    }
    if (data.state !== undefined) {
      if (!data.state.trim()) throw new Error('State cannot be empty.');
      const normState = normalizeStateName(data.state);
      updates.state = normState ? normState.name : data.state.trim();
    }
    if (data.districts !== undefined) {
      if (!Array.isArray(data.districts) || data.districts.length === 0) {
        throw new Error('Please select at least one district for this zone.');
      }
      updates.districts = Array.from(
        new Set(
          data.districts
            .map((d) => String(d || '').trim())
            .filter((d) => d.length > 0)
        )
      ).sort();
    }
    if (data.isActive !== undefined) {
      updates.isActive = Boolean(data.isActive);
    }

    const checkState = updates.state || existing.state;
    const checkName = updates.name || existing.name;
    if (checkName !== existing.name || checkState !== existing.state) {
      const conflict = await prisma.crmZone.findFirst({
        where: {
          tenantId,
          id: { not: zoneId },
          state: { equals: checkState, mode: 'insensitive' },
          name: { equals: checkName, mode: 'insensitive' }
        }
      });
      if (conflict) {
        throw new Error(`A zone named "${checkName}" already exists for ${checkState}.`);
      }
    }

    return prisma.crmZone.update({
      where: { id: zoneId },
      data: updates
    });
  }

  async deleteCrmZone(tenantId: string, zoneId: string) {
    const existing = await prisma.crmZone.findFirst({
      where: { id: zoneId, tenantId }
    });
    if (!existing) {
      throw new Error('Zone not found.');
    }
    return prisma.crmZone.delete({
      where: { id: zoneId }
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

  async getProducts(tenantId: string, query?: { category?: string; search?: string; limit?: number | string }) {
    const config = await this.getConfig(tenantId);
    const where: any = { configId: config.id, isActive: true };
    if (query?.category && query.category.trim() !== '') {
      where.category = { equals: query.category.trim(), mode: 'insensitive' };
    }
    if (query?.search && query.search.trim() !== '') {
      const q = query.search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { itemCode: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } }
      ];
    }
    return prisma.productCatalogItem.findMany({
      where,
      include: {
        officeStocks: {
          include: {
            office: {
              select: { id: true, name: true, city: true, state: true },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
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

  // -----------------------------------------------------
  // Dealer Field Sales & Meeting CRM Dashboard Stats (State-wise, Role-wise & Staff Reporting)
  // -----------------------------------------------------
  async getDealerCrmDashboardStats(
    tenantId: string,
    query: {
      timeframe?: string;
      date?: string;
      month?: string;
      startDate?: string;
      endDate?: string;
      employeeId?: string;
      state?: string;
      zoneId?: string;
      district?: string;
      pincode?: string;
    },
    userContext: { isSuperAdmin: boolean; userId: string }
  ) {
    const now = new Date();
    let dateFilter: any = {};
    const timeframe = query.timeframe || 'today';

    if (timeframe === 'today') {
      dateFilter = {
        gte: getISTBoundary(now, true),
        lte: getISTBoundary(now, false)
      };
    } else if (timeframe === 'week' || timeframe === '7day') {
      // Calendar Week: Monday 00:00:00 to Sunday 23:59:59 IST of current week
      const istFormatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      const [year, m, d] = istFormatter.format(now).split('-').map(Number);
      const todayIST = new Date(year, m - 1, d);
      const dayOfWeek = todayIST.getDay(); // 0 is Sunday, 1 is Monday ... 6 is Saturday
      const distanceToMonday = (dayOfWeek + 6) % 7; // Monday = 0, Tuesday = 1 ... Sunday = 6
      const monday = new Date(todayIST);
      monday.setDate(todayIST.getDate() - distanceToMonday);
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);

      dateFilter = {
        gte: getISTBoundary(monday, true),
        lte: getISTBoundary(sunday, false)
      };
    } else if (timeframe === 'month') {
      // Current Calendar Month in IST
      const istFormatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      const [year, m] = istFormatter.format(now).split('-').map(Number);
      const startOfMonth = new Date(`${year}-${String(m).padStart(2, '0')}-01T00:00:00+05:30`);
      const lastDay = new Date(year, m, 0).getDate();
      const endOfMonth = new Date(`${year}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}T23:59:59.999+05:30`);
      dateFilter = { gte: startOfMonth, lte: endOfMonth };
    } else if (timeframe === 'select_month' || query.month) {
      const monthStr = query.month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const [year, m] = monthStr.split('-').map(Number);
      const startOfMonth = new Date(`${year}-${String(m).padStart(2, '0')}-01T00:00:00+05:30`);
      const lastDay = new Date(year, m, 0).getDate();
      const endOfMonth = new Date(`${year}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}T23:59:59.999+05:30`);
      dateFilter = { gte: startOfMonth, lte: endOfMonth };
    } else if (timeframe === 'custom' || timeframe === 'range' || (query.startDate && query.endDate)) {
      const s = query.startDate || query.date || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      const e = query.endDate || query.date || s;
      const dStart = new Date(`${s}T00:00:00+05:30`);
      const dEnd = new Date(`${e}T23:59:59.999+05:30`);
      dateFilter = { gte: dStart, lte: dEnd };
    } else if (timeframe === 'date' && query.date) {
      const dStart = new Date(`${query.date}T00:00:00+05:30`);
      const dEnd = new Date(`${query.date}T23:59:59.999+05:30`);
      dateFilter = { gte: dStart, lte: dEnd };
    }

    // Base filters without date (All-Time in territory/scope)
    const meetingWhereAllTime: any = { tenantId };
    const quoteTenantCondition = {
      OR: [
        { lead: { tenantId } },
        { dealer: { tenantId } },
        { company: { tenantId } },
        { createdBy: { tenantId } },
        { template: { config: { tenantId } } }
      ]
    };
    const quoteWhereAllTime: any = {
      AND: [quoteTenantCondition]
    };
    const paymentWhereAllTime: any = { tenantId };
    const dealerWhere: any = { tenantId, isActive: true };

    // Particular Filters (State, District, Pincode, Employee)
    if (query.employeeId && query.employeeId.trim() !== '') {
      const empId = query.employeeId.trim();
      meetingWhereAllTime.assignedToId = empId;
      dealerWhere.assignedToId = empId;
      quoteWhereAllTime.AND.push({
        OR: [
          { createdById: empId },
          { dealer: { assignedToId: empId } },
          { lead: { assignedToId: empId } }
        ]
      });
      paymentWhereAllTime.receivedById = empId;
    }
    if (query.state && query.state.trim() !== '') {
      const s = query.state.trim();
      dealerWhere.state = { equals: s, mode: 'insensitive' };
      meetingWhereAllTime.dealer = { ...(meetingWhereAllTime.dealer || {}), state: { equals: s, mode: 'insensitive' } };
      quoteWhereAllTime.AND.push({
        OR: [
          { dealer: { state: { equals: s, mode: 'insensitive' } } },
          { lead: { state: { equals: s, mode: 'insensitive' } } },
          { consigneeState: { equals: s, mode: 'insensitive' } },
          { buyerState: { equals: s, mode: 'insensitive' } }
        ]
      });
    }
    if (query.zoneId && query.zoneId.trim() !== '') {
      const zone = await prisma.crmZone.findFirst({
        where: { id: query.zoneId.trim(), tenantId, isActive: true }
      });
      if (zone && zone.districts && zone.districts.length > 0) {
        dealerWhere.district = { in: zone.districts, mode: 'insensitive' };
        meetingWhereAllTime.dealer = { ...(meetingWhereAllTime.dealer || {}), district: { in: zone.districts, mode: 'insensitive' } };
        quoteWhereAllTime.AND.push({
          OR: [
            { dealer: { district: { in: zone.districts, mode: 'insensitive' } } },
            { lead: { district: { in: zone.districts, mode: 'insensitive' } } }
          ]
        });
      }
    }
    if (query.district && query.district.trim() !== '') {
      const d = query.district.trim();
      dealerWhere.district = { equals: d, mode: 'insensitive' };
      meetingWhereAllTime.dealer = { ...(meetingWhereAllTime.dealer || {}), district: { equals: d, mode: 'insensitive' } };
      quoteWhereAllTime.AND.push({
        OR: [
          { dealer: { district: { equals: d, mode: 'insensitive' } } },
          { lead: { district: { equals: d, mode: 'insensitive' } } }
        ]
      });
    }
    if (query.pincode && query.pincode.trim() !== '') {
      const pin = query.pincode.trim();
      dealerWhere.pincode = { contains: pin };
      meetingWhereAllTime.dealer = { ...(meetingWhereAllTime.dealer || {}), pincode: { contains: pin } };
      quoteWhereAllTime.AND.push({
        OR: [
          { dealer: { pincode: { contains: pin } } },
          { lead: { pincode: { contains: pin } } }
        ]
      });
    }

    // If not super admin, scope to user's territory and downline
    if (!userContext.isSuperAdmin) {
      const reporteeUserIds = await getReporteeUserIds(tenantId, userContext.userId);
      const territoryScope = await getUserTerritoryScope(tenantId, userContext.userId);
      const teamUserIds = [userContext.userId, ...reporteeUserIds];

      meetingWhereAllTime.OR = [
        { assignedToId: { in: teamUserIds } },
        { scheduledById: { in: teamUserIds } }
      ];

      quoteWhereAllTime.AND.push({
        OR: [
          { createdById: { in: teamUserIds } },
          { dealer: { assignedToId: { in: teamUserIds } } },
          { dealer: { gmId: { in: teamUserIds } } },
          { dealer: { rmId: { in: teamUserIds } } },
          { dealer: { smId: { in: teamUserIds } } },
          { dealer: { coordinatorId: { in: teamUserIds } } },
          { dealer: { asmId: { in: teamUserIds } } },
          { lead: { assignedToId: { in: teamUserIds } } }
        ]
      });

      const istFormatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      const istDateStr = istFormatter.format(new Date());
      const today = new Date(`${istDateStr}T00:00:00+05:30`);

      const createdByMeToday = {
        createdById: userContext.userId,
        createdAt: { gte: today }
      };

      const dealerOrConditions: any[] = [
        { assignedToId: userContext.userId }
      ];
      if (reporteeUserIds.length > 0) {
        dealerOrConditions.push({ assignedToId: { in: reporteeUserIds } });
      }
      if (territoryScope.wholeStates.length > 0) {
        dealerOrConditions.push({ state: { in: territoryScope.wholeStates, mode: 'insensitive' } });
      }
      if (territoryScope.districts.length > 0) {
        dealerOrConditions.push({ district: { in: territoryScope.districts, mode: 'insensitive' } });
      }
      if (territoryScope.pincodes.length > 0) {
        dealerOrConditions.push({ pincode: { in: territoryScope.pincodes } });
      }
      dealerOrConditions.push(createdByMeToday);

      dealerWhere.OR = dealerOrConditions;
    }

    // Date-filtered variants for the selected timeframe
    const meetingWhere: any = { ...meetingWhereAllTime };
    const quoteWhere: any = {
      AND: [...quoteWhereAllTime.AND]
    };
    const paymentWhere: any = { ...paymentWhereAllTime };
    const dealerWherePeriod: any = { ...dealerWhere };

    if (Object.keys(dateFilter).length > 0) {
      meetingWhere.scheduledDate = dateFilter;
      quoteWhere.AND.push({
        OR: [
          { date: dateFilter },
          { createdAt: dateFilter }
        ]
      });
      paymentWhere.paymentDate = dateFilter;
      dealerWherePeriod.createdAt = dateFilter;
    }

    const followUpWhere: any = {
      tenantId,
      followUpDate: { not: null },
      followUpCompleted: false,
    };
    if (meetingWhereAllTime.assignedToId) {
      followUpWhere.assignedToId = meetingWhereAllTime.assignedToId;
    }
    if (meetingWhereAllTime.dealer) {
      followUpWhere.dealer = meetingWhereAllTime.dealer;
    }
    if (meetingWhereAllTime.OR) {
      followUpWhere.OR = meetingWhereAllTime.OR;
    } else if (!userContext.isSuperAdmin) {
      followUpWhere.assignedToId = userContext.userId;
    }
    if (Object.keys(dateFilter).length > 0) {
      followUpWhere.followUpDate = dateFilter;
    }

    // Team members in CRM scope (executed concurrently in parallel)
    const teamMembersPromise = userContext.isSuperAdmin
      ? prisma.user.findMany({
          where: {
            tenantId,
            isActive: true,
            OR: [
              { isSalesUser: true },
              { isSalesOnly: true },
              { crmRole: { not: null } },
              { crmReportsToId: { not: null } }
            ]
          },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            crmRole: true
          },
          orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }]
        })
      : getCrmDownlineUserIds(tenantId, userContext.userId).then((crmDownlineIds) =>
          prisma.user.findMany({
            where: {
              id: { in: [userContext.userId, ...crmDownlineIds] },
              tenantId,
              isActive: true
            },
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              crmRole: true
            },
            orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }]
          })
        );

    // Fetch primary counters & records in parallel
    const [
      totalDealers,
      periodDealersAdded,
      meetingsScheduled,
      totalMeetingsAllTime,
      meetingsDone,
      totalCompletedAllTime,
      meetingsRemaining,
      totalPendingAllTime,
      pendingFollowUps,
      periodQuotes,
      periodPayments,
      allTimeQuotesAgg,
      allTimeAcceptedQuotesAgg,
      allTimePaymentsAgg,
      allDealersInScope,
      allMeetingsInScope,
      dueFollowUps,
      territoryAssignments,
      crmRoles,
      teamMembersToInclude
    ] = await Promise.all([
      prisma.dealer.count({ where: dealerWhere }),
      Object.keys(dateFilter).length > 0 ? prisma.dealer.count({ where: dealerWherePeriod }) : prisma.dealer.count({ where: dealerWhere }),
      prisma.dealerMeeting.count({ where: meetingWhere }),
      prisma.dealerMeeting.count({ where: meetingWhereAllTime }),
      prisma.dealerMeeting.count({ where: { ...meetingWhere, status: 'COMPLETED' } }),
      prisma.dealerMeeting.count({ where: { ...meetingWhereAllTime, status: 'COMPLETED' } }),
      prisma.dealerMeeting.count({ where: { ...meetingWhere, status: 'SCHEDULED' } }),
      prisma.dealerMeeting.count({ where: { ...meetingWhereAllTime, status: 'SCHEDULED' } }),
      prisma.dealerMeeting.count({ where: followUpWhere }),
      prisma.quotation.findMany({
        where: quoteWhere,
        select: {
          id: true,
          grandTotal: true,
          status: true,
          companyId: true,
          createdById: true,
          createdBy: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              crmRole: true
            }
          },
          payments: {
            select: { amount: true }
          }
        }
      }),
      prisma.quotationPayment.findMany({
        where: paymentWhere,
        select: {
          id: true,
          amount: true,
          quotationId: true,
          receivedById: true,
          receivedBy: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              crmRole: true
            }
          }
        }
      }),
      prisma.quotation.aggregate({
        where: quoteWhereAllTime,
        _count: { id: true },
        _sum: { grandTotal: true }
      }),
      prisma.quotation.aggregate({
        where: {
          AND: [
            ...quoteWhereAllTime.AND,
            { status: { in: ['ACCEPTED', 'DELIVERED'] } }
          ]
        },
        _count: { id: true },
        _sum: { grandTotal: true }
      }),
      prisma.quotationPayment.aggregate({
        where: paymentWhereAllTime,
        _sum: { amount: true }
      }),
      // Fetch dealers with leader info for Table 1
      prisma.dealer.findMany({
        where: dealerWhere,
        select: {
          id: true,
          name: true,
          contactPerson: true,
          phone: true,
          altPhone: true,
          category: true,
          isActive: true,
          address: true,
          area: true,
          state: true,
          district: true,
          pincode: true,
          createdAt: true,
          assignedToId: true,
          createdById: true,
          createdBy: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              crmRole: true
            }
          },
          gmId: true,
          rmId: true,
          smId: true,
          coordinatorId: true,
          asmId: true,
          assignedTo: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              crmRole: true
            }
          },
          gm: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              crmRole: true
            }
          },
          rm: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              crmRole: true
            }
          },
          sm: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              crmRole: true
            }
          },
          coordinator: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              crmRole: true
            }
          },
          asm: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              crmRole: true
            }
          }
        }
      }),
      // Fetch meetings for Table 2 & Table 3
      prisma.dealerMeeting.findMany({
        where: meetingWhere,
        orderBy: [{ scheduledDate: 'asc' }, { scheduledTime: 'asc' }],
        include: {
          dealer: {
            select: {
              id: true,
              name: true,
              phone: true,
              area: true,
              district: true,
              state: true,
              category: true,
              gmId: true,
              rmId: true,
              smId: true,
              coordinatorId: true,
              asmId: true,
              assignedToId: true,
              gm: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
              rm: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
              sm: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
              coordinator: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
              asm: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
              assignedTo: { select: { id: true, firstName: true, lastName: true, crmRole: true } }
            }
          },
          assignedTo: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } },
          scheduledBy: { select: { id: true, firstName: true, lastName: true } }
        }
      }),
      // Follow-ups due in period or pending
      prisma.dealerMeeting.findMany({
        where: followUpWhere,
        take: 100,
        orderBy: { followUpDate: 'asc' },
        include: {
          dealer: { select: { id: true, name: true, phone: true, area: true, district: true, state: true } },
          assignedTo: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } }
        }
      }),
      // Territory assignments for name discovery
      prisma.crmTerritoryAssignment.findMany({
        where: { tenantId },
        include: {
          user: { select: { id: true, firstName: true, lastName: true, email: true, crmRole: true } }
        }
      }),
      // Dynamic CRM Roles in hierarchy order
      prisma.crmRoleDefinition.findMany({
        where: { tenantId, isActive: true },
        orderBy: { level: 'asc' },
        select: { id: true, code: true, name: true, level: true, description: true }
      }),
      // CRM Team Members in scope
      teamMembersPromise
    ]);

    const effectiveCrmRoles = (crmRoles && crmRoles.length > 0)
      ? crmRoles
      : [
          { id: 'gm', code: 'GM', name: 'General Manager', level: 1 },
          { id: 'rm', code: 'RM', name: 'Regional Manager', level: 2 },
          { id: 'sm', code: 'SM', name: 'Sales Manager', level: 3 },
          { id: 'asm', code: 'ASM', name: 'Area Sales Manager', level: 4 },
          { id: 'executive', code: 'EXECUTIVE', name: 'Sales Executive', level: 5 }
        ];

    const lowestRole = effectiveCrmRoles[effectiveCrmRoles.length - 1];
    const lowestRoleCode = (lowestRole?.code || 'EXECUTIVE').toUpperCase();

    const userMatchesRole = (user: any, targetRole: string) => {
      if (!user) return false;
      const uRole = user.crmRole?.toUpperCase();
      if (uRole) return uRole === targetRole.toUpperCase();
      return true;
    };

    const getDealerRoleUser = (d: any, roleCode: string) => {
      const code = roleCode.toUpperCase();
      if (code === 'GM') {
        if (userMatchesRole(d.gm, 'GM')) return d.gm;
        if (d.assignedTo?.crmRole?.toUpperCase() === 'GM') return d.assignedTo;
        return null;
      }
      if (code === 'RM') {
        if (userMatchesRole(d.rm, 'RM')) return d.rm;
        if (d.assignedTo?.crmRole?.toUpperCase() === 'RM') return d.assignedTo;
        return null;
      }
      if (code === 'SM') {
        if (userMatchesRole(d.sm, 'SM')) return d.sm;
        if (d.assignedTo?.crmRole?.toUpperCase() === 'SM') return d.assignedTo;
        if (d.asm?.crmRole?.toUpperCase() === 'SM') return d.asm;
        if (d.coordinator?.crmRole?.toUpperCase() === 'SM') return d.coordinator;
        return null;
      }
      if (code === 'COORDINATOR') {
        if (userMatchesRole(d.coordinator, 'COORDINATOR')) return d.coordinator;
        if (d.assignedTo?.crmRole?.toUpperCase() === 'COORDINATOR') return d.assignedTo;
        if (d.asm?.crmRole?.toUpperCase() === 'COORDINATOR') return d.asm;
        return null;
      }
      if (code === 'ASM') {
        if (userMatchesRole(d.asm, 'ASM')) return d.asm;
        if (d.assignedTo?.crmRole?.toUpperCase() === 'ASM') return d.assignedTo;
        return null;
      }
      if (code === lowestRoleCode || code === 'EXECUTIVE') {
        return d.assignedTo && (!d.assignedTo.crmRole || d.assignedTo.crmRole.toUpperCase() === code || d.assignedTo.crmRole.toUpperCase() === 'EXECUTIVE')
          ? d.assignedTo
          : null;
      }
      if (d.assignedTo?.crmRole?.toUpperCase() === code) return d.assignedTo;
      if (d.asm?.crmRole?.toUpperCase() === code) return d.asm;
      if (d.coordinator?.crmRole?.toUpperCase() === code) return d.coordinator;
      if (d.sm?.crmRole?.toUpperCase() === code) return d.sm;
      if (d.rm?.crmRole?.toUpperCase() === code) return d.rm;
      if (d.gm?.crmRole?.toUpperCase() === code) return d.gm;
      return null;
    };

    const getMeetingRoleUser = (m: any, roleCode: string) => {
      const code = roleCode.toUpperCase();
      if (code === lowestRoleCode || code === 'EXECUTIVE') {
        return m.assignedTo || (m.dealer?.assignedTo && (!m.dealer.assignedTo.crmRole || m.dealer.assignedTo.crmRole.toUpperCase() === code || m.dealer.assignedTo.crmRole.toUpperCase() === 'EXECUTIVE') ? m.dealer.assignedTo : null);
      }
      if (code === 'GM') {
        if (userMatchesRole(m.dealer?.gm, 'GM')) return m.dealer.gm;
        if (m.dealer?.assignedTo?.crmRole?.toUpperCase() === 'GM') return m.dealer.assignedTo;
        return null;
      }
      if (code === 'RM') {
        if (userMatchesRole(m.dealer?.rm, 'RM')) return m.dealer.rm;
        if (m.dealer?.assignedTo?.crmRole?.toUpperCase() === 'RM') return m.dealer.assignedTo;
        return null;
      }
      if (code === 'SM') {
        if (userMatchesRole(m.dealer?.sm, 'SM')) return m.dealer.sm;
        if (m.dealer?.assignedTo?.crmRole?.toUpperCase() === 'SM') return m.dealer.assignedTo;
        if (m.dealer?.asm?.crmRole?.toUpperCase() === 'SM') return m.dealer.asm;
        if (m.dealer?.coordinator?.crmRole?.toUpperCase() === 'SM') return m.dealer.coordinator;
        return null;
      }
      if (code === 'COORDINATOR') {
        if (userMatchesRole(m.dealer?.coordinator, 'COORDINATOR')) return m.dealer.coordinator;
        if (m.dealer?.assignedTo?.crmRole?.toUpperCase() === 'COORDINATOR') return m.dealer.assignedTo;
        if (m.dealer?.asm?.crmRole?.toUpperCase() === 'COORDINATOR') return m.dealer.asm;
        return null;
      }
      if (code === 'ASM') {
        if (userMatchesRole(m.dealer?.asm, 'ASM')) return m.dealer.asm;
        if (m.dealer?.assignedTo?.crmRole?.toUpperCase() === 'ASM') return m.dealer.assignedTo;
        return null;
      }
      
      if (m.assignedTo?.crmRole?.toUpperCase() === code) return m.assignedTo;
      if (m.dealer?.assignedTo?.crmRole?.toUpperCase() === code) return m.dealer.assignedTo;
      if (m.dealer?.asm?.crmRole?.toUpperCase() === code) return m.dealer.asm;
      if (m.dealer?.coordinator?.crmRole?.toUpperCase() === code) return m.dealer.coordinator;
      if (m.dealer?.sm?.crmRole?.toUpperCase() === code) return m.dealer.sm;
      if (m.dealer?.rm?.crmRole?.toUpperCase() === code) return m.dealer.rm;
      if (m.dealer?.gm?.crmRole?.toUpperCase() === code) return m.dealer.gm;
      return null;
    };

    const quotationsCount = periodQuotes.length;
    const quotationsValue = periodQuotes.reduce((sum, q) => sum + (q.grandTotal || 0), 0);

    const acceptedPeriodQuotes = periodQuotes.filter(
      (q) => q.status === 'ACCEPTED' || q.status === 'DELIVERED'
    );
    const quotationsAcceptedCount = acceptedPeriodQuotes.length;
    const quotationsAcceptedValue = acceptedPeriodQuotes.reduce((sum, q) => sum + (q.grandTotal || 0), 0);

    const paymentsCollected = periodPayments.reduce((sum, p) => sum + (p.amount || 0), 0);

    const acceptedQuotesPaid = acceptedPeriodQuotes.reduce(
      (sum, q) => sum + (q.payments?.reduce((pSum, p) => pSum + (p.amount || 0), 0) || 0),
      0
    );
    const amountPendingFromAccepted = Math.max(0, quotationsAcceptedValue - acceptedQuotesPaid);

    const totalQuotationsCount = allTimeQuotesAgg._count.id || 0;
    const totalQuotationsValue = allTimeQuotesAgg._sum.grandTotal || 0;
    const totalQuotationsAcceptedCount = allTimeAcceptedQuotesAgg._count.id || 0;
    const totalQuotationsAcceptedValue = allTimeAcceptedQuotesAgg._sum.grandTotal || 0;
    const totalPaymentsCollected = allTimePaymentsAgg._sum.amount || 0;
    const totalAmountPendingFromAccepted = Math.max(0, totalQuotationsAcceptedValue - totalPaymentsCollected);

    // ─── TABLE 1: State & District Dealer & Hierarchy Breakdown with Partition & Drilldowns ───
    const formatDealerSummary = (d: any) => {
      const resolvedSm = (userMatchesRole(d.sm, 'SM') ? d.sm : null) || (d.asm?.crmRole?.toUpperCase() === 'SM' ? d.asm : null);
      const resolvedAsm = userMatchesRole(d.asm, 'ASM') ? d.asm : null;
      const resolvedCoordinator = (userMatchesRole(d.coordinator, 'COORDINATOR') ? d.coordinator : null) || (d.asm?.crmRole?.toUpperCase() === 'COORDINATOR' ? d.asm : null);

      return {
        id: d.id,
        name: d.name,
        contactPerson: d.contactPerson || null,
        phone: d.phone,
        altPhone: d.altPhone || null,
        state: d.state?.trim() || 'Other',
        district: d.district?.trim() || 'Other',
        area: d.area || null,
        pincode: d.pincode || null,
        category: d.category || 'Dealer',
        isActive: d.isActive !== false,
        createdAt: d.createdAt,
        executiveName: d.assignedTo ? `${d.assignedTo.firstName} ${d.assignedTo.lastName}`.trim() : null,
        asmName: resolvedAsm ? `${resolvedAsm.firstName} ${resolvedAsm.lastName}`.trim() : null,
        coordinatorName: resolvedCoordinator ? `${resolvedCoordinator.firstName} ${resolvedCoordinator.lastName}`.trim() : null,
        smName: resolvedSm ? `${resolvedSm.firstName} ${resolvedSm.lastName}`.trim() : null,
        rmName: d.rm ? `${d.rm.firstName} ${d.rm.lastName}`.trim() : null,
        gmName: d.gm ? `${d.gm.firstName} ${d.gm.lastName}`.trim() : null
      };
    };

    const isUnassignedDealer = (d: any) =>
      !d.assignedToId && !d.gmId && !d.rmId && !d.smId && !d.coordinatorId && !d.asmId;

    const buildRoleDealersBreakdown = (
      dealers: any[],
      roleGetter: (d: any) => { id: string; firstName: string; lastName: string; email?: string } | null,
      territoryUsers: Array<{ id: string; firstName: string; lastName: string; email?: string }> = []
    ) => {
      const userMap = new Map<string, { userId: string; name: string; email?: string; dealers: any[] }>();

      // Seed designated territory leaders so they appear even if dealer count is zero
      territoryUsers.forEach((u) => {
        if (!userMap.has(u.id)) {
          userMap.set(u.id, {
            userId: u.id,
            name: `${u.firstName} ${u.lastName}`.trim(),
            email: u.email,
            dealers: []
          });
        }
      });

      dealers.forEach((d) => {
        const u = roleGetter(d);
        if (u) {
          if (!userMap.has(u.id)) {
            userMap.set(u.id, {
              userId: u.id,
              name: `${u.firstName} ${u.lastName}`.trim(),
              email: u.email,
              dealers: []
            });
          }
          userMap.get(u.id)!.dealers.push(formatDealerSummary(d));
        }
      });

      const breakdown = Array.from(userMap.values())
        .map((entry) => ({
          userId: entry.userId,
          name: entry.name,
          email: entry.email,
          count: entry.dealers.length,
          dealers: entry.dealers
        }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

      const assignedCount = dealers.filter((d) => Boolean(roleGetter(d))).length;

      return {
        count: assignedCount,
        names: breakdown.map((b) => b.name),
        breakdown
      };
    };

    const stateDealersMap = new Map<string, typeof allDealersInScope>();
    allDealersInScope.forEach((d) => {
      const s = d.state?.trim() || 'Other';
      if (!stateDealersMap.has(s)) stateDealersMap.set(s, []);
      stateDealersMap.get(s)!.push(d);
    });

    const stateWiseDealerTable: any[] = [];
    const sortedStates = Array.from(stateDealersMap.keys()).sort();

    let totalAllDealers = 0;
    let totalAllGm = 0;
    let totalAllRm = 0;
    let totalAllSm = 0;
    let totalAllCoordinator = 0;
    let totalAllAsm = 0;
    let totalAllExec = 0;
    let totalAllUnassigned = 0;

    for (const stateName of sortedStates) {
      const sDealers = stateDealersMap.get(stateName) || [];
      const totalCount = sDealers.length;
      totalAllDealers += totalCount;

      // Dynamic role breakdowns for all configured CRM roles
      const stateRoleBreakdowns: Record<string, any> = {};
      for (const r of effectiveCrmRoles) {
        const stateTerritoryUsers = territoryAssignments
          .filter((t) => t.state?.toLowerCase() === stateName.toLowerCase() && t.user?.crmRole?.toUpperCase() === r.code.toUpperCase())
          .map((t) => t.user);

        stateRoleBreakdowns[r.code] = buildRoleDealersBreakdown(
          sDealers,
          (d) => getDealerRoleUser(d, r.code),
          stateTerritoryUsers
        );
      }

      // Legacy fallback mappings
      const stateGm = stateRoleBreakdowns['GM'] || { count: 0, names: [], breakdown: [] };
      const stateRm = stateRoleBreakdowns['RM'] || { count: 0, names: [], breakdown: [] };
      const stateSm = stateRoleBreakdowns['SM'] || { count: 0, names: [], breakdown: [] };
      const stateCoordinator = stateRoleBreakdowns['COORDINATOR'] || { count: 0, names: [], breakdown: [] };
      const stateAsm = stateRoleBreakdowns['ASM'] || { count: 0, names: [], breakdown: [] };
      const stateExec = stateRoleBreakdowns['EXECUTIVE'] || stateRoleBreakdowns[lowestRoleCode] || { count: 0, names: [], breakdown: [] };

      const unassignedList = sDealers.filter(isUnassignedDealer).map(formatDealerSummary);
      const unassignedCount = unassignedList.length;

      totalAllGm += stateGm.count;
      totalAllRm += stateRm.count;
      totalAllSm += stateSm.count;
      totalAllCoordinator += stateCoordinator.count;
      totalAllAsm += stateAsm.count;
      totalAllExec += stateExec.count;
      totalAllUnassigned += unassignedCount;

      const periodAddedCount = sDealers.filter((d: any) => {
        if (!dateFilter.gte) return true;
        const c = new Date(d.createdAt);
        return c >= dateFilter.gte && (!dateFilter.lte || c <= dateFilter.lte);
      }).length;

      // Group district-wise within this state for drill-down
      const districtMap = new Map<string, typeof sDealers>();
      sDealers.forEach((d) => {
        const dist = d.district?.trim() || 'Other';
        if (!districtMap.has(dist)) districtMap.set(dist, []);
        districtMap.get(dist)!.push(d);
      });

      const districtBreakdowns = Array.from(districtMap.keys())
        .sort()
        .map((distName) => {
          const dDealers = districtMap.get(distName) || [];
          const dPeriodAdded = dDealers.filter((d: any) => {
            if (!dateFilter.gte) return true;
            const c = new Date(d.createdAt);
            return c >= dateFilter.gte && (!dateFilter.lte || c <= dateFilter.lte);
          }).length;
          const dUnassigned = dDealers.filter(isUnassignedDealer).map(formatDealerSummary);

          const districtRoleBreakdowns: Record<string, any> = {};
          for (const r of effectiveCrmRoles) {
            districtRoleBreakdowns[r.code] = buildRoleDealersBreakdown(
              dDealers,
              (d) => getDealerRoleUser(d, r.code)
            );
          }

          return {
            district: distName,
            state: stateName,
            totalDealers: dDealers.length,
            periodDealersAdded: dPeriodAdded,
            roleBreakdowns: districtRoleBreakdowns,
            gm: districtRoleBreakdowns['GM'] || { count: 0, names: [], breakdown: [] },
            rm: districtRoleBreakdowns['RM'] || { count: 0, names: [], breakdown: [] },
            sm: districtRoleBreakdowns['SM'] || { count: 0, names: [], breakdown: [] },
            coordinator: districtRoleBreakdowns['COORDINATOR'] || { count: 0, names: [], breakdown: [] },
            asm: districtRoleBreakdowns['ASM'] || { count: 0, names: [], breakdown: [] },
            executive: districtRoleBreakdowns['EXECUTIVE'] || districtRoleBreakdowns[lowestRoleCode] || { count: 0, names: [], breakdown: [] },
            unassigned: dUnassigned.length,
            unassignedDealers: dUnassigned,
            allDealers: dDealers.map(formatDealerSummary)
          };
        })
        .sort((a, b) => b.totalDealers - a.totalDealers || a.district.localeCompare(b.district));

      stateWiseDealerTable.push({
        state: stateName,
        totalDealers: totalCount,
        periodDealersAdded: periodAddedCount,
        roleBreakdowns: stateRoleBreakdowns,
        gm: stateGm,
        rm: stateRm,
        sm: stateSm,
        coordinator: stateCoordinator,
        asm: stateAsm,
        executive: stateExec,
        unassigned: unassignedCount,
        unassignedDealers: unassignedList,
        allDealers: sDealers.map(formatDealerSummary),
        districts: districtBreakdowns
      });
    }

    const dealerRoleTotals: Record<string, number> = {};
    for (const r of effectiveCrmRoles) {
      dealerRoleTotals[r.code] = stateWiseDealerTable.reduce(
        (sum, s) => sum + (s.roleBreakdowns?.[r.code]?.count || 0),
        0
      );
    }

    const stateWiseDealerSummary = {
      totalDealers: totalAllDealers,
      totalPeriodDealersAdded: periodDealersAdded,
      roleTotals: dealerRoleTotals,
      totalGm: totalAllGm,
      totalRm: totalAllRm,
      totalSm: totalAllSm,
      totalCoordinator: totalAllCoordinator,
      totalAsm: totalAllAsm,
      totalExecutive: totalAllExec,
      totalUnassigned: totalAllUnassigned
    };

    // ─── TABLE 2: State & District Field Visits & Progress Breakdown ───
    const formatVisitSummary = (m: any) => ({
      id: m.id,
      scheduledDate: m.scheduledDate,
      scheduledTime: m.scheduledTime || null,
      status: m.status,
      purpose: m.purpose || null,
      meetingType: m.meetingType || null,
      notes: m.notes || null,
      outcome: m.outcome || null,
      dealerId: m.dealer?.id || null,
      dealerName: m.dealer?.name || 'Unknown Dealer',
      dealerPhone: m.dealer?.phone || null,
      dealerArea: m.dealer?.area || null,
      state: m.dealer?.state?.trim() || 'Other',
      district: m.dealer?.district?.trim() || 'Other',
      visitorName: m.assignedTo ? `${m.assignedTo.firstName} ${m.assignedTo.lastName}`.trim() : 'Unassigned',
      visitorRole: m.assignedTo?.crmRole || 'EXECUTIVE',
      scheduledByName: m.scheduledBy ? `${m.scheduledBy.firstName} ${m.scheduledBy.lastName}`.trim() : null
    });

    const buildRoleVisitsBreakdown = (
      meetings: any[],
      roleGetter: (m: any) => { id: string; firstName: string; lastName: string } | null
    ) => {
      const userMap = new Map<string, { userId: string; name: string; visits: any[] }>();

      meetings.forEach((m) => {
        const u = roleGetter(m);
        if (u) {
          if (!userMap.has(u.id)) {
            userMap.set(u.id, {
              userId: u.id,
              name: `${u.firstName} ${u.lastName}`.trim(),
              visits: []
            });
          }
          userMap.get(u.id)!.visits.push(formatVisitSummary(m));
        }
      });

      const breakdown = Array.from(userMap.values())
        .map((entry) => ({
          userId: entry.userId,
          name: entry.name,
          count: entry.visits.length,
          completedCount: entry.visits.filter((v) => v.status === 'COMPLETED').length,
          scheduledCount: entry.visits.filter((v) => v.status === 'SCHEDULED').length,
          visits: entry.visits
        }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

      return {
        count: meetings.filter((m) => Boolean(roleGetter(m))).length,
        names: breakdown.map((b) => b.name),
        breakdown
      };
    };

    const stateVisitsMeetingsMap = new Map<string, typeof allMeetingsInScope>();
    allMeetingsInScope.forEach((m) => {
      const s = m.dealer?.state?.trim() || 'Other';
      if (!stateVisitsMeetingsMap.has(s)) stateVisitsMeetingsMap.set(s, []);
      stateVisitsMeetingsMap.get(s)!.push(m);
    });

    const stateWiseVisitsTable = Array.from(stateVisitsMeetingsMap.keys())
      .sort()
      .map((st) => {
        const sMeetings = stateVisitsMeetingsMap.get(st) || [];
        const totalVisits = sMeetings.length;
        const completedVisits = sMeetings.filter((m) => m.status === 'COMPLETED').map(formatVisitSummary);
        const scheduledVisits = sMeetings.filter((m) => m.status === 'SCHEDULED').map(formatVisitSummary);
        const followUpVisits = sMeetings.filter((m) => m.followUpDate && !m.followUpCompleted).map(formatVisitSummary);

        const stateVisitRoleBreakdowns: Record<string, any> = {};
        for (const r of effectiveCrmRoles) {
          stateVisitRoleBreakdowns[r.code] = buildRoleVisitsBreakdown(
            sMeetings,
            (m) => getMeetingRoleUser(m, r.code)
          );
        }

        const vGm = stateVisitRoleBreakdowns['GM'] || { count: 0, names: [], breakdown: [] };
        const vRm = stateVisitRoleBreakdowns['RM'] || { count: 0, names: [], breakdown: [] };
        const vSm = stateVisitRoleBreakdowns['SM'] || { count: 0, names: [], breakdown: [] };
        const vCoordinator = stateVisitRoleBreakdowns['COORDINATOR'] || { count: 0, names: [], breakdown: [] };
        const vAsm = stateVisitRoleBreakdowns['ASM'] || { count: 0, names: [], breakdown: [] };
        const vExec = stateVisitRoleBreakdowns['EXECUTIVE'] || stateVisitRoleBreakdowns[lowestRoleCode] || { count: 0, names: [], breakdown: [] };

        // District drilldown for visits in this state
        const districtVisitsMap = new Map<string, typeof sMeetings>();
        sMeetings.forEach((m) => {
          const d = m.dealer?.district?.trim() || 'Other';
          if (!districtVisitsMap.has(d)) districtVisitsMap.set(d, []);
          districtVisitsMap.get(d)!.push(m);
        });

        const districtVisitsBreakdown = Array.from(districtVisitsMap.keys())
          .sort()
          .map((dist) => {
            const dMeetings = districtVisitsMap.get(dist) || [];
            const districtVisitRoleBreakdowns: Record<string, any> = {};
            for (const r of effectiveCrmRoles) {
              districtVisitRoleBreakdowns[r.code] = buildRoleVisitsBreakdown(
                dMeetings,
                (m) => getMeetingRoleUser(m, r.code)
              );
            }

            return {
              district: dist,
              state: st,
              total: dMeetings.length,
              completed: dMeetings.filter((m) => m.status === 'COMPLETED').length,
              scheduled: dMeetings.filter((m) => m.status === 'SCHEDULED').length,
              followUps: dMeetings.filter((m) => m.followUpDate && !m.followUpCompleted).length,
              roleBreakdowns: districtVisitRoleBreakdowns,
              gm: districtVisitRoleBreakdowns['GM'] || { count: 0, names: [], breakdown: [] },
              rm: districtVisitRoleBreakdowns['RM'] || { count: 0, names: [], breakdown: [] },
              sm: districtVisitRoleBreakdowns['SM'] || { count: 0, names: [], breakdown: [] },
              coordinator: districtVisitRoleBreakdowns['COORDINATOR'] || { count: 0, names: [], breakdown: [] },
              asm: districtVisitRoleBreakdowns['ASM'] || { count: 0, names: [], breakdown: [] },
              executive: districtVisitRoleBreakdowns['EXECUTIVE'] || districtVisitRoleBreakdowns[lowestRoleCode] || { count: 0, names: [], breakdown: [] },
              allVisits: dMeetings.map(formatVisitSummary),
              completedVisits: dMeetings.filter((m) => m.status === 'COMPLETED').map(formatVisitSummary),
              scheduledVisits: dMeetings.filter((m) => m.status === 'SCHEDULED').map(formatVisitSummary),
              followUpVisits: dMeetings.filter((m) => m.followUpDate && !m.followUpCompleted).map(formatVisitSummary)
            };
          })
          .sort((a, b) => b.total - a.total || a.district.localeCompare(b.district));

        return {
          state: st,
          total: totalVisits,
          completed: completedVisits.length,
          scheduled: scheduledVisits.length,
          followUps: followUpVisits.length,
          roleBreakdowns: stateVisitRoleBreakdowns,
          gm: vGm,
          rm: vRm,
          sm: vSm,
          coordinator: vCoordinator,
          asm: vAsm,
          executive: vExec,
          allVisits: sMeetings.map(formatVisitSummary),
          completedVisits,
          scheduledVisits,
          followUpVisits,
          districts: districtVisitsBreakdown
        };
      });

    const visitRoleTotals: Record<string, number> = {};
    for (const r of effectiveCrmRoles) {
      visitRoleTotals[r.code] = stateWiseVisitsTable.reduce(
        (sum, s) => sum + (s.roleBreakdowns?.[r.code]?.count || 0),
        0
      );
    }

    const stateWiseVisitsSummary = {
      totalVisits: stateWiseVisitsTable.reduce((sum, s) => sum + (s.total || 0), 0),
      totalCompleted: stateWiseVisitsTable.reduce((sum, s) => sum + (s.completed || 0), 0),
      totalScheduled: stateWiseVisitsTable.reduce((sum, s) => sum + (s.scheduled || 0), 0),
      totalFollowUps: stateWiseVisitsTable.reduce((sum, s) => sum + (s.followUps || 0), 0),
      roleTotals: visitRoleTotals
    };

    // ─── TABLE 3: TOP Visits / Staff Leaderboard (Image 1) ───
    const topStaffMap = new Map<string, {
      userId: string;
      name: string;
      email: string;
      crmRole: string;
      visitsScheduled: number;
      visitsDone: number;
      dealersAddedCount: number;
      dealersAssignedCount: number;
      quotationsCount: number;
      quotationsValue: number;
      quotationsAcceptedCount: number;
      quotationsAcceptedValue: number;
      paymentsCollected: number;
      ordersClosedCount: number;
    }>();

    // Pre-seed team members in scope so all CRM team members appear, even if 0 activity in this period:
    (teamMembersToInclude || []).forEach((u) => {
      topStaffMap.set(u.id, {
        userId: u.id,
        name: `${u.firstName} ${u.lastName}`.trim() || 'Team Member',
        email: u.email || '',
        crmRole: u.crmRole || 'EXECUTIVE',
        visitsScheduled: 0,
        visitsDone: 0,
        dealersAddedCount: 0,
        dealersAssignedCount: 0,
        quotationsCount: 0,
        quotationsValue: 0,
        quotationsAcceptedCount: 0,
        quotationsAcceptedValue: 0,
        paymentsCollected: 0,
        ordersClosedCount: 0,
      });
    });

    // 1. Process Dealers (Assigned count & Created in period count)
    allDealersInScope.forEach((d) => {
      // Assigned to rep
      if (d.assignedToId && d.assignedTo) {
        const uid = d.assignedToId;
        if (!topStaffMap.has(uid)) {
          topStaffMap.set(uid, {
            userId: uid,
            name: `${d.assignedTo.firstName} ${d.assignedTo.lastName}`.trim(),
            email: d.assignedTo.email || '',
            crmRole: d.assignedTo.crmRole || 'EXECUTIVE',
            visitsScheduled: 0,
            visitsDone: 0,
            dealersAddedCount: 0,
            dealersAssignedCount: 0,
            quotationsCount: 0,
            quotationsValue: 0,
            quotationsAcceptedCount: 0,
            quotationsAcceptedValue: 0,
            paymentsCollected: 0,
            ordersClosedCount: 0,
          });
        }
        topStaffMap.get(uid)!.dealersAssignedCount += 1;
      }

      // Created in period by rep
      const isPeriodDealer = dateFilter.gte
        ? d.createdAt >= dateFilter.gte && (!dateFilter.lte || d.createdAt <= dateFilter.lte)
        : true;

      if (isPeriodDealer && d.createdById && d.createdBy) {
        const uid = d.createdById;
        if (!topStaffMap.has(uid)) {
          topStaffMap.set(uid, {
            userId: uid,
            name: `${d.createdBy.firstName} ${d.createdBy.lastName}`.trim(),
            email: d.createdBy.email || '',
            crmRole: d.createdBy.crmRole || 'EXECUTIVE',
            visitsScheduled: 0,
            visitsDone: 0,
            dealersAddedCount: 0,
            dealersAssignedCount: 0,
            quotationsCount: 0,
            quotationsValue: 0,
            quotationsAcceptedCount: 0,
            quotationsAcceptedValue: 0,
            paymentsCollected: 0,
            ordersClosedCount: 0,
          });
        }
        topStaffMap.get(uid)!.dealersAddedCount += 1;
      }
    });

    // 2. Process Field Meetings
    allMeetingsInScope.forEach((m) => {
      if (!m.assignedTo) return;
      const uid = m.assignedTo.id;
      if (!topStaffMap.has(uid)) {
        topStaffMap.set(uid, {
          userId: uid,
          name: `${m.assignedTo.firstName} ${m.assignedTo.lastName}`.trim(),
          email: m.assignedTo.email || '',
          crmRole: m.assignedTo.crmRole || 'EXECUTIVE',
          visitsScheduled: 0,
          visitsDone: 0,
          dealersAddedCount: 0,
          dealersAssignedCount: 0,
          quotationsCount: 0,
          quotationsValue: 0,
          quotationsAcceptedCount: 0,
          quotationsAcceptedValue: 0,
          paymentsCollected: 0,
          ordersClosedCount: 0,
        });
      }
      const entry = topStaffMap.get(uid)!;
      entry.visitsScheduled += 1;
      if (m.status === 'COMPLETED') entry.visitsDone += 1;
      if (m.outcome === 'ORDER_CLOSED') entry.ordersClosedCount += 1;
    });

    // 3. Process Quotations & Accepted Commercial Deals
    periodQuotes.forEach((q: any) => {
      const uid = q.createdById;
      if (!topStaffMap.has(uid) && q.createdBy) {
        topStaffMap.set(uid, {
          userId: uid,
          name: `${q.createdBy.firstName} ${q.createdBy.lastName}`.trim(),
          email: q.createdBy.email || '',
          crmRole: q.createdBy.crmRole || 'EXECUTIVE',
          visitsScheduled: 0,
          visitsDone: 0,
          dealersAddedCount: 0,
          dealersAssignedCount: 0,
          quotationsCount: 0,
          quotationsValue: 0,
          quotationsAcceptedCount: 0,
          quotationsAcceptedValue: 0,
          paymentsCollected: 0,
          ordersClosedCount: 0,
        });
      }
      if (topStaffMap.has(uid)) {
        const entry = topStaffMap.get(uid)!;
        entry.quotationsCount += 1;
        entry.quotationsValue += (q.grandTotal || 0);
        if (q.status === 'ACCEPTED' || q.status === 'DELIVERED') {
          entry.ordersClosedCount += 1;
          entry.quotationsAcceptedCount += 1;
          entry.quotationsAcceptedValue += (q.grandTotal || 0);
        }
      }
    });

    // 4. Process Payments Collected
    periodPayments.forEach((p: any) => {
      const uid = p.receivedById;
      if (uid) {
        if (!topStaffMap.has(uid) && p.receivedBy) {
          topStaffMap.set(uid, {
            userId: uid,
            name: `${p.receivedBy.firstName} ${p.receivedBy.lastName}`.trim(),
            email: p.receivedBy.email || '',
            crmRole: p.receivedBy.crmRole || 'EXECUTIVE',
            visitsScheduled: 0,
            visitsDone: 0,
            dealersAddedCount: 0,
            dealersAssignedCount: 0,
            quotationsCount: 0,
            quotationsValue: 0,
            quotationsAcceptedCount: 0,
            quotationsAcceptedValue: 0,
            paymentsCollected: 0,
            ordersClosedCount: 0,
          });
        }
        if (topStaffMap.has(uid)) {
          topStaffMap.get(uid)!.paymentsCollected += (p.amount || 0);
        }
      }
    });

    const topStaffLeaderboard = Array.from(topStaffMap.values())
      .map((staff) => ({
        ...staff,
        visitsRemaining: Math.max(0, staff.visitsScheduled - staff.visitsDone),
        visitsCompletionRate: staff.visitsScheduled > 0 ? Math.round((staff.visitsDone / staff.visitsScheduled) * 100) : 0,
        quotationsConversionRate: staff.quotationsCount > 0 ? Math.round((staff.quotationsAcceptedCount / staff.quotationsCount) * 100) : 0,
      }))
      .sort((a, b) => b.visitsDone - a.visitsDone || b.quotationsAcceptedValue - a.quotationsAcceptedValue || b.quotationsValue - a.quotationsValue)
      .slice(0, 100);

    return {
      timeframe,
      overview: {
        // Period specific metrics
        periodDealersAdded,
        meetingsScheduled,
        meetingsDone,
        meetingsRemaining,
        pendingFollowUps,
        quotationsCount,
        quotationsValue,
        quotationsAcceptedCount,
        quotationsAcceptedValue,
        paymentsCollected,
        amountPendingFromAccepted,

        // Total all-time network metrics
        totalDealers,
        totalMeetingsAllTime,
        totalCompletedAllTime,
        totalPendingAllTime,
        totalQuotationsCount,
        totalQuotationsValue,
        totalQuotationsAcceptedCount,
        totalQuotationsAcceptedValue,
        totalPaymentsCollected,
        totalAmountPendingFromAccepted,
      },
      stateWiseDealerTable,
      stateWiseDealerSummary,
      stateWiseVisitsTable,
      stateWiseVisitsSummary,
      crmRoles: effectiveCrmRoles,
      topStaffLeaderboard,
      userWiseStats: topStaffLeaderboard,
      todaysMeetingsList: allMeetingsInScope.slice(0, 20),
      pendingFollowUpsList: dueFollowUps.slice(0, 20)
    };
  }

  // -----------------------------------------------------
  // Sales CRM Reports & Analytics (Person, State, District, Pincode)
  // -----------------------------------------------------
  async getSalesCrmReports(
    tenantId: string,
    query: {
      timeframe?: string;
      startDate?: string;
      endDate?: string;
      date?: string;
      month?: string;
      state?: string;
      zoneId?: string;
      district?: string;
      pincode?: string;
      role?: string;
      search?: string;
    },
    userContext: { isSuperAdmin: boolean; userId: string }
  ) {
    const timeframe = query.timeframe || 'this_month';
    const now = new Date();
    let dateFilter: any = {};

    // Standard Indian Timezone (+05:30) date handling
    if (timeframe === 'today') {
      const istFormatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      const istDateStr = istFormatter.format(now);
      const startOfDay = new Date(`${istDateStr}T00:00:00+05:30`);
      const endOfDay = new Date(`${istDateStr}T23:59:59.999+05:30`);
      dateFilter = { gte: startOfDay, lte: endOfDay };
    } else if (timeframe === 'yesterday') {
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const istFormatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      const istDateStr = istFormatter.format(yesterday);
      const startOfDay = new Date(`${istDateStr}T00:00:00+05:30`);
      const endOfDay = new Date(`${istDateStr}T23:59:59.999+05:30`);
      dateFilter = { gte: startOfDay, lte: endOfDay };
    } else if (timeframe === 'this_week') {
      const day = now.getDay();
      const diffToMonday = (day === 0 ? -6 : 1) - day;
      const monday = new Date(now);
      monday.setDate(now.getDate() + diffToMonday);
      monday.setHours(0, 0, 0, 0);
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      sunday.setHours(23, 59, 59, 999);
      dateFilter = { gte: monday, lte: sunday };
    } else if (timeframe === 'this_month') {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      dateFilter = { gte: startOfMonth, lte: endOfMonth };
    } else if (timeframe === 'this_quarter') {
      const qMonth = Math.floor(now.getMonth() / 3) * 3;
      const startOfQuarter = new Date(now.getFullYear(), qMonth, 1, 0, 0, 0, 0);
      const endOfQuarter = new Date(now.getFullYear(), qMonth + 3, 0, 23, 59, 59, 999);
      dateFilter = { gte: startOfQuarter, lte: endOfQuarter };
    } else if (timeframe === 'this_year') {
      const startOfYear = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
      const endOfYear = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
      dateFilter = { gte: startOfYear, lte: endOfYear };
    } else if (timeframe === 'select_month' && query.month) {
      const [year, m] = query.month.split('-').map(Number);
      const startOfMonth = new Date(`${year}-${String(m).padStart(2, '0')}-01T00:00:00+05:30`);
      const lastDay = new Date(year, m, 0).getDate();
      const endOfMonth = new Date(`${year}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}T23:59:59.999+05:30`);
      dateFilter = { gte: startOfMonth, lte: endOfMonth };
    } else if (timeframe === 'custom' || timeframe === 'range' || (query.startDate && query.endDate)) {
      const s = query.startDate || query.date || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      const e = query.endDate || query.date || s;
      const dStart = new Date(`${s}T00:00:00+05:30`);
      const dEnd = new Date(`${e}T23:59:59.999+05:30`);
      dateFilter = { gte: dStart, lte: dEnd };
    } else if (timeframe === 'date' && query.date) {
      const dStart = new Date(`${query.date}T00:00:00+05:30`);
      const dEnd = new Date(`${query.date}T23:59:59.999+05:30`);
      dateFilter = { gte: dStart, lte: dEnd };
    }

    // Base query conditions
    const dealerWhere: any = { tenantId, isActive: true };
    const meetingWhere: any = { tenantId };
    const quoteTenantCondition = {
      OR: [
        { lead: { tenantId } },
        { dealer: { tenantId } },
        { company: { tenantId } },
        { createdBy: { tenantId } },
        { template: { config: { tenantId } } }
      ]
    };
    const quoteWhere: any = { AND: [quoteTenantCondition] };
    const paymentWhere: any = { tenantId };

    if (query.state && query.state.trim() !== '') {
      const s = query.state.trim();
      dealerWhere.state = { equals: s, mode: 'insensitive' };
      meetingWhere.dealer = { ...(meetingWhere.dealer || {}), state: { equals: s, mode: 'insensitive' } };
      quoteWhere.AND.push({
        OR: [
          { dealer: { state: { equals: s, mode: 'insensitive' } } },
          { lead: { state: { equals: s, mode: 'insensitive' } } },
          { consigneeState: { equals: s, mode: 'insensitive' } },
          { buyerState: { equals: s, mode: 'insensitive' } }
        ]
      });
    }

    if (query.zoneId && query.zoneId.trim() !== '') {
      const zone = await prisma.crmZone.findFirst({
        where: { id: query.zoneId.trim(), tenantId, isActive: true }
      });
      if (zone && zone.districts && zone.districts.length > 0) {
        dealerWhere.district = { in: zone.districts, mode: 'insensitive' };
        meetingWhere.dealer = { ...(meetingWhere.dealer || {}), district: { in: zone.districts, mode: 'insensitive' } };
        quoteWhere.AND.push({
          OR: [
            { dealer: { district: { in: zone.districts, mode: 'insensitive' } } },
            { lead: { district: { in: zone.districts, mode: 'insensitive' } } }
          ]
        });
      }
    }
    if (query.district && query.district.trim() !== '') {
      const d = query.district.trim();
      dealerWhere.district = { equals: d, mode: 'insensitive' };
      meetingWhere.dealer = { ...(meetingWhere.dealer || {}), district: { equals: d, mode: 'insensitive' } };
      quoteWhere.AND.push({
        OR: [
          { dealer: { district: { equals: d, mode: 'insensitive' } } },
          { lead: { district: { equals: d, mode: 'insensitive' } } }
        ]
      });
    }

    if (query.pincode && query.pincode.trim() !== '') {
      const pin = query.pincode.trim();
      dealerWhere.pincode = { contains: pin };
      meetingWhere.dealer = { ...(meetingWhere.dealer || {}), pincode: { contains: pin } };
      quoteWhere.AND.push({
        OR: [
          { dealer: { pincode: { contains: pin } } },
          { lead: { pincode: { contains: pin } } }
        ]
      });
    }

    // Role and hierarchy territorial scoping for non-superadmins
    if (!userContext.isSuperAdmin) {
      const reporteeUserIds = await getReporteeUserIds(tenantId, userContext.userId);
      const territoryScope = await getUserTerritoryScope(tenantId, userContext.userId);
      const teamUserIds = [userContext.userId, ...reporteeUserIds];

      meetingWhere.OR = [
        { assignedToId: { in: teamUserIds } },
        { scheduledById: { in: teamUserIds } }
      ];

      quoteWhere.AND.push({
        OR: [
          { createdById: { in: teamUserIds } },
          { dealer: { assignedToId: { in: teamUserIds } } },
          { dealer: { gmId: { in: teamUserIds } } },
          { dealer: { rmId: { in: teamUserIds } } },
          { dealer: { smId: { in: teamUserIds } } },
          { dealer: { asmId: { in: teamUserIds } } },
          { lead: { assignedToId: { in: teamUserIds } } }
        ]
      });

      const dealerOrConditions: any[] = [
        { assignedToId: { in: teamUserIds } },
        { gmId: { in: teamUserIds } },
        { rmId: { in: teamUserIds } },
        { smId: { in: teamUserIds } },
        { asmId: { in: teamUserIds } },
        { createdById: { in: teamUserIds } }
      ];
      if (territoryScope.states.length > 0) {
        dealerOrConditions.push({ state: { in: territoryScope.states, mode: 'insensitive' } });
      }
      if (territoryScope.districts.length > 0) {
        dealerOrConditions.push({ district: { in: territoryScope.districts, mode: 'insensitive' } });
      }
      if (territoryScope.pincodes.length > 0) {
        dealerOrConditions.push({ pincode: { in: territoryScope.pincodes } });
      }
      dealerWhere.OR = dealerOrConditions;
    }

    // Apply period date filters to meetings, quotes, payments
    if (Object.keys(dateFilter).length > 0) {
      meetingWhere.scheduledDate = dateFilter;
      quoteWhere.AND.push({
        OR: [
          { date: dateFilter },
          { createdAt: dateFilter }
        ]
      });
      paymentWhere.paymentDate = dateFilter;
    }

    // Execute queries in parallel
    const [
      allDealers,
      allMeetings,
      allQuotes,
      allPayments,
      salesUsers,
      territoryAssignments,
      crmRoles
    ] = await Promise.all([
      prisma.dealer.findMany({
        where: dealerWhere,
        select: {
          id: true,
          name: true,
          phone: true,
          state: true,
          district: true,
          pincode: true,
          area: true,
          createdAt: true,
          assignedToId: true,
          createdById: true,
          gmId: true,
          rmId: true,
          smId: true,
          asmId: true,
          assignedTo: { select: { id: true, firstName: true, lastName: true, crmRole: true, email: true } },
          createdBy: { select: { id: true, firstName: true, lastName: true, crmRole: true, email: true } },
          gm: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
          rm: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
          sm: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
          asm: { select: { id: true, firstName: true, lastName: true, crmRole: true } }
        }
      }),
      prisma.dealerMeeting.findMany({
        where: meetingWhere,
        select: {
          id: true,
          status: true,
          scheduledDate: true,
          scheduledTime: true,
          outcome: true,
          dealerId: true,
          assignedToId: true,
          dealer: { select: { id: true, name: true, state: true, district: true, pincode: true, area: true } },
          assignedTo: { select: { id: true, firstName: true, lastName: true, crmRole: true, email: true } }
        }
      }),
      prisma.quotation.findMany({
        where: quoteWhere,
        select: {
          id: true,
          grandTotal: true,
          status: true,
          date: true,
          createdAt: true,
          createdById: true,
          dealerId: true,
          dealer: { select: { id: true, name: true, state: true, district: true, pincode: true, area: true } },
          createdBy: { select: { id: true, firstName: true, lastName: true, crmRole: true, email: true } },
          payments: { select: { id: true, amount: true, paymentDate: true } }
        }
      }),
      prisma.quotationPayment.findMany({
        where: paymentWhere,
        select: {
          id: true,
          amount: true,
          paymentDate: true,
          receivedById: true,
          quotationId: true,
          quotation: { select: { id: true, dealer: { select: { state: true, district: true, pincode: true } } } },
          receivedBy: { select: { id: true, firstName: true, lastName: true, crmRole: true, email: true } }
        }
      }),
      prisma.user.findMany({
        where: {
          tenantId,
          isActive: true,
          OR: [
            { isSalesUser: true },
            { crmRole: { not: null } }
          ]
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          crmRole: true,
          crmReportsToId: true,
          crmReportsTo: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
          crmTerritories: true
        },
        orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }]
      }),
      prisma.crmTerritoryAssignment.findMany({
        where: { tenantId },
        include: { user: { select: { id: true, firstName: true, lastName: true, crmRole: true } } }
      }),
      prisma.crmRoleDefinition.findMany({
        where: { tenantId, isActive: true },
        orderBy: { level: 'asc' },
        select: { id: true, code: true, name: true, level: true, description: true }
      })
    ]);

    const effectiveCrmRoles = (crmRoles && crmRoles.length > 0)
      ? crmRoles
      : [
          { id: 'gm', code: 'GM', name: 'General Manager', level: 1 },
          { id: 'rm', code: 'RM', name: 'Regional Manager', level: 2 },
          { id: 'sm', code: 'SM', name: 'Sales Manager', level: 3 },
          { id: 'asm', code: 'ASM', name: 'Area Sales Manager', level: 4 },
          { id: 'executive', code: 'EXECUTIVE', name: 'Sales Executive', level: 5 }
        ];

    // Check helper for period creation
    const isPeriodDealer = (createdDate: Date) => {
      if (!dateFilter.gte) return true;
      return createdDate >= dateFilter.gte && (!dateFilter.lte || createdDate <= dateFilter.lte);
    };

    // ─── 1. OVERALL SUMMARY ───
    const totalDealers = allDealers.length;
    const dealersAddedInPeriod = allDealers.filter((d) => isPeriodDealer(d.createdAt)).length;
    const visitsScheduled = allMeetings.length;
    const visitsCompleted = allMeetings.filter((m) => m.status === 'COMPLETED').length;
    const visitsCompletionRate = visitsScheduled > 0 ? Math.round((visitsCompleted / visitsScheduled) * 100) : 0;
    const quotationsCount = allQuotes.length;
    const quotationsValue = allQuotes.reduce((sum, q) => sum + (q.grandTotal || 0), 0);
    const acceptedQuotes = allQuotes.filter((q) => q.status === 'ACCEPTED' || q.status === 'DELIVERED');
    const quotationsAcceptedCount = acceptedQuotes.length;
    const quotationsAcceptedValue = acceptedQuotes.reduce((sum, q) => sum + (q.grandTotal || 0), 0);
    const quotationsConversionRate = quotationsCount > 0 ? Math.round((quotationsAcceptedCount / quotationsCount) * 100) : 0;
    const paymentsCollected = allPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const pendingAmount = Math.max(0, quotationsAcceptedValue - paymentsCollected);
    const paymentRealizationRate = quotationsAcceptedValue > 0 ? Math.min(100, Math.round((paymentsCollected / quotationsAcceptedValue) * 100)) : 0;
    const avgOrderValue = quotationsAcceptedCount > 0 ? Math.round(quotationsAcceptedValue / quotationsAcceptedCount) : 0;

    const summary = {
      totalDealers,
      dealersAddedInPeriod,
      visitsScheduled,
      visitsCompleted,
      visitsCompletionRate,
      quotationsCount,
      quotationsValue,
      quotationsAcceptedCount,
      quotationsAcceptedValue,
      quotationsConversionRate,
      paymentsCollected,
      pendingAmount,
      paymentRealizationRate,
      avgOrderValue
    };

    // ─── 2. PERSON-WISE REPORT (GM, RM, SM, ASM, Executive Wise) ───
    const personMap = new Map<string, {
      userId: string;
      name: string;
      email: string;
      crmRole: string;
      reportingToName: string | null;
      reportingToRole: string | null;
      teamMembersCount: number;
      dealersAssigned: number;
      dealersAdded: number;
      visitsScheduled: number;
      visitsCompleted: number;
      visitsCompletionRate: number;
      quotationsIssued: number;
      quotationsIssuedValue: number;
      quotationsAccepted: number;
      quotationsAcceptedValue: number;
      quotationsConversionRate: number;
      paymentsCollected: number;
      states: Set<string>;
    }>();

    // Initialize all sales users
    salesUsers.forEach((u) => {
      personMap.set(u.id, {
        userId: u.id,
        name: `${u.firstName} ${u.lastName}`.trim(),
        email: u.email,
        crmRole: u.crmRole || 'EXECUTIVE',
        reportingToName: u.crmReportsTo ? `${u.crmReportsTo.firstName} ${u.crmReportsTo.lastName}`.trim() : null,
        reportingToRole: u.crmReportsTo?.crmRole || null,
        teamMembersCount: salesUsers.filter((sub) => sub.crmReportsToId === u.id).length,
        dealersAssigned: 0,
        dealersAdded: 0,
        visitsScheduled: 0,
        visitsCompleted: 0,
        visitsCompletionRate: 0,
        quotationsIssued: 0,
        quotationsIssuedValue: 0,
        quotationsAccepted: 0,
        quotationsAcceptedValue: 0,
        quotationsConversionRate: 0,
        paymentsCollected: 0,
        states: new Set<string>()
      });
    });

    // Attribute dealers
    allDealers.forEach((d) => {
      if (d.state) {
        if (d.assignedToId && personMap.has(d.assignedToId)) personMap.get(d.assignedToId)!.states.add(d.state);
        if (d.gmId && personMap.has(d.gmId)) personMap.get(d.gmId)!.states.add(d.state);
        if (d.rmId && personMap.has(d.rmId)) personMap.get(d.rmId)!.states.add(d.state);
        if (d.asmId && personMap.has(d.asmId)) personMap.get(d.asmId)!.states.add(d.state);
      }

      // Check assigned rep
      if (d.assignedToId && personMap.has(d.assignedToId)) {
        personMap.get(d.assignedToId)!.dealersAssigned += 1;
      }

      // Check created in period
      if (isPeriodDealer(d.createdAt) && d.createdById) {
        if (!personMap.has(d.createdById) && d.createdBy) {
          personMap.set(d.createdById, {
            userId: d.createdById,
            name: `${d.createdBy.firstName} ${d.createdBy.lastName}`.trim(),
            email: d.createdBy.email,
            crmRole: d.createdBy.crmRole || 'EXECUTIVE',
            reportingToName: null,
            reportingToRole: null,
            teamMembersCount: 0,
            dealersAssigned: 0,
            dealersAdded: 0,
            visitsScheduled: 0,
            visitsCompleted: 0,
            visitsCompletionRate: 0,
            quotationsIssued: 0,
            quotationsIssuedValue: 0,
            quotationsAccepted: 0,
            quotationsAcceptedValue: 0,
            quotationsConversionRate: 0,
            paymentsCollected: 0,
            states: new Set<string>(d.state ? [d.state] : [])
          });
        }
        if (personMap.has(d.createdById)) {
          personMap.get(d.createdById)!.dealersAdded += 1;
        }
      }
    });

    // Attribute meetings
    allMeetings.forEach((m) => {
      if (!m.assignedTo) return;
      const uid = m.assignedTo.id;
      if (!personMap.has(uid)) {
        personMap.set(uid, {
          userId: uid,
          name: `${m.assignedTo.firstName} ${m.assignedTo.lastName}`.trim(),
          email: m.assignedTo.email,
          crmRole: m.assignedTo.crmRole || 'EXECUTIVE',
          reportingToName: null,
          reportingToRole: null,
          teamMembersCount: 0,
          dealersAssigned: 0,
          dealersAdded: 0,
          visitsScheduled: 0,
          visitsCompleted: 0,
          visitsCompletionRate: 0,
          quotationsIssued: 0,
          quotationsIssuedValue: 0,
          quotationsAccepted: 0,
          quotationsAcceptedValue: 0,
          quotationsConversionRate: 0,
          paymentsCollected: 0,
          states: new Set<string>(m.dealer?.state ? [m.dealer.state] : [])
        });
      }
      const entry = personMap.get(uid)!;
      entry.visitsScheduled += 1;
      if (m.status === 'COMPLETED') entry.visitsCompleted += 1;
      if (m.dealer?.state) entry.states.add(m.dealer.state);
    });

    // Attribute quotations
    allQuotes.forEach((q) => {
      const uid = q.createdById;
      if (uid) {
        if (!personMap.has(uid) && q.createdBy) {
          personMap.set(uid, {
            userId: uid,
            name: `${q.createdBy.firstName} ${q.createdBy.lastName}`.trim(),
            email: q.createdBy.email,
            crmRole: q.createdBy.crmRole || 'EXECUTIVE',
            reportingToName: null,
            reportingToRole: null,
            teamMembersCount: 0,
            dealersAssigned: 0,
            dealersAdded: 0,
            visitsScheduled: 0,
            visitsCompleted: 0,
            visitsCompletionRate: 0,
            quotationsIssued: 0,
            quotationsIssuedValue: 0,
            quotationsAccepted: 0,
            quotationsAcceptedValue: 0,
            quotationsConversionRate: 0,
            paymentsCollected: 0,
            states: new Set<string>(q.dealer?.state ? [q.dealer.state] : [])
          });
        }
        if (personMap.has(uid)) {
          const entry = personMap.get(uid)!;
          entry.quotationsIssued += 1;
          entry.quotationsIssuedValue += (q.grandTotal || 0);
          if (q.status === 'ACCEPTED' || q.status === 'DELIVERED') {
            entry.quotationsAccepted += 1;
            entry.quotationsAcceptedValue += (q.grandTotal || 0);
          }
          if (q.dealer?.state) entry.states.add(q.dealer.state);
        }
      }
    });

    // Attribute payments
    allPayments.forEach((p) => {
      const uid = p.receivedById;
      if (uid && personMap.has(uid)) {
        personMap.get(uid)!.paymentsCollected += (p.amount || 0);
      }
    });

    let personWiseReport = Array.from(personMap.values()).map((p) => {
      const completionRate = p.visitsScheduled > 0 ? Math.round((p.visitsCompleted / p.visitsScheduled) * 100) : 0;
      const conversionRate = p.quotationsIssued > 0 ? Math.round((p.quotationsAccepted / p.quotationsIssued) * 100) : 0;
      const pendingBalance = Math.max(0, p.quotationsAcceptedValue - p.paymentsCollected);
      const realizationRate = p.quotationsAcceptedValue > 0 ? Math.min(100, Math.round((p.paymentsCollected / p.quotationsAcceptedValue) * 100)) : 0;
      const avgDealValue = p.quotationsAccepted > 0 ? Math.round(p.quotationsAcceptedValue / p.quotationsAccepted) : 0;
      return {
        ...p,
        visitsCompletionRate: completionRate,
        quotationsConversionRate: conversionRate,
        pendingBalance,
        realizationRate,
        avgDealValue,
        states: Array.from(p.states)
      };
    });

    // Role filter for person-wise
    if (query.role && query.role.trim() !== '' && query.role !== 'ALL') {
      const targetRole = query.role.trim().toUpperCase();
      personWiseReport = personWiseReport.filter((p) => p.crmRole.toUpperCase() === targetRole);
    }

    // Search filter for person-wise
    if (query.search && query.search.trim() !== '') {
      const term = query.search.trim().toLowerCase();
      personWiseReport = personWiseReport.filter(
        (p) => p.name.toLowerCase().includes(term) || p.email.toLowerCase().includes(term)
      );
    }

    // Default sort: highest completed visits or quotations accepted
    personWiseReport.sort((a, b) => b.visitsCompleted - a.visitsCompleted || b.quotationsAcceptedValue - a.quotationsAcceptedValue);

    // ─── 3. STATE-WISE REPORT ───
    const stateMap = new Map<string, {
      state: string;
      totalDealers: number;
      dealersAdded: number;
      visitsScheduled: number;
      visitsCompleted: number;
      visitsCompletionRate: number;
      quotationsCount: number;
      quotationsValue: number;
      quotationsAcceptedCount: number;
      quotationsAcceptedValue: number;
      quotationsConversionRate: number;
      paymentsCollected: number;
      pendingBalance: number;
      assignedGms: Set<string>;
      assignedRms: Set<string>;
      assignedAsms: Set<string>;
      assignedExecutives: Set<string>;
    }>();

    const getStateEntry = (stateName: string) => {
      const s = stateName.trim() || 'Other';
      if (!stateMap.has(s)) {
        stateMap.set(s, {
          state: s,
          totalDealers: 0,
          dealersAdded: 0,
          visitsScheduled: 0,
          visitsCompleted: 0,
          visitsCompletionRate: 0,
          quotationsCount: 0,
          quotationsValue: 0,
          quotationsAcceptedCount: 0,
          quotationsAcceptedValue: 0,
          quotationsConversionRate: 0,
          paymentsCollected: 0,
          pendingBalance: 0,
          assignedGms: new Set<string>(),
          assignedRms: new Set<string>(),
          assignedAsms: new Set<string>(),
          assignedExecutives: new Set<string>()
        });
      }
      return stateMap.get(s)!;
    };

    allDealers.forEach((d) => {
      const entry = getStateEntry(d.state || 'Other');
      entry.totalDealers += 1;
      if (isPeriodDealer(d.createdAt)) entry.dealersAdded += 1;
      if (d.gm) entry.assignedGms.add(`${d.gm.firstName} ${d.gm.lastName}`.trim());
      if (d.rm) entry.assignedRms.add(`${d.rm.firstName} ${d.rm.lastName}`.trim());
      if (d.asm) entry.assignedAsms.add(`${d.asm.firstName} ${d.asm.lastName}`.trim());
      if (d.assignedTo && d.assignedTo.crmRole === 'EXECUTIVE') {
        entry.assignedExecutives.add(`${d.assignedTo.firstName} ${d.assignedTo.lastName}`.trim());
      }
    });

    // Check territory assignments for managers
    territoryAssignments.forEach((t) => {
      if (t.state && t.user) {
        const entry = getStateEntry(t.state);
        const uName = `${t.user.firstName} ${t.user.lastName}`.trim();
        if (t.user.crmRole === 'GM') entry.assignedGms.add(uName);
        if (t.user.crmRole === 'RM') entry.assignedRms.add(uName);
        if (t.user.crmRole === 'ASM') entry.assignedAsms.add(uName);
      }
    });

    allMeetings.forEach((m) => {
      const entry = getStateEntry(m.dealer?.state || 'Other');
      entry.visitsScheduled += 1;
      if (m.status === 'COMPLETED') entry.visitsCompleted += 1;
    });

    allQuotes.forEach((q) => {
      const entry = getStateEntry(q.dealer?.state || 'Other');
      entry.quotationsCount += 1;
      entry.quotationsValue += (q.grandTotal || 0);
      if (q.status === 'ACCEPTED' || q.status === 'DELIVERED') {
        entry.quotationsAcceptedCount += 1;
        entry.quotationsAcceptedValue += (q.grandTotal || 0);
      }
    });

    allPayments.forEach((p) => {
      const entry = getStateEntry(p.quotation?.dealer?.state || 'Other');
      entry.paymentsCollected += (p.amount || 0);
    });

    let stateWiseReport = Array.from(stateMap.values()).map((s) => {
      const assignedLeadersByRole: Record<string, string[]> = {};
      for (const r of effectiveCrmRoles) {
        const leaders = Array.from(new Set(
          territoryAssignments
            .filter((t) => t.state?.toLowerCase() === s.state.toLowerCase() && t.user?.crmRole?.toUpperCase() === r.code.toUpperCase())
            .map((t) => `${t.user?.firstName || ''} ${t.user?.lastName || ''}`.trim())
            .filter(Boolean)
        ));
        assignedLeadersByRole[r.code] = leaders;
      }

      return {
        ...s,
        visitsCompletionRate: s.visitsScheduled > 0 ? Math.round((s.visitsCompleted / s.visitsScheduled) * 100) : 0,
        quotationsConversionRate: s.quotationsCount > 0 ? Math.round((s.quotationsAcceptedCount / s.quotationsCount) * 100) : 0,
        pendingBalance: Math.max(0, s.quotationsAcceptedValue - s.paymentsCollected),
        assignedLeadersByRole,
        assignedGms: Array.from(s.assignedGms),
        assignedRms: Array.from(s.assignedRms),
        assignedAsms: Array.from(s.assignedAsms),
        assignedExecutives: Array.from(s.assignedExecutives)
      };
    });

    if (query.search && query.search.trim() !== '') {
      const term = query.search.trim().toLowerCase();
      stateWiseReport = stateWiseReport.filter((s) => s.state.toLowerCase().includes(term));
    }
    stateWiseReport.sort((a, b) => b.totalDealers - a.totalDealers || b.visitsCompleted - a.visitsCompleted);

    // ─── 4. DISTRICT-WISE REPORT ───
    const districtMap = new Map<string, {
      district: string;
      state: string;
      totalDealers: number;
      dealersAdded: number;
      visitsScheduled: number;
      visitsCompleted: number;
      visitsCompletionRate: number;
      quotationsCount: number;
      quotationsValue: number;
      quotationsAcceptedCount: number;
      quotationsAcceptedValue: number;
      quotationsConversionRate: number;
      paymentsCollected: number;
      assignedAsms: Set<string>;
      assignedExecutives: Set<string>;
    }>();

    const getDistrictEntry = (districtName: string, stateName: string) => {
      const d = districtName.trim() || 'Other';
      const s = stateName.trim() || 'Other';
      const key = `${s}|||${d}`;
      if (!districtMap.has(key)) {
        districtMap.set(key, {
          district: d,
          state: s,
          totalDealers: 0,
          dealersAdded: 0,
          visitsScheduled: 0,
          visitsCompleted: 0,
          visitsCompletionRate: 0,
          quotationsCount: 0,
          quotationsValue: 0,
          quotationsAcceptedCount: 0,
          quotationsAcceptedValue: 0,
          quotationsConversionRate: 0,
          paymentsCollected: 0,
          assignedAsms: new Set<string>(),
          assignedExecutives: new Set<string>()
        });
      }
      return districtMap.get(key)!;
    };

    allDealers.forEach((d) => {
      const entry = getDistrictEntry(d.district || 'Other', d.state || 'Other');
      entry.totalDealers += 1;
      if (isPeriodDealer(d.createdAt)) entry.dealersAdded += 1;
      if (d.asm) entry.assignedAsms.add(`${d.asm.firstName} ${d.asm.lastName}`.trim());
      if (d.assignedTo) entry.assignedExecutives.add(`${d.assignedTo.firstName} ${d.assignedTo.lastName}`.trim());
    });

    allMeetings.forEach((m) => {
      const entry = getDistrictEntry(m.dealer?.district || 'Other', m.dealer?.state || 'Other');
      entry.visitsScheduled += 1;
      if (m.status === 'COMPLETED') entry.visitsCompleted += 1;
    });

    allQuotes.forEach((q) => {
      const entry = getDistrictEntry(q.dealer?.district || 'Other', q.dealer?.state || 'Other');
      entry.quotationsCount += 1;
      entry.quotationsValue += (q.grandTotal || 0);
      if (q.status === 'ACCEPTED' || q.status === 'DELIVERED') {
        entry.quotationsAcceptedCount += 1;
        entry.quotationsAcceptedValue += (q.grandTotal || 0);
      }
    });

    allPayments.forEach((p) => {
      const entry = getDistrictEntry(p.quotation?.dealer?.district || 'Other', p.quotation?.dealer?.state || 'Other');
      entry.paymentsCollected += (p.amount || 0);
    });

    let districtWiseReport = Array.from(districtMap.values()).map((dist) => {
      const pendingBalance = Math.max(0, dist.quotationsAcceptedValue - dist.paymentsCollected);
      const realizationRate = dist.quotationsAcceptedValue > 0 ? Math.min(100, Math.round((dist.paymentsCollected / dist.quotationsAcceptedValue) * 100)) : 0;
      return {
        ...dist,
        visitsCompletionRate: dist.visitsScheduled > 0 ? Math.round((dist.visitsCompleted / dist.visitsScheduled) * 100) : 0,
        quotationsConversionRate: dist.quotationsCount > 0 ? Math.round((dist.quotationsAcceptedCount / dist.quotationsCount) * 100) : 0,
        pendingBalance,
        realizationRate,
        assignedAsms: Array.from(dist.assignedAsms),
        assignedExecutives: Array.from(dist.assignedExecutives)
      };
    });

    if (query.search && query.search.trim() !== '') {
      const term = query.search.trim().toLowerCase();
      districtWiseReport = districtWiseReport.filter(
        (d) => d.district.toLowerCase().includes(term) || d.state.toLowerCase().includes(term)
      );
    }
    districtWiseReport.sort((a, b) => b.totalDealers - a.totalDealers || b.visitsCompleted - a.visitsCompleted);

    // ─── 5. PINCODE-WISE REPORT ───
    const pincodeMap = new Map<string, {
      pincode: string;
      district: string;
      state: string;
      areas: Set<string>;
      totalDealers: number;
      dealersAdded: number;
      visitsScheduled: number;
      visitsCompleted: number;
      quotationsAcceptedCount: number;
      quotationsAcceptedValue: number;
      paymentsCollected: number;
      dealersList: Array<{ id: string; name: string }>;
    }>();

    allDealers.forEach((d) => {
      const pin = d.pincode?.trim() || 'N/A';
      if (!pincodeMap.has(pin)) {
        pincodeMap.set(pin, {
          pincode: pin,
          district: d.district || 'Other',
          state: d.state || 'Other',
          areas: new Set<string>(),
          totalDealers: 0,
          dealersAdded: 0,
          visitsScheduled: 0,
          visitsCompleted: 0,
          quotationsAcceptedCount: 0,
          quotationsAcceptedValue: 0,
          paymentsCollected: 0,
          dealersList: []
        });
      }
      const entry = pincodeMap.get(pin)!;
      entry.totalDealers += 1;
      if (isPeriodDealer(d.createdAt)) entry.dealersAdded += 1;
      if (d.area) entry.areas.add(d.area.trim());
      if (entry.dealersList.length < 8) {
        entry.dealersList.push({ id: d.id, name: d.name });
      }
    });

    allMeetings.forEach((m) => {
      const pin = m.dealer?.pincode?.trim() || 'N/A';
      if (pincodeMap.has(pin)) {
        const entry = pincodeMap.get(pin)!;
        entry.visitsScheduled += 1;
        if (m.status === 'COMPLETED') entry.visitsCompleted += 1;
      }
    });

    allQuotes.forEach((q) => {
      const pin = q.dealer?.pincode?.trim() || 'N/A';
      if (pincodeMap.has(pin) && (q.status === 'ACCEPTED' || q.status === 'DELIVERED')) {
        const entry = pincodeMap.get(pin)!;
        entry.quotationsAcceptedCount += 1;
        entry.quotationsAcceptedValue += (q.grandTotal || 0);
      }
    });

    allPayments.forEach((p) => {
      const pin = p.quotation?.dealer?.pincode?.trim() || 'N/A';
      if (pincodeMap.has(pin)) {
        pincodeMap.get(pin)!.paymentsCollected += (p.amount || 0);
      }
    });

    let pincodeWiseReport = Array.from(pincodeMap.values()).map((p) => ({
      ...p,
      areas: Array.from(p.areas)
    }));

    if (query.search && query.search.trim() !== '') {
      const term = query.search.trim().toLowerCase();
      pincodeWiseReport = pincodeWiseReport.filter(
        (p) =>
          p.pincode.toLowerCase().includes(term) ||
          p.district.toLowerCase().includes(term) ||
          p.state.toLowerCase().includes(term) ||
          p.areas.some((a) => a.toLowerCase().includes(term))
      );
    }
    pincodeWiseReport.sort((a, b) => b.totalDealers - a.totalDealers || b.quotationsAcceptedValue - a.quotationsAcceptedValue);

    return {
      timeframe,
      appliedFilters: {
        timeframe,
        state: query.state || null,
        district: query.district || null,
        pincode: query.pincode || null,
        role: query.role || null,
        search: query.search || null
      },
      summary,
      crmRoles: effectiveCrmRoles,
      personWiseReport,
      stateWiseReport,
      districtWiseReport,
      pincodeWiseReport
    };
  }
}

export const salesService = new SalesService();


