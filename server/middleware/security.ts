import cors from 'cors';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { serverEnv } from '../config/env';

export function createHelmetMiddleware() {
  return helmet({
    contentSecurityPolicy: serverEnv.isProduction
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
            fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
            imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
            connectSrc: ["'self'", 'https:'],
            objectSrc: ["'none'"],
            frameAncestors: ["'self'", 'https://aistudio.google.com', 'https://*.usercontent.goog'],
          },
        }
      : false,
    xFrameOptions: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-site' },
  });
}

export function createCorsMiddleware() {
  const allowedOrigins = new Set<string>(
    [
      serverEnv.frontendUrl,
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ].filter(Boolean)
  );

  return cors({
    origin(origin, callback) {
      // Allow same-origin server requests or matching allowlisted frontend origin
      if (!origin) {
        callback(null, true);
        return;
      }
      if (allowedOrigins.has(origin) || (!serverEnv.isProduction && origin.endsWith('.run.app'))) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} not allowed by CORS policy.`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  });
}

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    data: null,
    message: 'Too many authentication attempts. Please wait a few minutes and try again.',
    code: 'RATE_LIMITED',
  },
});

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    data: null,
    message: 'Too many requests. Please slow down and try again shortly.',
    code: 'RATE_LIMITED',
  },
});

export const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    data: null,
    message: 'AI assistant rate limit reached. Please wait a moment before retrying.',
    code: 'AI_RATE_LIMITED',
  },
});
