import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions } from '../../middleware/rbac';
import prisma from '../../config/database';
import { salesConfigService } from './sales-config.service';
import { salesService } from './sales.service';
import { quotationService } from './quotation.service';

const router = Router();

// Apply auth and permission middleware to all sales routes
router.use(authenticate);
router.use(loadPermissions);

/**
 * Middleware: Verify user has Sales CRM access.
 * Allowed if:
 * 1. User is Super Admin (role is 'Super Admin' or 'SuperAdmin')
 * 2. User has been explicitly granted sales access (user.isSalesUser === true)
 * Non-sales users and Super HR (unless Super Admin or granted) are strictly blocked.
 */
const requireSalesAccess = async (req: any, res: any, next: any) => {
  try {
    const perms = req.permissions;
    const isSuperAdmin = perms?.roles?.some((r: any) => r.roleName === 'Super Admin' || r.roleName === 'SuperAdmin');
    if (isSuperAdmin) {
      req.isSuperAdmin = true;
      return next();
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { isSalesUser: true }
    });

    if (user?.isSalesUser) {
      req.isSuperAdmin = false;
      return next();
    }

    return res.status(403).json({
      success: false,
      message: 'Access denied: Sales CRM access is restricted to authorized sales team members and Super Admin.'
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: 'Authorization check failed', error: err.message });
  }
};

/**
 * Middleware: Strict Super Admin check for configuration, catalog management, lead deletion, and team access.
 */
const requireSuperAdmin = (req: any, res: any, next: any) => {
  if (req.isSuperAdmin) {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: 'Access denied: Only Super Admin can perform this action.'
  });
};

router.use(requireSalesAccess);

// -----------------------------------------------------
// Config / Pipeline
// -----------------------------------------------------
router.get('/config', async (req: any, res) => {
  try {
    const config = await salesConfigService.getConfig(req.user.tenantId);
    res.json(config);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch sales config' });
  }
});

router.put('/config', requireSuperAdmin, async (req: any, res) => {
  try {
    const config = await salesConfigService.updateConfig(req.user.tenantId, req.body);
    res.json(config);
  } catch (error) {
    res.status(500).json({ message: 'Failed to update sales config' });
  }
});

router.post('/config/pipeline-stages', requireSuperAdmin, async (req: any, res) => {
  try {
    const stage = await salesConfigService.createPipelineStage(req.user.tenantId, req.body);
    res.json(stage);
  } catch (error) {
    res.status(500).json({ message: 'Failed to create pipeline stage' });
  }
});

router.put('/config/pipeline-stages/:id', requireSuperAdmin, async (req: any, res) => {
  try {
    const stage = await salesConfigService.updatePipelineStage(req.params.id, req.body);
    res.json(stage);
  } catch (error) {
    res.status(500).json({ message: 'Failed to update pipeline stage' });
  }
});

// -----------------------------------------------------
// Contacts
// -----------------------------------------------------
router.get('/contacts', async (req: any, res) => {
  try {
    const contacts = await salesService.getContacts(req.user.tenantId, {
      isSuperAdmin: req.isSuperAdmin,
      userId: req.user.userId
    });
    res.json(contacts);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch contacts', error: error.message });
  }
});

router.get('/contacts/:id', async (req: any, res) => {
  try {
    const contact = await salesService.getContactById(req.params.id, req.user.tenantId);
    if (!contact) return res.status(404).json({ message: 'Contact not found' });
    res.json(contact);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch contact', error: error.message });
  }
});

router.post('/contacts', async (req: any, res) => {
  try {
    const contact = await salesService.createContact(req.user.tenantId, req.body, req.user.userId);
    res.status(201).json(contact);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to create contact', error: error.message });
  }
});

router.put('/contacts/:id', async (req: any, res) => {
  try {
    const contact = await salesService.updateContact(req.params.id, req.user.tenantId, req.body);
    res.json(contact);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update contact', error: error.message });
  }
});

// -----------------------------------------------------
// Dashboard & Stats
// -----------------------------------------------------
router.get('/dashboard/stats', async (req: any, res) => {
  try {
    const stats = await salesService.getDashboardStats(req.user.tenantId, {
      isSuperAdmin: req.isSuperAdmin,
      userId: req.user.userId
    });
    res.json(stats);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch dashboard stats', error: error.message });
  }
});

router.get('/dashboard/team-performance', requireSuperAdmin, async (req: any, res) => {
  try {
    const { timeframe } = req.query;
    const performance = await salesService.getTeamPerformance(req.user.tenantId, timeframe as string);
    res.json(performance);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch team performance', error: error.message });
  }
});

// -----------------------------------------------------
// Sales Team Access & Users (Settings & Reassign)
// -----------------------------------------------------
router.get('/team/users', async (req: any, res) => {
  try {
    const teamUsers = await salesService.getSalesTeamUsers(req.user.tenantId);
    const allUsers = req.isSuperAdmin
      ? await salesService.getAllPortalUsers(req.user.tenantId)
      : teamUsers;
    res.json({ teamUsers, allUsers });
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch sales team users', error: error.message });
  }
});

router.put('/team/users/:userId', requireSuperAdmin, async (req: any, res) => {
  try {
    const { grant } = req.body;
    const result = await salesService.toggleSalesUserAccess(req.params.userId, req.user.tenantId, Boolean(grant));
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to toggle sales access', error: error.message });
  }
});

// -----------------------------------------------------
// Products Catalog
// -----------------------------------------------------
router.get('/products', async (req: any, res) => {
  try {
    const products = await salesService.getProducts(req.user.tenantId);
    res.json(products);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch products', error: error.message });
  }
});

router.post('/products', requireSuperAdmin, async (req: any, res) => {
  try {
    const product = await salesService.createProduct(req.user.tenantId, req.body);
    res.status(201).json(product);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to create product', error: error.message });
  }
});

router.put('/products/:id', requireSuperAdmin, async (req: any, res) => {
  try {
    const product = await salesService.updateProduct(req.params.id, req.user.tenantId, req.body);
    res.json(product);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update product', error: error.message });
  }
});

router.delete('/products/:id', requireSuperAdmin, async (req: any, res) => {
  try {
    await salesService.deleteProduct(req.params.id, req.user.tenantId);
    res.status(204).send();
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to delete product', error: error.message });
  }
});

// -----------------------------------------------------
// Leads
// -----------------------------------------------------
router.get('/leads', async (req: any, res) => {
  try {
    const { status, stageId, assignedToId, priority } = req.query;
    const leads = await salesService.getLeads(
      req.user.tenantId,
      {
        status: status as string,
        stageId: stageId as string,
        assignedToId: assignedToId as string,
        priority: priority as string,
      },
      {
        isSuperAdmin: req.isSuperAdmin,
        userId: req.user.userId
      }
    );
    res.json(leads);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch leads', error: error.message });
  }
});

router.get('/leads/:id', async (req: any, res) => {
  try {
    const lead = await salesService.getLeadById(req.params.id, req.user.tenantId);
    if (!lead) return res.status(404).json({ message: 'Lead not found' });

    // Access check: Super Admin, assigned user, or creator
    if (!req.isSuperAdmin && lead.assignedToId !== req.user.userId && lead.createdById !== req.user.userId) {
      return res.status(403).json({ message: 'Access denied: You do not have permission to view this lead.' });
    }

    res.json(lead);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch lead', error: error.message });
  }
});

router.post('/leads', async (req: any, res) => {
  try {
    const lead = await salesService.createLead(req.user.tenantId, req.body, req.user.userId);
    res.status(201).json(lead);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to create lead', error: error.message });
  }
});

router.put('/leads/:id', async (req: any, res) => {
  try {
    // Permission check for editing lead specifications
    if (!req.isSuperAdmin) {
      const existing = await prisma.salesLead.findFirst({
        where: { id: req.params.id, tenantId: req.user.tenantId },
        select: { id: true, assignedToId: true, createdById: true }
      });

      if (!existing) return res.status(404).json({ message: 'Lead not found' });

      const isAssignedToUser = existing.assignedToId === req.user.userId;
      const isCreatorUnassigned = existing.createdById === req.user.userId && !existing.assignedToId;

      if (!isAssignedToUser && !isCreatorUnassigned) {
        return res.status(403).json({
          message: 'Permission denied: You can only edit leads assigned to you, or leads created by you that are unassigned.'
        });
      }
    }

    const lead = await salesService.updateLead(req.params.id, req.user.tenantId, req.body);
    res.json(lead);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update lead', error: error.message });
  }
});

router.delete('/leads/:id', requireSuperAdmin, async (req: any, res) => {
  try {
    await salesService.deleteLead(req.params.id, req.user.tenantId);
    res.json({ success: true, message: 'Lead deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to delete lead', error: error.message });
  }
});

router.put('/leads/:id/stage', async (req: any, res) => {
  try {
    const { stageId } = req.body;
    if (!stageId) return res.status(400).json({ message: 'stageId is required' });

    if (!req.isSuperAdmin) {
      const existing = await prisma.salesLead.findFirst({
        where: { id: req.params.id, tenantId: req.user.tenantId },
        select: { id: true, assignedToId: true, createdById: true }
      });
      if (!existing) return res.status(404).json({ message: 'Lead not found' });
      if (existing.assignedToId !== req.user.userId && existing.createdById !== req.user.userId) {
        return res.status(403).json({ message: 'Permission denied: You cannot advance stages on leads not belonging to you.' });
      }
    }

    const lead = await salesService.updateLeadStage(req.params.id, req.user.tenantId, stageId, req.user.userId);
    res.json(lead);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update lead stage', error: error.message });
  }
});

router.put('/leads/:id/assign', async (req: any, res) => {
  try {
    const { assignedToId } = req.body;

    // Verify user has permission to reassign (Super Admin, or current assignee, or creator)
    if (!req.isSuperAdmin) {
      const existing = await prisma.salesLead.findFirst({
        where: { id: req.params.id, tenantId: req.user.tenantId },
        select: { id: true, assignedToId: true, createdById: true }
      });
      if (!existing) return res.status(404).json({ message: 'Lead not found' });
      if (existing.assignedToId !== req.user.userId && existing.createdById !== req.user.userId) {
        return res.status(403).json({ message: 'Permission denied: You cannot reassign leads not belonging to you.' });
      }
    }

    const lead = await salesService.assignLead(req.params.id, req.user.tenantId, assignedToId || null, req.user.userId);
    res.json(lead);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to assign lead', error: error.message });
  }
});

router.post('/leads/:id/notes', async (req: any, res) => {
  try {
    const { note } = req.body;
    if (!note || !note.trim()) {
      return res.status(400).json({ message: 'Note content cannot be empty' });
    }

    if (!req.isSuperAdmin) {
      const existing = await prisma.salesLead.findFirst({
        where: { id: req.params.id, tenantId: req.user.tenantId },
        select: { id: true, assignedToId: true, createdById: true }
      });
      if (!existing) return res.status(404).json({ message: 'Lead not found' });
      if (existing.assignedToId !== req.user.userId && existing.createdById !== req.user.userId) {
        return res.status(403).json({ message: 'Permission denied: You cannot add notes to leads not belonging to you.' });
      }
    }

    const activity = await salesService.createLeadNote(
      req.params.id,
      note.trim(),
      req.user.userId,
      req.user.tenantId
    );
    res.status(201).json(activity);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to add note to lead', error: error.message });
  }
});

// -----------------------------------------------------
// Activities
// -----------------------------------------------------
router.get('/activities', async (req: any, res) => {
  try {
    const activities = await salesService.getActivities(
      req.user.tenantId,
      req.query,
      {
        isSuperAdmin: req.isSuperAdmin,
        userId: req.user.userId
      }
    );
    res.json(activities);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch activities', error: error.message });
  }
});

router.post('/activities', async (req: any, res) => {
  try {
    const { leadId, ...rest } = req.body;
    if (!leadId) return res.status(400).json({ message: 'leadId is required' });
    const activity = await salesService.createActivity(leadId, req.user.userId, rest);
    res.status(201).json(activity);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to log activity', error: error.message });
  }
});

router.post('/leads/:leadId/activities', async (req: any, res) => {
  try {
    const activity = await salesService.createActivity(req.params.leadId, req.user.userId, req.body);
    res.status(201).json(activity);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to log activity', error: error.message });
  }
});

router.put('/activities/:id', async (req: any, res) => {
  try {
    const activity = await salesService.updateActivity(req.params.id, req.body);
    res.json(activity);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update activity', error: error.message });
  }
});

router.delete('/activities/:id', async (req: any, res) => {
  try {
    await salesService.deleteActivity(req.params.id);
    res.status(204).send();
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to delete activity', error: error.message });
  }
});

// -----------------------------------------------------
// Quotations
// -----------------------------------------------------

// All quotations for a tenant (for the Quotations list page)
router.get('/quotations', async (req: any, res) => {
  try {
    const where: any = {
      lead: { tenantId: req.user.tenantId }
    };

    if (!req.isSuperAdmin) {
      where.lead.OR = [
        { assignedToId: req.user.userId },
        { createdById: req.user.userId }
      ];
    }

    const quotations = await prisma.quotation.findMany({
      where,
      include: {
        lineItems: true,
        template: true,
        createdBy: { select: { id: true, firstName: true, lastName: true } },
        lead: { include: { contact: true, stage: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(quotations);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch quotations', error: error.message });
  }
});

router.get('/leads/:leadId/quotations', async (req: any, res) => {
  try {
    // Check lead accessibility
    if (!req.isSuperAdmin) {
      const lead = await prisma.salesLead.findFirst({
        where: { id: req.params.leadId, tenantId: req.user.tenantId },
        select: { assignedToId: true, createdById: true }
      });
      if (!lead || (lead.assignedToId !== req.user.userId && lead.createdById !== req.user.userId)) {
        return res.status(403).json({ message: 'Access denied: You do not have permission to view quotations for this lead.' });
      }
    }

    const quotations = await quotationService.getQuotationsByLead(req.params.leadId);
    res.json(quotations);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch quotations', error: error.message });
  }
});

router.get('/quotations/:id', async (req: any, res) => {
  try {
    const quotation = await quotationService.getQuotationById(req.params.id);
    if (!quotation) return res.status(404).json({ message: 'Quotation not found' });

    if (!req.isSuperAdmin && quotation.lead) {
      if (quotation.lead.assignedToId !== req.user.userId && quotation.lead.createdById !== req.user.userId) {
        return res.status(403).json({ message: 'Access denied: You do not have permission to view this quotation.' });
      }
    }

    res.json(quotation);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch quotation', error: error.message });
  }
});

router.post('/leads/:leadId/quotations', async (req: any, res) => {
  try {
    if (!req.isSuperAdmin) {
      const lead = await prisma.salesLead.findFirst({
        where: { id: req.params.leadId, tenantId: req.user.tenantId },
        select: { assignedToId: true, createdById: true }
      });
      if (!lead || (lead.assignedToId !== req.user.userId && lead.createdById !== req.user.userId)) {
        return res.status(403).json({ message: 'Access denied: You do not have permission to create quotations for this lead.' });
      }
    }

    const quotation = await quotationService.createQuotation(
      req.params.leadId,
      req.user.tenantId,
      req.user.userId,
      req.body
    );
    res.status(201).json(quotation);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to create quotation', error: error.message });
  }
});

router.put('/quotations/:id/status', async (req: any, res) => {
  try {
    const quotation = await quotationService.updateQuotationStatus(req.params.id, req.body.status);
    res.json(quotation);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update quotation status', error: error.message });
  }
});

export default router;
