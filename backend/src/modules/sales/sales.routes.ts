import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { salesConfigService } from './sales-config.service';
import { salesService } from './sales.service';
import { quotationService } from './quotation.service';

const router = Router();

// Apply auth middleware to all sales routes
router.use(authenticate);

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

router.put('/config', async (req: any, res) => {
  try {
    const config = await salesConfigService.updateConfig(req.user.tenantId, req.body);
    res.json(config);
  } catch (error) {
    res.status(500).json({ message: 'Failed to update sales config' });
  }
});

router.post('/config/pipeline-stages', async (req: any, res) => {
  try {
    const stage = await salesConfigService.createPipelineStage(req.user.tenantId, req.body);
    res.json(stage);
  } catch (error) {
    res.status(500).json({ message: 'Failed to create pipeline stage' });
  }
});

router.put('/config/pipeline-stages/:id', async (req: any, res) => {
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
    const contacts = await salesService.getContacts(req.user.tenantId);
    res.json(contacts);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch contacts' });
  }
});

router.get('/contacts/:id', async (req: any, res) => {
  try {
    const contact = await salesService.getContactById(req.params.id, req.user.tenantId);
    if (!contact) return res.status(404).json({ message: 'Contact not found' });
    res.json(contact);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch contact' });
  }
});

router.post('/contacts', async (req: any, res) => {
  try {
    const contact = await salesService.createContact(req.user.tenantId, req.body);
    res.status(201).json(contact);
  } catch (error) {
    res.status(500).json({ message: 'Failed to create contact' });
  }
});

router.put('/contacts/:id', async (req: any, res) => {
  try {
    const contact = await salesService.updateContact(req.params.id, req.user.tenantId, req.body);
    res.json(contact);
  } catch (error) {
    res.status(500).json({ message: 'Failed to update contact' });
  }
});

// -----------------------------------------------------
// Dashboard & Stats
// -----------------------------------------------------
router.get('/dashboard/stats', async (req: any, res) => {
  try {
    const stats = await salesService.getDashboardStats(req.user.tenantId);
    res.json(stats);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch dashboard stats', error: error.message });
  }
});

// -----------------------------------------------------
// Sales Team Access & Users (Settings)
// -----------------------------------------------------
router.get('/team/users', async (req: any, res) => {
  try {
    const teamUsers = await salesService.getSalesTeamUsers(req.user.tenantId);
    const allUsers = await salesService.getAllPortalUsers(req.user.tenantId);
    res.json({ teamUsers, allUsers });
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch sales team users', error: error.message });
  }
});

router.put('/team/users/:userId', async (req: any, res) => {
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

router.post('/products', async (req: any, res) => {
  try {
    const product = await salesService.createProduct(req.user.tenantId, req.body);
    res.status(201).json(product);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to create product', error: error.message });
  }
});

router.put('/products/:id', async (req: any, res) => {
  try {
    const product = await salesService.updateProduct(req.params.id, req.user.tenantId, req.body);
    res.json(product);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update product', error: error.message });
  }
});

router.delete('/products/:id', async (req: any, res) => {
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
    const leads = await salesService.getLeads(req.user.tenantId, {
      status: status as string,
      stageId: stageId as string,
      assignedToId: assignedToId as string,
      priority: priority as string,
    });
    res.json(leads);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch leads' });
  }
});

router.get('/leads/:id', async (req: any, res) => {
  try {
    const lead = await salesService.getLeadById(req.params.id, req.user.tenantId);
    if (!lead) return res.status(404).json({ message: 'Lead not found' });
    res.json(lead);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch lead' });
  }
});

router.post('/leads', async (req: any, res) => {
  try {
    const lead = await salesService.createLead(req.user.tenantId, req.body);
    res.status(201).json(lead);
  } catch (error) {
    res.status(500).json({ message: 'Failed to create lead' });
  }
});

router.put('/leads/:id', async (req: any, res) => {
  try {
    const lead = await salesService.updateLead(req.params.id, req.user.tenantId, req.body);
    res.json(lead);
  } catch (error) {
    res.status(500).json({ message: 'Failed to update lead' });
  }
});

router.put('/leads/:id/stage', async (req: any, res) => {
  try {
    const { stageId } = req.body;
    if (!stageId) return res.status(400).json({ message: 'stageId is required' });
    const lead = await salesService.updateLeadStage(req.params.id, req.user.tenantId, stageId, req.user.userId);
    res.json(lead);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update lead stage', error: error.message });
  }
});

router.put('/leads/:id/assign', async (req: any, res) => {
  try {
    const { assignedToId } = req.body;
    const lead = await salesService.assignLead(req.params.id, req.user.tenantId, assignedToId || null, req.user.userId);
    res.json(lead);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to assign lead', error: error.message });
  }
});

// -----------------------------------------------------
// Activities
// -----------------------------------------------------
router.get('/activities', async (req: any, res) => {
  try {
    const activities = await salesService.getActivities(req.user.tenantId, req.query);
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
  } catch (error) {
    res.status(500).json({ message: 'Failed to log activity' });
  }
});

router.put('/activities/:id', async (req: any, res) => {
  try {
    const activity = await salesService.updateActivity(req.params.id, req.body);
    res.json(activity);
  } catch (error) {
    res.status(500).json({ message: 'Failed to update activity' });
  }
});

router.delete('/activities/:id', async (req: any, res) => {
  try {
    await salesService.deleteActivity(req.params.id);
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete activity' });
  }
});

// -----------------------------------------------------
// Quotations
// -----------------------------------------------------

// All quotations for a tenant (for the Quotations list page)
router.get('/quotations', async (req: any, res) => {
  try {
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();
    const quotations = await prisma.quotation.findMany({
      where: { lead: { tenantId: req.user.tenantId } },
      include: {
        lineItems: true,
        template: true,
        createdBy: { select: { id: true, firstName: true, lastName: true } },
        lead: { include: { contact: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    await prisma.$disconnect();
    res.json(quotations);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch quotations', error: error.message });
  }
});

router.get('/leads/:leadId/quotations', async (req: any, res) => {
  try {
    const quotations = await quotationService.getQuotationsByLead(req.params.leadId);
    res.json(quotations);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch quotations' });
  }
});

router.get('/quotations/:id', async (req: any, res) => {
  try {
    const quotation = await quotationService.getQuotationById(req.params.id);
    if (!quotation) return res.status(404).json({ message: 'Quotation not found' });
    res.json(quotation);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch quotation' });
  }
});

router.post('/leads/:leadId/quotations', async (req: any, res) => {
  try {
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
  } catch (error) {
    res.status(500).json({ message: 'Failed to update quotation status' });
  }
});

export default router;

