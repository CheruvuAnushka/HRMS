import { Router } from 'express';
import { authService } from './auth.service';
import { loginSchema, refreshSchema } from './auth.validators';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth';
import { sendSuccess } from '../../utils/response';

const router = Router();

// POST /api/auth/login
router.post('/login', validate(loginSchema), async (req, res) => {
  const { email, password } = req.body;
  const result = await authService.login(email, password);
  sendSuccess(res, result, 200, 'Login successful');
});

// POST /api/auth/refresh
router.post('/refresh', validate(refreshSchema), async (req, res) => {
  const { refreshToken } = req.body;
  const result = await authService.refresh(refreshToken);
  sendSuccess(res, result);
});

// POST /api/auth/logout
router.post('/logout', authenticate, async (req, res) => {
  await authService.logout(req.user!.userId);
  sendSuccess(res, null, 200, 'Logged out successfully');
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  const profile = await authService.getProfile(req.user!.userId);
  sendSuccess(res, profile);
});

export default router;
