import { Router } from 'express';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { getRepository } from '../repositories';
import { AppError, sendSuccess } from '../utils/responses';
import { notificationPrefsSchema } from '../utils/validation';

const router = Router();

router.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    const repo = getRepository();
    const list = await repo.listNotifications(req.user.id);
    sendSuccess(res, list, 'Notifications fetched.');
  } catch (err) {
    next(err);
  }
});

router.patch('/read-all', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    const repo = getRepository();
    await repo.markAllNotificationsRead(req.user.id);
    sendSuccess(res, { updated: true }, 'All notifications marked read.');
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    const repo = getRepository();
    const updated = await repo.markNotificationRead(String(req.params.id), req.user.id);
    sendSuccess(res, updated, 'Notification marked as read.');
  } catch (err) {
    next(err);
  }
});

router.get('/preferences', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    const repo = getRepository();
    const prefs = await repo.getNotificationPreferences(req.user.id);
    sendSuccess(res, prefs, 'Preferences retrieved.');
  } catch (err) {
    next(err);
  }
});

router.patch('/preferences', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    const parsed = notificationPrefsSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid notification preferences payload.');
    }
    const repo = getRepository();
    const updated = await repo.updateNotificationPreferences(req.user.id, parsed.data);
    sendSuccess(res, updated, 'Preferences saved.');
  } catch (err) {
    next(err);
  }
});

export default router;
