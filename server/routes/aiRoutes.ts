import { Router } from 'express';
import { optionalAuth, requireAuth } from '../middleware/auth';
import { aiRateLimiter } from '../middleware/security';
import { getRepository } from '../repositories';
import {
  findGroundedMatchesWithAi,
  generateItemDescriptionSuggestion,
} from '../services/aiBackendService';
import { AppError, sendSuccess } from '../utils/responses';
import { aiDescribeSchema, aiMatchSchema } from '../utils/validation';

const router = Router();

router.post('/describe', requireAuth, aiRateLimiter, async (req, res, next) => {
  try {
    const parsed = aiDescribeSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid AI prompt.');
    }

    const suggestion = await generateItemDescriptionSuggestion(parsed.data.prompt, parsed.data.type);
    sendSuccess(res, suggestion, 'AI description suggestion generated.');
  } catch (err) {
    next(err);
  }
});

router.post('/match', optionalAuth, aiRateLimiter, async (req, res, next) => {
  try {
    const parsed = aiMatchSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid AI search query.');
    }

    const repo = getRepository();
    const allItems = await repo.listPublicItems({});
    const result = await findGroundedMatchesWithAi(parsed.data.query, allItems);
    sendSuccess(res, result, 'AI match response generated.');
  } catch (err) {
    next(err);
  }
});

export default router;
