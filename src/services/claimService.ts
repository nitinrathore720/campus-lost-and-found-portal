import { ClaimWithItem } from '../types/models';
import {
  canUserTransitionClaim,
  generateHandoverCode,
  sanitizePublicItem,
} from '../utils/itemLogic';
import { apiRequest } from './apiClient';
import { isDemoMode } from './config';
import { getDemoCurrentUserId, loadDemoDb, saveDemoDb } from './demoStore';
import { firebasePortalService } from './firebasePortalService';

export interface CreateClaimPayload {
  private_proof: string;
  supporting_file_name?: string;
  supporting_file_data?: string;
}

export interface ClaimDecisionPayload {
  decision: 'approved' | 'rejected';
  reviewer_note?: string;
}

export interface HandoverPayload {
  handover_code: string;
}

export const claimService = {
  async getMyClaims(): Promise<ClaimWithItem[]> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.getMyClaims();
      }
      return apiRequest<ClaimWithItem[]>('/api/v1/claims/my');
    }

    await new Promise((r) => setTimeout(r, 150));
    const db = loadDemoDb();
    const currentUserId = getDemoCurrentUserId() ?? 'demo-user-1';

    return db.claims
      .filter((c) => c.claimant_id === currentUserId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((claim) => {
        const rawItem = db.items.find((i) => i.id === claim.item_id);
        const reporter = rawItem ? db.users.find((u) => u.id === rawItem.reporter_id) : undefined;
        return {
          ...claim,
          item: rawItem ? sanitizePublicItem(rawItem, db.photos, reporter) : null,
        };
      });
  },

  async getAllClaimsForStaff(): Promise<ClaimWithItem[]> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.getAllClaimsForStaff();
      }
      return apiRequest<ClaimWithItem[]>('/api/v1/claims');
    }

    const db = loadDemoDb();
    const currentUserId = getDemoCurrentUserId();
    const actor = db.users.find((u) => u.id === currentUserId);
    if (!actor || (actor.role !== 'staff' && actor.role !== 'admin')) {
      throw new Error('Unauthorized: Help-Desk Staff or Admin role required to review private proofs.');
    }

    return db.claims
      .slice()
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((claim) => {
        const rawItem = db.items.find((i) => i.id === claim.item_id);
        const reporter = rawItem ? db.users.find((u) => u.id === rawItem.reporter_id) : undefined;
        const claimant = db.users.find((u) => u.id === claim.claimant_id);
        return {
          ...claim,
          item: rawItem ? sanitizePublicItem(rawItem, db.photos, reporter) : null,
          claimant_summary: claimant
            ? {
                id: claimant.id,
                full_name: claimant.full_name,
                department: claimant.department,
                student_id: claimant.student_id,
              }
            : undefined,
        };
      });
  },

  async getClaimById(id: string): Promise<ClaimWithItem | null> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.getClaimById(id);
      }
      return apiRequest<ClaimWithItem>(`/api/v1/claims/${encodeURIComponent(id)}`);
    }

    const db = loadDemoDb();
    const claim = db.claims.find((c) => c.id === id);
    if (!claim) return null;
    const rawItem = db.items.find((i) => i.id === claim.item_id);
    const reporter = rawItem ? db.users.find((u) => u.id === rawItem.reporter_id) : undefined;
    return {
      ...claim,
      item: rawItem ? sanitizePublicItem(rawItem, db.photos, reporter) : null,
    };
  },

  async submitClaim(itemId: string, payload: CreateClaimPayload): Promise<ClaimWithItem> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.submitClaim(itemId, payload);
      }
      return apiRequest<ClaimWithItem>(`/api/v1/items/${encodeURIComponent(itemId)}/claims`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    await new Promise((r) => setTimeout(r, 240));
    const db = loadDemoDb();
    const currentUserId = getDemoCurrentUserId() ?? 'demo-user-1';
    const currentUser = db.users.find((u) => u.id === currentUserId);
    const item = db.items.find((i) => i.id === itemId);

    if (!item) throw new Error('Item does not exist.');
    if (item.status === 'returned' || item.status === 'closed') {
      throw new Error('This item has already been returned or closed.');
    }

    const duplicate = db.claims.find(
      (c) =>
        c.item_id === itemId &&
        c.claimant_id === currentUserId &&
        (c.status === 'pending' || c.status === 'approved')
    );
    if (duplicate) {
      throw new Error('You already have an active claim for this item. Track it in My Claims.');
    }

    const nowIso = new Date().toISOString();
    const newClaim = {
      id: `claim-${Date.now()}`,
      item_id: itemId,
      claimant_id: currentUserId,
      private_proof: payload.private_proof.trim(),
      supporting_file_name: payload.supporting_file_name,
      supporting_file_data: payload.supporting_file_data,
      status: 'pending' as const,
      created_at: nowIso,
      updated_at: nowIso,
    };

    db.claims.unshift(newClaim);
    db.notifications.unshift({
      id: `notif-${Date.now()}`,
      user_id: currentUserId,
      type: 'claim_submitted',
      title: 'Claim Submitted for Verification',
      message: `Your private proof for "${item.title}" is now awaiting Campus Help-Desk review.`,
      related_item_id: item.id,
      related_claim_id: newClaim.id,
      is_read: false,
      created_at: nowIso,
    });

    db.activityLogs.unshift({
      id: `log-${Date.now()}`,
      actor_name: currentUser?.full_name ?? 'Student Member',
      actor_role: currentUser?.role ?? 'student',
      action: 'Submitted private verification claim',
      target_label: item.title,
      created_at: nowIso,
    });

    saveDemoDb(db);
    const reporter = db.users.find((u) => u.id === item.reporter_id);
    return {
      ...newClaim,
      item: sanitizePublicItem(item, db.photos, reporter),
    };
  },

  async decideClaim(claimId: string, payload: ClaimDecisionPayload): Promise<ClaimWithItem> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.decideClaim(claimId, payload);
      }
      return apiRequest<ClaimWithItem>(`/api/v1/claims/${encodeURIComponent(claimId)}/decision`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    }

    await new Promise((r) => setTimeout(r, 200));
    const db = loadDemoDb();
    const currentUserId = getDemoCurrentUserId();
    const actor = db.users.find((u) => u.id === currentUserId);
    if (!actor) throw new Error('Authentication required.');

    const idx = db.claims.findIndex((c) => c.id === claimId);
    if (idx === -1) throw new Error('Claim not found.');

    const claim = db.claims[idx];
    const action = payload.decision === 'approved' ? 'approve' : 'reject';
    if (!canUserTransitionClaim(actor.role, claim.status, action)) {
      throw new Error('You do not have permission or the claim is not in a pending state.');
    }

    const nowIso = new Date().toISOString();
    const handoverCode =
      payload.decision === 'approved' ? generateHandoverCode(Date.now()) : undefined;

    db.claims[idx] = {
      ...claim,
      status: payload.decision,
      handover_code: handoverCode,
      reviewer_note: payload.reviewer_note?.trim() || undefined,
      reviewed_by: actor.full_name,
      updated_at: nowIso,
    };

    const itemIdx = db.items.findIndex((i) => i.id === claim.item_id);
    if (itemIdx !== -1 && payload.decision === 'approved') {
      db.items[itemIdx].status = 'claimed';
      db.items[itemIdx].updated_at = nowIso;
    }

    const itemTitle = itemIdx !== -1 ? db.items[itemIdx].title : 'Campus Item';

    db.notifications.unshift({
      id: `notif-${Date.now()}`,
      user_id: claim.claimant_id,
      type: payload.decision === 'approved' ? 'claim_approved' : 'claim_rejected',
      title:
        payload.decision === 'approved'
          ? `Claim Approved — Handover Code ${handoverCode}`
          : 'Claim Not Approved',
      message:
        payload.decision === 'approved'
          ? `Your proof for "${itemTitle}" was verified. Present code ${handoverCode} at the Campus Help-Desk.`
          : `Your claim for "${itemTitle}" could not be verified. ${payload.reviewer_note || ''}`,
      related_item_id: claim.item_id,
      related_claim_id: claim.id,
      is_read: false,
      created_at: nowIso,
    });

    db.activityLogs.unshift({
      id: `log-${Date.now()}`,
      actor_name: actor.full_name,
      actor_role: actor.role,
      action:
        payload.decision === 'approved'
          ? `Approved claim & issued code ${handoverCode}`
          : 'Rejected claim verification',
      target_label: itemTitle,
      created_at: nowIso,
    });

    saveDemoDb(db);
    const rawItem = itemIdx !== -1 ? db.items[itemIdx] : undefined;
    const reporter = rawItem ? db.users.find((u) => u.id === rawItem.reporter_id) : undefined;
    return {
      ...db.claims[idx],
      item: rawItem ? sanitizePublicItem(rawItem, db.photos, reporter) : null,
    };
  },

  async confirmHandover(claimId: string, payload: HandoverPayload): Promise<ClaimWithItem> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.confirmHandover(claimId, payload.handover_code);
      }
      return apiRequest<ClaimWithItem>(`/api/v1/claims/${encodeURIComponent(claimId)}/handover`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    await new Promise((r) => setTimeout(r, 200));
    const db = loadDemoDb();
    const currentUserId = getDemoCurrentUserId();
    const actor = db.users.find((u) => u.id === currentUserId);
    if (!actor) throw new Error('Authentication required.');

    const idx = db.claims.findIndex((c) => c.id === claimId);
    if (idx === -1) throw new Error('Claim not found.');

    const claim = db.claims[idx];
    if (!canUserTransitionClaim(actor.role, claim.status, 'complete_handover')) {
      throw new Error('Only Help-Desk staff/admins can complete handover on an approved claim.');
    }

    if (
      claim.handover_code &&
      payload.handover_code.trim().toUpperCase() !== claim.handover_code.toUpperCase()
    ) {
      throw new Error('Invalid one-time handover verification code.');
    }

    const nowIso = new Date().toISOString();
    db.claims[idx] = {
      ...claim,
      status: 'completed',
      updated_at: nowIso,
    };

    const itemIdx = db.items.findIndex((i) => i.id === claim.item_id);
    if (itemIdx !== -1) {
      db.items[itemIdx].status = 'returned';
      db.items[itemIdx].updated_at = nowIso;
    }

    const itemTitle = itemIdx !== -1 ? db.items[itemIdx].title : 'Campus Item';

    db.notifications.unshift({
      id: `notif-${Date.now()}`,
      user_id: claim.claimant_id,
      type: 'handover_completed',
      title: 'Verified Handover Completed',
      message: `Handover for "${itemTitle}" (${claim.handover_code}) has been confirmed and marked returned.`,
      related_item_id: claim.item_id,
      related_claim_id: claim.id,
      is_read: false,
      created_at: nowIso,
    });

    db.activityLogs.unshift({
      id: `log-${Date.now()}`,
      actor_name: actor.full_name,
      actor_role: actor.role,
      action: `Confirmed verified handover (${claim.handover_code})`,
      target_label: itemTitle,
      created_at: nowIso,
    });

    saveDemoDb(db);
    const rawItem = itemIdx !== -1 ? db.items[itemIdx] : undefined;
    const reporter = rawItem ? db.users.find((u) => u.id === rawItem.reporter_id) : undefined;
    return {
      ...db.claims[idx],
      item: rawItem ? sanitizePublicItem(rawItem, db.photos, reporter) : null,
    };
  },

  async withdrawClaim(claimId: string): Promise<ClaimWithItem> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.withdrawClaim(claimId);
      }
      return apiRequest<ClaimWithItem>(`/api/v1/claims/${encodeURIComponent(claimId)}/withdraw`, {
        method: 'PATCH',
      });
    }

    const db = loadDemoDb();
    const currentUserId = getDemoCurrentUserId();
    const idx = db.claims.findIndex((c) => c.id === claimId);
    if (idx === -1) throw new Error('Claim not found.');

    const claim = db.claims[idx];
    if (claim.claimant_id !== currentUserId) {
      throw new Error('You can only withdraw your own claims.');
    }
    if (!canUserTransitionClaim('student', claim.status, 'withdraw')) {
      throw new Error('Only pending claims can be withdrawn.');
    }

    db.claims[idx] = {
      ...claim,
      status: 'withdrawn',
      updated_at: new Date().toISOString(),
    };
    saveDemoDb(db);

    const rawItem = db.items.find((i) => i.id === claim.item_id);
    const reporter = rawItem ? db.users.find((u) => u.id === rawItem.reporter_id) : undefined;
    return {
      ...db.claims[idx],
      item: rawItem ? sanitizePublicItem(rawItem, db.photos, reporter) : null,
    };
  },
};
