import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../../src/types/models';
import { serverEnv } from '../config/env';
import { getRepository } from '../repositories';
import { SupabaseRepository } from '../repositories/supabaseRepository';
import type { ProfileRecord } from '../repositories/types';
import { verifyJwtToken } from '../utils/crypto';
import { AppError } from '../utils/responses';

export const SESSION_COOKIE_NAME = 'clf_session';

export interface AuthenticatedRequest extends Request {
  user?: ProfileRecord;
  authToken?: string;
}

function extractToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return { token: cookieToken.trim(), viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function assertSafeCookieMutation(req: Request, viaCookie: boolean): void {
  if (!viaCookie) return;
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;

  const hasAjaxHeader = req.headers['x-requested-with'] === 'XMLHttpRequest';
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http');
  const requestOrigin = host ? `${proto}://${Array.isArray(host) ? host[0] : host}` : null;
  const allowedOrigin =
    Boolean(origin) &&
    (origin === serverEnv.frontendUrl ||
      origin === 'http://localhost:3000' ||
      (requestOrigin !== null && origin === requestOrigin));

  if (!hasAjaxHeader && !allowedOrigin) {
    throw new AppError(403, 'CSRF_REJECTED', 'Cross-origin cookie mutation blocked.');
  }
}

async function resolveAuthenticatedProfile(token: string): Promise<ProfileRecord | null> {
  const repo = getRepository();

  if (repo instanceof SupabaseRepository) {
    let userId: string | null = null;
    if (serverEnv.supabaseJwtSecret) {
      const claims = verifyJwtToken(token, serverEnv.supabaseJwtSecret);
      userId = claims?.sub ?? null;
    }
    if (!userId) {
      userId = await repo.verifyAccessToken(token);
    }
    if (!userId) return null;
    return repo.getProfileById(userId);
  }

  const claims = verifyJwtToken(token, serverEnv.devJwtSecret);
  if (!claims?.sub) return null;
  return repo.getProfileById(claims.sub);
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { token, viaCookie } = extractToken(req);
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required.');
    }

    assertSafeCookieMutation(req, viaCookie);

    const profile = await resolveAuthenticatedProfile(token);
    if (!profile) {
      throw new AppError(401, 'INVALID_TOKEN', 'Your session has expired or is invalid.');
    }

    req.user = profile;
    req.authToken = token;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { token } = extractToken(req);
    if (token) {
      const profile = await resolveAuthenticatedProfile(token);
      if (profile) {
        req.user = profile;
        req.authToken = token;
      }
    }
    next();
  } catch {
    next();
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          'Insufficient permissions. Campus Help-Desk staff or administrator access required.'
        )
      );
      return;
    }
    next();
  };
}
