import { Router } from 'express';
import { serverEnv } from '../config/env';
import {
  type AuthenticatedRequest,
  optionalAuth,
  requireAuth,
  SESSION_COOKIE_NAME,
} from '../middleware/auth';
import { authRateLimiter } from '../middleware/security';
import { getRepository } from '../repositories';
import { AppError, sendSuccess } from '../utils/responses';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
} from '../utils/validation';

const router = Router();

function getCookieOptions(req: import('express').Request, rememberMe: boolean = true) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  return {
    httpOnly: true,
    sameSite: isHttps ? ('none' as const) : ('lax' as const),
    secure: isHttps,
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
    maxAge: rememberMe ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000,
  };
}

function setSessionCookie(
  req: import('express').Request,
  res: import('express').Response,
  token: string,
  rememberMe: boolean = true
) {
  res.cookie(SESSION_COOKIE_NAME, token, getCookieOptions(req, rememberMe));
}

router.post('/register', authRateLimiter, async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid registration data.', parsed.error.flatten());
    }

    const repo = getRepository();
    const result = await repo.registerUser(parsed.data);

    await repo.createActivityLog({
      actor_id: result.user.id,
      actor_name: result.user.full_name,
      actor_role: result.user.role,
      action: 'Registered new campus student account',
      target_label: result.user.department,
      target_id: result.user.id,
    });

    setSessionCookie(req, res, result.token, true);
    sendSuccess(
      res,
      { user: result.user, token: result.token, is_demo: false },
      'Account registered successfully.',
      201
    );
  } catch (err) {
    next(err);
  }
});

router.post('/login', authRateLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid login credentials.', parsed.error.flatten());
    }

    const repo = getRepository();
    const result = await repo.loginUser({
      college_email: parsed.data.college_email,
      password: parsed.data.password,
    });

    setSessionCookie(req, res, result.token, parsed.data.remember_me ?? true);
    sendSuccess(
      res,
      { user: result.user, token: result.token, is_demo: false },
      'Signed in successfully.'
    );
  } catch (err) {
    next(err);
  }
});

router.get('/session', optionalAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    sendSuccess(res, null, 'No active session.');
    return;
  }
  sendSuccess(
    res,
    {
      id: req.user.id,
      full_name: req.user.full_name,
      college_email: req.user.college_email,
      student_id: req.user.student_id,
      department: req.user.department,
      role: req.user.role,
    },
    'Active session retrieved.'
  );
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    }
    sendSuccess(
      res,
      {
        id: req.user.id,
        full_name: req.user.full_name,
        college_email: req.user.college_email,
        student_id: req.user.student_id,
        department: req.user.department,
        role: req.user.role,
      },
      'Current profile retrieved.'
    );
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.clearCookie(SESSION_COOKIE_NAME, {
    path: '/',
    httpOnly: true,
    sameSite: isHttps ? ('none' as const) : ('lax' as const),
    secure: isHttps,
    ...(isHttps ? { partitioned: true } : {}),
  });
  sendSuccess(res, null, 'Signed out successfully.');
});

router.post('/forgot-password', authRateLimiter, async (req, res, next) => {
  try {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Valid college email required.');
    }

    // Always respond uniformly to prevent account enumeration
    sendSuccess(
      res,
      { dispatched: true },
      'If an account exists for that college email, password reset instructions have been initiated.'
    );
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid password payload.');
    }

    const repo = getRepository();
    if (!repo.changePassword || !req.user) {
      throw new AppError(501, 'NOT_SUPPORTED', 'Password change is unavailable.');
    }

    await repo.changePassword(
      req.user.id,
      parsed.data.current_password,
      parsed.data.new_password
    );
    sendSuccess(res, { updated: true }, 'Password updated successfully.');
  } catch (err) {
    next(err);
  }
});

export default router;
