import express, { type NextFunction, type Request, type Response } from 'express';
import { serverEnv } from './config/env';
import {
  apiRateLimiter,
  createCorsMiddleware,
  createHelmetMiddleware,
} from './middleware/security';
import aiRoutes from './routes/aiRoutes';
import { AppError, sendError, sendSuccess } from './utils/responses';

export function createApiApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(createHelmetMiddleware());
  app.use(createCorsMiddleware());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  app.use('/api/v1', apiRateLimiter);

  app.get('/api/v1/health', (_req, res) => {
    sendSuccess(
      res,
      {
        status: 'healthy',
        backend: 'firebase',
        gemini_configured: Boolean(serverEnv.geminiApiKey),
        timestamp: new Date().toISOString(),
      },
      'Campus Lost & Found AI Gateway is operational.'
    );
  });

  app.use('/api/v1/ai', aiRoutes);

  app.use('/api', (_req, res) => {
    sendError(res, 404, 'NOT_FOUND', 'API endpoint not found.');
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      sendError(res, err.statusCode, err.code, err.message, err.details);
      return;
    }

    if (err instanceof SyntaxError && 'body' in err) {
      sendError(res, 400, 'INVALID_JSON', 'Malformed JSON request body.');
      return;
    }

    if (err instanceof Error && err.message.includes('CORS policy')) {
      sendError(res, 403, 'CORS_BLOCKED', 'Origin is not permitted.');
      return;
    }

    console.error('[CampusPortalAPI] Unhandled server error:', err instanceof Error ? err.message : 'Unknown error');
    sendError(res, 500, 'INTERNAL_ERROR', 'An unexpected server error occurred.');
  });

  return app;
}
