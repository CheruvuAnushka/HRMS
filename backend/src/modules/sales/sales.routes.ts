import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { authenticate } from '../../middleware/auth';
import { loadPermissions } from '../../middleware/rbac';
import prisma from '../../config/database';
import { salesConfigService } from './sales-config.service';
import { salesService } from './sales.service';
import { quotationService } from './quotation.service';
import { dealerService } from './dealer.service';
import { meetingService } from './meeting.service';
import { gstService } from './gst.service';
import { getAssignableSalesUsers } from './sales-hierarchy.helper';
import { INDIAN_STATES, NORTHERN_STATES, NORTHERN_DISTRICTS } from '../../utils/india-geo';
import { dispatchService } from '../dispatch/dispatch.service';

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
    const config = await salesConfigService.getConfig(req.user.tenantId, req.user.userId);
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

router.get('/dashboard/dealer-stats', async (req: any, res) => {
  try {
    const stats = await salesService.getDealerCrmDashboardStats(
      req.user.tenantId,
      req.query,
      { isSuperAdmin: req.isSuperAdmin, userId: req.user.userId }
    );
    res.json(stats);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch dealer CRM dashboard stats', error: error.message });
  }
});

router.get('/reports', async (req: any, res) => {
  try {
    const reports = await salesService.getSalesCrmReports(
      req.user.tenantId,
      req.query,
      { isSuperAdmin: req.isSuperAdmin, userId: req.user.userId }
    );
    res.json(reports);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch Sales CRM reports', error: error.message });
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
    const { grant, isSalesOnly } = req.body;
    const result = await salesService.toggleSalesUserAccess(
      req.params.userId,
      req.user.tenantId,
      Boolean(grant),
      isSalesOnly !== undefined ? Boolean(isSalesOnly) : undefined
    );
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to toggle sales access', error: error.message });
  }
});

router.put('/team/users/:userId/allowed-offices', requireSuperAdmin, async (req: any, res) => {
  try {
    const { allowedOfficeIds } = req.body;
    const result = await salesConfigService.updateUserAllowedOffices(
      req.user.tenantId,
      req.params.userId,
      Array.isArray(allowedOfficeIds) ? allowedOfficeIds : []
    );
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update allowed offices for user', error: error.message });
  }
});

router.put('/team/users/:userId/crm-role', requireSuperAdmin, async (req: any, res) => {
  try {
    const { crmRole, crmReportsToId, isSalesOnly } = req.body;
    const result = await salesService.updateUserCrmRole(
      req.user.tenantId,
      req.params.userId,
      crmRole,
      crmReportsToId,
      isSalesOnly !== undefined ? Boolean(isSalesOnly) : undefined
    );
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update CRM role for user', error: error.message });
  }
});

// -----------------------------------------------------
// Dynamic CRM Roles & Organizational Hierarchy
// -----------------------------------------------------
router.get('/roles', async (req: any, res) => {
  try {
    const roles = await salesService.getCrmRoles(req.user.tenantId);
    res.json(roles);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch CRM roles', error: error.message });
  }
});

router.post('/roles', requireSuperAdmin, async (req: any, res) => {
  try {
    const role = await salesService.createCrmRole(req.user.tenantId, req.body);
    res.status(201).json(role);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to create CRM role' });
  }
});

router.put('/roles/reorder', requireSuperAdmin, async (req: any, res) => {
  try {
    const roles = await salesService.reorderCrmRoles(req.user.tenantId, req.body.roleIds);
    res.json(roles);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to reorder CRM roles' });
  }
});

router.put('/roles/:roleId', requireSuperAdmin, async (req: any, res) => {
  try {
    const role = await salesService.updateCrmRole(req.user.tenantId, req.params.roleId, req.body);
    res.json(role);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to update CRM role' });
  }
});

router.delete('/roles/:roleId', requireSuperAdmin, async (req: any, res) => {
  try {
    const result = await salesService.deleteCrmRole(req.user.tenantId, req.params.roleId);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to delete CRM role' });
  }
});

// -----------------------------------------------------
// Territory Assignments (State to GM, District to RM, etc.)
// -----------------------------------------------------
router.get('/territories', async (req: any, res) => {
  try {
    const assignments = await salesService.getTerritoryAssignments(req.user.tenantId);
    res.json(assignments);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch territories', error: error.message });
  }
});

router.post('/territories/assign', async (req: any, res) => {
  try {
    const { userId, state, district, pincode, area } = req.body;
    const result = await salesService.assignTerritory(
      req.user.tenantId,
      req.user.userId,
      { userId, state, district, pincode, area }
    );
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to assign territory' });
  }
});

router.delete('/territories/:id', async (req: any, res) => {
  try {
    await salesService.deleteTerritoryAssignment(req.user.tenantId, req.params.id);
    res.json({ success: true, message: 'Territory assignment removed' });
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to delete territory assignment', error: error.message });
  }
});

// -----------------------------------------------------
// CRM Zones (State -> Zone -> Districts)
// -----------------------------------------------------
router.get('/zones', async (req: any, res) => {
  try {
    const { state } = req.query;
    const zones = await salesService.getCrmZones(req.user.tenantId, state as string);
    res.json(zones);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch CRM zones', error: error.message });
  }
});

router.post('/zones', async (req: any, res) => {
  try {
    const { name, state, districts } = req.body;
    const zone = await salesService.createCrmZone(req.user.tenantId, { name, state, districts });
    res.status(201).json(zone);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to create CRM zone' });
  }
});

router.put('/zones/:id', async (req: any, res) => {
  try {
    const zone = await salesService.updateCrmZone(req.user.tenantId, req.params.id, req.body);
    res.json(zone);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to update CRM zone' });
  }
});

router.delete('/zones/:id', async (req: any, res) => {
  try {
    await salesService.deleteCrmZone(req.user.tenantId, req.params.id);
    res.json({ success: true, message: 'CRM zone deleted successfully' });
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to delete CRM zone' });
  }
});

// -----------------------------------------------------
// Products Catalog
// -----------------------------------------------------
router.get('/products', async (req: any, res) => {
  try {
    const products = await salesService.getProducts(req.user.tenantId, req.query);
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
    const { status, assignedToId, priority } = req.query;
    const leads = await salesService.getLeads(
      req.user.tenantId,
      {
        status: status as string,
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

router.put('/leads/:id/status', async (req: any, res) => {
  try {
    const status = req.body.status || req.body.stageId;
    if (!status) return res.status(400).json({ message: 'status is required' });

    if (!req.isSuperAdmin) {
      const existing = await prisma.salesLead.findFirst({
        where: { id: req.params.id, tenantId: req.user.tenantId },
        select: { id: true, assignedToId: true, createdById: true }
      });
      if (!existing) return res.status(404).json({ message: 'Lead not found' });
      if (existing.assignedToId !== req.user.userId && existing.createdById !== req.user.userId) {
        return res.status(403).json({ message: 'Permission denied: You cannot update status on leads not belonging to you.' });
      }
    }

    const lead = await salesService.updateLeadStatus(req.params.id, req.user.tenantId, status, req.user.userId);
    res.json(lead);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update lead status', error: error.message });
  }
});

router.put('/leads/:id/stage', async (req: any, res) => {
  try {
    const status = req.body.status || req.body.stageId;
    if (!status) return res.status(400).json({ message: 'status or stageId is required' });

    if (!req.isSuperAdmin) {
      const existing = await prisma.salesLead.findFirst({
        where: { id: req.params.id, tenantId: req.user.tenantId },
        select: { id: true, assignedToId: true, createdById: true }
      });
      if (!existing) return res.status(404).json({ message: 'Lead not found' });
      if (existing.assignedToId !== req.user.userId && existing.createdById !== req.user.userId) {
        return res.status(403).json({ message: 'Permission denied: You cannot update status on leads not belonging to you.' });
      }
    }

    const lead = await salesService.updateLeadStatus(req.params.id, req.user.tenantId, status, req.user.userId);
    res.json(lead);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update lead stage', error: error.message });
  }
});

router.put('/leads/:id/assign', async (req: any, res) => {
  try {
    const { assignedToId } = req.body;

    // Verify user has permission to reassign (Only Super Admin)
    if (!req.isSuperAdmin) {
      return res.status(403).json({ message: 'Permission denied: Only Super Admin can reassign leads.' });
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

// -----------------------------------------------------
// Quotations & Payments
// -----------------------------------------------------

// All quotations for a tenant (for the Quotations list page)
router.get('/quotations', async (req: any, res) => {
  try {
    const where: any = {
      OR: [
        { lead: { tenantId: req.user.tenantId } },
        { dealer: { tenantId: req.user.tenantId } },
        { company: { tenantId: req.user.tenantId } },
        { createdBy: { tenantId: req.user.tenantId } },
        { template: { config: { tenantId: req.user.tenantId } } }
      ]
    };

    if (!req.isSuperAdmin) {
      where.AND = [
        {
          OR: [
            { createdById: req.user.userId },
            { lead: { assignedToId: req.user.userId } },
            { dealer: { assignedToId: req.user.userId } },
            { dealer: { gmId: req.user.userId } },
            { dealer: { rmId: req.user.userId } },
            { dealer: { smId: req.user.userId } },
            { dealer: { asmId: req.user.userId } }
          ]
        }
      ];
    }

    if (req.query.createdById && String(req.query.createdById).trim() !== '') {
      where.createdById = String(req.query.createdById).trim();
    }

    if (req.query.assignedToId && String(req.query.assignedToId).trim() !== '') {
      const targetUser = String(req.query.assignedToId).trim();
      const assigneeCondition = {
        OR: [
          { createdById: targetUser },
          { lead: { assignedToId: targetUser } },
          { dealer: { assignedToId: targetUser } },
          { dealer: { asmId: targetUser } },
          { dealer: { coordinatorId: targetUser } },
          { dealer: { smId: targetUser } },
          { dealer: { rmId: targetUser } },
          { dealer: { gmId: targetUser } }
        ]
      };
      where.AND = [...(where.AND || []), assigneeCondition];
    }

    if (req.query.status && String(req.query.status).trim() !== '') {
      const st = String(req.query.status).trim();
      if (st === 'PENDING_GROUP') {
        where.status = { in: ['DRAFT', 'SUBMITTED', 'SENT', 'VIEWED'] };
      } else {
        where.status = st;
      }
    }

    if (req.query.dealerId && String(req.query.dealerId).trim() !== '') {
      where.dealerId = String(req.query.dealerId).trim();
    }

    if (req.query.state && String(req.query.state).trim() !== '') {
      where.dealer = {
        ...(where.dealer || {}),
        state: { equals: String(req.query.state).trim(), mode: 'insensitive' }
      };
    }

    if (req.query.startDate && req.query.endDate) {
      where.createdAt = {
        gte: new Date(`${req.query.startDate}T00:00:00.000+05:30`),
        lte: new Date(`${req.query.endDate}T23:59:59.999+05:30`)
      };
    } else if (req.query.date) {
      where.createdAt = {
        gte: new Date(`${req.query.date}T00:00:00.000+05:30`),
        lte: new Date(`${req.query.date}T23:59:59.999+05:30`)
      };
    } else if (req.query.timeframe === 'today') {
      const today = new Date().toISOString().slice(0, 10);
      where.createdAt = {
        gte: new Date(`${today}T00:00:00.000+05:30`),
        lte: new Date(`${today}T23:59:59.999+05:30`)
      };
    } else if (req.query.timeframe === 'month') {
      const now = new Date();
      const firstDay = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      where.createdAt = {
        gte: new Date(`${firstDay}T00:00:00.000+05:30`)
      };
    }

    const quotations = await prisma.quotation.findMany({
      where,
      include: {
        lineItems: true,
        template: true,
        company: true,
        office: { include: { company: true } },
        dealer: true,
        payments: true,
        createdBy: { select: { id: true, firstName: true, lastName: true } },
        updatedBy: { select: { id: true, firstName: true, lastName: true } },
        lead: { include: { contact: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    const formatted = quotations.map(q => {
      const totalPaid = (q.payments || []).reduce((sum, p) => sum + p.amount, 0);
      const balanceDue = Math.max(0, q.grandTotal - totalPaid);
      const paymentStatus = totalPaid >= q.grandTotal && q.grandTotal > 0
        ? 'FULLY_PAID'
        : totalPaid > 0
        ? 'PARTIALLY_PAID'
        : 'UNPAID';

      const canEdit = q.grandTotal === 0 || totalPaid < q.grandTotal;

      return {
        ...q,
        totalPaid,
        balanceDue,
        paymentStatus,
        canEdit
      };
    });

    res.json(formatted);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch quotations', error: error.message });
  }
});

router.get('/leads/:leadId/quotations', async (req: any, res) => {
  try {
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

router.get('/dealers/:dealerId/quotations', async (req: any, res) => {
  try {
    const quotations = await quotationService.getQuotationsByDealer(req.params.dealerId);
    res.json(quotations);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch dealer quotations', error: error.message });
  }
});

router.get('/quotations/:id', async (req: any, res) => {
  try {
    const quotation = await quotationService.getQuotationById(req.params.id);
    if (!quotation) return res.status(404).json({ message: 'Quotation not found' });
    res.json(quotation);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch quotation', error: error.message });
  }
});

router.post('/quotations', async (req: any, res) => {
  try {
    const quotation = await quotationService.createQuotation(
      req.body.leadId || null,
      req.user.tenantId,
      req.user.userId,
      req.body
    );
    res.status(201).json(quotation);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to create quotation', error: error.message });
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

// Update / Edit Quotation (Creator, Manager, or Super Admin; until full payment received)
router.put('/quotations/:id', async (req: any, res) => {
  try {
    const roles = req.permissions?.roles || req.user?.roles || [];
    const quotation = await quotationService.updateQuotation(
      req.params.id,
      req.user.tenantId,
      req.user.userId,
      roles,
      req.isSuperAdmin,
      req.body
    );
    res.json(quotation);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to update quotation', error: error.message });
  }
});

router.put('/quotations/:id/status', async (req: any, res) => {
  try {
    const quotation = await quotationService.updateQuotationStatus(
      req.params.id,
      req.body.status,
      req.user.userId
    );
    res.json(quotation);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update quotation status', error: error.message });
  }
});

router.get('/quotations/:id/payments', async (req: any, res) => {
  try {
    const data = await quotationService.getQuotationById(req.params.id);
    if (!data) return res.status(404).json({ message: 'Quotation not found' });
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch payments', error: error.message });
  }
});

router.post('/quotations/:id/payments', async (req: any, res) => {
  try {
    const payment = await quotationService.recordPayment(
      req.params.id,
      req.user.tenantId,
      req.user.userId,
      req.body
    );
    res.status(201).json(payment);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to record payment' });
  }
});

router.put('/quotations/payments/:paymentId', async (req: any, res) => {
  try {
    const payment = await quotationService.updatePayment(
      req.params.paymentId,
      req.user.tenantId,
      req.body
    );
    res.json(payment);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to update payment' });
  }
});

router.delete('/quotations/payments/:paymentId', async (req: any, res) => {
  try {
    await quotationService.deletePayment(req.params.paymentId, req.user.tenantId);
    res.status(200).json({ success: true, message: 'Payment deleted successfully' });
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to delete payment' });
  }
});

// Upload quotation payment receipt / proof
const paymentReceiptUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit
});

router.post('/quotations/payments/upload-receipt', paymentReceiptUpload.single('file'), async (req: any, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }
    const tenantId = req.user.tenantId;
    const dir = path.resolve(__dirname, `../../../uploads/${tenantId}/payment-receipts`);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const ext = path.extname(req.file.originalname) || '.jpg';
    const filename = `${uuidv4()}${ext}`;
    fs.writeFileSync(path.join(dir, filename), req.file.buffer);

    const url = `/uploads/${tenantId}/payment-receipts/${filename}`;
    res.json({ success: true, url, filename: req.file.originalname });
  } catch (error: any) {
    res.status(500).json({ success: false, message: 'Failed to upload payment receipt', error: error.message });
  }
});

// -----------------------------------------------------
// Dealers Management & Geographic Registry
// -----------------------------------------------------

// Upload dealer visiting card or shop photo
const dealerUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit
});

router.post('/dealers/upload', dealerUpload.single('file'), async (req: any, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }
    const tenantId = req.user.tenantId;
    const dir = path.resolve(__dirname, `../../../uploads/${tenantId}/dealers`);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const ext = path.extname(req.file.originalname) || '.jpg';
    const filename = `${uuidv4()}${ext}`;
    fs.writeFileSync(path.join(dir, filename), req.file.buffer);

    const url = `/uploads/${tenantId}/dealers/${filename}`;
    res.json({ success: true, url, data: { url } });
  } catch (error: any) {
    res.status(500).json({ success: false, message: 'Failed to upload dealer image', error: error.message });
  }
});

router.get('/dealers', async (req: any, res) => {
  try {
    const result = await dealerService.getDealers(req.user.tenantId, req.query, {
      isSuperAdmin: req.isSuperAdmin,
      userId: req.user.userId
    });
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch dealers', error: error.message });
  }
});

router.get('/dealers/geo-hierarchy', async (req: any, res) => {
  try {
    const hierarchy = await dealerService.getGeoHierarchy(req.user.tenantId, {
      isSuperAdmin: req.isSuperAdmin,
      userId: req.user.userId
    });
    res.json(hierarchy);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch geographic hierarchy', error: error.message });
  }
});

// Reference Indian States and Northern Districts
router.get('/geo/states-and-districts', (_req: any, res) => {
  res.json({
    states: INDIAN_STATES,
    northernStates: NORTHERN_STATES,
    northernDistricts: NORTHERN_DISTRICTS
  });
});

// Check dealer duplicate (phone, gstin) early before form submit
router.get('/dealers/check-duplicate', async (req: any, res) => {
  try {
    const { phone, gstin, excludeDealerId } = req.query;
    const result = await dealerService.checkDuplicate(req.user.tenantId, {
      phone: typeof phone === 'string' ? phone : undefined,
      gstin: typeof gstin === 'string' ? gstin : undefined,
      excludeDealerId: typeof excludeDealerId === 'string' ? excludeDealerId : undefined
    });
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to check duplicate' });
  }
});

// Taxpayer GSTIN Lookup & Verification
router.get('/dealers/gstin-lookup/:gstin', async (req: any, res) => {
  try {
    const result = await gstService.lookupTaxpayer(req.params.gstin, req.user.tenantId);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'GSTIN verification failed' });
  }
});

// Get users that current user can assign dealers or meetings to
router.get('/dealers/assignable-users', async (req: any, res) => {
  try {
    const result = await getAssignableSalesUsers(
      req.user.tenantId,
      req.user.userId,
      req.isSuperAdmin
    );
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch assignable users', error: error.message });
  }
});

// Get resolved upline hierarchy chain for a sales representative
router.get('/dealers/hierarchy-chain/:userId', async (req: any, res) => {
  try {
    const chain = await dealerService.getHierarchyChain(req.user.tenantId, req.params.userId);
    res.json({ success: true, ...chain });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message || 'Failed to resolve hierarchy chain' });
  }
});

// Batch Assign Dealers to a Sales Representative
router.post('/dealers/assign', async (req: any, res) => {
  try {
    const { dealerIds, assignedToId, role } = req.body;
    if (!dealerIds || !Array.isArray(dealerIds) || dealerIds.length === 0) {
      return res.status(400).json({ message: 'Please provide an array of dealerIds to assign.' });
    }
    if (!assignedToId || typeof assignedToId !== 'string') {
      return res.status(400).json({ message: 'Please provide assignedToId of the sales representative.' });
    }

    const result = await dealerService.assignDealers(
      req.user.tenantId,
      dealerIds,
      assignedToId,
      req.user.userId,
      req.isSuperAdmin,
      role
    );
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to assign dealers' });
  }
});

// Batch Unassign Dealers (clear assignee or specific tier)
router.post('/dealers/unassign', async (req: any, res) => {
  try {
    const { dealerIds, mode } = req.body;
    if (!dealerIds || !Array.isArray(dealerIds) || dealerIds.length === 0) {
      return res.status(400).json({ message: 'Please provide an array of dealerIds to unassign.' });
    }

    const result = await dealerService.unassignDealers(
      req.user.tenantId,
      dealerIds,
      req.user.userId,
      req.isSuperAdmin,
      mode || 'ALL'
    );
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to unassign dealers' });
  }
});

router.get('/dealers/:id', async (req: any, res) => {
  try {
    const dealer = await dealerService.getDealerById(req.params.id, req.user.tenantId);
    if (!dealer) return res.status(404).json({ message: 'Dealer not found' });
    res.json(dealer);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch dealer', error: error.message });
  }
});

router.post('/dealers', async (req: any, res) => {
  try {
    if (!req.isSuperAdmin && req.body.assignedToId) {
      delete req.body.assignedToId;
    }
    const dealer = await dealerService.createDealer(req.user.tenantId, req.body, req.user.userId, req.isSuperAdmin);
    res.status(201).json(dealer);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to create dealer' });
  }
});

router.post('/dealers/bulk-import', async (req: any, res) => {
  try {
    const { dealers, defaultAssignedToId } = req.body;
    const result = await dealerService.bulkImportDealers(
      req.user.tenantId,
      dealers,
      req.user.userId,
      defaultAssignedToId
    );
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to import dealers' });
  }
});

router.put('/dealers/:id', async (req: any, res) => {
  try {
    const existing = await prisma.dealer.findUnique({
      where: { id: req.params.id }
    });
    if (!existing) {
      return res.status(404).json({ message: 'Dealer not found' });
    }

    const isAddedPerson = existing.createdById === req.user.userId;
    const isSuperAdmin = req.isSuperAdmin || (req.user?.roles || []).some((r: any) =>
      /super\s*admin/i.test(r.roleName || r.name || '')
    );

    if (!isAddedPerson && !isSuperAdmin) {
      return res.status(403).json({
        message: 'Permission denied: Only the person who added this dealer or a Super Admin can edit dealer details.'
      });
    }

    if (!isSuperAdmin && req.body.assignedToId !== undefined && req.body.assignedToId !== existing.assignedToId) {
      return res.status(403).json({
        message: 'Permission denied: Only Super Admin can change dealer assignment.'
      });
    }

    const dealer = await dealerService.updateDealer(req.params.id, req.user.tenantId, req.body);
    res.json(dealer);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update dealer', error: error.message });
  }
});

router.delete('/dealers/:id', requireSuperAdmin, async (req: any, res) => {
  try {
    await dealerService.deleteDealer(req.params.id, req.user.tenantId);
    res.status(200).json({ success: true, message: 'Dealer deleted successfully' });
  } catch (error: any) {
    if (error.message?.includes('not found') || error.message?.includes('does not belong')) {
      return res.status(404).json({ success: false, message: error.message });
    }
    res.status(500).json({ success: false, message: 'Failed to delete dealer', error: error.message });
  }
});

// -----------------------------------------------------
// Dealer Field Meetings & Scheduling
// -----------------------------------------------------

router.post('/meetings/check-conflicts', async (req: any, res) => {
  try {
    const result = await meetingService.checkMeetingConflicts(req.user.tenantId, req.body);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to check meeting conflicts' });
  }
});

router.post('/meetings/batch-schedule', async (req: any, res) => {
  try {
    const result = await meetingService.batchScheduleMeetings(
      req.user.tenantId,
      req.user.userId,
      req.body,
      {
        isSuperAdmin: req.isSuperAdmin,
        userId: req.user.userId
      }
    );
    res.status(201).json(result);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to batch schedule meetings' });
  }
});

router.get('/meetings', async (req: any, res) => {
  try {
    const result = await meetingService.getMeetings(req.user.tenantId, req.query, {
      isSuperAdmin: req.isSuperAdmin,
      userId: req.user.userId
    });
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch meetings', error: error.message });
  }
});

router.put('/meetings/:id/complete', async (req: any, res) => {
  try {
    const meeting = await meetingService.completeMeeting(
      req.params.id,
      req.user.tenantId,
      req.user.userId,
      req.body
    );
    res.json(meeting);
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to complete meeting' });
  }
});

router.put('/meetings/:id/reschedule', async (req: any, res) => {
  try {
    const meeting = await meetingService.rescheduleMeeting(req.params.id, req.user.tenantId, req.body);
    res.json(meeting);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to reschedule meeting', error: error.message });
  }
});

router.put('/meetings/batch-reschedule', async (req: any, res) => {
  try {
    const result = await meetingService.batchRescheduleMeetings(req.user.tenantId, req.body.meetings);
    res.json({ success: true, count: result.length, data: result });
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to batch reschedule meetings', error: error.message });
  }
});

router.get('/meetings/follow-ups', async (req: any, res) => {
  try {
    const followUps = await meetingService.getFollowUps(req.user.tenantId, {
      isSuperAdmin: req.isSuperAdmin,
      userId: req.user.userId
    });
    res.json(followUps);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch follow-ups', error: error.message });
  }
});

router.put('/meetings/:id/follow-up-done', async (req: any, res) => {
  try {
    const meeting = await meetingService.markFollowUpDone(req.params.id, req.user.tenantId);
    res.json(meeting);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update follow-up', error: error.message });
  }
});

// Central Payments Ledger (linked to quotations and dispatch orders)
router.get('/payments', requireSalesAccess, async (req: any, res) => {
  try {
    const result = await dispatchService.getAllPayments(
      req.user.tenantId,
      req.query
    );
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch payments ledger', error: error.message });
  }
});

export default router;
