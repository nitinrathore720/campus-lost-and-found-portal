import { Router } from 'express';
import { aiRateLimiter } from '../middleware/security';
import {
  findGroundedMatchesWithAi,
  generateItemDescriptionSuggestion,
} from '../services/aiBackendService';
import { AppError, sendSuccess } from '../utils/responses';
import { aiDescribeSchema, aiMatchSchema } from '../utils/validation';

const router = Router();

router.post('/describe', aiRateLimiter, async (req, res, next) => {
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

router.post('/match', aiRateLimiter, async (req, res, next) => {
  try {
    const parsed = aiMatchSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid AI search query.');
    }

    const result = await findGroundedMatchesWithAi(parsed.data.query, parsed.data.items);
    sendSuccess(res, result, 'AI match response generated.');
  } catch (err) {
    next(err);
  }
});

export default router;
