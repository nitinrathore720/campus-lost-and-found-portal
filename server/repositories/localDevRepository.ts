import crypto from 'node:crypto';
import { serverEnv } from '../config/env';
import {
  decryptHandoverCode,
  encryptHandoverCode,
  generateSecureHandoverCode,
  hashPassword,
  hashVerificationCode,
  signSessionJwt,
  verifyCodeHash,
  verifyPassword,
} from '../utils/crypto';
import { AppError } from '../utils/responses';
import { computeDashboardStats, filterAndSortItems } from '../../src/utils/itemLogic';
import type {
  ActivityLog,
  Claim,
  ClaimWithItem,
  DashboardStats,
  IssueReport,
  Item,
  ItemFilterParams,
  NotificationItem,
  NotificationPreferences,
  Photo,
  PublicItem,
  User,
} from '../../src/types/models';
import { createInitialSeedState, type LocalPreviewState } from './seedData';
import {
  type AuthResult,
  type CreateActivityLogInput,
  type CreateClaimInput,
  type CreateItemInput,
  type CreateNotificationInput,
  type HandoverRecord,
  type PortalRepository,
  type ProfileRecord,
  sanitizeItemRecord,
  type UpdateItemInput,
} from './types';

function toPublicUser(p: ProfileRecord): User {
  return {
    id: p.id,
    full_name: p.full_name,
    college_email: p.college_email,
    student_id: p.student_id,
    department: p.department,
    role: p.role,
  };
}

export class LocalDevRepository implements PortalRepository {
  readonly mode = 'local_preview' as const;
  private state: LocalPreviewState;

  constructor(initialState?: LocalPreviewState) {
    this.state = initialState ?? createInitialSeedState();
  }

  resetForTests(): void {
    this.state = createInitialSeedState();
  }

  getUploadedFile(fileId: string): { buffer: Buffer; mimeType: string } | undefined {
    return this.state.uploadedFiles.get(fileId);
  }

  async testConnection(): Promise<{ ok: boolean; mode: string; detail?: string }> {
    return {
      ok: true,
      mode: 'local_preview',
      detail: 'Running local non-production preview store. Configure SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY for live Supabase PostgreSQL.',
    };
  }

  async registerUser(input: {
    full_name: string;
    college_email: string;
    student_id: string;
    department: string;
    password: string;
  }): Promise<AuthResult> {
    const email = input.college_email.trim().toLowerCase();
    const studentId = input.student_id.trim().toUpperCase();

    if (this.state.profiles.some((p) => p.college_email.toLowerCase() === email)) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this college email already exists.');
    }
    if (this.state.profiles.some((p) => p.student_id.toUpperCase() === studentId)) {
      throw new AppError(409, 'STUDENT_ID_EXISTS', 'An account with this student ID already exists.');
    }

    const now = new Date().toISOString();
    const profile: ProfileRecord = {
      id: crypto.randomUUID(),
      full_name: input.full_name.trim(),
      college_email: email,
      student_id: studentId,
      department: input.department.trim(),
      role: 'student', // Strictly forced; public signup can never assign staff/admin
      password_hash: hashPassword(input.password),
      created_at: now,
      updated_at: now,
    };

    this.state.profiles.push(profile);
    this.state.preferencesByUser[profile.id] = {
      matching_items: true,
      claim_updates: true,
      handover_reminders: true,
      email_digest: false,
    };

    const token = signSessionJwt(
      { sub: profile.id, email: profile.college_email, role: profile.role },
      serverEnv.devJwtSecret
    );
    return { user: toPublicUser(profile), token };
  }

  async loginUser(input: { college_email: string; password: string }): Promise<AuthResult> {
    const email = input.college_email.trim().toLowerCase();
    const found = this.state.profiles.find((p) => p.college_email.toLowerCase() === email);
    if (!found || !found.password_hash || !verifyPassword(input.password, found.password_hash)) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid college email or password.');
    }

    const token = signSessionJwt(
      { sub: found.id, email: found.college_email, role: found.role },
      serverEnv.devJwtSecret
    );
    return { user: toPublicUser(found), token };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const found = this.state.profiles.find((p) => p.id === userId);
    if (!found || !found.password_hash || !verifyPassword(currentPassword, found.password_hash)) {
      throw new AppError(401, 'INVALID_PASSWORD', 'Current password is incorrect.');
    }
    found.password_hash = hashPassword(newPassword);
    found.updated_at = new Date().toISOString();
  }

  async getProfileById(userId: string): Promise<ProfileRecord | null> {
    return this.state.profiles.find((p) => p.id === userId) ?? null;
  }

  async getProfileByEmail(email: string): Promise<ProfileRecord | null> {
    const normalized = email.trim().toLowerCase();
    return this.state.profiles.find((p) => p.college_email.toLowerCase() === normalized) ?? null;
  }

  private toPublicItem(item: Item): PublicItem {
    const reporter = this.state.profiles.find((p) => p.id === item.reporter_id);
    const activeClaims = this.state.claims.filter(
      (c) => c.item_id === item.id && (c.status === 'pending' || c.status === 'approved')
    ).length;
    return sanitizeItemRecord(item, this.state.photos, reporter, activeClaims);
  }

  async listPublicItems(filters: ItemFilterParams): Promise<PublicItem[]> {
    const all = this.state.items.map((item) => this.toPublicItem(item));
    return filterAndSortItems(all, filters);
  }

  async getPublicItemById(itemId: string): Promise<PublicItem | null> {
    const item = this.state.items.find((i) => i.id === itemId);
    return item ? this.toPublicItem(item) : null;
  }

  async getRawItemById(itemId: string): Promise<Item | null> {
    return this.state.items.find((i) => i.id === itemId) ?? null;
  }

  async createItem(input: CreateItemInput): Promise<PublicItem> {
    const now = new Date().toISOString();
    const item: Item = {
      id: crypto.randomUUID(),
      reporter_id: input.reporter_id,
      type: input.type,
      category: input.category.trim(),
      title: input.title.trim(),
      location: input.location.trim(),
      description: input.description.trim(),
      status: 'active',
      date_event: input.date_event || now.slice(0, 10),
      distinguishing_note: input.distinguishing_note?.trim() || undefined,
      created_at: now,
      updated_at: now,
    };
    this.state.items.unshift(item);
    return this.toPublicItem(item);
  }

  async updateItem(itemId: string, input: UpdateItemInput): Promise<PublicItem> {
    const idx = this.state.items.findIndex((i) => i.id === itemId);
    if (idx === -1) {
      throw new AppError(404, 'ITEM_NOT_FOUND', 'Item record not found.');
    }
    this.state.items[idx] = {
      ...this.state.items[idx],
      ...input,
      updated_at: new Date().toISOString(),
    };
    return this.toPublicItem(this.state.items[idx]);
  }

  async deleteItem(itemId: string): Promise<void> {
    const idx = this.state.items.findIndex((i) => i.id === itemId);
    if (idx === -1) {
      throw new AppError(404, 'ITEM_NOT_FOUND', 'Item record not found.');
    }
    this.state.items.splice(idx, 1);
    this.state.photos = this.state.photos.filter((p) => p.item_id !== itemId);
    this.state.claims = this.state.claims.filter((c) => c.item_id !== itemId);
    this.state.handovers = this.state.handovers.filter((h) => h.item_id !== itemId);
  }

  async uploadItemPhoto(
    itemId: string,
    fileBuffer: Buffer,
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp',
    extension: 'jpg' | 'png' | 'webp'
  ): Promise<Photo> {
    const item = this.state.items.find((i) => i.id === itemId);
    if (!item) {
      throw new AppError(404, 'ITEM_NOT_FOUND', 'Item record not found.');
    }

    const fileId = `${crypto.randomUUID()}.${extension}`;
    this.state.uploadedFiles.set(fileId, { buffer: fileBuffer, mimeType });

    const photo: Photo = {
      id: crypto.randomUUID(),
      item_id: itemId,
      storage_path: `/api/v1/uploads/${fileId}`,
      created_at: new Date().toISOString(),
    };
    this.state.photos.push(photo);
    return photo;
  }

  async uploadClaimProofFile(
    _claimantId: string,
    fileName: string,
    buffer: Buffer,
    mimeType: string
  ): Promise<string> {
    const fileId = `proof-${crypto.randomUUID()}-${fileName}`;
    this.state.uploadedFiles.set(fileId, { buffer, mimeType });
    return fileId;
  }

  private hydrateClaim(claim: Claim, includeHandoverCode: boolean, includeClaimantSummary: boolean): ClaimWithItem {
    const item = this.state.items.find((i) => i.id === claim.item_id);
    const handover = this.state.handovers.find((h) => h.claim_id === claim.id);
    const claimant = includeClaimantSummary
      ? this.state.profiles.find((p) => p.id === claim.claimant_id)
      : undefined;

    const decryptedCode =
      includeHandoverCode && handover?.status === 'pending' && handover.encrypted_code_token
        ? decryptHandoverCode(handover.encrypted_code_token, serverEnv.handoverEncryptionSecret)
        : undefined;

    return {
      ...claim,
      handover_code: decryptedCode,
      item: item ? this.toPublicItem(item) : null,
      claimant_summary: claimant
        ? {
            id: claimant.id,
            full_name: claimant.full_name,
            department: claimant.department,
            student_id: claimant.student_id,
          }
        : undefined,
    };
  }

  async getClaimsByClaimant(claimantId: string): Promise<ClaimWithItem[]> {
    return this.state.claims
      .filter((c) => c.claimant_id === claimantId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((c) => this.hydrateClaim(c, true, false));
  }

  async getAllClaimsForStaff(): Promise<ClaimWithItem[]> {
    return this.state.claims
      .slice()
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((c) => this.hydrateClaim(c, true, true));
  }

  async getClaimByIdForUser(claimId: string, actor: ProfileRecord): Promise<ClaimWithItem | null> {
    const claim = this.state.claims.find((c) => c.id === claimId);
    if (!claim) return null;
    const isStaff = actor.role === 'staff' || actor.role === 'admin';
    if (!isStaff && claim.claimant_id !== actor.id) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to access this claim.');
    }
    return this.hydrateClaim(claim, true, isStaff);
  }

  async createClaim(input: CreateClaimInput): Promise<ClaimWithItem> {
    const item = this.state.items.find((i) => i.id === input.item_id);
    if (!item) {
      throw new AppError(404, 'ITEM_NOT_FOUND', 'Item record not found.');
    }
    if (item.status === 'returned' || item.status === 'closed') {
      throw new AppError(400, 'ITEM_CLOSED', 'This item has already been returned or closed.');
    }
    if (item.type === 'lost') {
      throw new AppError(400, 'INVALID_CLAIM_TARGET', 'Claims can only be submitted on Found item reports.');
    }

    const duplicate = this.state.claims.find(
      (c) =>
        c.item_id === input.item_id &&
        c.claimant_id === input.claimant_id &&
        (c.status === 'pending' || c.status === 'approved')
    );
    if (duplicate) {
      throw new AppError(
        409,
        'DUPLICATE_CLAIM',
        'You already have an active claim for this item. Track it in My Claims.'
      );
    }

    const now = new Date().toISOString();
    const claim: Claim = {
      id: crypto.randomUUID(),
      item_id: input.item_id,
      claimant_id: input.claimant_id,
      private_proof: input.private_proof.trim(),
      supporting_file_name: input.supporting_file_name,
      supporting_file_data: input.supporting_file_path,
      status: 'pending',
      created_at: now,
      updated_at: now,
    };

    this.state.claims.unshift(claim);
    return this.hydrateClaim(claim, false, false);
  }

  async withdrawClaim(claimId: string, claimantId: string): Promise<ClaimWithItem> {
    const idx = this.state.claims.findIndex((c) => c.id === claimId);
    if (idx === -1) {
      throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found.');
    }
    const claim = this.state.claims[idx];
    if (claim.claimant_id !== claimantId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only withdraw your own claims.');
    }
    if (claim.status !== 'pending') {
      throw new AppError(400, 'INVALID_STATE', 'Only pending claims can be withdrawn.');
    }

    this.state.claims[idx] = {
      ...claim,
      status: 'withdrawn',
      updated_at: new Date().toISOString(),
    };
    return this.hydrateClaim(this.state.claims[idx], false, false);
  }

  async approveClaimWithHandover(input: {
    claimId: string;
    reviewerId: string;
    reviewerName: string;
    reviewerNote?: string;
  }): Promise<{ claim: ClaimWithItem; handoverCode: string; itemTitle: string }> {
    const idx = this.state.claims.findIndex((c) => c.id === input.claimId);
    if (idx === -1) {
      throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found.');
    }
    const claim = this.state.claims[idx];
    if (claim.status !== 'pending') {
      throw new AppError(400, 'INVALID_STATE', 'Only pending claims can be approved.');
    }

    const itemIdx = this.state.items.findIndex((i) => i.id === claim.item_id);
    if (itemIdx === -1) {
      throw new AppError(404, 'ITEM_NOT_FOUND', 'Associated item not found.');
    }
    const item = this.state.items[itemIdx];
    if (item.status === 'returned' || item.status === 'closed') {
      throw new AppError(400, 'ITEM_CLOSED', 'Item has already been returned or closed.');
    }

    const now = new Date().toISOString();
    const handoverCode = generateSecureHandoverCode();
    const codeHash = hashVerificationCode(handoverCode);
    const encryptedToken = encryptHandoverCode(handoverCode, serverEnv.handoverEncryptionSecret);
    const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

    this.state.claims[idx] = {
      ...claim,
      status: 'approved',
      reviewer_note: input.reviewerNote?.trim() || claim.reviewer_note,
      reviewed_by: input.reviewerName,
      updated_at: now,
    };

    // Reject competing pending claims on the same item
    for (let i = 0; i < this.state.claims.length; i += 1) {
      const other = this.state.claims[i];
      if (other.item_id === claim.item_id && other.id !== claim.id && other.status === 'pending') {
        this.state.claims[i] = {
          ...other,
          status: 'rejected',
          reviewer_note: 'Another verified claim for this item was approved.',
          reviewed_by: input.reviewerName,
          updated_at: now,
        };
      }
    }

    this.state.items[itemIdx] = {
      ...item,
      status: 'claimed',
      updated_at: now,
    };

    const existingHandoverIdx = this.state.handovers.findIndex((h) => h.claim_id === claim.id);
    const handoverRecord: HandoverRecord = {
      id: existingHandoverIdx !== -1 ? this.state.handovers[existingHandoverIdx].id : crypto.randomUUID(),
      claim_id: claim.id,
      item_id: claim.item_id,
      verification_code_hash: codeHash,
      encrypted_code_token: encryptedToken,
      status: 'pending',
      expires_at: expiresAt,
      created_at: now,
      updated_at: now,
    };
    if (existingHandoverIdx !== -1) {
      this.state.handovers[existingHandoverIdx] = handoverRecord;
    } else {
      this.state.handovers.push(handoverRecord);
    }

    return {
      claim: this.hydrateClaim(this.state.claims[idx], true, true),
      handoverCode,
      itemTitle: item.title,
    };
  }

  async rejectClaim(input: {
    claimId: string;
    reviewerId: string;
    reviewerName: string;
    reviewerNote?: string;
  }): Promise<{ claim: ClaimWithItem; itemTitle: string }> {
    const idx = this.state.claims.findIndex((c) => c.id === input.claimId);
    if (idx === -1) {
      throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found.');
    }
    const claim = this.state.claims[idx];
    if (claim.status !== 'pending') {
      throw new AppError(400, 'INVALID_STATE', 'Only pending claims can be rejected.');
    }

    const item = this.state.items.find((i) => i.id === claim.item_id);
    this.state.claims[idx] = {
      ...claim,
      status: 'rejected',
      reviewer_note: input.reviewerNote?.trim() || 'Submitted proof did not match item records.',
      reviewed_by: input.reviewerName,
      updated_at: new Date().toISOString(),
    };

    return {
      claim: this.hydrateClaim(this.state.claims[idx], false, true),
      itemTitle: item?.title ?? 'Campus Item',
    };
  }

  async verifyAndCompleteHandover(input: {
    claimId: string;
    staffId: string;
    enteredCode: string;
  }): Promise<{ claim: ClaimWithItem; itemTitle: string }> {
    const claimIdx = this.state.claims.findIndex((c) => c.id === input.claimId);
    if (claimIdx === -1) {
      throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found.');
    }
    const claim = this.state.claims[claimIdx];
    if (claim.status !== 'approved') {
      throw new AppError(400, 'INVALID_STATE', 'Handover can only be completed for approved claims.');
    }

    const handoverIdx = this.state.handovers.findIndex((h) => h.claim_id === claim.id);
    if (handoverIdx === -1) {
      throw new AppError(404, 'HANDOVER_NOT_FOUND', 'Handover verification record not found.');
    }

    const handover = this.state.handovers[handoverIdx];
    if (handover.status !== 'pending') {
      throw new AppError(400, 'HANDOVER_ALREADY_USED', 'This handover code has already been used or cancelled.');
    }

    if (new Date(handover.expires_at).getTime() < Date.now()) {
      this.state.handovers[handoverIdx] = {
        ...handover,
        status: 'expired',
        updated_at: new Date().toISOString(),
      };
      throw new AppError(400, 'HANDOVER_EXPIRED', 'This handover verification code has expired.');
    }

    if (!verifyCodeHash(input.enteredCode, handover.verification_code_hash)) {
      throw new AppError(400, 'INVALID_HANDOVER_CODE', 'Invalid one-time handover verification code.');
    }

    const now = new Date().toISOString();
    this.state.handovers[handoverIdx] = {
      ...handover,
      status: 'completed',
      verified_at: now,
      verified_by: input.staffId,
      encrypted_code_token: null,
      updated_at: now,
    };

    this.state.claims[claimIdx] = {
      ...claim,
      status: 'completed',
      updated_at: now,
    };

    const itemIdx = this.state.items.findIndex((i) => i.id === claim.item_id);
    let itemTitle = 'Campus Item';
    if (itemIdx !== -1) {
      this.state.items[itemIdx] = {
        ...this.state.items[itemIdx],
        status: 'returned',
        updated_at: now,
      };
      itemTitle = this.state.items[itemIdx].title;
    }

    return {
      claim: this.hydrateClaim(this.state.claims[claimIdx], false, true),
      itemTitle,
    };
  }

  async getDashboardStats(userId: string): Promise<DashboardStats> {
    return computeDashboardStats(this.state.items, this.state.claims, userId);
  }

  async listNotifications(userId: string): Promise<NotificationItem[]> {
    return this.state.notifications
      .filter((n) => n.user_id === userId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  async markNotificationRead(notificationId: string, userId: string): Promise<NotificationItem> {
    const idx = this.state.notifications.findIndex(
      (n) => n.id === notificationId && n.user_id === userId
    );
    if (idx === -1) {
      throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
    }
    this.state.notifications[idx] = { ...this.state.notifications[idx], is_read: true };
    return this.state.notifications[idx];
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    this.state.notifications = this.state.notifications.map((n) =>
      n.user_id === userId ? { ...n, is_read: true } : n
    );
  }

  async createNotification(input: CreateNotificationInput): Promise<NotificationItem> {
    const notif: NotificationItem = {
      id: crypto.randomUUID(),
      user_id: input.user_id,
      type: input.type,
      title: input.title,
      message: input.message,
      related_item_id: input.related_item_id,
      related_claim_id: input.related_claim_id,
      is_read: false,
      created_at: new Date().toISOString(),
    };
    this.state.notifications.unshift(notif);
    return notif;
  }

  async getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
    return (
      this.state.preferencesByUser[userId] ?? {
        matching_items: true,
        claim_updates: true,
        handover_reminders: true,
        email_digest: false,
      }
    );
  }

  async updateNotificationPreferences(
    userId: string,
    prefs: NotificationPreferences
  ): Promise<NotificationPreferences> {
    this.state.preferencesByUser[userId] = { ...prefs };
    return this.state.preferencesByUser[userId];
  }

  async createIssueReport(input: {
    item_id: string;
    reporter_id: string;
    reason: string;
    details: string;
  }): Promise<IssueReport> {
    const item = this.state.items.find((i) => i.id === input.item_id);
    if (!item) {
      throw new AppError(404, 'ITEM_NOT_FOUND', 'Item record not found.');
    }
    const issue: IssueReport = {
      id: crypto.randomUUID(),
      item_id: input.item_id,
      reporter_id: input.reporter_id,
      reason: input.reason.trim(),
      details: input.details.trim(),
      status: 'open',
      created_at: new Date().toISOString(),
    };
    this.state.issueReports.unshift(issue);
    return issue;
  }

  async listIssueReports(): Promise<IssueReport[]> {
    return this.state.issueReports.slice();
  }

  async resolveIssueReport(issueId: string): Promise<IssueReport> {
    const idx = this.state.issueReports.findIndex((i) => i.id === issueId);
    if (idx === -1) {
      throw new AppError(404, 'ISSUE_NOT_FOUND', 'Issue report not found.');
    }
    this.state.issueReports[idx] = { ...this.state.issueReports[idx], status: 'resolved' };
    return this.state.issueReports[idx];
  }

  async createActivityLog(input: CreateActivityLogInput): Promise<ActivityLog> {
    const entry: ActivityLog = {
      id: crypto.randomUUID(),
      actor_name: input.actor_name,
      actor_role: input.actor_role,
      action: input.action,
      target_label: input.target_label,
      created_at: new Date().toISOString(),
    };
    this.state.activityLogs.unshift(entry);
    return entry;
  }

  async listActivityLogs(): Promise<ActivityLog[]> {
    return this.state.activityLogs.slice(0, 100);
  }
}
