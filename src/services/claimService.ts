import { ClaimWithItem } from '../types/models';
import { firebasePortalService } from './firebasePortalService';

export interface CreateClaimPayload {
  private_proof: string;
  supporting_file_name?: string;
  supporting_file?: File;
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
    return firebasePortalService.getMyClaims();
  },

  async getAllClaimsForStaff(): Promise<ClaimWithItem[]> {
    return firebasePortalService.getAllClaimsForStaff();
  },

  async getClaimById(id: string): Promise<ClaimWithItem | null> {
    return firebasePortalService.getClaimById(id);
  },

  async submitClaim(itemId: string, payload: CreateClaimPayload): Promise<ClaimWithItem> {
    return firebasePortalService.submitClaim(itemId, payload);
  },

  async decideClaim(claimId: string, payload: ClaimDecisionPayload): Promise<ClaimWithItem> {
    return firebasePortalService.decideClaim(claimId, payload);
  },

  async confirmHandover(claimId: string, payload: HandoverPayload): Promise<ClaimWithItem> {
    return firebasePortalService.confirmHandover(claimId, payload.handover_code);
  },

  async withdrawClaim(claimId: string): Promise<ClaimWithItem> {
    return firebasePortalService.withdrawClaim(claimId);
  },
};
