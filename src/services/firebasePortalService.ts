import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  storage,
} from '../firebase';
import {
  ActivityLog,
  AuthSession,
  ClaimStatus,
  ClaimWithItem,
  DashboardStats,
  IssueReport,
  ITEM_CATEGORIES,
  ItemFilterParams,
  ItemStatus,
  ItemType,
  NotificationItem,
  NotificationPreferences,
  NotificationType,
  PublicItem,
  User,
  UserRole,
} from '../types/models';
import {
  filterAndSortItems,
  findSimilarItems,
  generateHandoverCode,
  validateImageFile,
} from '../utils/itemLogic';
import {
  DEMO_CAMPUS_ITEMS,
  DEMO_ITEM_SEEDS,
} from '../data/demoItems';
import type { ClaimDecisionPayload, CreateClaimPayload } from './claimService';
import type { CreateItemPayload, UpdateItemPayload } from './itemService';

const BOOTSTRAPPED_ADMIN_EMAILS = new Set([
  'nitin.gla_cs26@gla.ac.in',
  'nitinrathore1230@gmail.com',
  'nitinnitinq21@gmail.com',
]);

const ALL_ITEM_STATUSES: ItemStatus[] = ['active', 'matched', 'claimed', 'returned', 'closed'];

const DEFAULT_PREFS: NotificationPreferences = {
  matching_items: true,
  claim_updates: true,
  handover_reminders: true,
  email_digest: false,
};

interface PendingProfileDraft {
  fullName: string;
  studentId: string;
  department: string;
}

function getPendingDraftKey(uid: string): string {
  return `clf_pending_profile_${uid}`;
}

function savePendingDraft(uid: string, draft: PendingProfileDraft): void {
  try {
    sessionStorage.setItem(getPendingDraftKey(uid), JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors
  }
}

function consumePendingDraft(uid: string): PendingProfileDraft | null {
  try {
    const raw = sessionStorage.getItem(getPendingDraftKey(uid));
    if (!raw) return null;
    sessionStorage.removeItem(getPendingDraftKey(uid));
    return JSON.parse(raw) as PendingProfileDraft;
  } catch {
    return null;
  }
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
}

function sanitizeFileName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 96) || 'upload';
}

function clampString(raw: string, minLen: number, maxLen: number, fallback: string): string {
  const trimmed = raw.trim().slice(0, maxLen);
  return trimmed.length >= minLen ? trimmed : fallback;
}

function toIsoString(ts: unknown): string {
  if (ts instanceof Timestamp) return ts.toDate().toISOString();
  if (typeof ts === 'string') return ts;
  if (
    ts &&
    typeof ts === 'object' &&
    'toDate' in ts &&
    typeof (ts as { toDate: () => Date }).toDate === 'function'
  ) {
    return (ts as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input.trim().toUpperCase());
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function mapFirebaseAuthError(err: unknown): Error {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = String((err as { code: string }).code);
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return new Error('Invalid college email or password.');
      case 'auth/invalid-email':
        return new Error('Please enter a valid college email address.');
      case 'auth/email-already-in-use':
        return new Error('An account with this college email already exists. Try signing in.');
      case 'auth/weak-password':
        return new Error('Password must be at least 6 characters.');
      case 'auth/too-many-requests':
        return new Error('Too many attempts. Please wait a few minutes and try again.');
      case 'auth/popup-closed-by-user':
        return new Error('Sign-in popup was closed before completing.');
      case 'auth/popup-blocked':
        return new Error('Your browser blocked the Google Sign-In popup. Please allow popups for this site and try again.');
      case 'auth/cancelled-popup-request':
        return new Error('Sign-in was superseded by another popup request. Please try again.');
      case 'auth/unauthorized-domain':
        return new Error('This app domain is not authorized in Firebase Authentication settings yet.');
      case 'auth/network-request-failed':
        return new Error('Network error reaching Firebase Authentication. Check your connection and try again.');
      case 'auth/web-storage-unsupported':
        return new Error('Browser storage or third-party cookies are disabled. Enable cookies or open the app in a new tab to sign in.');
      case 'auth/internal-error':
        return new Error(
          'Unable to complete authentication in this browser window. Allow popups and third-party Google sign-in scripts, or open the app in a new tab and try again.'
        );
      case 'auth/operation-not-allowed':
        return new Error(
          'Email/Password sign-in is not enabled in Firebase Console yet. Enable it under Authentication -> Sign-in method, or use Continue with Google.'
        );
      case 'auth/requires-recent-login':
        return new Error('Please sign out and sign in again before changing your password.');
      default:
        break;
    }
  }
  return err instanceof Error ? err : new Error('Authentication failed.');
}

function buildCampusItemFromDoc(
  docId: string,
  data: Record<string, unknown>,
  fallbackType: ItemType
): PublicItem {
  const createdAt = toIsoString(data.createdAt);
  const updatedAt = toIsoString(data.updatedAt);
  const photoUrls = Array.isArray(data.photoUrls)
    ? data.photoUrls.filter((p): p is string => typeof p === 'string').slice(0, 4)
    : [];

  return {
    id: docId,
    reporter_id: String(data.reporterId || ''),
    type: (data.type === 'lost' || data.type === 'found' ? data.type : fallbackType) as ItemType,
    category: String(data.category || 'Other'),
    title: String(data.title || 'Untitled Item'),
    location: String(data.location || 'Library'),
    description: String(data.description || ''),
    status: (ALL_ITEM_STATUSES.includes(data.status as ItemStatus) ? data.status : 'active') as ItemStatus,
    date_event: typeof data.dateEvent === 'string' ? data.dateEvent : undefined,
    distinguishing_note: typeof data.distinguishingNote === 'string' ? data.distinguishingNote : undefined,
    created_at: createdAt,
    updated_at: updatedAt,
    reporter_label: String(data.reporterLabel || 'Verified Campus Member'),
    active_claims_count: 0,
    photos: photoUrls.map((url, idx) => ({
      id: `${docId}-photo-${idx}`,
      item_id: docId,
      storage_path: url,
      created_at: createdAt,
    })),
  };
}

function buildClaimFromDoc(
  docId: string,
  data: Record<string, unknown>,
  item: PublicItem | null
): ClaimWithItem {
  return {
    id: docId,
    item_id: String(data.itemId || ''),
    claimant_id: String(data.claimantId || ''),
    private_proof: String(data.privateProof || ''),
    supporting_file_name: typeof data.supportingFileName === 'string' ? data.supportingFileName : undefined,
    supporting_file_url: typeof data.supportingFileUrl === 'string' ? data.supportingFileUrl : undefined,
    status: (data.status as ClaimStatus) || 'pending',
    handover_code: typeof data.handoverCode === 'string' ? data.handoverCode : undefined,
    reviewer_note: typeof data.reviewerNote === 'string' ? data.reviewerNote : undefined,
    reviewed_by: typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
    created_at: toIsoString(data.createdAt),
    updated_at: toIsoString(data.updatedAt),
    item,
    claimant_summary: {
      id: String(data.claimantId || ''),
      full_name: String(data.claimantName || 'Campus Student'),
      department: String(data.claimantDepartment || 'Campus'),
      student_id: String(data.claimantStudentId || 'STU-CAMPUS'),
    },
  };
}

function getSafeItemPhotoUrls(rawUrls: string[], category: string): string[] {
  const safeUrls = rawUrls
    .filter((u) => typeof u === 'string' && u.length > 0 && u.length <= 1024 && !u.startsWith('data:'))
    .slice(0, 4);
  if (safeUrls.length > 0) return safeUrls;

  const cat = category.toLowerCase();
  if (cat.includes('electronic')) return ['/src/assets/images/item_wireless_headphones_1796795757753.jpg'];
  if (cat.includes('bag')) return ['/src/assets/images/item_campus_backpack_1796795758223.jpg'];
  if (cat.includes('stationery')) return ['/src/assets/images/item_library_stationery_1796795757507.jpg'];
  if (cat.includes('book')) return ['/src/assets/images/item_blue_notebook_1796795757615.jpg'];
  if (cat.includes('document') || cat.includes('accessor')) return ['/src/assets/images/item_glasses_keys_1796795758720.jpg'];
  return ['/src/assets/images/item_water_bottle_1796795757548.jpg'];
}

function collectionForItemType(type: ItemType): 'lost_items' | 'found_items' {
  return type === 'lost' ? 'lost_items' : 'found_items';
}

const profileSyncInFlight = new Map<string, Promise<User | null>>();

export const firebasePortalService = {
  isFirebaseSignedIn(): boolean {
    return Boolean(auth.currentUser);
  },

  isCurrentUserVerified(): boolean {
    return Boolean(auth.currentUser?.emailVerified);
  },

  async resolveEffectiveRole(uid: string, email: string | null, emailVerified: boolean): Promise<UserRole> {
    if (emailVerified && email && BOOTSTRAPPED_ADMIN_EMAILS.has(email.toLowerCase())) {
      return 'admin';
    }
    try {
      const adminSnap = await getDoc(doc(db, 'admins', uid));
      if (adminSnap.exists()) return 'admin';
    } catch {
      // Ignore permission lookup errors for non-admins
    }
    try {
      const staffSnap = await getDoc(doc(db, 'staff', uid));
      if (staffSnap.exists()) return 'staff';
    } catch {
      // Ignore permission lookup errors for non-staff
    }
    return 'student';
  },

  async ensureCurrentUserProfile(): Promise<User | null> {
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.emailVerified || !fbUser.email) {
      return null;
    }

    const uid = sanitizeId(fbUser.uid);
    const userEmail = fbUser.email;
    const isVerified = Boolean(fbUser.emailVerified);
    const displayName = fbUser.displayName;
    const existingPromise = profileSyncInFlight.get(uid);
    if (existingPromise) {
      return existingPromise;
    }

    const syncPromise = (async (): Promise<User | null> => {
      const userPath = `users/${uid}`;
      const userDocRef = doc(db, 'users', uid);

      let snap;
      try {
        snap = await getDoc(userDocRef);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, userPath);
      }

      const effectiveRole = await this.resolveEffectiveRole(uid, userEmail, isVerified);

      if (snap.exists()) {
        const d = snap.data();
        return {
          id: uid,
          full_name: String(d.fullName || displayName || 'Campus Member'),
          college_email: String(d.collegeEmail || userEmail || ''),
          student_id: String(d.studentId || `STU-${uid.slice(0, 6).toUpperCase()}`),
          department: String(d.department || 'Campus Community'),
          role: effectiveRole === 'admin' ? 'admin' : ((d.role as UserRole) || effectiveRole),
        };
      }

      const draft = consumePendingDraft(uid);
      const assignedRole: UserRole = BOOTSTRAPPED_ADMIN_EMAILS.has(userEmail.toLowerCase())
        ? 'admin'
        : 'student';
      const studentId = clampString(
        (
          draft?.studentId ||
          `STU-${uid.replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase() || 'CAMPUS1'}`
        ).replace(/[^A-Za-z0-9\-_]/g, ''),
        3,
        32,
        `STU-${uid.slice(0, 6).toUpperCase()}`
      );
      const fullName = clampString(
        draft?.fullName || displayName || userEmail.split('@')[0],
        2,
        80,
        'Campus Member'
      );
      const department = clampString(
        draft?.department ||
          (assignedRole === 'admin' ? 'Campus Help-Desk Administration' : 'Computer Science & Engineering'),
        2,
        80,
        'Campus Community'
      );

      const payload = {
        uid,
        fullName,
        collegeEmail: userEmail.slice(0, 160),
        studentId,
        department,
        role: assignedRole,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(userDocRef, payload);
      } catch (error) {
        try {
          const retrySnap = await getDoc(userDocRef);
          if (retrySnap.exists()) {
            const d = retrySnap.data();
            return {
              id: uid,
              full_name: String(d.fullName || fullName),
              college_email: String(d.collegeEmail || userEmail),
              student_id: String(d.studentId || studentId),
              department: String(d.department || department),
              role: effectiveRole === 'admin' ? 'admin' : ((d.role as UserRole) || assignedRole),
            };
          }
        } catch {
          // Fall through to structured error handler
        }
        handleFirestoreError(error, OperationType.CREATE, userPath);
      }

      return {
        id: uid,
        full_name: fullName,
        college_email: userEmail,
        student_id: studentId,
        department,
        role: assignedRole,
      };
    })();

    profileSyncInFlight.set(uid, syncPromise);
    try {
      return await syncPromise;
    } finally {
      profileSyncInFlight.delete(uid);
    }
  },

  async registerWithEmail(payload: {
    full_name: string;
    college_email: string;
    student_id: string;
    department: string;
    password: string;
  }): Promise<AuthSession> {
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        payload.college_email.trim(),
        payload.password
      );
      await updateProfile(cred.user, {
        displayName: payload.full_name.trim().slice(0, 80),
      });
      savePendingDraft(cred.user.uid, {
        fullName: payload.full_name.trim(),
        studentId: payload.student_id.trim().toUpperCase(),
        department: payload.department.trim(),
      });
      await sendEmailVerification(cred.user);
      const token = await cred.user.getIdToken();
      return {
        user: null,
        token,
        email_verified: false,
        pending_email: cred.user.email || payload.college_email.trim(),
      };
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },

  async loginWithEmail(collegeEmail: string, password: string): Promise<AuthSession> {
    try {
      const cred = await signInWithEmailAndPassword(auth, collegeEmail.trim(), password);
      if (!cred.user.emailVerified) {
        const token = await cred.user.getIdToken();
        return {
          user: null,
          token,
          email_verified: false,
          pending_email: cred.user.email || collegeEmail.trim(),
        };
      }
      const user = await this.ensureCurrentUserProfile();
      const token = await cred.user.getIdToken();
      return {
        user,
        token,
        email_verified: true,
      };
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },

  async signInWithGoogle(): Promise<AuthSession> {
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const user = await this.ensureCurrentUserProfile();
      if (!user) {
        throw new Error('A verified Google email address is required to access the Campus Portal.');
      }
      const token = await credential.user.getIdToken();
      return {
        user,
        token,
        email_verified: true,
      };
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },

  async resendVerificationEmail(): Promise<void> {
    if (!auth.currentUser) {
      throw new Error('No active session found. Please sign in first.');
    }
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },

  async reloadAndVerifyUser(): Promise<User | null> {
    if (!auth.currentUser) return null;
    await auth.currentUser.reload();
    if (!auth.currentUser.emailVerified) {
      throw new Error('Your email is not verified yet. Please click the verification link in your inbox first.');
    }
    return this.ensureCurrentUserProfile();
  },

  async sendPasswordReset(email: string): Promise<void> {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.email) {
      throw new Error('Please sign in again before updating your password.');
    }
    const usesPassword = fbUser.providerData.some((p) => p.providerId === 'password');
    if (!usesPassword) {
      throw new Error('Google Sign-In accounts manage passwords directly through Google Account Security.');
    }
    try {
      const credential = EmailAuthProvider.credential(fbUser.email, currentPassword);
      await reauthenticateWithCredential(fbUser, credential);
      await updatePassword(fbUser, newPassword);
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },

  async updateCurrentUserProfile(updates: {
    full_name: string;
    student_id: string;
    department: string;
  }): Promise<User> {
    const fbUser = auth.currentUser;
    const current = await this.ensureCurrentUserProfile();
    if (!fbUser || !current) {
      throw new Error('Verified sign-in required to update profile.');
    }
    const userPath = `users/${current.id}`;
    const fullName = clampString(updates.full_name, 2, 80, current.full_name);
    const studentId = clampString(
      updates.student_id.trim().toUpperCase().replace(/[^A-Za-z0-9\-_]/g, ''),
      3,
      32,
      current.student_id
    );
    const department = clampString(updates.department, 2, 80, current.department);

    try {
      await updateDoc(doc(db, 'users', current.id), {
        fullName,
        studentId,
        department,
        updatedAt: serverTimestamp(),
      });
      await updateProfile(fbUser, { displayName: fullName });
      return {
        ...current,
        full_name: fullName,
        student_id: studentId,
        department,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  },

  async signOut(): Promise<void> {
    await signOut(auth);
  },

  async uploadItemImages(uid: string, itemId: string, files: File[]): Promise<string[]> {
    if (files.length === 0) return [];
    const safeUid = sanitizeId(uid);
    const safeItemId = sanitizeId(itemId);
    const urls: string[] = [];

    for (let i = 0; i < Math.min(files.length, 4); i++) {
      const file = files[i];
      const check = validateImageFile({ name: file.name, type: file.type, size: file.size });
      if (!check.valid) {
        throw new Error(check.error || 'Invalid image file.');
      }
      const objectPath = `items/${safeUid}/${safeItemId}/${Date.now()}-${i}-${sanitizeFileName(file.name)}`;
      try {
        const storageRef = ref(storage, objectPath);
        await uploadBytes(storageRef, file, {
          contentType: file.type === 'image/jpg' ? 'image/jpeg' : file.type,
        });
        const downloadUrl = await getDownloadURL(storageRef);
        urls.push(downloadUrl);
      } catch (err) {
        const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
        if (code.includes('unauthorized') || code.includes('unknown') || code.includes('bucket')) {
          throw new Error(
            'Firebase Storage upload failed. Ensure Firebase Storage is enabled and storage.rules are deployed in the Firebase Console.'
          );
        }
        throw err instanceof Error ? err : new Error('Failed to upload item image to Firebase Storage.');
      }
    }
    return urls;
  },

  async uploadClaimSupportingFile(
    uid: string,
    claimId: string,
    file: File
  ): Promise<{ name: string; url: string }> {
    if (file.size <= 0 || file.size > 4 * 1024 * 1024) {
      throw new Error('Supporting file must be under 4 MB.');
    }
    const allowed =
      file.type.startsWith('image/') || file.type === 'application/pdf';
    if (!allowed) {
      throw new Error('Supporting proof must be an image or PDF file.');
    }

    const safeUid = sanitizeId(uid);
    const safeClaimId = sanitizeId(claimId);
    const objectPath = `claims/${safeUid}/${safeClaimId}/${Date.now()}-${sanitizeFileName(file.name)}`;
    try {
      const storageRef = ref(storage, objectPath);
      await uploadBytes(storageRef, file, {
        contentType: file.type || 'application/octet-stream',
      });
      const url = await getDownloadURL(storageRef);
      return { name: file.name.slice(0, 120), url };
    } catch (err) {
      const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
      if (code.includes('unauthorized') || code.includes('unknown') || code.includes('bucket')) {
        throw new Error(
          'Firebase Storage upload failed. Ensure Firebase Storage is enabled and storage.rules are deployed in the Firebase Console.'
        );
      }
      throw err instanceof Error ? err : new Error('Failed to upload supporting proof file.');
    }
  },

  async listCategories(): Promise<string[]> {
    const categoriesPath = 'categories';
    try {
      const q = query(collection(db, categoriesPath), where('active', '==', true), limit(30));
      const snap = await getDocs(q);
      if (snap.empty) {
        return [...ITEM_CATEGORIES];
      }
      return snap.docs
        .map((d) => ({
          name: String(d.data().name || ''),
          sortOrder: Number(d.data().sortOrder ?? 99),
        }))
        .filter((c) => c.name.length > 0)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((c) => c.name);
    } catch {
      return [...ITEM_CATEGORIES];
    }
  },

  async listItems(filters: ItemFilterParams = {}): Promise<PublicItem[]> {
    const readLost = !filters.type || filters.type === 'all' || filters.type === 'lost';
    const readFound = !filters.type || filters.type === 'all' || filters.type === 'found';

    try {
      const queries: Array<Promise<PublicItem[]>> = [];

      if (readLost) {
        queries.push(
          getDocs(
            query(collection(db, 'lost_items'), where('status', 'in', ALL_ITEM_STATUSES), limit(50))
          ).then((snap) => snap.docs.map((d) => buildCampusItemFromDoc(d.id, d.data(), 'lost')))
        );
      }
      if (readFound) {
        queries.push(
          getDocs(
            query(collection(db, 'found_items'), where('status', 'in', ALL_ITEM_STATUSES), limit(50))
          ).then((snap) => snap.docs.map((d) => buildCampusItemFromDoc(d.id, d.data(), 'found')))
        );
      }

      const batches = await Promise.all(queries);
      const merged = batches.flat();
      if (merged.length === 0) {
        let databaseIsEmpty = readLost && readFound;
        if (!databaseIsEmpty) {
          const otherCol = readLost ? 'found_items' : 'lost_items';
          const otherSnap = await getDocs(
            query(collection(db, otherCol), where('status', 'in', ALL_ITEM_STATUSES), limit(1))
          );
          databaseIsEmpty = otherSnap.empty;
        }
        if (databaseIsEmpty) {
          return filterAndSortItems(DEMO_CAMPUS_ITEMS, filters);
        }
      }
      return filterAndSortItems(merged, filters);
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code: string }).code)
          : '';
      if (!auth.currentUser && code.includes('permission-denied')) {
        return filterAndSortItems(DEMO_CAMPUS_ITEMS, filters);
      }
      handleFirestoreError(error, OperationType.LIST, readFound ? 'found_items' : 'lost_items');
    }
  },

  async getItemLocation(id: string): Promise<{ col: 'lost_items' | 'found_items'; data: Record<string, unknown> } | null> {
    const safeId = sanitizeId(id);
    if (!safeId) return null;

    const foundSnap = await getDoc(doc(db, 'found_items', safeId));
    if (foundSnap.exists()) {
      return { col: 'found_items', data: foundSnap.data() };
    }
    const lostSnap = await getDoc(doc(db, 'lost_items', safeId));
    if (lostSnap.exists()) {
      return { col: 'lost_items', data: lostSnap.data() };
    }
    return null;
  },

  async getItemById(id: string): Promise<PublicItem | null> {
    const safeId = sanitizeId(id);
    if (!safeId) return null;
    try {
      const located = await this.getItemLocation(safeId);
      if (!located) {
        return DEMO_CAMPUS_ITEMS.find((item) => item.id === safeId) ?? null;
      }
      return buildCampusItemFromDoc(
        safeId,
        located.data,
        located.col === 'lost_items' ? 'lost' : 'found'
      );
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code: string }).code)
          : '';
      if (!auth.currentUser && code.includes('permission-denied')) {
        return DEMO_CAMPUS_ITEMS.find((item) => item.id === safeId) ?? null;
      }
      handleFirestoreError(error, OperationType.GET, `found_items/${safeId}`);
    }
  },

  async createItem(payload: CreateItemPayload, photoFiles: File[] = []): Promise<PublicItem> {
    const profile = await this.ensureCurrentUserProfile();
    if (!profile) throw new Error('Please sign in with a verified email to report an item.');

    const itemType: ItemType = payload.type === 'lost' ? 'lost' : 'found';
    const targetCol = collectionForItemType(itemType);
    const itemId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const itemPath = `${targetCol}/${itemId}`;

    const uploadedUrls =
      photoFiles.length > 0 ? await this.uploadItemImages(profile.id, itemId, photoFiles) : [];

    const safeCategory = clampString(payload.category, 2, 48, 'Other');
    const safeTitle = clampString(payload.title, 3, 120, 'Campus Item');
    const safeLocation = clampString(payload.location, 2, 80, 'Library');
    const safeDescription = clampString(payload.description, 10, 1200, 'Lost or found campus item.');
    const reporterLabel = clampString(
      `Verified Campus Member · ${profile.department}`,
      2,
      100,
      'Verified Campus Member'
    );
    const photoUrls = getSafeItemPhotoUrls(uploadedUrls, safeCategory);

    const docData: Record<string, unknown> = {
      reporterId: profile.id,
      reporterLabel,
      type: itemType,
      category: safeCategory,
      title: safeTitle,
      location: safeLocation,
      description: safeDescription,
      status: 'active',
      photoUrls,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (payload.date_event?.trim()) {
      docData.dateEvent = payload.date_event.trim().slice(0, 32);
    }
    if (payload.distinguishing_note?.trim()) {
      docData.distinguishingNote = payload.distinguishing_note.trim().slice(0, 240);
    }

    try {
      await setDoc(doc(db, targetCol, itemId), docData);

      const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'activity_logs', logId), {
        actorId: profile.id,
        actorName: clampString(profile.full_name, 2, 80, 'Campus Member'),
        actorRole: profile.role,
        action: clampString(`Reported ${itemType} item (${safeCategory})`, 2, 180, 'Reported item'),
        targetLabel: clampString(safeTitle, 1, 140, 'Campus Item'),
        createdAt: serverTimestamp(),
      });

      const existingItems = await this.listItems({});
      const createdItem = buildCampusItemFromDoc(
        itemId,
        {
          ...docData,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        itemType
      );
      const matches = findSimilarItems(createdItem, existingItems, 2);
      if (matches.length > 0) {
        const notifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await setDoc(doc(db, 'notifications', notifId), {
          userId: profile.id,
          type: 'matching_item_found' as NotificationType,
          title: clampString(
            `Potential Match Detected (${matches[0].item.location})`,
            2,
            140,
            'Potential Match'
          ),
          message: clampString(
            `Your ${createdItem.type} report "${createdItem.title}" closely matches "${matches[0].item.title}".`,
            2,
            500,
            'Potential match found in portal records.'
          ),
          relatedItemId: matches[0].item.id,
          isRead: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      return createdItem;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, itemPath);
    }
  },

  async updateItem(id: string, payload: UpdateItemPayload): Promise<PublicItem> {
    const safeId = sanitizeId(id);
    const located = await this.getItemLocation(safeId);
    if (!located) throw new Error('Item not found.');

    const itemPath = `${located.col}/${safeId}`;
    try {
      const updates: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (payload.title !== undefined) updates.title = clampString(payload.title, 3, 120, 'Campus Item');
      if (payload.category !== undefined) updates.category = clampString(payload.category, 2, 48, 'Other');
      if (payload.location !== undefined) updates.location = clampString(payload.location, 2, 80, 'Library');
      if (payload.description !== undefined) {
        updates.description = clampString(payload.description, 10, 1200, 'Updated item description.');
      }
      if (payload.status !== undefined) updates.status = payload.status;

      await updateDoc(doc(db, located.col, safeId), updates);
      const refreshed = await this.getItemById(safeId);
      if (!refreshed) throw new Error('Updated item not found.');
      return refreshed;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, itemPath);
    }
  },

  async deleteItem(id: string): Promise<void> {
    const safeId = sanitizeId(id);
    const located = await this.getItemLocation(safeId);
    if (!located) return;
    const itemPath = `${located.col}/${safeId}`;
    try {
      await deleteDoc(doc(db, located.col, safeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, itemPath);
    }
  },

  async getDashboardStats(): Promise<DashboardStats> {
    const profile = await this.ensureCurrentUserProfile();
    const items = await this.listItems({});
    const myClaims = profile ? await this.getMyClaims() : [];
    const isStaff = profile?.role === 'staff' || profile?.role === 'admin';
    const allClaims = isStaff ? await this.getAllClaimsForStaff() : [];

    return {
      total_items: items.length,
      found_items: items.filter((i) => i.type === 'found').length,
      lost_items: items.filter((i) => i.type === 'lost').length,
      returned_items: items.filter((i) => i.status === 'returned').length,
      my_active_claims: myClaims.filter((c) => c.status === 'pending' || c.status === 'approved').length,
      pending_claims_total: allClaims.filter((c) => c.status === 'pending').length,
      approved_claims_total: allClaims.filter((c) => c.status === 'approved').length,
      completed_handovers_total: allClaims.filter((c) => c.status === 'completed').length,
    };
  },

  async getMyClaims(): Promise<ClaimWithItem[]> {
    const profile = await this.ensureCurrentUserProfile();
    if (!profile) return [];
    const claimsPath = 'claims';
    try {
      const q = query(
        collection(db, claimsPath),
        where('claimantId', '==', profile.id),
        limit(50)
      );
      const snap = await getDocs(q);
      const items = await this.listItems({ type: 'found' });
      const itemMap = new Map(items.map((it) => [it.id, it]));

      return snap.docs
        .map((d) => buildClaimFromDoc(d.id, d.data(), itemMap.get(String(d.data().itemId || '')) ?? null))
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, claimsPath);
    }
  },

  async getAllClaimsForStaff(): Promise<ClaimWithItem[]> {
    const claimsPath = 'claims';
    try {
      const snap = await getDocs(query(collection(db, claimsPath), limit(50)));
      const items = await this.listItems({ type: 'found' });
      const itemMap = new Map(items.map((it) => [it.id, it]));

      return snap.docs
        .map((d) => buildClaimFromDoc(d.id, d.data(), itemMap.get(String(d.data().itemId || '')) ?? null))
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, claimsPath);
    }
  },

  async getClaimById(id: string): Promise<ClaimWithItem | null> {
    const safeId = sanitizeId(id);
    if (!safeId) return null;
    const claimPath = `claims/${safeId}`;
    try {
      const snap = await getDoc(doc(db, 'claims', safeId));
      if (!snap.exists()) return null;
      const data = snap.data();
      const item = await this.getItemById(String(data.itemId || ''));
      return buildClaimFromDoc(snap.id, data, item);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, claimPath);
    }
  },

  async submitClaim(itemId: string, payload: CreateClaimPayload): Promise<ClaimWithItem> {
    const profile = await this.ensureCurrentUserProfile();
    if (!profile) throw new Error('Please sign in with a verified email to submit a claim.');

    const safeItemId = sanitizeId(itemId);
    const existingClaims = await this.getMyClaims();
    if (
      existingClaims.some(
        (c) => c.item_id === safeItemId && (c.status === 'pending' || c.status === 'approved')
      )
    ) {
      throw new Error('You already have an active claim for this item. Track it in My Claims.');
    }

    let foundSnap = await getDoc(doc(db, 'found_items', safeItemId));
    if (!foundSnap.exists()) {
      const demoSeed = DEMO_ITEM_SEEDS.find((d) => d.id === safeItemId && d.type === 'found');
      if (!demoSeed) {
        throw new Error('Only found items can be claimed through verification.');
      }
      const demoDocData: Record<string, unknown> = {
        reporterId: profile.id,
        reporterLabel: 'Verified Campus Member · Help-Desk Sample',
        type: demoSeed.type,
        category: clampString(demoSeed.category, 2, 48, 'Other'),
        title: clampString(demoSeed.title, 3, 120, 'Campus Item'),
        location: clampString(demoSeed.location, 2, 80, 'Library'),
        description: clampString(demoSeed.description, 10, 1200, 'Campus found item.'),
        status: 'active',
        photoUrls: [demoSeed.photo],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (demoSeed.distinguishing_note?.trim()) {
        demoDocData.distinguishingNote = demoSeed.distinguishing_note.trim().slice(0, 240);
      }
      await setDoc(doc(db, 'found_items', safeItemId), demoDocData);
      foundSnap = await getDoc(doc(db, 'found_items', safeItemId));
      if (!foundSnap.exists()) {
        throw new Error('Unable to initialize item for claim submission.');
      }
    }
    const item = buildCampusItemFromDoc(foundSnap.id, foundSnap.data(), 'found');
    if (item.status === 'returned' || item.status === 'closed') {
      throw new Error('This item has already been returned or closed.');
    }

    const claimId = `claim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const claimPath = `claims/${claimId}`;

    let supportingName = payload.supporting_file_name?.trim().slice(0, 120);
    let supportingUrl: string | undefined;
    if (payload.supporting_file) {
      const uploaded = await this.uploadClaimSupportingFile(profile.id, claimId, payload.supporting_file);
      supportingName = uploaded.name;
      supportingUrl = uploaded.url;
    }

    const safeProof = clampString(payload.private_proof, 10, 1000, 'Private proof details provided.');
    const claimDoc: Record<string, unknown> = {
      itemId: safeItemId,
      claimantId: profile.id,
      claimantName: clampString(profile.full_name, 2, 80, 'Campus Student'),
      claimantDepartment: clampString(profile.department, 2, 80, 'Campus'),
      claimantStudentId: clampString(profile.student_id, 3, 32, 'STU-CAMPUS'),
      privateProof: safeProof,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (supportingName) {
      claimDoc.supportingFileName = supportingName;
    }
    if (supportingUrl) {
      claimDoc.supportingFileUrl = supportingUrl;
    }

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'claims', claimId), claimDoc);

      const notifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      batch.set(doc(db, 'notifications', notifId), {
        userId: profile.id,
        type: 'claim_submitted' as NotificationType,
        title: 'Claim Submitted for Verification',
        message: clampString(
          `Your private proof for "${item.title}" is now awaiting Campus Help-Desk review.`,
          2,
          500,
          'Claim submitted.'
        ),
        relatedItemId: safeItemId,
        relatedClaimId: claimId,
        isRead: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      batch.set(doc(db, 'activity_logs', logId), {
        actorId: profile.id,
        actorName: clampString(profile.full_name, 2, 80, 'Campus Member'),
        actorRole: profile.role,
        action: 'Submitted private verification claim',
        targetLabel: clampString(item.title, 1, 140, 'Campus Item'),
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      return buildClaimFromDoc(
        claimId,
        {
          ...claimDoc,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        item
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, claimPath);
    }
  },

  async withdrawClaim(claimId: string): Promise<ClaimWithItem> {
    const safeClaimId = sanitizeId(claimId);
    const claimPath = `claims/${safeClaimId}`;
    try {
      await updateDoc(doc(db, 'claims', safeClaimId), {
        status: 'withdrawn',
        updatedAt: serverTimestamp(),
      });
      const updated = await this.getClaimById(safeClaimId);
      if (!updated) throw new Error('Claim not found.');
      return updated;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, claimPath);
    }
  },

  async decideClaim(claimId: string, payload: ClaimDecisionPayload): Promise<ClaimWithItem> {
    const reviewer = await this.ensureCurrentUserProfile();
    if (!reviewer) throw new Error('Authentication required.');

    const safeClaimId = sanitizeId(claimId);
    const claimPath = `claims/${safeClaimId}`;
    const existing = await this.getClaimById(safeClaimId);
    if (!existing) throw new Error('Claim not found.');

    try {
      const batch = writeBatch(db);
      const reviewerName = clampString(reviewer.full_name, 2, 80, 'Campus Staff');
      const note = payload.reviewer_note?.trim().slice(0, 500);

      if (payload.decision === 'approved') {
        const handoverCode = generateHandoverCode(Date.now());
        const codeHash = await sha256Hex(handoverCode);

        const claimUpdate: Record<string, unknown> = {
          status: 'approved',
          handoverCode,
          reviewedBy: reviewerName,
          updatedAt: serverTimestamp(),
        };
        if (note) claimUpdate.reviewerNote = note;
        batch.update(doc(db, 'claims', safeClaimId), claimUpdate);

        batch.set(doc(db, 'handovers', safeClaimId), {
          claimId: safeClaimId,
          itemId: existing.item_id,
          claimantId: existing.claimant_id,
          codeHash,
          status: 'issued',
          issuedBy: reviewer.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.update(doc(db, 'found_items', existing.item_id), {
          status: 'claimed',
          updatedAt: serverTimestamp(),
        });

        const notifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        batch.set(doc(db, 'notifications', notifId), {
          userId: existing.claimant_id,
          type: 'claim_approved' as NotificationType,
          title: clampString(`Claim Approved — Handover Code ${handoverCode}`, 2, 140, 'Claim Approved'),
          message: clampString(
            `Your proof for "${existing.item?.title ?? 'Campus Item'}" was verified. Present code ${handoverCode} at the Campus Help-Desk.`,
            2,
            500,
            'Claim approved.'
          ),
          relatedItemId: existing.item_id,
          relatedClaimId: safeClaimId,
          isRead: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        batch.set(doc(db, 'activity_logs', logId), {
          actorId: reviewer.id,
          actorName: reviewerName,
          actorRole: reviewer.role,
          action: clampString(`Approved claim & issued code ${handoverCode}`, 2, 180, 'Approved claim'),
          targetLabel: clampString(existing.item?.title ?? 'Campus Item', 1, 140, 'Campus Item'),
          createdAt: serverTimestamp(),
        });
      } else {
        const claimUpdate: Record<string, unknown> = {
          status: 'rejected',
          reviewedBy: reviewerName,
          updatedAt: serverTimestamp(),
        };
        if (note) claimUpdate.reviewerNote = note;
        batch.update(doc(db, 'claims', safeClaimId), claimUpdate);

        const notifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        batch.set(doc(db, 'notifications', notifId), {
          userId: existing.claimant_id,
          type: 'claim_rejected' as NotificationType,
          title: 'Claim Not Approved',
          message: clampString(
            `Your claim for "${existing.item?.title ?? 'Campus Item'}" could not be verified. ${note ?? ''}`,
            2,
            500,
            'Claim rejected.'
          ),
          relatedItemId: existing.item_id,
          relatedClaimId: safeClaimId,
          isRead: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        batch.set(doc(db, 'activity_logs', logId), {
          actorId: reviewer.id,
          actorName: reviewerName,
          actorRole: reviewer.role,
          action: 'Rejected claim verification',
          targetLabel: clampString(existing.item?.title ?? 'Campus Item', 1, 140, 'Campus Item'),
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
      const refreshed = await this.getClaimById(safeClaimId);
      if (!refreshed) throw new Error('Claim missing after update.');
      return refreshed;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, claimPath);
    }
  },

  async confirmHandover(claimId: string, handoverCode: string): Promise<ClaimWithItem> {
    const staff = await this.ensureCurrentUserProfile();
    if (!staff) throw new Error('Authentication required.');

    const safeClaimId = sanitizeId(claimId);
    const handoverPath = `handovers/${safeClaimId}`;
    const existing = await this.getClaimById(safeClaimId);
    if (!existing) throw new Error('Claim not found.');

    try {
      const handoverSnap = await getDoc(doc(db, 'handovers', safeClaimId));
      if (!handoverSnap.exists()) {
        throw new Error('Handover verification record not found.');
      }
      const handoverData = handoverSnap.data();
      if (handoverData.status !== 'issued') {
        throw new Error('This handover code has already been used or expired.');
      }

      const providedHash = await sha256Hex(handoverCode);
      if (providedHash !== handoverData.codeHash) {
        throw new Error('Invalid one-time handover verification code.');
      }

      const batch = writeBatch(db);
      batch.update(doc(db, 'handovers', safeClaimId), {
        status: 'completed',
        verifiedBy: staff.id,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'claims', safeClaimId), {
        status: 'completed',
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'found_items', existing.item_id), {
        status: 'returned',
        updatedAt: serverTimestamp(),
      });

      const notifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      batch.set(doc(db, 'notifications', notifId), {
        userId: existing.claimant_id,
        type: 'handover_completed' as NotificationType,
        title: 'Verified Handover Completed',
        message: clampString(
          `Handover for "${existing.item?.title ?? 'Campus Item'}" has been confirmed and marked returned.`,
          2,
          500,
          'Handover completed.'
        ),
        relatedItemId: existing.item_id,
        relatedClaimId: safeClaimId,
        isRead: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      batch.set(doc(db, 'activity_logs', logId), {
        actorId: staff.id,
        actorName: clampString(staff.full_name, 2, 80, 'Campus Staff'),
        actorRole: staff.role,
        action: 'Confirmed verified handover',
        targetLabel: clampString(existing.item?.title ?? 'Campus Item', 1, 140, 'Campus Item'),
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      const refreshed = await this.getClaimById(safeClaimId);
      if (!refreshed) throw new Error('Claim missing after completion.');
      return refreshed;
    } catch (error) {
      if (error instanceof Error && error.message.includes('Invalid one-time handover')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, handoverPath);
    }
  },

  subscribeNotifications(
    userId: string,
    onUpdate: (items: NotificationItem[]) => void
  ): Unsubscribe {
    const safeUid = sanitizeId(userId);
    const notifPath = 'notifications';
    const q = query(
      collection(db, notifPath),
      where('userId', '==', safeUid),
      limit(50)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              user_id: String(data.userId || ''),
              type: data.type as NotificationType,
              title: String(data.title || ''),
              message: String(data.message || ''),
              related_item_id: typeof data.relatedItemId === 'string' ? data.relatedItemId : undefined,
              related_claim_id: typeof data.relatedClaimId === 'string' ? data.relatedClaimId : undefined,
              is_read: Boolean(data.isRead),
              created_at: toIsoString(data.createdAt),
            };
          })
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        onUpdate(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, notifPath);
      }
    );
  },

  async listNotifications(): Promise<NotificationItem[]> {
    const profile = await this.ensureCurrentUserProfile();
    if (!profile) return [];
    const notifPath = 'notifications';
    try {
      const q = query(
        collection(db, notifPath),
        where('userId', '==', profile.id),
        limit(50)
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            user_id: String(data.userId || ''),
            type: data.type as NotificationType,
            title: String(data.title || ''),
            message: String(data.message || ''),
            related_item_id: typeof data.relatedItemId === 'string' ? data.relatedItemId : undefined,
            related_claim_id: typeof data.relatedClaimId === 'string' ? data.relatedClaimId : undefined,
            is_read: Boolean(data.isRead),
            created_at: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, notifPath);
    }
  },

  async markAsRead(id: string): Promise<NotificationItem> {
    const safeId = sanitizeId(id);
    const notifPath = `notifications/${safeId}`;
    try {
      await updateDoc(doc(db, 'notifications', safeId), {
        isRead: true,
        updatedAt: serverTimestamp(),
      });
      const snap = await getDoc(doc(db, 'notifications', safeId));
      const d = snap.data() ?? {};
      return {
        id: safeId,
        user_id: String(d.userId || ''),
        type: (d.type as NotificationType) || 'matching_item_found',
        title: String(d.title || ''),
        message: String(d.message || ''),
        is_read: true,
        created_at: toIsoString(d.createdAt),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, notifPath);
    }
  },

  async markAllAsRead(): Promise<void> {
    const profile = await this.ensureCurrentUserProfile();
    if (!profile) return;
    const notifPath = 'notifications';
    try {
      const q = query(
        collection(db, notifPath),
        where('userId', '==', profile.id),
        where('isRead', '==', false),
        limit(50)
      );
      const snap = await getDocs(q);
      if (snap.empty) return;
      const batch = writeBatch(db);
      snap.docs.forEach((d) => {
        batch.update(d.ref, { isRead: true, updatedAt: serverTimestamp() });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, notifPath);
    }
  },

  async getPreferences(): Promise<NotificationPreferences> {
    const profile = await this.ensureCurrentUserProfile();
    if (!profile) return DEFAULT_PREFS;
    const prefPath = `notification_preferences/${profile.id}`;
    try {
      const snap = await getDoc(doc(db, 'notification_preferences', profile.id));
      if (!snap.exists()) return DEFAULT_PREFS;
      const d = snap.data();
      return {
        matching_items: Boolean(d.matchingItems),
        claim_updates: Boolean(d.claimUpdates),
        handover_reminders: Boolean(d.handoverReminders),
        email_digest: Boolean(d.emailDigest),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, prefPath);
    }
  },

  async updatePreferences(prefs: NotificationPreferences): Promise<NotificationPreferences> {
    const profile = await this.ensureCurrentUserProfile();
    if (!profile) throw new Error('Authentication required.');
    const prefPath = `notification_preferences/${profile.id}`;
    try {
      await setDoc(doc(db, 'notification_preferences', profile.id), {
        userId: profile.id,
        matchingItems: Boolean(prefs.matching_items),
        claimUpdates: Boolean(prefs.claim_updates),
        handoverReminders: Boolean(prefs.handover_reminders),
        emailDigest: Boolean(prefs.email_digest),
        updatedAt: serverTimestamp(),
      });
      return prefs;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, prefPath);
    }
  },

  async reportIssue(itemId: string, reason: string, details: string): Promise<IssueReport> {
    const profile = await this.ensureCurrentUserProfile();
    if (!profile) throw new Error('Please sign in with a verified email to report a listing issue.');

    const safeItemId = sanitizeId(itemId);
    let located = await this.getItemLocation(safeItemId);
    if (!located) {
      const demoSeed = DEMO_ITEM_SEEDS.find((d) => d.id === safeItemId);
      if (!demoSeed) {
        throw new Error('Item not found.');
      }
      const targetCol = collectionForItemType(demoSeed.type);
      const demoDocData: Record<string, unknown> = {
        reporterId: profile.id,
        reporterLabel: 'Verified Campus Member · Help-Desk Sample',
        type: demoSeed.type,
        category: clampString(demoSeed.category, 2, 48, 'Other'),
        title: clampString(demoSeed.title, 3, 120, 'Campus Item'),
        location: clampString(demoSeed.location, 2, 80, 'Library'),
        description: clampString(demoSeed.description, 10, 1200, 'Campus item.'),
        status: 'active',
        photoUrls: [demoSeed.photo],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (demoSeed.distinguishing_note?.trim()) {
        demoDocData.distinguishingNote = demoSeed.distinguishing_note.trim().slice(0, 240);
      }
      await setDoc(doc(db, targetCol, safeItemId), demoDocData);
      located = await this.getItemLocation(safeItemId);
      if (!located) throw new Error('Item not found.');
    }

    const itemType: ItemType = located.col === 'lost_items' ? 'lost' : 'found';
    const reportId = `report-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const reportPath = `reports/${reportId}`;

    try {
      const safeReason = clampString(reason, 3, 120, 'Suspicious listing');
      const safeDetails = clampString(details, 5, 600, 'Reported by campus member.');
      await setDoc(doc(db, 'reports', reportId), {
        itemId: safeItemId,
        itemType,
        reporterId: profile.id,
        reason: safeReason,
        details: safeDetails,
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        id: reportId,
        item_id: safeItemId,
        item_type: itemType,
        reporter_id: profile.id,
        reason: safeReason,
        details: safeDetails,
        status: 'open',
        created_at: new Date().toISOString(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, reportPath);
    }
  },

  async listIssueReports(): Promise<IssueReport[]> {
    const reportsPath = 'reports';
    try {
      const snap = await getDocs(
        query(collection(db, reportsPath), where('status', 'in', ['open', 'resolved']), limit(50))
      );
      return snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            item_id: String(data.itemId || ''),
            item_type: (data.itemType === 'lost' ? 'lost' : 'found') as ItemType,
            reporter_id: String(data.reporterId || ''),
            reason: String(data.reason || ''),
            details: String(data.details || ''),
            status: (data.status === 'resolved' ? 'resolved' : 'open') as 'open' | 'resolved',
            created_at: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, reportsPath);
    }
  },

  async resolveIssueReport(reportId: string): Promise<void> {
    const safeReportId = sanitizeId(reportId);
    const reportPath = `reports/${safeReportId}`;
    try {
      await updateDoc(doc(db, 'reports', safeReportId), {
        status: 'resolved',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, reportPath);
    }
  },

  async listAllUsers(): Promise<User[]> {
    const usersPath = 'users';
    try {
      const snap = await getDocs(
        query(
          collection(db, usersPath),
          where('role', 'in', ['student', 'staff', 'admin']),
          limit(100)
        )
      );
      return snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            full_name: String(data.fullName || 'Campus Member'),
            college_email: String(data.collegeEmail || ''),
            student_id: String(data.studentId || ''),
            department: String(data.department || 'Campus'),
            role: (data.role as UserRole) || 'student',
          };
        })
        .sort((a, b) => a.full_name.localeCompare(b.full_name));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, usersPath);
    }
  },

  async updateUserRole(targetUser: User, nextRole: UserRole): Promise<void> {
    const actor = await this.ensureCurrentUserProfile();
    if (!actor || actor.role !== 'admin') {
      throw new Error('Only portal administrators can update member roles.');
    }

    const safeTargetId = sanitizeId(targetUser.id);
    const userPath = `users/${safeTargetId}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', safeTargetId), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });

      if (nextRole === 'admin') {
        batch.set(doc(db, 'admins', safeTargetId), {
          uid: safeTargetId,
          email: targetUser.college_email.slice(0, 160),
          grantedBy: actor.id,
          createdAt: serverTimestamp(),
        });
        batch.delete(doc(db, 'staff', safeTargetId));
      } else if (nextRole === 'staff') {
        batch.set(doc(db, 'staff', safeTargetId), {
          uid: safeTargetId,
          email: targetUser.college_email.slice(0, 160),
          grantedBy: actor.id,
          createdAt: serverTimestamp(),
        });
        batch.delete(doc(db, 'admins', safeTargetId));
      } else {
        batch.delete(doc(db, 'admins', safeTargetId));
        batch.delete(doc(db, 'staff', safeTargetId));
      }

      const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      batch.set(doc(db, 'activity_logs', logId), {
        actorId: actor.id,
        actorName: clampString(actor.full_name, 2, 80, 'Portal Admin'),
        actorRole: actor.role,
        action: `Updated member role to ${nextRole}`,
        targetLabel: clampString(targetUser.full_name, 1, 140, targetUser.college_email),
        createdAt: serverTimestamp(),
      });

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  },

  async listActivityLogs(): Promise<ActivityLog[]> {
    const logsPath = 'activity_logs';
    try {
      const q = query(
        collection(db, logsPath),
        where('actorRole', 'in', ['student', 'staff', 'admin']),
        limit(50)
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            actor_name: String(data.actorName || 'Campus Member'),
            actor_role: (data.actorRole as UserRole) || 'student',
            action: String(data.action || ''),
            target_label: String(data.targetLabel || ''),
            created_at: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, logsPath);
    }
  },

  async seedInitialCampusItems(): Promise<number> {
    const profile = await this.ensureCurrentUserProfile();
    if (!profile) throw new Error('Sign in with a verified staff/admin account to initialize collections.');

    const metaRef = doc(db, 'meta', 'seed_v1');
    try {
      const existingMeta = await getDoc(metaRef);
      if (existingMeta.exists()) {
        return 0;
      }

      const batch = writeBatch(db);

      ITEM_CATEGORIES.forEach((catName, idx) => {
        const slug = catName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        batch.set(doc(db, 'categories', `cat-${slug}`), {
          name: catName,
          slug,
          active: true,
          sortOrder: idx + 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      const existingSnapshots = await Promise.all(
        DEMO_ITEM_SEEDS.map((sample) =>
          getDoc(doc(db, collectionForItemType(sample.type), sample.id))
        )
      );

      let seededCount = 0;
      DEMO_ITEM_SEEDS.forEach((sample, idx) => {
        if (existingSnapshots[idx]?.exists()) {
          return;
        }
        const targetCol = collectionForItemType(sample.type);
        batch.set(doc(db, targetCol, sample.id), {
          reporterId: profile.id,
          reporterLabel: clampString(
            `Verified Campus Member · ${profile.department}`,
            2,
            100,
            'Verified Campus Member'
          ),
          type: sample.type,
          category: sample.category,
          title: sample.title,
          location: sample.location,
          description: sample.description,
          status: 'active',
          distinguishingNote: sample.distinguishing_note,
          photoUrls: [sample.photo],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        seededCount += 1;
      });

      batch.set(metaRef, {
        seededBy: profile.id,
        itemCount: DEMO_ITEM_SEEDS.length,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      return seededCount || DEMO_ITEM_SEEDS.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'meta/seed_v1');
    }
  },
};
