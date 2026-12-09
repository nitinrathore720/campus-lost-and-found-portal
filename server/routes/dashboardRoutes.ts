import { Router } from 'express';
import { type AuthenticatedRequest, optionalAuth } from '../middleware/auth';
import { getRepository } from '../repositories';
import { sendSuccess } from '../utils/responses';

const router = Router();

router.get('/stats', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const repo = getRepository();
    const stats = await repo.getDashboardStats(req.user?.id || '');
    sendSuccess(res, stats, 'Dashboard statistics fetched.');
  } catch (err) {
    next(err);
  }
});

export default router;
