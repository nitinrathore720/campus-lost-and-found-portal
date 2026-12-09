import { AuthSession, User } from '../types/models';
import { firebasePortalService } from './firebasePortalService';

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

export interface ProfileUpdatePayload {
  full_name: string;
  student_id: string;
  department: string;
}

export interface AuthService {
  login(payload: LoginPayload): Promise<AuthSession>;
  register(payload: RegisterPayload): Promise<AuthSession>;
  me(): Promise<User | null>;
  logout(): Promise<void>;
  forgotPassword(college_email: string): Promise<void>;
  changePassword(current_password: string, new_password: string): Promise<void>;
  updateProfile(payload: ProfileUpdatePayload): Promise<User>;
  resendVerification(): Promise<void>;
  reloadAndVerify(): Promise<User | null>;
  loginWithGoogle(): Promise<AuthSession>;
}

export const authService: AuthService = {
  async login(payload: LoginPayload): Promise<AuthSession> {
    return firebasePortalService.loginWithEmail(payload.college_email, payload.password);
  },

  async register(payload: RegisterPayload): Promise<AuthSession> {
    return firebasePortalService.registerWithEmail(payload);
  },

  async me(): Promise<User | null> {
    return firebasePortalService.ensureCurrentUserProfile();
  },

  async logout(): Promise<void> {
    await firebasePortalService.signOut();
  },

  async forgotPassword(college_email: string): Promise<void> {
    await firebasePortalService.sendPasswordReset(college_email);
  },

  async changePassword(current_password: string, new_password: string): Promise<void> {
    await firebasePortalService.changePassword(current_password, new_password);
  },

  async updateProfile(payload: ProfileUpdatePayload): Promise<User> {
    return firebasePortalService.updateCurrentUserProfile(payload);
  },

  async resendVerification(): Promise<void> {
    await firebasePortalService.resendVerificationEmail();
  },

  async reloadAndVerify(): Promise<User | null> {
    return firebasePortalService.reloadAndVerifyUser();
  },

  async loginWithGoogle(): Promise<AuthSession> {
    return firebasePortalService.signInWithGoogle();
  },
};
