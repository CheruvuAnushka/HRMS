import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import prisma from '../../config/database';
import { z } from 'zod';
import multer from 'multer';
import { fileStorage } from '../../services/fileStorage';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });
const router = Router();
router.use(authenticate, loadPermissions);

// Upload document
router.post('/', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });

  const { employeeId, documentType, name } = req.body;
  const result = await fileStorage.save(
    req.user!.tenantId, employeeId, documentType, req.file.originalname, req.file.buffer
  );

  const doc = await prisma.document.create({
    data: {
      tenantId: req.user!.tenantId,
      employeeId,
      documentType,
      name: name || req.file.originalname,
      filePath: result.filePath,
      fileSize: result.fileSize,
      mimeType: req.file.mimetype,
      uploadedBy: req.user!.userId,
    },
  });

  // If this is a profile picture document, update employee.profileImageUrl and linked user
  if (employeeId && (documentType === 'PROFILE_PICTURE' || documentType === 'AVATAR')) {
    const profileImageUrl = `/uploads/${result.filePath}`;
    await prisma.employee.update({
      where: { id: employeeId },
      data: { profileImageUrl },
    }).catch((err) => console.error('Failed to update employee profileImageUrl:', err));

    const emp = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: { userId: true },
    });
    if (emp?.userId) {
      await prisma.user.update({
        where: { id: emp.userId },
        data: { profileImageUrl },
      }).catch((err) => console.error('Failed to update user profileImageUrl:', err));
    }
  }

  sendCreated(res, doc);
});

// List documents
router.get('/', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.employeeId) where.employeeId = req.query.employeeId;
  if (req.query.documentType) where.documentType = req.query.documentType;

  const [data, total] = await Promise.all([
    prisma.document.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { createdAt: 'desc' },
      include: { employee: { select: { id: true, firstName: true, lastName: true } } },
    }),
    prisma.document.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

// Download document
router.get('/:id/download', async (req, res) => {
  const doc = await prisma.document.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
  });
  if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

  const exists = await fileStorage.exists(doc.filePath);
  if (!exists) return res.status(404).json({ success: false, message: 'File not found on disk' });

  res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${doc.name}"`);
  fileStorage.getStream(doc.filePath).pipe(res);
});

// Delete document
router.delete('/:id', requirePermission('document:delete'), async (req, res) => {
  const doc = await prisma.document.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
  });
  if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

  await fileStorage.delete(doc.filePath);
  await prisma.document.delete({ where: { id: req.params.id } });
  sendSuccess(res, null, 200, 'Document deleted');
});

export default router;
