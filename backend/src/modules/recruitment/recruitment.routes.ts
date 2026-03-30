import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { loadPermissions, requirePermission } from '../../middleware/rbac';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';
import { parsePagination } from '../../utils/pagination';
import prisma from '../../config/database';
import { z } from 'zod';
import { validate } from '../../middleware/validate';

const router = Router();
router.use(authenticate, loadPermissions);

// ─── JOB OPENINGS ────────────────────────────

const createJobOpeningSchema = z.object({
  companyId: z.string().uuid().optional(),
  officeId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  title: z.string().min(1),
  description: z.string().optional(),
  requirements: z.string().optional(),
  positions: z.number().int().positive().optional(),
});

router.get('/job-openings', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.status) where.status = req.query.status;

  const [data, total] = await Promise.all([
    prisma.jobOpening.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { createdAt: 'desc' },
      include: {
        department: { select: { id: true, name: true } },
        _count: { select: { applicants: true } },
      },
    }),
    prisma.jobOpening.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

router.post('/job-openings', requirePermission('recruitment:manage'), validate(createJobOpeningSchema), async (req, res) => {
  const job = await prisma.jobOpening.create({
    data: { tenantId: req.user!.tenantId, ...req.body, createdBy: req.user!.userId },
  });
  sendCreated(res, job);
});

router.get('/job-openings/:id', async (req, res) => {
  const job = await prisma.jobOpening.findFirst({
    where: { id: req.params.id, tenantId: req.user!.tenantId },
    include: {
      department: true,
      applicants: { orderBy: { createdAt: 'desc' } },
    },
  });
  if (!job) return res.status(404).json({ success: false, message: 'Job opening not found' });
  sendSuccess(res, job);
});

router.put('/job-openings/:id', requirePermission('recruitment:manage'), async (req, res) => {
  const job = await prisma.jobOpening.update({ where: { id: req.params.id }, data: req.body });
  sendSuccess(res, job);
});

// ─── APPLICANTS ──────────────────────────────

const createApplicantSchema = z.object({
  jobOpeningId: z.string().uuid().optional(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email(),
  phone: z.string().optional(),
  resumeUrl: z.string().optional(),
  coverLetter: z.string().optional(),
  source: z.string().optional(),
});

router.get('/applicants', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.jobOpeningId) where.jobOpeningId = req.query.jobOpeningId;
  if (req.query.status) where.status = req.query.status;

  const [data, total] = await Promise.all([
    prisma.applicant.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { createdAt: 'desc' },
      include: { jobOpening: { select: { id: true, title: true } } },
    }),
    prisma.applicant.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

router.post('/applicants', requirePermission('recruitment:manage'), validate(createApplicantSchema), async (req, res) => {
  const applicant = await prisma.applicant.create({
    data: { tenantId: req.user!.tenantId, ...req.body },
  });
  sendCreated(res, applicant);
});

router.put('/applicants/:id', requirePermission('recruitment:manage'), async (req, res) => {
  const applicant = await prisma.applicant.update({ where: { id: req.params.id }, data: req.body });
  sendSuccess(res, applicant);
});

// ─── INTERVIEW ROUNDS ───────────────────────

router.post('/interview-rounds', requirePermission('recruitment:manage'), async (req, res) => {
  const round = await prisma.interviewRound.create({ data: req.body });
  sendCreated(res, round);
});

router.get('/applicants/:applicantId/interviews', async (req, res) => {
  const rounds = await prisma.interviewRound.findMany({
    where: { applicantId: req.params.applicantId },
    include: { feedbacks: { include: { interviewer: { select: { firstName: true, lastName: true } } } } },
    orderBy: { roundNumber: 'asc' },
  });
  sendSuccess(res, rounds);
});

// ─── INTERVIEW FEEDBACK ─────────────────────

router.post('/interview-feedback', async (req, res) => {
  const feedback = await prisma.interviewFeedback.create({
    data: { ...req.body, interviewerId: req.user!.userId },
  });
  sendCreated(res, feedback);
});

// ─── OFFER LETTERS ──────────────────────────

router.post('/offer-letters', requirePermission('recruitment:manage'), async (req, res) => {
  const offer = await prisma.offerLetter.create({
    data: { tenantId: req.user!.tenantId, ...req.body, createdBy: req.user!.userId },
  });
  sendCreated(res, offer);
});

router.get('/offer-letters', async (req, res) => {
  const pagination = parsePagination(req.query as any);
  const where: any = { tenantId: req.user!.tenantId };
  if (req.query.status) where.status = req.query.status;

  const [data, total] = await Promise.all([
    prisma.offerLetter.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      include: { applicant: { select: { firstName: true, lastName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.offerLetter.count({ where }),
  ]);
  sendPaginated(res, data, total, pagination.page, pagination.pageSize);
});

router.put('/offer-letters/:id', requirePermission('recruitment:manage'), async (req, res) => {
  const offer = await prisma.offerLetter.update({ where: { id: req.params.id }, data: req.body });
  sendSuccess(res, offer);
});

export default router;
