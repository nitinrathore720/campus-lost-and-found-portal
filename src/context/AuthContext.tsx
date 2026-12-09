import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import { User } from '../types/models';
import { authService, LoginPayload, RegisterPayload } from '../services/authService';
import { isDemoMode } from '../services/config';
import { firebasePortalService } from '../services/firebasePortalService';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  authReady: boolean;
  isDemo: boolean;
  isFirebase: boolean;
  login: (payload: LoginPayload) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  loginWithProvider: (provider: 'google' | 'college', role?: 'student' | 'staff' | 'admin') => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const [isFirebase, setIsFirebase] = useState(false);

  const refreshUser = useCallback(async () => {
    try {
      const current = await authService.me();
      setUser(current);
      setIsFirebase(firebasePortalService.isFirebaseSignedIn());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isDemoMode()) {
      setAuthReady(true);
      void refreshUser();
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      try {
        if (fbUser) {
          const profile = await firebasePortalService.ensureCurrentUserProfile();
          setUser(profile);
          setIsFirebase(true);
        } else {
          setIsFirebase(false);
          const current = await authService.me();
          setUser(current);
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
  }, [refreshUser]);

  const login = useCallback(async (payload: LoginPayload) => {
    const session = await authService.login(payload);
    setUser(session.user);
    setIsFirebase(false);
    return session.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const session = await authService.register(payload);
    setUser(session.user);
    setIsFirebase(false);
    return session.user;
  }, []);

  const loginWithProvider = useCallback(
    async (provider: 'google' | 'college', role: 'student' | 'staff' | 'admin' = 'student') => {
      const session = await authService.loginWithDemoProvider(provider, role);
      setUser(session.user);
      setIsFirebase(firebasePortalService.isFirebaseSignedIn());
      return session.user;
    },
    []
  );

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
    setIsFirebase(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authReady,
        isDemo: isDemoMode(),
        isFirebase,
        login,
        register,
        loginWithProvider,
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
