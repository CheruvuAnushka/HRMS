import { PrismaClient } from '@prisma/client';
import { getReporteeUserIds } from './sales-hierarchy.helper';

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
        isSalesUser: true,
        allowedOfficeIds: true,
        employee: {
          select: {
            officeId: true,
            office: { select: { id: true, name: true, city: true, stateName: true } },
            designation: { select: { name: true } },
            department: { select: { name: true } }
          }
        }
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

  // -----------------------------------------------------
  // Dealer Field Sales & Meeting CRM Dashboard Stats
  // -----------------------------------------------------
  async getDealerCrmDashboardStats(
    tenantId: string,
    query: { timeframe?: string; date?: string; month?: string },
    userContext: { isSuperAdmin: boolean; userId: string }
  ) {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    let dateFilter: any = {};

    const timeframe = query.timeframe || 'today';

    if (timeframe === 'today') {
      const dStart = new Date(`${todayStr}T00:00:00.000Z`);
      const dEnd = new Date(`${todayStr}T23:59:59.999Z`);
      dateFilter = { gte: dStart, lte: dEnd };
    } else if (timeframe === 'date' && query.date) {
      const dStart = new Date(`${query.date}T00:00:00.000Z`);
      const dEnd = new Date(`${query.date}T23:59:59.999Z`);
      dateFilter = { gte: dStart, lte: dEnd };
    } else if (timeframe === 'month' || query.month) {
      const monthStr = query.month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const [year, m] = monthStr.split('-').map(Number);
      const startOfMonth = new Date(Date.UTC(year, m - 1, 1));
      const endOfMonth = new Date(Date.UTC(year, m, 0, 23, 59, 59, 999));
      dateFilter = { gte: startOfMonth, lte: endOfMonth };
    }

    // Base filters
    const meetingWhere: any = { tenantId };
    const quoteWhere: any = { lead: { tenantId } };
    const paymentWhere: any = { tenantId };
    const dealerWhere: any = { tenantId, isActive: true };

    if (Object.keys(dateFilter).length > 0) {
      meetingWhere.scheduledDate = dateFilter;
      quoteWhere.createdAt = dateFilter;
      paymentWhere.paymentDate = dateFilter;
    }

    // If not super admin, filter to meetings and quotes for current user or their team
    if (!userContext.isSuperAdmin) {
      const reporteeUserIds = await getReporteeUserIds(tenantId, userContext.userId);
      const isManager = reporteeUserIds.length > 0;
      
      const teamUserIds = [userContext.userId, ...reporteeUserIds];

      meetingWhere.OR = [
        { assignedToId: { in: teamUserIds } },
        { scheduledById: { in: teamUserIds } }
      ];
      
      quoteWhere.createdById = { in: teamUserIds };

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

      if (isManager) {
        dealerWhere.OR = [
          { assignedToId: userContext.userId },
          { assignedToId: { in: reporteeUserIds } },
          createdByMeToday
        ];
      } else {
        dealerWhere.OR = [
          { assignedToId: userContext.userId },
          createdByMeToday
        ];
      }
    }

    // Fetch primary counters
    const [
      totalDealers,
      meetingsScheduled,
      meetingsDone,
      meetingsRemaining,
      pendingFollowUps,
      periodQuotes,
      periodPayments,
      todaysMeetingsList,
      pendingFollowUpsList
    ] = await Promise.all([
      prisma.dealer.count({ where: dealerWhere }),
      prisma.dealerMeeting.count({ where: meetingWhere }),
      prisma.dealerMeeting.count({ where: { ...meetingWhere, status: 'COMPLETED' } }),
      prisma.dealerMeeting.count({ where: { ...meetingWhere, status: 'SCHEDULED' } }),
      prisma.dealerMeeting.count({
        where: {
          tenantId,
          followUpDate: { not: null },
          followUpCompleted: false,
          ...(userContext.isSuperAdmin ? {} : { assignedToId: userContext.userId })
        }
      }),
      prisma.quotation.findMany({
        where: quoteWhere,
        select: { id: true, grandTotal: true, status: true, companyId: true, createdById: true }
      }),
      prisma.quotationPayment.findMany({
        where: paymentWhere,
        select: { id: true, amount: true, quotationId: true, receivedById: true }
      }),
      // Sample list for today's visits
      prisma.dealerMeeting.findMany({
        where: meetingWhere,
        take: 15,
        orderBy: [{ scheduledDate: 'asc' }, { scheduledTime: 'asc' }],
        include: {
          dealer: { select: { id: true, name: true, phone: true, area: true, district: true } },
          assignedTo: { select: { id: true, firstName: true, lastName: true } }
        }
      }),
      // Sample list for pending follow-ups
      prisma.dealerMeeting.findMany({
        where: {
          tenantId,
          followUpDate: { not: null },
          followUpCompleted: false,
          ...(userContext.isSuperAdmin ? {} : { assignedToId: userContext.userId })
        },
        take: 15,
        orderBy: { followUpDate: 'asc' },
        include: {
          dealer: { select: { id: true, name: true, phone: true, area: true, district: true } },
          assignedTo: { select: { id: true, firstName: true, lastName: true } }
        }
      })
    ]);

    const quotationsValue = periodQuotes.reduce((sum, q) => sum + q.grandTotal, 0);
    const paymentsCollected = periodPayments.reduce((sum, p) => sum + p.amount, 0);

    // User-wise breakdown for Admin
    let userWiseStats: any[] = [];
    let companyWiseStats: any[] = [];

    if (userContext.isSuperAdmin) {
      const salesUsers = await prisma.user.findMany({
        where: { tenantId, isSalesUser: true },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          employee: {
            select: {
              designation: { select: { name: true } },
              employeeCompanies: {
                select: {
                  company: { select: { id: true, name: true } }
                }
              }
            }
          }
        },
        orderBy: { firstName: 'asc' }
      });

      // Get meetings for all users in period
      const allMeetingsInPeriod = await prisma.dealerMeeting.findMany({
        where: {
          tenantId,
          ...(Object.keys(dateFilter).length > 0 ? { scheduledDate: dateFilter } : {})
        },
        select: { id: true, assignedToId: true, status: true }
      });

      const allAssignedDealers = await prisma.dealer.groupBy({
        by: ['assignedToId'],
        where: { tenantId, isActive: true },
        _count: { id: true }
      });

      const dealerCountMap = new Map<string, number>();
      allAssignedDealers.forEach((d) => {
        if (d.assignedToId) dealerCountMap.set(d.assignedToId, d._count.id);
      });

      userWiseStats = salesUsers.map((u) => {
        const userMeetings = allMeetingsInPeriod.filter((m) => m.assignedToId === u.id);
        const userQuotes = periodQuotes.filter((q) => q.createdById === u.id);
        const userPayments = periodPayments.filter((p) => p.receivedById === u.id);

        return {
          userId: u.id,
          name: `${u.firstName} ${u.lastName}`.trim(),
          email: u.email,
          designation: u.employee?.designation?.name || 'Sales Representative',
          companyName: u.employee?.employeeCompanies?.[0]?.company?.name || 'SK Solar',
          assignedDealers: dealerCountMap.get(u.id) || 0,
          meetingsScheduled: userMeetings.length,
          meetingsDone: userMeetings.filter((m) => m.status === 'COMPLETED').length,
          meetingsRemaining: userMeetings.filter((m) => m.status === 'SCHEDULED').length,
          quotationsCount: userQuotes.length,
          quotationsValue: userQuotes.reduce((sum, q) => sum + q.grandTotal, 0),
          paymentsCollected: userPayments.reduce((sum, p) => sum + p.amount, 0)
        };
      });

      // Company-wise breakdown
      const companies = await prisma.company.findMany({
        where: { tenantId, isActive: true },
        select: { id: true, name: true, code: true, logoUrl: true }
      });

      companyWiseStats = companies.map((comp) => {
        const compQuotes = periodQuotes.filter((q) => q.companyId === comp.id);
        return {
          companyId: comp.id,
          name: comp.name,
          code: comp.code,
          logoUrl: comp.logoUrl,
          quotationsCount: compQuotes.length,
          quotationsValue: compQuotes.reduce((sum, q) => sum + q.grandTotal, 0)
        };
      });
    }

    return {
      timeframe,
      overview: {
        totalDealers,
        meetingsScheduled,
        meetingsDone,
        meetingsRemaining,
        pendingFollowUps,
        quotationsCount: periodQuotes.length,
        quotationsValue,
        paymentsCollected
      },
      userWiseStats,
      companyWiseStats,
      todaysMeetingsList,
      pendingFollowUpsList
    };
  }
}

export const salesService = new SalesService();


