import { Router } from 'express';
import multer from 'multer';
import { findSimilarItems } from '../../src/utils/itemLogic';
import { type AuthenticatedRequest, requireAuth, requireRole } from '../middleware/auth';
import { getRepository } from '../repositories';
import { AppError, sendSuccess } from '../utils/responses';
import {
  createIssueSchema,
  createItemSchema,
  parseBase64ImageDataUrl,
  updateItemSchema,
  uploadPhotosBase64Schema,
  validateImageBuffer,
} from '../utils/validation';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 4,
  },
});

router.get('/', async (req, res, next) => {
  try {
    const repo = getRepository();
    const { search, type, category, location, status, dateRange, sort } = req.query;

    const items = await repo.listPublicItems({
      search: typeof search === 'string' ? search : undefined,
      type: type === 'lost' || type === 'found' ? type : 'all',
      category: typeof category === 'string' ? category : 'all',
      location: typeof location === 'string' ? location : 'all',
      status:
        status === 'active' ||
        status === 'matched' ||
        status === 'claimed' ||
        status === 'returned' ||
        status === 'closed'
          ? status
          : 'all',
      dateRange:
        dateRange === 'today' || dateRange === 'week' || dateRange === 'month'
          ? dateRange
          : 'all',
      sort: sort === 'oldest' ? 'oldest' : 'newest',
    });

    sendSuccess(res, items, 'Campus items fetched.');
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const repo = getRepository();
    const item = await repo.getPublicItemById(req.params.id);
    if (!item) {
      throw new AppError(404, 'ITEM_NOT_FOUND', 'Item record not found.');
    }
    sendSuccess(res, item, 'Item details fetched.');
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');

    const parsed = createItemSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid item data.', parsed.error.flatten());
    }

    const repo = getRepository();
    const created = await repo.createItem({
      reporter_id: req.user.id,
      type: parsed.data.type,
      category: parsed.data.category,
      title: parsed.data.title,
      location: parsed.data.location,
      description: parsed.data.description,
      date_event: parsed.data.date_event,
      distinguishing_note: parsed.data.distinguishing_note,
    });

    // Trigger smart opposite-type match alerts cleanly
    const allItems = await repo.listPublicItems({});
    const matches = findSimilarItems(created, allItems, 2);
    if (matches.length > 0 && matches[0].item.type !== created.type) {
      await repo.createNotification({
        user_id: req.user.id,
        type: 'matching_item_found',
        title: `Potential Match Detected (${matches[0].item.location})`,
        message: `Your ${created.type} report "${created.title}" closely matches "${matches[0].item.title}" in ${matches[0].item.category}.`,
        related_item_id: matches[0].item.id,
      });

      if (matches[0].item.reporter_id !== req.user.id) {
        await repo.createNotification({
          user_id: matches[0].item.reporter_id,
          type: 'matching_item_found',
          title: `New Matching Report (${created.location})`,
          message: `A newly reported ${created.type} item ("${created.title}") may match your listing "${matches[0].item.title}".`,
          related_item_id: created.id,
        });
      }
    }

    await repo.createActivityLog({
      actor_id: req.user.id,
      actor_name: req.user.full_name,
      actor_role: req.user.role,
      action: `Reported ${created.type} item (${created.category})`,
      target_label: created.title,
      target_id: created.id,
    });

    sendSuccess(res, created, 'Item report published safely.', 201);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');

    const parsed = updateItemSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid update payload.', parsed.error.flatten());
    }

    const repo = getRepository();
    const existing = await repo.getRawItemById(req.params.id);
    if (!existing) {
      throw new AppError(404, 'ITEM_NOT_FOUND', 'Item record not found.');
    }

    const isStaff = req.user.role === 'staff' || req.user.role === 'admin';
    if (!isStaff && existing.reporter_id !== req.user.id) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to edit this item.');
    }

    if (!isStaff && parsed.data.status && parsed.data.status !== existing.status) {
      throw new AppError(403, 'FORBIDDEN', 'Only Help-Desk staff or administrators can change item lifecycle status.');
    }

    const updated = await repo.updateItem(req.params.id, parsed.data);

    await repo.createActivityLog({
      actor_id: req.user.id,
      actor_name: req.user.full_name,
      actor_role: req.user.role,
      action: `Updated item${parsed.data.status ? ` status to ${parsed.data.status}` : ' details'}`,
      target_label: updated.title,
      target_id: updated.id,
    });

    sendSuccess(res, updated, 'Item updated successfully.');
  } catch (err) {
    next(err);
  }
});

router.delete(
  '/:id',
  requireAuth,
  requireRole('staff', 'admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');

      const repo = getRepository();
      const itemId = String(req.params.id);
      const existing = await repo.getRawItemById(itemId);
      if (!existing) {
        throw new AppError(404, 'ITEM_NOT_FOUND', 'Item record not found.');
      }

      await repo.deleteItem(itemId);

      await repo.createActivityLog({
        actor_id: req.user.id,
        actor_name: req.user.full_name,
        actor_role: req.user.role,
        action: 'Removed listing',
        target_label: existing.title,
        target_id: existing.id,
      });

      sendSuccess(res, { id: existing.id }, 'Item listing removed.');
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/photos',
  requireAuth,
  upload.array('photos', 4),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');

      const repo = getRepository();
      const itemId = String(req.params.id);
      const item = await repo.getRawItemById(itemId);
      if (!item) {
        throw new AppError(404, 'ITEM_NOT_FOUND', 'Item record not found.');
      }

      const isStaff = req.user.role === 'staff' || req.user.role === 'admin';
      if (!isStaff && item.reporter_id !== req.user.id) {
        throw new AppError(403, 'FORBIDDEN', 'Only the item reporter or Help-Desk staff can attach photos.');
      }

      const files = (req.files as Express.Multer.File[] | undefined) || [];
      const uploadedPhotos = [];

      if (files.length > 0) {
        for (const file of files) {
          const parsedImg = validateImageBuffer(file.buffer, file.mimetype);
          const photo = await repo.uploadItemPhoto(
            item.id,
            parsedImg.buffer,
            parsedImg.mimeType,
            parsedImg.extension
          );
          uploadedPhotos.push(photo);
        }
      } else {
        const parsedBody = uploadPhotosBase64Schema.safeParse(req.body);
        if (!parsedBody.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Provide up to 4 valid JPG, PNG, or WEBP photos.');
        }
        for (const dataUrl of parsedBody.data.photos) {
          const parsedImg = parseBase64ImageDataUrl(dataUrl);
          const photo = await repo.uploadItemPhoto(
            item.id,
            parsedImg.buffer,
            parsedImg.mimeType,
            parsedImg.extension
          );
          uploadedPhotos.push(photo);
        }
      }

      const updatedItem = await repo.getPublicItemById(item.id);
      sendSuccess(
        res,
        { photos: uploadedPhotos, item: updatedItem },
        'Photos uploaded successfully.',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

router.post('/:id/issues', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');

    const parsed = createIssueSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid issue report.');
    }

    const repo = getRepository();
    const issue = await repo.createIssueReport({
      item_id: String(req.params.id),
      reporter_id: req.user.id,
      reason: parsed.data.reason,
      details: parsed.data.details,
    });

    sendSuccess(res, issue, 'Issue report forwarded to Help-Desk moderators.', 201);
  } catch (err) {
    next(err);
  }
});

export default router;
