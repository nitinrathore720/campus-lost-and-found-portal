import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { serverEnv } from './config/env';
import {
  apiRateLimiter,
  createCorsMiddleware,
  createHelmetMiddleware,
} from './middleware/security';
import { getRepository } from './repositories';
import { LocalDevRepository } from './repositories/localDevRepository';
import adminRoutes from './routes/adminRoutes';
import aiRoutes from './routes/aiRoutes';
import authRoutes from './routes/authRoutes';
import claimRoutes from './routes/claimRoutes';
import dashboardRoutes from './routes/dashboardRoutes';
import itemRoutes from './routes/itemRoutes';
import notificationRoutes from './routes/notificationRoutes';
import { AppError, sendError, sendSuccess } from './utils/responses';
import { sanitizeFilename } from './utils/validation';

export function createApiApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(createHelmetMiddleware());
  app.use(createCorsMiddleware());
  app.use(cookieParser());
  app.use(express.json({ limit: '12mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  app.use('/api/v1', apiRateLimiter);

  app.get('/api/v1/health', async (_req, res, next) => {
    try {
      const repo = getRepository();
      const dbStatus = await repo.testConnection();
      sendSuccess(
        res,
        {
          status: dbStatus.ok ? 'healthy' : 'degraded',
          database_mode: dbStatus.mode,
          database_detail: dbStatus.detail,
          gemini_configured: Boolean(serverEnv.geminiApiKey),
          timestamp: new Date().toISOString(),
        },
        'Campus Lost & Found API is operational.'
      );
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/v1/uploads/:fileId', (req, res, next) => {
    const repo = getRepository();
    if (!(repo instanceof LocalDevRepository)) {
      next(new AppError(404, 'NOT_FOUND', 'Upload not found.'));
      return;
    }

    const fileId = sanitizeFilename(String(req.params.fileId || ''));
    const file = repo.getUploadedFile(fileId);
    if (!file || fileId.startsWith('proof-')) {
      next(new AppError(404, 'NOT_FOUND', 'Upload not found.'));
      return;
    }

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(file.buffer);
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/items', itemRoutes);
  app.use('/api/v1', claimRoutes);
  app.use('/api/v1/dashboard', dashboardRoutes);
  app.use('/api/v1/notifications', notificationRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/ai', aiRoutes);

  app.use('/api', (_req, res) => {
    sendError(res, 404, 'NOT_FOUND', 'API endpoint not found.');
  });

  // Centralized error handler — never leaks stack traces or DB internals
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      sendError(res, err.statusCode, err.code, err.message, err.details);
      return;
    }

    if (err instanceof multer.MulterError) {
      const msg =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'Uploaded image exceeds the 5 MB size limit.'
          : 'Invalid multipart upload request.';
      sendError(res, 400, 'UPLOAD_ERROR', msg);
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
