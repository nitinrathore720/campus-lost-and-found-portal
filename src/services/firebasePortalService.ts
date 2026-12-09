import { signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  ActivityLog,
  AuthSession,
  ClaimStatus,
  ClaimWithItem,
  DashboardStats,
  IssueReport,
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
import { filterAndSortItems, findSimilarItems, generateHandoverCode } from '../utils/itemLogic';
import type { CreateClaimPayload, ClaimDecisionPayload } from './claimService';
import type { CreateItemPayload, UpdateItemPayload } from './itemService';

const BOOTSTRAPPED_ADMIN_EMAIL = 'nitinrathore1230@gmail.com';
const ALL_ITEM_STATUSES: ItemStatus[] = ['active', 'matched', 'claimed', 'returned', 'closed'];

const DEFAULT_PREFS: NotificationPreferences = {
  matching_items: true,
  claim_updates: true,
  handover_reminders: true,
  email_digest: false,
};

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
}

function clampString(raw: string, minLen: number, maxLen: number, fallback: string): string {
  const trimmed = raw.trim().slice(0, maxLen);
  return trimmed.length >= minLen ? trimmed : fallback;
}

function toIsoString(ts: unknown): string {
  if (ts instanceof Timestamp) return ts.toDate().toISOString();
  if (typeof ts === 'string') return ts;
  if (ts && typeof ts === 'object' && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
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

function buildCampusItemFromDoc(docId: string, data: Record<string, unknown>): PublicItem {
  const createdAt = toIsoString(data.createdAt);
  const updatedAt = toIsoString(data.updatedAt);
  const photoUrls = Array.isArray(data.photoUrls)
    ? data.photoUrls.filter((p): p is string => typeof p === 'string').slice(0, 4)
    : [];

  return {
    id: docId,
    reporter_id: String(data.reporterId || ''),
    type: (data.type === 'lost' ? 'lost' : 'found') as ItemType,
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
    .filter((u) => typeof u === 'string' && u.length > 0 && u.length <= 512 && !u.startsWith('data:'))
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

const profileSyncInFlight = new Map<string, Promise<User | null>>();

export const firebasePortalService = {
  isFirebaseSignedIn(): boolean {
    return Boolean(auth.currentUser);
  },

  async resolveEffectiveRole(uid: string, email: string | null, emailVerified: boolean): Promise<UserRole> {
    if (emailVerified && email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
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
    if (!fbUser) return null;

    const uid = sanitizeId(fbUser.uid);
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

      const effectiveRole = await this.resolveEffectiveRole(
        uid,
        fbUser.email,
        Boolean(fbUser.emailVerified)
      );

      if (snap.exists()) {
        const d = snap.data();
        return {
          id: uid,
          full_name: String(d.fullName || fbUser.displayName || 'Campus Member'),
          college_email: String(d.collegeEmail || fbUser.email || ''),
          student_id: String(d.studentId || `STU-${uid.slice(0, 6).toUpperCase()}`),
          department: String(d.department || 'Campus Community'),
          role: effectiveRole === 'admin' ? 'admin' : ((d.role as UserRole) || effectiveRole),
        };
      }

      if (!fbUser.emailVerified || !fbUser.email) {
        throw new Error('A verified Google email address is required to access the Campus Portal.');
      }

      const assignedRole: UserRole =
        fbUser.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL ? 'admin' : 'student';
      const studentId = `STU-${uid.replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase() || 'CAMPUS1'}`;
      const fullName = clampString(fbUser.displayName || fbUser.email.split('@')[0], 2, 80, 'Campus Member');
      const department = assignedRole === 'admin' ? 'Campus Help-Desk Administration' : 'Computer Science & Engineering';

      const payload = {
        uid,
        fullName,
        collegeEmail: fbUser.email.slice(0, 160),
        studentId,
        department,
        role: assignedRole,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(userDocRef, payload);
      } catch (error) {
        // Re-check once in case another tab created the profile concurrently
        try {
          const retrySnap = await getDoc(userDocRef);
          if (retrySnap.exists()) {
            const d = retrySnap.data();
            return {
              id: uid,
              full_name: String(d.fullName || fullName),
              college_email: String(d.collegeEmail || fbUser.email),
              student_id: String(d.studentId || studentId),
              department: String(d.department || department),
              role: effectiveRole === 'admin' ? 'admin' : ((d.role as UserRole) || assignedRole),
            };
          }
        } catch {
          // Fall through to structured Firestore error handler
        }
        handleFirestoreError(error, OperationType.CREATE, userPath);
      }

      return {
        id: uid,
        full_name: fullName,
        college_email: fbUser.email,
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

  async signInWithGoogle(): Promise<AuthSession> {
    const credential = await signInWithPopup(auth, googleProvider);
    const user = await this.ensureCurrentUserProfile();
    if (!user) {
      throw new Error('Failed to initialize campus profile after Google Sign-In.');
    }
    const token = await credential.user.getIdToken();
    return {
      user,
      token,
      is_demo: false,
    };
  },

  async signOut(): Promise<void> {
    await signOut(auth);
  },

  async listItems(filters: ItemFilterParams = {}): Promise<PublicItem[]> {
    const itemsPath = 'items';
    try {
      const q = query(
        collection(db, itemsPath),
        where('status', 'in', ALL_ITEM_STATUSES),
        limit(50)
      );
      const snapshot = await getDocs(q);
      const items = snapshot.docs.map((d) => buildCampusItemFromDoc(d.id, d.data()));
      return filterAndSortItems(items, filters);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, itemsPath);
    }
  },

  async getItemById(id: string): Promise<PublicItem | null> {
    const safeId = sanitizeId(id);
    if (!safeId) return null;
    const itemPath = `items/${safeId}`;
    try {
      const snap = await getDoc(doc(db, 'items', safeId));
      if (!snap.exists()) return null;
      return buildCampusItemFromDoc(snap.id, snap.data());
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, itemPath);
    }
  },

  async createItem(payload: CreateItemPayload, photoDataUrls: string[] = []): Promise<PublicItem> {
    const profile = await this.ensureCurrentUserProfile();
    if (!profile) throw new Error('Please sign in with Google to report an item.');

    const itemId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const itemPath = `items/${itemId}`;
    const safeCategory = clampString(payload.category, 2, 48, 'Other');
    const safeTitle = clampString(payload.title, 3, 120, 'Campus Item');
    const safeLocation = clampString(payload.location, 2, 80, 'Library');
    const safeDescription = clampString(payload.description, 10, 1200, 'Lost or found campus item.');
    const reporterLabel = clampString(`Verified Campus Member · ${profile.department}`, 2, 100, 'Verified Campus Member');
    const photoUrls = getSafeItemPhotoUrls(photoDataUrls, safeCategory);

    const docData: Record<string, unknown> = {
      reporterId: profile.id,
      reporterLabel,
      type: payload.type === 'lost' ? 'lost' : 'found',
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
      await setDoc(doc(db, 'items', itemId), docData);

      // Log activity safely
      const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'activity_logs', logId), {
        actorId: profile.id,
        actorName: clampString(profile.full_name, 2, 80, 'Campus Member'),
        actorRole: profile.role,
        action: clampString(`Reported ${docData.type} item (${safeCategory})`, 2, 180, 'Reported item'),
        targetLabel: clampString(safeTitle, 1, 140, 'Campus Item'),
        createdAt: serverTimestamp(),
      });

      // Notify on potential opposite-type match
      const existingItems = await this.listItems({});
      const createdItem = buildCampusItemFromDoc(itemId, {
        ...docData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      const matches = findSimilarItems(createdItem, existingItems, 2);
      if (matches.length > 0) {
        const notifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await setDoc(doc(db, 'notifications', notifId), {
          userId: profile.id,
          type: 'matching_item_found' as NotificationType,
          title: clampString(`Potential Match Detected (${matches[0].item.location})`, 2, 140, 'Potential Match'),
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
    const itemPath = `items/${safeId}`;
    try {
      const updates: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (payload.title !== undefined) updates.title = clampString(payload.title, 3, 120, 'Campus Item');
      if (payload.category !== undefined) updates.category = clampString(payload.category, 2, 48, 'Other');
      if (payload.location !== undefined) updates.location = clampString(payload.location, 2, 80, 'Library');
      if (payload.description !== undefined) updates.description = clampString(payload.description, 10, 1200, 'Updated item description.');
      if (payload.status !== undefined) updates.status = payload.status;

      await updateDoc(doc(db, 'items', safeId), updates);
      const refreshed = await this.getItemById(safeId);
      if (!refreshed) throw new Error('Updated item not found.');
      return refreshed;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, itemPath);
    }
  },

  async deleteItem(id: string): Promise<void> {
    const safeId = sanitizeId(id);
    const itemPath = `items/${safeId}`;
    try {
      await deleteDoc(doc(db, 'items', safeId));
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
      const items = await this.listItems({});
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
      const items = await this.listItems({});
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
    if (!profile) throw new Error('Please sign in with Google to submit a claim.');

    const safeItemId = sanitizeId(itemId);
    const existingClaims = await this.getMyClaims();
    if (
      existingClaims.some(
        (c) => c.item_id === safeItemId && (c.status === 'pending' || c.status === 'approved')
      )
    ) {
      throw new Error('You already have an active claim for this item. Track it in My Claims.');
    }

    const item = await this.getItemById(safeItemId);
    if (!item) throw new Error('Item not found.');
    if (item.status === 'returned' || item.status === 'closed') {
      throw new Error('This item has already been returned or closed.');
    }

    const claimId = `claim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const claimPath = `claims/${claimId}`;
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
    if (payload.supporting_file_name?.trim()) {
      claimDoc.supportingFileName = payload.supporting_file_name.trim().slice(0, 120);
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
      return buildClaimFromDoc(claimId, { ...claimDoc, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, item);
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

        batch.update(doc(db, 'items', existing.item_id), {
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
      batch.update(doc(db, 'items', existing.item_id), {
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
    if (!profile) throw new Error('Please sign in to report a listing issue.');

    const safeItemId = sanitizeId(itemId);
    const issueId = `issue-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const issuePath = `items/${safeItemId}/issues/${issueId}`;

    try {
      const safeReason = clampString(reason, 3, 120, 'Suspicious listing');
      const safeDetails = clampString(details, 5, 600, 'Reported by campus member.');
      await setDoc(doc(db, 'items', safeItemId, 'issues', issueId), {
        itemId: safeItemId,
        reporterId: profile.id,
        reason: safeReason,
        details: safeDetails,
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        id: issueId,
        item_id: safeItemId,
        reporter_id: profile.id,
        reason: safeReason,
        details: safeDetails,
        status: 'open',
        created_at: new Date().toISOString(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, issuePath);
    }
  },

  async listIssueReports(): Promise<IssueReport[]> {
    const pathLabel = 'items/*/issues';
    try {
      const snap = await getDocs(
        query(collectionGroup(db, 'issues'), where('status', 'in', ['open', 'resolved']), limit(50))
      );
      return snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            item_id: String(data.itemId || ''),
            reporter_id: String(data.reporterId || ''),
            reason: String(data.reason || ''),
            details: String(data.details || ''),
            status: (data.status === 'resolved' ? 'resolved' : 'open') as 'open' | 'resolved',
            created_at: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, pathLabel);
    }
  },

  async resolveIssueReport(issueId: string, itemId?: string): Promise<void> {
    const safeIssueId = sanitizeId(issueId);
    try {
      if (itemId) {
        const safeItemId = sanitizeId(itemId);
        await updateDoc(doc(db, 'items', safeItemId, 'issues', safeIssueId), {
          status: 'resolved',
          updatedAt: serverTimestamp(),
        });
        return;
      }
      const snap = await getDocs(
        query(collectionGroup(db, 'issues'), where('status', 'in', ['open', 'resolved']), limit(50))
      );
      const target = snap.docs.find((d) => d.id === safeIssueId);
      if (target) {
        await updateDoc(target.ref, {
          status: 'resolved',
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `issues/${safeIssueId}`);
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
    if (!profile) throw new Error('Sign in with Google first to initialize sample Firestore items.');

    const metaRef = doc(db, 'meta', 'seed_v1');
    try {
      const existingMeta = await getDoc(metaRef);
      if (existingMeta.exists()) {
        return 0;
      }

      const samples: Array<Omit<CreateItemPayload, 'date_event'> & { photo: string }> = [
        {
          type: 'found',
          category: 'Stationery',
          title: 'Blue Spiral Lecture Notebook & Black Gel Pen',
          location: 'Library',
          description: 'Found on quiet study table #4 on the second floor of Central Library with handwritten calculus formulas inside.',
          distinguishing_note: 'Small university emblem sticker on inside back cover.',
          photo: '/src/assets/images/item_blue_notebook_1796795757615.jpg',
        },
        {
          type: 'found',
          category: 'Stationery',
          title: 'Casio Scientific Calculator & Drafting Pencil Set',
          location: 'Library',
          description: 'Turned in at the Central Library circulation counter near the reference section.',
          distinguishing_note: 'Initials etched softly near the battery cover.',
          photo: '/src/assets/images/item_library_stationery_1796795757507.jpg',
        },
        {
          type: 'found',
          category: 'Stationery',
          title: 'Zippered Canvas Pencil Case with Highlighters',
          location: 'Library',
          description: 'Discovered beside the Library printer kiosk containing pastel highlighters and brass ruler.',
          distinguishing_note: 'Keyring tag clipped to zipper pull.',
          photo: '/src/assets/images/item_library_stationery_1796795757507.jpg',
        },
        {
          type: 'found',
          category: 'Electronics',
          title: 'Matte Black Wireless Over-Ear Headphones',
          location: 'Main Block',
          description: 'Found neatly folded inside a fabric sleeve beside Lecture Hall B12.',
          distinguishing_note: 'Small scuff mark on the left ear cup hinge.',
          photo: '/src/assets/images/item_wireless_headphones_1796795757753.jpg',
        },
        {
          type: 'found',
          category: 'Accessories',
          title: 'Brushed Stainless Steel Insulated Water Bottle',
          location: 'Cafeteria',
          description: 'Left on the window counter in the Main Cafeteria during lunch break.',
          distinguishing_note: 'Dented base rim and dark matte cap.',
          photo: '/src/assets/images/item_water_bottle_1796795757548.jpg',
        },
        {
          type: 'lost',
          category: 'Bags',
          title: 'Navy Campus Backpack with Laptop Sleeve',
          location: 'Student Union',
          description: 'Left near the Student Union lounge seating area during afternoon club fair.',
          distinguishing_note: 'Keychain carabiner clipped to the front zipper.',
          photo: '/src/assets/images/item_campus_backpack_1796795758223.jpg',
        },
        {
          type: 'found',
          category: 'Documents & ID Cards',
          title: 'Student Campus Smart Card & Keys in Clear Lanyard',
          location: 'Computer Center',
          description: 'Handed to Lab Assistant at Computer Center Terminal Room 2. Name redacted for privacy.',
          distinguishing_note: 'Violet woven lanyard with metallic clasp.',
          photo: '/src/assets/images/item_glasses_keys_1796795758720.jpg',
        },
        {
          type: 'lost',
          category: 'Books',
          title: 'Data Structures & Algorithms Hardcover Textbook',
          location: 'Science Building',
          description: 'Misplaced in Physics Seminar Hall C after afternoon tutorial session.',
          distinguishing_note: 'Sticky index tabs along chapters 4 and 7.',
          photo: '/src/assets/images/item_blue_notebook_1796795757615.jpg',
        },
      ];

      const batch = writeBatch(db);
      samples.forEach((sample, idx) => {
        const itemId = `seed-item-${idx + 1}`;
        batch.set(doc(db, 'items', itemId), {
          reporterId: profile.id,
          reporterLabel: clampString(`Verified Campus Member · ${profile.department}`, 2, 100, 'Verified Campus Member'),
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
      });

      batch.set(metaRef, {
        seededBy: profile.id,
        itemCount: samples.length,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      return samples.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'meta/seed_v1');
    }
  },
};
