import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate } from '../../middleware/auth';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const router = Router();
const prisma = new PrismaClient();

// Configure multer for file uploads
const uploadDir = path.join(process.cwd(), 'uploads/catalogs');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `catalog_${Date.now()}${ext}`);
  }
});

const upload = multer({ 
  storage,
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit
});

// Middleware to ensure user is super admin
const ensureSuperAdmin = (req: any, res: any, next: any) => {
  if (!req.isSuperAdmin) {
    return res.status(403).json({ message: 'Only Super Admins can perform this action' });
  }
  next();
};

router.use(authenticate as any);

// --- CATEGORIES ---

router.get('/categories', async (req: any, res) => {
  try {
    const categories = await prisma.supplierCatalogCategory.findMany({
      where: { tenantId: req.user.tenantId },
      orderBy: { name: 'asc' }
    });
    res.json(categories);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch categories', error: error.message });
  }
});

router.post('/categories', ensureSuperAdmin, async (req: any, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ message: 'Name is required' });

    const category = await prisma.supplierCatalogCategory.create({
      data: {
        tenantId: req.user.tenantId,
        name
      }
    });
    res.status(201).json(category);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to create category', error: error.message });
  }
});

router.put('/categories/:id', ensureSuperAdmin, async (req: any, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ message: 'Name is required' });

    const category = await prisma.supplierCatalogCategory.update({
      where: { id: req.params.id, tenantId: req.user.tenantId },
      data: { name }
    });
    res.json(category);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update category', error: error.message });
  }
});

router.delete('/categories/:id', ensureSuperAdmin, async (req: any, res) => {
  try {
    await prisma.supplierCatalogCategory.delete({
      where: { id: req.params.id, tenantId: req.user.tenantId }
    });
    res.json({ message: 'Category deleted' });
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to delete category', error: error.message });
  }
});

// --- CATALOGS ---

router.get('/files', async (req: any, res) => {
  try {
    const { categoryId } = req.query;
    const where: any = { tenantId: req.user.tenantId };
    if (categoryId) where.categoryId = categoryId;

    const catalogs = await prisma.supplierCatalog.findMany({
      where,
      include: {
        category: true,
        uploadedBy: { select: { id: true, firstName: true, lastName: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(catalogs);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch catalogs', error: error.message });
  }
});

router.post('/files', ensureSuperAdmin, upload.single('file'), async (req: any, res) => {
  try {
    const { title, description, categoryId } = req.body;
    const file = req.file;

    if (!title || !categoryId || !file) {
      if (file) fs.unlinkSync(file.path);
      return res.status(400).json({ message: 'Title, Category, and File are required' });
    }

    const fileUrl = `/uploads/catalogs/${file.filename}`;

    const catalog = await prisma.supplierCatalog.create({
      data: {
        tenantId: req.user.tenantId,
        categoryId,
        title,
        description,
        fileUrl,
        fileType: file.mimetype,
        fileName: file.originalname,
        fileSize: file.size,
        uploadedById: req.user.userId
      },
      include: {
        category: true,
        uploadedBy: { select: { id: true, firstName: true, lastName: true } }
      }
    });

    res.status(201).json(catalog);
  } catch (error: any) {
    if (req.file) fs.unlinkSync(req.file.path);
    res.status(500).json({ message: 'Failed to upload catalog', error: error.message });
  }
});

router.put('/files/:id', ensureSuperAdmin, async (req: any, res) => {
  try {
    const { title, description, categoryId } = req.body;
    
    if (!title || !categoryId) {
      return res.status(400).json({ message: 'Title and Category are required' });
    }

    const catalog = await prisma.supplierCatalog.update({
      where: { id: req.params.id, tenantId: req.user.tenantId },
      data: {
        title,
        description,
        categoryId
      },
      include: {
        category: true,
        uploadedBy: { select: { id: true, firstName: true, lastName: true } }
      }
    });

    res.json(catalog);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update catalog', error: error.message });
  }
});

router.delete('/files/:id', ensureSuperAdmin, async (req: any, res) => {
  try {
    const catalog = await prisma.supplierCatalog.findUnique({
      where: { id: req.params.id, tenantId: req.user.tenantId }
    });
    
    if (!catalog) return res.status(404).json({ message: 'Catalog not found' });

    // Delete file
    const filePath = path.join(process.cwd(), catalog.fileUrl);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    await prisma.supplierCatalog.delete({
      where: { id: req.params.id }
    });

    res.json({ message: 'Catalog deleted' });
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to delete catalog', error: error.message });
  }
});

export default router;
