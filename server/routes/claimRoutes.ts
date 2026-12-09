import { Router } from 'express';
import { type AuthenticatedRequest, requireAuth, requireRole } from '../middleware/auth';
import { getRepository } from '../repositories';
import { AppError, sendSuccess } from '../utils/responses';
import {
  claimDecisionSchema,
  createClaimSchema,
  handoverVerifySchema,
  sanitizeFilename,
} from '../utils/validation';

const router = Router();

// Student: list own claims
router.get('/claims/my', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    const repo = getRepository();
    const claims = await repo.getClaimsByClaimant(req.user.id);
    sendSuccess(res, claims, 'Personal claims retrieved.');
  } catch (err) {
    next(err);
  }
});

// Staff / Admin: review all claims including private_proof
router.get(
  '/claims',
  requireAuth,
  requireRole('staff', 'admin'),
  async (_req, res, next) => {
    try {
      const repo = getRepository();
      const claims = await repo.getAllClaimsForStaff();
      sendSuccess(res, claims, 'All verification claims retrieved.');
    } catch (err) {
      next(err);
    }
  }
);

// Claimant or Staff/Admin: view single claim
router.get('/claims/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    const repo = getRepository();
    const claim = await repo.getClaimByIdForUser(String(req.params.id), req.user);
    if (!claim) {
      throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found.');
    }
    sendSuccess(res, claim, 'Claim details retrieved.');
  } catch (err) {
    next(err);
  }
});

// Student: submit claim with confidential private_proof
router.post('/items/:id/claims', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');

    const parsed = createClaimSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid claim proof.', parsed.error.flatten());
    }

    const repo = getRepository();
    let supportingFilePath: string | undefined;
    let safeFileName: string | undefined;

    if (parsed.data.supporting_file_name && parsed.data.supporting_file_data) {
      safeFileName = sanitizeFilename(parsed.data.supporting_file_name);
      const match = /^data:(image\/(?:jpeg|jpg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(
        parsed.data.supporting_file_data.trim()
      );
      if (!match) {
        throw new AppError(400, 'INVALID_SUPPORTING_FILE', 'Supporting file must be a JPG, PNG, WEBP, or PDF.');
      }
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length > 4 * 1024 * 1024) {
        throw new AppError(400, 'FILE_TOO_LARGE', 'Supporting file must be under 4 MB.');
      }
      if (repo.uploadClaimProofFile) {
        supportingFilePath = await repo.uploadClaimProofFile(
          req.user.id,
          safeFileName,
          buffer,
          match[1]
        );
      }
    }

    const created = await repo.createClaim({
      item_id: String(req.params.id),
      claimant_id: req.user.id,
      private_proof: parsed.data.private_proof,
      supporting_file_name: safeFileName,
      supporting_file_path: supportingFilePath,
    });

    await repo.createNotification({
      user_id: req.user.id,
      type: 'claim_submitted',
      title: 'Claim Submitted for Verification',
      message: `Your private proof for "${created.item?.title || 'Campus Item'}" is now awaiting Campus Help-Desk review.`,
      related_item_id: created.item_id,
      related_claim_id: created.id,
    });

    // Audit log deliberately omits private_proof content
    await repo.createActivityLog({
      actor_id: req.user.id,
      actor_name: req.user.full_name,
      actor_role: req.user.role,
      action: 'Submitted confidential claim verification',
      target_label: created.item?.title || created.item_id,
      target_id: created.id,
    });

    sendSuccess(res, created, 'Claim submitted for Help-Desk verification.', 201);
  } catch (err) {
    next(err);
  }
});

// Claimant: withdraw pending claim
router.patch('/claims/:id/withdraw', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    const repo = getRepository();
    const updated = await repo.withdrawClaim(String(req.params.id), req.user.id);

    await repo.createActivityLog({
      actor_id: req.user.id,
      actor_name: req.user.full_name,
      actor_role: req.user.role,
      action: 'Withdrew pending claim',
      target_label: updated.item?.title || updated.item_id,
      target_id: updated.id,
    });

    sendSuccess(res, updated, 'Claim withdrawn successfully.');
  } catch (err) {
    next(err);
  }
});

// Staff / Admin: approve or reject claim
router.patch(
  '/claims/:id/decision',
  requireAuth,
  requireRole('staff', 'admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');

      const parsed = claimDecisionSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid decision payload.');
      }

      const repo = getRepository();
      const claimId = String(req.params.id);

      if (parsed.data.decision === 'approved') {
        const result = await repo.approveClaimWithHandover({
          claimId,
          reviewerId: req.user.id,
          reviewerName: req.user.full_name,
          reviewerNote: parsed.data.reviewer_note,
        });

        await repo.createNotification({
          user_id: result.claim.claimant_id,
          type: 'claim_approved',
          title: 'Claim Approved — One-Time Handover Code Ready',
          message: `Your proof for "${result.itemTitle}" was verified. Check My Claims for your one-time handover code to present at the Campus Help-Desk.`,
          related_item_id: result.claim.item_id,
          related_claim_id: result.claim.id,
        });

        // Audit log avoids recording raw handover code
        await repo.createActivityLog({
          actor_id: req.user.id,
          actor_name: req.user.full_name,
          actor_role: req.user.role,
          action: 'Approved claim & generated hashed handover code',
          target_label: result.itemTitle,
          target_id: result.claim.id,
        });

        sendSuccess(res, result.claim, 'Claim approved and handover verification initialized.');
        return;
      }

      const rejected = await repo.rejectClaim({
        claimId,
        reviewerId: req.user.id,
        reviewerName: req.user.full_name,
        reviewerNote: parsed.data.reviewer_note,
      });

      await repo.createNotification({
        user_id: rejected.claim.claimant_id,
        type: 'claim_rejected',
        title: 'Claim Not Approved',
        message: `Your claim for "${rejected.itemTitle}" could not be verified. ${rejected.claim.reviewer_note || ''}`.trim(),
        related_item_id: rejected.claim.item_id,
        related_claim_id: rejected.claim.id,
      });

      await repo.createActivityLog({
        actor_id: req.user.id,
        actor_name: req.user.full_name,
        actor_role: req.user.role,
        action: 'Rejected claim verification',
        target_label: rejected.itemTitle,
        target_id: rejected.claim.id,
      });

      sendSuccess(res, rejected.claim, 'Claim rejected.');
    } catch (err) {
      next(err);
    }
  }
);

// Staff / Admin: verify one-time handover code & complete return
router.post(
  '/claims/:id/handover',
  requireAuth,
  requireRole('staff', 'admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');

      const parsed = handoverVerifySchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Valid handover code is required.');
      }

      const repo = getRepository();
      const result = await repo.verifyAndCompleteHandover({
        claimId: String(req.params.id),
        staffId: req.user.id,
        enteredCode: parsed.data.handover_code,
      });

      await repo.createNotification({
        user_id: result.claim.claimant_id,
        type: 'handover_completed',
        title: 'Verified Handover Completed',
        message: `Handover for "${result.itemTitle}" has been confirmed and the item is now marked returned.`,
        related_item_id: result.claim.item_id,
        related_claim_id: result.claim.id,
      });

      await repo.createActivityLog({
        actor_id: req.user.id,
        actor_name: req.user.full_name,
        actor_role: req.user.role,
        action: 'Confirmed verified handover completion',
        target_label: result.itemTitle,
        target_id: result.claim.id,
      });

      sendSuccess(res, result.claim, 'Verified handover completed.');
    } catch (err) {
      next(err);
    }
  }
);

export default router;
