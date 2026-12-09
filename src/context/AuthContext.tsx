import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import { AuthSession, User } from '../types/models';
import {
  authService,
  LoginPayload,
  ProfileUpdatePayload,
  RegisterPayload,
} from '../services/authService';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  authReady: boolean;
  pendingVerificationEmail: string | null;
  login: (payload: LoginPayload) => Promise<AuthSession>;
  register: (payload: RegisterPayload) => Promise<AuthSession>;
  loginWithProvider: (provider: 'google' | 'college') => Promise<AuthSession>;
  resendVerification: () => Promise<void>;
  checkVerification: () => Promise<User | null>;
  updateProfile: (payload: ProfileUpdatePayload) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      const fbUser = auth.currentUser;
      if (fbUser && !fbUser.emailVerified) {
        setPendingVerificationEmail(fbUser.email || null);
        setUser(null);
        return;
      }
      const current = await authService.me();
      setUser(current);
      setPendingVerificationEmail(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      try {
        if (!fbUser) {
          setUser(null);
          setPendingVerificationEmail(null);
        } else if (!fbUser.emailVerified) {
          setUser(null);
          setPendingVerificationEmail(fbUser.email || null);
        } else {
          const profile = await authService.me();
          setUser(profile);
          setPendingVerificationEmail(null);
        }
      } catch (err) {
        console.error('Auth state hydration error:', err);
        setUser(null);
      } finally {
        setAuthReady(true);
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const login = useCallback(async (payload: LoginPayload) => {
    const session = await authService.login(payload);
    if (!session.email_verified || !session.user) {
      setUser(null);
      setPendingVerificationEmail(session.pending_email || payload.college_email);
    } else {
      setPendingVerificationEmail(null);
      setUser(session.user);
    }
    return session;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const session = await authService.register(payload);
    if (!session.email_verified || !session.user) {
      setUser(null);
      setPendingVerificationEmail(session.pending_email || payload.college_email);
    } else {
      setPendingVerificationEmail(null);
      setUser(session.user);
    }
    return session;
  }, []);

  const loginWithProvider = useCallback(async (_provider: 'google' | 'college') => {
    const session = await authService.loginWithGoogle();
    setPendingVerificationEmail(null);
    setUser(session.user);
    return session;
  }, []);

  const resendVerification = useCallback(async () => {
    await authService.resendVerification();
  }, []);

  const checkVerification = useCallback(async () => {
    const verifiedUser = await authService.reloadAndVerify();
    if (verifiedUser) {
      setPendingVerificationEmail(null);
      setUser(verifiedUser);
    }
    return verifiedUser;
  }, []);

  const updateProfile = useCallback(async (payload: ProfileUpdatePayload) => {
    const updated = await authService.updateProfile(payload);
    setUser(updated);
    return updated;
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
    setPendingVerificationEmail(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authReady,
        pendingVerificationEmail,
        login,
        register,
        loginWithProvider,
        resendVerification,
        checkVerification,
        updateProfile,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
