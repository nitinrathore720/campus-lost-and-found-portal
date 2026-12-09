import { AuthSession, User } from '../types/models';
import { apiRequest, setStoredToken } from './apiClient';
import { isDemoMode } from './config';
import { firebasePortalService } from './firebasePortalService';
import {
  DEMO_CREDENTIALS,
  getDemoCurrentUserId,
  loadDemoDb,
  saveDemoDb,
  setDemoCurrentUserId,
} from './demoStore';

export interface LoginPayload {
  college_email: string;
  password: string;
  remember_me?: boolean;
}

export interface RegisterPayload {
  full_name: string;
  college_email: string;
  student_id: string;
  department: string;
  password: string;
}

export interface AuthService {
  login(payload: LoginPayload): Promise<AuthSession>;
  register(payload: RegisterPayload): Promise<AuthSession>;
  me(): Promise<User | null>;
  logout(): Promise<void>;
  forgotPassword(college_email: string): Promise<void>;
  changePassword(current_password: string, new_password: string): Promise<void>;
  loginWithDemoProvider(provider: 'google' | 'college', role?: 'student' | 'staff' | 'admin'): Promise<AuthSession>;
}

const stripPassword = (record: User & { demo_password?: string }): User => ({
  id: record.id,
  full_name: record.full_name,
  college_email: record.college_email,
  student_id: record.student_id,
  department: record.department,
  role: record.role,
});

export const authService: AuthService = {
  async login(payload: LoginPayload): Promise<AuthSession> {
    if (!isDemoMode()) {
      const session = await apiRequest<AuthSession>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
        skipAuth: true,
      });
      setStoredToken(session.token);
      return session;
    }

    await new Promise((r) => setTimeout(r, 260));
    const db = loadDemoDb();
    const emailNormalized = payload.college_email.trim().toLowerCase();
    const found = db.users.find((u) => u.college_email.toLowerCase() === emailNormalized);

    if (!found || found.demo_password !== payload.password) {
      throw new Error(
        'Invalid college email or password. Use one of the Demo Credentials below or register a new demo account.'
      );
    }

    const token = `demo-token-${found.id}-${Date.now()}`;
    setStoredToken(token);
    setDemoCurrentUserId(found.id);

    return {
      user: stripPassword(found),
      token,
      is_demo: true,
    };
  },

  async register(payload: RegisterPayload): Promise<AuthSession> {
    if (!isDemoMode()) {
      const session = await apiRequest<AuthSession>('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
        skipAuth: true,
      });
      setStoredToken(session.token);
      return session;
    }

    await new Promise((r) => setTimeout(r, 280));
    const db = loadDemoDb();
    const emailNormalized = payload.college_email.trim().toLowerCase();

    if (db.users.some((u) => u.college_email.toLowerCase() === emailNormalized)) {
      throw new Error('An account with this college email already exists in Demo Mode.');
    }

    const newUser = {
      id: `demo-user-${Date.now()}`,
      full_name: payload.full_name.trim(),
      college_email: emailNormalized,
      student_id: payload.student_id.trim().toUpperCase(),
      department: payload.department.trim(),
      role: 'student' as const,
      demo_password: payload.password,
    };

    db.users.push(newUser);
    db.preferencesByUser[newUser.id] = {
      matching_items: true,
      claim_updates: true,
      handover_reminders: true,
      email_digest: false,
    };
    saveDemoDb(db);

    const token = `demo-token-${newUser.id}-${Date.now()}`;
    setStoredToken(token);
    setDemoCurrentUserId(newUser.id);

    return {
      user: stripPassword(newUser),
      token,
      is_demo: true,
    };
  },

  async me(): Promise<User | null> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        try {
          return await firebasePortalService.ensureCurrentUserProfile();
        } catch {
          return null;
        }
      }
      try {
        return await apiRequest<User | null>('/api/v1/auth/session');
      } catch {
        return null;
      }
    }

    const userId = getDemoCurrentUserId();
    if (!userId) return null;
    const db = loadDemoDb();
    const found = db.users.find((u) => u.id === userId);
    return found ? stripPassword(found) : null;
  },

  async logout(): Promise<void> {
    if (!isDemoMode()) {
      try {
        if (firebasePortalService.isFirebaseSignedIn()) {
          await firebasePortalService.signOut();
        }
        await apiRequest<void>('/api/v1/auth/logout', { method: 'POST' });
      } finally {
        setStoredToken(null);
      }
      return;
    }

    setStoredToken(null);
    setDemoCurrentUserId(null);
  },

  async forgotPassword(college_email: string): Promise<void> {
    if (!isDemoMode()) {
      await apiRequest('/api/v1/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ college_email }),
        skipAuth: true,
      });
    }
  },

  async changePassword(current_password: string, new_password: string): Promise<void> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        throw new Error('Google Sign-In accounts manage passwords directly through Google Account Security.');
      }
      await apiRequest('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password, new_password }),
      });
    }
  },

  async loginWithDemoProvider(
    provider: 'google' | 'college',
    role: 'student' | 'staff' | 'admin' = 'student'
  ): Promise<AuthSession> {
    if (!isDemoMode()) {
      if (provider === 'google') {
        const session = await firebasePortalService.signInWithGoogle();
        setStoredToken(session.token);
        return session;
      }
      throw new Error(
        'Institutional SAML SSO requires campus directory configuration. Use Continue with Google (Firebase Auth) or sign in with a seeded account below.'
      );
    }

    await new Promise((r) => setTimeout(r, 220));
    const db = loadDemoDb();
    const targetCred = DEMO_CREDENTIALS.find((c) => c.role === role) ?? DEMO_CREDENTIALS[0];
    const found = db.users.find((u) => u.college_email === targetCred.email) ?? db.users[0];

    const token = `demo-sso-${found.id}-${Date.now()}`;
    setStoredToken(token);
    setDemoCurrentUserId(found.id);

    return {
      user: stripPassword(found),
      token,
      is_demo: true,
    };
  },
};
