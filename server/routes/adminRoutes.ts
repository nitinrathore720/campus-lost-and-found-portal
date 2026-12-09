import { Router } from 'express';
import { type AuthenticatedRequest, requireAuth, requireRole } from '../middleware/auth';
import { getRepository } from '../repositories';
import { AppError, sendSuccess } from '../utils/responses';

const router = Router();

router.use(requireAuth, requireRole('staff', 'admin'));

router.get('/issues', async (_req, res, next) => {
  try {
    const repo = getRepository();
    const issues = await repo.listIssueReports();
    sendSuccess(res, issues, 'Issue reports retrieved.');
  } catch (err) {
    next(err);
  }
});

router.patch('/issues/:id/resolve', async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    const repo = getRepository();
    const resolved = await repo.resolveIssueReport(String(req.params.id));

    await repo.createActivityLog({
      actor_id: req.user.id,
      actor_name: req.user.full_name,
      actor_role: req.user.role,
      action: 'Resolved flagged listing issue',
      target_label: resolved.reason,
      target_id: resolved.id,
    });

    sendSuccess(res, resolved, 'Issue marked as resolved.');
  } catch (err) {
    next(err);
  }
});

router.get('/logs', async (_req, res, next) => {
  try {
    const repo = getRepository();
    const logs = await repo.listActivityLogs();
    sendSuccess(res, logs, 'Activity logs retrieved.');
  } catch (err) {
    next(err);
  }
});

export default router;
