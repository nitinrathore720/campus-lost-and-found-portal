import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { serverEnv } from '../config/env';
import {
  decryptHandoverCode,
  encryptHandoverCode,
  generateSecureHandoverCode,
  hashVerificationCode,
  verifyCodeHash,
} from '../utils/crypto';
import { AppError } from '../utils/responses';
import { filterAndSortItems } from '../../src/utils/itemLogic';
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

export class SupabaseRepository implements PortalRepository {
  readonly mode = 'supabase' as const;
  private adminClient: SupabaseClient;
  private anonClient: SupabaseClient;

  constructor() {
    if (!serverEnv.hasSupabaseConfig) {
      throw new Error('Supabase configuration is missing.');
    }

    this.adminClient = createClient(serverEnv.supabaseUrl, serverEnv.supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    this.anonClient = createClient(serverEnv.supabaseUrl, serverEnv.supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }

  getAdminClient(): SupabaseClient {
    return this.adminClient;
  }

  async verifyAccessToken(token: string): Promise<string | null> {
    const { data, error } = await this.adminClient.auth.getUser(token);
    if (error || !data.user) return null;
    return data.user.id;
  }

  async testConnection(): Promise<{ ok: boolean; mode: string; detail?: string }> {
    const { error } = await this.adminClient.from('profiles').select('id').limit(1);
    if (error) {
      return { ok: false, mode: 'supabase', detail: error.message };
    }
    return { ok: true, mode: 'supabase', detail: 'Connected to Supabase PostgreSQL.' };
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

    const { data: existingId } = await this.adminClient
      .from('profiles')
      .select('id')
      .eq('student_id', studentId)
      .maybeSingle();

    if (existingId) {
      throw new AppError(409, 'STUDENT_ID_EXISTS', 'An account with this student ID already exists.');
    }

    const { data: createdAuth, error: createErr } = await this.adminClient.auth.admin.createUser({
      email,
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: input.full_name.trim(),
        student_id: studentId,
        department: input.department.trim(),
      },
    });

    if (createErr || !createdAuth.user) {
      const msg = createErr?.message || 'Unable to create Supabase user.';
      if (msg.toLowerCase().includes('already')) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this college email already exists.');
      }
      throw new AppError(400, 'REGISTER_FAILED', msg);
    }

    const userId = createdAuth.user.id;

    // Ensure profile row matches normalized fields & strictly enforced 'student' role
    const { data: profileRow, error: profileErr } = await this.adminClient
      .from('profiles')
      .upsert(
        {
          id: userId,
          full_name: input.full_name.trim(),
          college_email: email,
          student_id: studentId,
          department: input.department.trim(),
          role: 'student',
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (profileErr || !profileRow) {
      throw new AppError(500, 'PROFILE_CREATE_FAILED', 'Account created but profile initialization failed.');
    }

    const { data: signInData, error: signInErr } = await this.anonClient.auth.signInWithPassword({
      email,
      password: input.password,
    });

    if (signInErr || !signInData.session) {
      throw new AppError(500, 'SESSION_CREATE_FAILED', 'Account created; please log in with your credentials.');
    }

    return {
      user: toPublicUser(profileRow as ProfileRecord),
      token: signInData.session.access_token,
    };
  }

  async loginUser(input: { college_email: string; password: string }): Promise<AuthResult> {
    const email = input.college_email.trim().toLowerCase();
    const { data, error } = await this.anonClient.auth.signInWithPassword({
      email,
      password: input.password,
    });

    if (error || !data.user || !data.session) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid college email or password.');
    }

    const profile = await this.getProfileById(data.user.id);
    if (!profile) {
      throw new AppError(403, 'PROFILE_MISSING', 'User profile is not provisioned.');
    }

    return {
      user: toPublicUser(profile),
      token: data.session.access_token,
    };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const profile = await this.getProfileById(userId);
    if (!profile) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User profile not found.');
    }

    const { error: verifyErr } = await this.anonClient.auth.signInWithPassword({
      email: profile.college_email,
      password: currentPassword,
    });
    if (verifyErr) {
      throw new AppError(401, 'INVALID_PASSWORD', 'Current password is incorrect.');
    }

    const { error: updateErr } = await this.adminClient.auth.admin.updateUserById(userId, {
      password: newPassword,
    });
    if (updateErr) {
      throw new AppError(400, 'PASSWORD_UPDATE_FAILED', updateErr.message);
    }
  }

  async getProfileById(userId: string): Promise<ProfileRecord | null> {
    const { data, error } = await this.adminClient
      .from('profiles')
      .select('id, full_name, college_email, student_id, department, role, created_at, updated_at')
      .eq('id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return data as ProfileRecord;
  }

  async getProfileByEmail(email: string): Promise<ProfileRecord | null> {
    const { data, error } = await this.adminClient
      .from('profiles')
      .select('id, full_name, college_email, student_id, department, role, created_at, updated_at')
      .eq('college_email', email.trim().toLowerCase())
      .maybeSingle();
    if (error || !data) return null;
    return data as ProfileRecord;
  }

  private async hydrateItems(items: Item[]): Promise<PublicItem[]> {
    if (items.length === 0) return [];
    const itemIds = items.map((i) => i.id);
    const reporterIds = Array.from(new Set(items.map((i) => i.reporter_id)));

    const [{ data: photosData }, { data: reportersData }, { data: claimsData }] = await Promise.all([
      this.adminClient.from('photos').select('*').in('item_id', itemIds),
      this.adminClient.from('profiles').select('id, role, department').in('id', reporterIds),
      this.adminClient
        .from('claims')
        .select('item_id, status')
        .in('item_id', itemIds)
        .in('status', ['pending', 'approved']),
    ]);

    const photos = (photosData || []) as Photo[];
    const reporterMap = new Map(
      ((reportersData || []) as Array<{ id: string; role: User['role']; department: string }>).map(
        (r) => [r.id, r]
      )
    );
    const activeClaimsCountMap = new Map<string, number>();
    for (const c of (claimsData || []) as Array<{ item_id: string }>) {
      activeClaimsCountMap.set(c.item_id, (activeClaimsCountMap.get(c.item_id) || 0) + 1);
    }

    return items.map((item) =>
      sanitizeItemRecord(
        item,
        photos,
        reporterMap.get(item.reporter_id) ?? null,
        activeClaimsCountMap.get(item.id) || 0
      )
    );
  }

  async listPublicItems(filters: ItemFilterParams): Promise<PublicItem[]> {
    let query = this.adminClient.from('items').select('*');

    if (filters.type && filters.type !== 'all') {
      query = query.eq('type', filters.type);
    }
    if (filters.category && filters.category !== 'all') {
      query = query.eq('category', filters.category);
    }
    if (filters.location && filters.location !== 'all') {
      query = query.eq('location', filters.location);
    }
    if (filters.status && filters.status !== 'all') {
      query = query.eq('status', filters.status);
    }

    query = query.order('created_at', { ascending: filters.sort === 'oldest' });

    const { data, error } = await query;
    if (error) {
      throw new AppError(500, 'DB_QUERY_ERROR', 'Failed to fetch campus items.');
    }

    const hydrated = await this.hydrateItems((data || []) as Item[]);
    return filterAndSortItems(hydrated, {
      search: filters.search,
      dateRange: filters.dateRange,
      sort: filters.sort,
    });
  }

  async getPublicItemById(itemId: string): Promise<PublicItem | null> {
    const item = await this.getRawItemById(itemId);
    if (!item) return null;
    const [hydrated] = await this.hydrateItems([item]);
    return hydrated ?? null;
  }

  async getRawItemById(itemId: string): Promise<Item | null> {
    const { data, error } = await this.adminClient
      .from('items')
      .select('*')
      .eq('id', itemId)
      .maybeSingle();
    if (error || !data) return null;
    return data as Item;
  }

  async createItem(input: CreateItemInput): Promise<PublicItem> {
    const { data, error } = await this.adminClient
      .from('items')
      .insert({
        reporter_id: input.reporter_id,
        type: input.type,
        category: input.category.trim(),
        title: input.title.trim(),
        location: input.location.trim(),
        description: input.description.trim(),
        status: 'active',
        date_event: input.date_event || new Date().toISOString().slice(0, 10),
        distinguishing_note: input.distinguishing_note?.trim() || null,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new AppError(500, 'ITEM_CREATE_FAILED', 'Unable to save item report.');
    }

    const [hydrated] = await this.hydrateItems([data as Item]);
    return hydrated;
  }

  async updateItem(itemId: string, input: UpdateItemInput): Promise<PublicItem> {
    const { data, error } = await this.adminClient
      .from('items')
      .update(input)
      .eq('id', itemId)
      .select('*')
      .maybeSingle();

    if (error) {
      throw new AppError(500, 'ITEM_UPDATE_FAILED', 'Failed to update item record.');
    }
    if (!data) {
      throw new AppError(404, 'ITEM_NOT_FOUND', 'Item record not found.');
    }

    const [hydrated] = await this.hydrateItems([data as Item]);
    return hydrated;
  }

  async deleteItem(itemId: string): Promise<void> {
    const { error, count } = await this.adminClient
      .from('items')
      .delete({ count: 'exact' })
      .eq('id', itemId);

    if (error) {
      throw new AppError(500, 'ITEM_DELETE_FAILED', 'Failed to delete item record.');
    }
    if (!count) {
      throw new AppError(404, 'ITEM_NOT_FOUND', 'Item record not found.');
    }
  }

  async uploadItemPhoto(
    itemId: string,
    fileBuffer: Buffer,
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp',
    extension: 'jpg' | 'png' | 'webp'
  ): Promise<Photo> {
    const objectPath = `items/${itemId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadErr } = await this.adminClient.storage
      .from('item-photos')
      .upload(objectPath, fileBuffer, { contentType: mimeType, upsert: false });

    if (uploadErr) {
      throw new AppError(500, 'STORAGE_UPLOAD_FAILED', 'Failed to store item photo.');
    }

    const { data: urlData } = this.adminClient.storage.from('item-photos').getPublicUrl(objectPath);
    const { data: photoRow, error: photoErr } = await this.adminClient
      .from('photos')
      .insert({
        item_id: itemId,
        storage_path: urlData.publicUrl,
      })
      .select('*')
      .single();

    if (photoErr || !photoRow) {
      throw new AppError(500, 'PHOTO_RECORD_FAILED', 'Photo uploaded but metadata record failed.');
    }

    return photoRow as Photo;
  }

  async uploadClaimProofFile(
    claimantId: string,
    fileName: string,
    buffer: Buffer,
    mimeType: string
  ): Promise<string> {
    const objectPath = `claims/${claimantId}/${crypto.randomUUID()}-${fileName}`;
    const { error } = await this.adminClient.storage
      .from('claim-proofs')
      .upload(objectPath, buffer, { contentType: mimeType, upsert: false });

    if (error) {
      throw new AppError(500, 'PROOF_UPLOAD_FAILED', 'Failed to store supporting proof document.');
    }
    return objectPath;
  }

  private async hydrateClaims(
    claims: Array<Claim & { supporting_file_path?: string | null }>,
    includeHandoverCode: boolean,
    includeClaimantSummary: boolean
  ): Promise<ClaimWithItem[]> {
    if (claims.length === 0) return [];
    const itemIds = Array.from(new Set(claims.map((c) => c.item_id)));
    const claimIds = claims.map((c) => c.id);
    const claimantIds = Array.from(new Set(claims.map((c) => c.claimant_id)));

    const [{ data: itemsData }, { data: handoversData }, { data: claimantsData }] = await Promise.all([
      this.adminClient.from('items').select('*').in('id', itemIds),
      this.adminClient.from('handovers').select('*').in('claim_id', claimIds),
      includeClaimantSummary
        ? this.adminClient
            .from('profiles')
            .select('id, full_name, department, student_id')
            .in('id', claimantIds)
        : Promise.resolve({ data: [] }),
    ]);

    const publicItems = await this.hydrateItems((itemsData || []) as Item[]);
    const itemMap = new Map(publicItems.map((i) => [i.id, i]));
    const handoverMap = new Map(((handoversData || []) as HandoverRecord[]).map((h) => [h.claim_id, h]));
    const claimantMap = new Map(
      (
        (claimantsData || []) as Array<{
          id: string;
          full_name: string;
          department: string;
          student_id: string;
        }>
      ).map((p) => [p.id, p])
    );

    return claims.map((claim) => {
      const handover = handoverMap.get(claim.id);
      const handoverCode =
        includeHandoverCode && handover?.status === 'pending' && handover.encrypted_code_token
          ? decryptHandoverCode(handover.encrypted_code_token, serverEnv.handoverEncryptionSecret)
          : undefined;

      return {
        id: claim.id,
        item_id: claim.item_id,
        claimant_id: claim.claimant_id,
        private_proof: claim.private_proof,
        supporting_file_name: claim.supporting_file_name ?? undefined,
        supporting_file_data: claim.supporting_file_path ?? undefined,
        status: claim.status,
        handover_code: handoverCode,
        reviewer_note: claim.reviewer_note ?? undefined,
        reviewed_by: claim.reviewed_by ?? undefined,
        created_at: claim.created_at,
        updated_at: claim.updated_at,
        item: itemMap.get(claim.item_id) ?? null,
        claimant_summary: claimantMap.get(claim.claimant_id),
      };
    });
  }

  async getClaimsByClaimant(claimantId: string): Promise<ClaimWithItem[]> {
    const { data, error } = await this.adminClient
      .from('claims')
      .select('*')
      .eq('claimant_id', claimantId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new AppError(500, 'CLAIMS_FETCH_FAILED', 'Unable to fetch your claims.');
    }

    return this.hydrateClaims((data || []) as Claim[], true, false);
  }

  async getAllClaimsForStaff(): Promise<ClaimWithItem[]> {
    const { data, error } = await this.adminClient
      .from('claims')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      throw new AppError(500, 'CLAIMS_FETCH_FAILED', 'Unable to fetch claims queue.');
    }

    return this.hydrateClaims((data || []) as Claim[], true, true);
  }

  async getClaimByIdForUser(claimId: string, actor: ProfileRecord): Promise<ClaimWithItem | null> {
    const { data, error } = await this.adminClient
      .from('claims')
      .select('*')
      .eq('id', claimId)
      .maybeSingle();

    if (error || !data) return null;
    const claim = data as Claim;
    const isStaff = actor.role === 'staff' || actor.role === 'admin';
    if (!isStaff && claim.claimant_id !== actor.id) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to access this claim.');
    }

    const [hydrated] = await this.hydrateClaims([claim], true, isStaff);
    return hydrated ?? null;
  }

  async createClaim(input: CreateClaimInput): Promise<ClaimWithItem> {
    const item = await this.getRawItemById(input.item_id);
    if (!item) {
      throw new AppError(404, 'ITEM_NOT_FOUND', 'Item record not found.');
    }
    if (item.status === 'returned' || item.status === 'closed') {
      throw new AppError(400, 'ITEM_CLOSED', 'This item has already been returned or closed.');
    }
    if (item.type === 'lost') {
      throw new AppError(400, 'INVALID_CLAIM_TARGET', 'Claims can only be submitted on Found item reports.');
    }

    const { data, error } = await this.adminClient
      .from('claims')
      .insert({
        item_id: input.item_id,
        claimant_id: input.claimant_id,
        private_proof: input.private_proof.trim(),
        supporting_file_name: input.supporting_file_name || null,
        supporting_file_path: input.supporting_file_path || null,
        status: 'pending',
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new AppError(
          409,
          'DUPLICATE_CLAIM',
          'You already have an active claim for this item. Track it in My Claims.'
        );
      }
      throw new AppError(500, 'CLAIM_CREATE_FAILED', 'Unable to submit verification claim.');
    }

    const [hydrated] = await this.hydrateClaims([data as Claim], false, false);
    return hydrated;
  }

  async withdrawClaim(claimId: string, claimantId: string): Promise<ClaimWithItem> {
    const { data: existing, error: fetchErr } = await this.adminClient
      .from('claims')
      .select('*')
      .eq('id', claimId)
      .maybeSingle();

    if (fetchErr || !existing) {
      throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found.');
    }
    if ((existing as Claim).claimant_id !== claimantId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only withdraw your own claims.');
    }
    if ((existing as Claim).status !== 'pending') {
      throw new AppError(400, 'INVALID_STATE', 'Only pending claims can be withdrawn.');
    }

    const { data, error } = await this.adminClient
      .from('claims')
      .update({ status: 'withdrawn' })
      .eq('id', claimId)
      .select('*')
      .single();

    if (error || !data) {
      throw new AppError(500, 'WITHDRAW_FAILED', 'Unable to withdraw claim.');
    }

    const [hydrated] = await this.hydrateClaims([data as Claim], false, false);
    return hydrated;
  }

  async approveClaimWithHandover(input: {
    claimId: string;
    reviewerId: string;
    reviewerName: string;
    reviewerNote?: string;
  }): Promise<{ claim: ClaimWithItem; handoverCode: string; itemTitle: string }> {
    const handoverCode = generateSecureHandoverCode();
    const codeHash = hashVerificationCode(handoverCode);
    const encryptedCode = encryptHandoverCode(handoverCode, serverEnv.handoverEncryptionSecret);
    const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

    const { data: rpcRows, error } = await this.adminClient.rpc('approve_claim_with_handover', {
      p_claim_id: input.claimId,
      p_reviewer_id: input.reviewerId,
      p_reviewer_note: input.reviewerNote ?? '',
      p_code_hash: codeHash,
      p_encrypted_code: encryptedCode,
      p_expires_at: expiresAt,
    });

    if (error) {
      const msg = error.message || '';
      if (msg.includes('CLAIM_NOT_FOUND')) throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found.');
      if (msg.includes('CLAIM_NOT_PENDING')) throw new AppError(400, 'INVALID_STATE', 'Only pending claims can be approved.');
      if (msg.includes('ITEM_ALREADY_CLOSED')) throw new AppError(400, 'ITEM_CLOSED', 'Item has already been returned or closed.');
      throw new AppError(500, 'CLAIM_APPROVE_FAILED', 'Failed to approve claim.');
    }

    const row = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
    const { data: claimRow } = await this.adminClient
      .from('claims')
      .select('*')
      .eq('id', input.claimId)
      .single();

    const [hydrated] = await this.hydrateClaims([claimRow as Claim], true, true);
    return {
      claim: hydrated,
      handoverCode,
      itemTitle: row?.item_title || hydrated.item?.title || 'Campus Item',
    };
  }

  async rejectClaim(input: {
    claimId: string;
    reviewerId: string;
    reviewerName: string;
    reviewerNote?: string;
  }): Promise<{ claim: ClaimWithItem; itemTitle: string }> {
    const { data: existing } = await this.adminClient
      .from('claims')
      .select('*')
      .eq('id', input.claimId)
      .maybeSingle();

    if (!existing) {
      throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found.');
    }
    if ((existing as Claim).status !== 'pending') {
      throw new AppError(400, 'INVALID_STATE', 'Only pending claims can be rejected.');
    }

    const { data, error } = await this.adminClient
      .from('claims')
      .update({
        status: 'rejected',
        reviewer_note: input.reviewerNote?.trim() || 'Submitted proof did not match item records.',
        reviewed_by: input.reviewerId,
      })
      .eq('id', input.claimId)
      .select('*')
      .single();

    if (error || !data) {
      throw new AppError(500, 'CLAIM_REJECT_FAILED', 'Unable to reject claim.');
    }

    const [hydrated] = await this.hydrateClaims([data as Claim], false, true);
    return {
      claim: hydrated,
      itemTitle: hydrated.item?.title || 'Campus Item',
    };
  }

  async verifyAndCompleteHandover(input: {
    claimId: string;
    staffId: string;
    enteredCode: string;
  }): Promise<{ claim: ClaimWithItem; itemTitle: string }> {
    const { data: handoverRow, error: handoverErr } = await this.adminClient
      .from('handovers')
      .select('*')
      .eq('claim_id', input.claimId)
      .maybeSingle();

    if (handoverErr || !handoverRow) {
      throw new AppError(404, 'HANDOVER_NOT_FOUND', 'Handover verification record not found.');
    }

    const handover = handoverRow as HandoverRecord;
    if (handover.status !== 'pending') {
      throw new AppError(400, 'HANDOVER_ALREADY_USED', 'This handover code has already been used or cancelled.');
    }
    if (new Date(handover.expires_at).getTime() < Date.now()) {
      await this.adminClient.from('handovers').update({ status: 'expired' }).eq('id', handover.id);
      throw new AppError(400, 'HANDOVER_EXPIRED', 'This handover verification code has expired.');
    }
    if (!verifyCodeHash(input.enteredCode, handover.verification_code_hash)) {
      throw new AppError(400, 'INVALID_HANDOVER_CODE', 'Invalid one-time handover verification code.');
    }

    const { data: rpcRows, error: rpcErr } = await this.adminClient.rpc(
      'complete_handover_verification',
      {
        p_claim_id: input.claimId,
        p_staff_id: input.staffId,
      }
    );

    if (rpcErr) {
      const msg = rpcErr.message || '';
      if (msg.includes('HANDOVER_ALREADY_USED')) {
        throw new AppError(400, 'HANDOVER_ALREADY_USED', 'Handover code has already been redeemed.');
      }
      if (msg.includes('HANDOVER_EXPIRED')) {
        throw new AppError(400, 'HANDOVER_EXPIRED', 'Handover verification code expired.');
      }
      throw new AppError(500, 'HANDOVER_FAILED', 'Unable to complete handover verification.');
    }

    const row = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
    const { data: claimRow } = await this.adminClient
      .from('claims')
      .select('*')
      .eq('id', input.claimId)
      .single();

    const [hydrated] = await this.hydrateClaims([claimRow as Claim], false, true);
    return {
      claim: hydrated,
      itemTitle: row?.item_title || hydrated.item?.title || 'Campus Item',
    };
  }

  async getDashboardStats(userId: string): Promise<DashboardStats> {
    const [{ data: itemsData }, { data: claimsData }] = await Promise.all([
      this.adminClient.from('items').select('type, status'),
      this.adminClient.from('claims').select('claimant_id, status'),
    ]);

    const items = (itemsData || []) as Array<{ type: string; status: string }>;
    const claims = (claimsData || []) as Array<{ claimant_id: string; status: string }>;

    return {
      total_items: items.length,
      found_items: items.filter((i) => i.type === 'found').length,
      lost_items: items.filter((i) => i.type === 'lost').length,
      returned_items: items.filter((i) => i.status === 'returned').length,
      my_active_claims: claims.filter(
        (c) => c.claimant_id === userId && (c.status === 'pending' || c.status === 'approved')
      ).length,
      pending_claims_total: claims.filter((c) => c.status === 'pending').length,
      approved_claims_total: claims.filter((c) => c.status === 'approved').length,
      completed_handovers_total: claims.filter((c) => c.status === 'completed').length,
    };
  }

  async listNotifications(userId: string): Promise<NotificationItem[]> {
    const { data, error } = await this.adminClient
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new AppError(500, 'NOTIFICATIONS_FETCH_FAILED', 'Unable to fetch notifications.');
    }
    return (data || []) as NotificationItem[];
  }

  async markNotificationRead(notificationId: string, userId: string): Promise<NotificationItem> {
    const { data, error } = await this.adminClient
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();

    if (error) {
      throw new AppError(500, 'NOTIFICATION_UPDATE_FAILED', 'Unable to mark notification as read.');
    }
    if (!data) {
      throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
    }
    return data as NotificationItem;
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    const { error } = await this.adminClient
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false);

    if (error) {
      throw new AppError(500, 'NOTIFICATION_UPDATE_FAILED', 'Unable to update notifications.');
    }
  }

  async createNotification(input: CreateNotificationInput): Promise<NotificationItem> {
    const { data, error } = await this.adminClient
      .from('notifications')
      .insert({
        user_id: input.user_id,
        type: input.type,
        title: input.title,
        message: input.message,
        related_item_id: input.related_item_id || null,
        related_claim_id: input.related_claim_id || null,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new AppError(500, 'NOTIFICATION_CREATE_FAILED', 'Unable to create notification.');
    }
    return data as NotificationItem;
  }

  async getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
    const { data } = await this.adminClient
      .from('notification_preferences')
      .select('matching_items, claim_updates, handover_reminders, email_digest')
      .eq('user_id', userId)
      .maybeSingle();

    return (
      (data as NotificationPreferences | null) ?? {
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
    const { data, error } = await this.adminClient
      .from('notification_preferences')
      .upsert(
        {
          user_id: userId,
          ...prefs,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select('matching_items, claim_updates, handover_reminders, email_digest')
      .single();

    if (error || !data) {
      throw new AppError(500, 'PREFS_UPDATE_FAILED', 'Unable to update notification preferences.');
    }
    return data as NotificationPreferences;
  }

  async createIssueReport(input: {
    item_id: string;
    reporter_id: string;
    reason: string;
    details: string;
  }): Promise<IssueReport> {
    const { data, error } = await this.adminClient
      .from('issue_reports')
      .insert({
        item_id: input.item_id,
        reporter_id: input.reporter_id,
        reason: input.reason.trim(),
        details: input.details.trim(),
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new AppError(500, 'ISSUE_CREATE_FAILED', 'Unable to submit issue report.');
    }
    return data as IssueReport;
  }

  async listIssueReports(): Promise<IssueReport[]> {
    const { data, error } = await this.adminClient
      .from('issue_reports')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      throw new AppError(500, 'ISSUES_FETCH_FAILED', 'Unable to load issue reports.');
    }
    return (data || []) as IssueReport[];
  }

  async resolveIssueReport(issueId: string): Promise<IssueReport> {
    const { data, error } = await this.adminClient
      .from('issue_reports')
      .update({ status: 'resolved' })
      .eq('id', issueId)
      .select('*')
      .maybeSingle();

    if (error) {
      throw new AppError(500, 'ISSUE_UPDATE_FAILED', 'Unable to resolve issue report.');
    }
    if (!data) {
      throw new AppError(404, 'ISSUE_NOT_FOUND', 'Issue report not found.');
    }
    return data as IssueReport;
  }

  async createActivityLog(input: CreateActivityLogInput): Promise<ActivityLog> {
    const { data, error } = await this.adminClient
      .from('activity_logs')
      .insert({
        actor_id: input.actor_id || null,
        actor_name: input.actor_name,
        actor_role: input.actor_role,
        action: input.action,
        target_label: input.target_label,
        target_id: input.target_id || null,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new AppError(500, 'AUDIT_LOG_FAILED', 'Unable to write activity log.');
    }
    return data as ActivityLog;
  }

  async listActivityLogs(): Promise<ActivityLog[]> {
    const { data, error } = await this.adminClient
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      throw new AppError(500, 'AUDIT_LOGS_FETCH_FAILED', 'Unable to load activity logs.');
    }
    return (data || []) as ActivityLog[];
  }
}
