import type {
  ActivityLog,
  Claim,
  ClaimStatus,
  ClaimWithItem,
  DashboardStats,
  IssueReport,
  Item,
  ItemFilterParams,
  ItemStatus,
  ItemType,
  NotificationItem,
  NotificationPreferences,
  NotificationType,
  Photo,
  PublicItem,
  User,
  UserRole,
} from '../../src/types/models';

export interface ProfileRecord extends User {
  password_hash?: string;
  created_at: string;
  updated_at: string;
}

export interface HandoverRecord {
  id: string;
  claim_id: string;
  item_id: string;
  verification_code_hash: string;
  encrypted_code_token?: string | null;
  status: 'pending' | 'completed' | 'expired' | 'cancelled';
  expires_at: string;
  verified_at?: string | null;
  verified_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateItemInput {
  reporter_id: string;
  type: ItemType;
  category: string;
  title: string;
  location: string;
  description: string;
  date_event?: string;
  distinguishing_note?: string;
}

export interface UpdateItemInput {
  title?: string;
  category?: string;
  location?: string;
  description?: string;
  status?: ItemStatus;
}

export interface CreateClaimInput {
  item_id: string;
  claimant_id: string;
  private_proof: string;
  supporting_file_name?: string;
  supporting_file_path?: string;
}

export interface CreateNotificationInput {
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  related_item_id?: string;
  related_claim_id?: string;
}

export interface CreateActivityLogInput {
  actor_id?: string;
  actor_name: string;
  actor_role: UserRole;
  action: string;
  target_label: string;
  target_id?: string;
}

export interface AuthResult {
  user: User;
  token: string;
}

export interface PortalRepository {
  readonly mode: 'supabase' | 'local_preview';

  testConnection(): Promise<{ ok: boolean; mode: string; detail?: string }>;

  // Auth & Profiles
  registerUser(input: {
    full_name: string;
    college_email: string;
    student_id: string;
    department: string;
    password: string;
  }): Promise<AuthResult>;

  loginUser(input: {
    college_email: string;
    password: string;
  }): Promise<AuthResult>;

  changePassword?(userId: string, currentPassword: string, newPassword: string): Promise<void>;

  getProfileById(userId: string): Promise<ProfileRecord | null>;
  getProfileByEmail(email: string): Promise<ProfileRecord | null>;

  // Items & Photos
  listPublicItems(filters: ItemFilterParams): Promise<PublicItem[]>;
  getPublicItemById(itemId: string): Promise<PublicItem | null>;
  getRawItemById(itemId: string): Promise<Item | null>;
  createItem(input: CreateItemInput): Promise<PublicItem>;
  updateItem(itemId: string, input: UpdateItemInput): Promise<PublicItem>;
  deleteItem(itemId: string): Promise<void>;

  uploadItemPhoto(
    itemId: string,
    fileBuffer: Buffer,
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp',
    extension: 'jpg' | 'png' | 'webp'
  ): Promise<Photo>;

  uploadClaimProofFile?(
    claimantId: string,
    fileName: string,
    buffer: Buffer,
    mimeType: string
  ): Promise<string>;

  // Claims & Handovers
  getClaimsByClaimant(claimantId: string): Promise<ClaimWithItem[]>;
  getAllClaimsForStaff(): Promise<ClaimWithItem[]>;
  getClaimByIdForUser(claimId: string, actor: ProfileRecord): Promise<ClaimWithItem | null>;
  createClaim(input: CreateClaimInput): Promise<ClaimWithItem>;
  withdrawClaim(claimId: string, claimantId: string): Promise<ClaimWithItem>;
  approveClaimWithHandover(input: {
    claimId: string;
    reviewerId: string;
    reviewerName: string;
    reviewerNote?: string;
  }): Promise<{ claim: ClaimWithItem; handoverCode: string; itemTitle: string }>;
  rejectClaim(input: {
    claimId: string;
    reviewerId: string;
    reviewerName: string;
    reviewerNote?: string;
  }): Promise<{ claim: ClaimWithItem; itemTitle: string }>;
  verifyAndCompleteHandover(input: {
    claimId: string;
    staffId: string;
    enteredCode: string;
  }): Promise<{ claim: ClaimWithItem; itemTitle: string }>;

  // Dashboard
  getDashboardStats(userId: string): Promise<DashboardStats>;

  // Notifications & Preferences
  listNotifications(userId: string): Promise<NotificationItem[]>;
  markNotificationRead(notificationId: string, userId: string): Promise<NotificationItem>;
  markAllNotificationsRead(userId: string): Promise<void>;
  createNotification(input: CreateNotificationInput): Promise<NotificationItem>;
  getNotificationPreferences(userId: string): Promise<NotificationPreferences>;
  updateNotificationPreferences(
    userId: string,
    prefs: NotificationPreferences
  ): Promise<NotificationPreferences>;

  // Issues & Audit Logs
  createIssueReport(input: {
    item_id: string;
    reporter_id: string;
    reason: string;
    details: string;
  }): Promise<IssueReport>;
  listIssueReports(): Promise<IssueReport[]>;
  resolveIssueReport(issueId: string): Promise<IssueReport>;
  createActivityLog(input: CreateActivityLogInput): Promise<ActivityLog>;
  listActivityLogs(): Promise<ActivityLog[]>;
}

export function sanitizeItemRecord(
  item: Item,
  photos: Photo[],
  reporter?: Pick<User, 'role' | 'department'> | null,
  activeClaimsCount: number = 0
): PublicItem {
  const roleTag =
    reporter?.role === 'staff' || reporter?.role === 'admin'
      ? 'Campus Help-Desk Staff'
      : `Campus Member (${reporter?.department || 'Verified Student'})`;

  return {
    id: item.id,
    reporter_id: item.reporter_id,
    type: item.type,
    category: item.category,
    title: item.title,
    location: item.location,
    description: item.description,
    status: item.status,
    date_event: item.date_event,
    distinguishing_note: item.distinguishing_note,
    created_at: item.created_at,
    updated_at: item.updated_at,
    photos: photos.filter((p) => p.item_id === item.id),
    reporter_label: roleTag,
    active_claims_count: activeClaimsCount,
  };
}

export type { Claim, ClaimStatus, ItemStatus, ActivityLog, IssueReport, NotificationItem };
