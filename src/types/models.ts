export type UserRole = 'student' | 'staff' | 'admin';

export type ItemType = 'lost' | 'found';

export type ItemStatus = 'active' | 'matched' | 'claimed' | 'returned' | 'closed';

export type ClaimStatus = 'pending' | 'approved' | 'rejected' | 'completed' | 'withdrawn';

export const ITEM_CATEGORIES = [
  'Electronics',
  'Stationery',
  'Bags',
  'Documents & ID Cards',
  'Clothing',
  'Accessories',
  'Books',
  'Sports Equipment',
  'Other',
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const CAMPUS_LOCATIONS = [
  'Library',
  'Main Block',
  'Cafeteria',
  'Science Building',
  'Student Union',
  'Computer Center',
  'Sports Complex',
  'Auditorium',
  'Hostel Block',
] as const;

export type CampusLocation = (typeof CAMPUS_LOCATIONS)[number];

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  sort_order: number;
}

export interface User {
  id: string;
  full_name: string;
  college_email: string;
  student_id: string;
  department: string;
  role: UserRole;
  avatar_initials?: string;
}

export interface Item {
  id: string;
  reporter_id: string;
  type: ItemType;
  category: string;
  title: string;
  location: string;
  description: string;
  status: ItemStatus;
  date_event?: string;
  distinguishing_note?: string;
  created_at: string;
  updated_at: string;
}

export interface Photo {
  id: string;
  item_id: string;
  storage_path: string;
  created_at: string;
}

/**
 * Public-safe item projection. Never includes reporter email, phone,
 * student_id, or any claim private_proof.
 */
export interface PublicItem extends Item {
  photos: Photo[];
  reporter_label: string;
  active_claims_count: number;
}

export interface Claim {
  id: string;
  item_id: string;
  claimant_id: string;
  private_proof: string;
  supporting_file_name?: string;
  supporting_file_url?: string;
  supporting_file_data?: string;
  status: ClaimStatus;
  handover_code?: string;
  reviewer_note?: string;
  reviewed_by?: string;
  created_at: string;
  updated_at: string;
}

export interface ClaimWithItem extends Claim {
  item: PublicItem | null;
  claimant_summary?: {
    id: string;
    full_name: string;
    department: string;
    student_id: string;
  };
}

export type NotificationType =
  | 'claim_submitted'
  | 'claim_approved'
  | 'claim_rejected'
  | 'handover_verification'
  | 'handover_completed'
  | 'matching_item_found';

export interface NotificationItem {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  related_item_id?: string;
  related_claim_id?: string;
  is_read: boolean;
  created_at: string;
}

export interface NotificationPreferences {
  matching_items: boolean;
  claim_updates: boolean;
  handover_reminders: boolean;
  email_digest: boolean;
}

export interface IssueReport {
  id: string;
  item_id: string;
  item_type?: ItemType;
  reporter_id: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved';
  created_at: string;
}

export interface ActivityLog {
  id: string;
  actor_name: string;
  actor_role: UserRole;
  action: string;
  target_label: string;
  created_at: string;
}

export interface DashboardStats {
  total_items: number;
  found_items: number;
  lost_items: number;
  returned_items: number;
  my_active_claims: number;
  pending_claims_total: number;
  approved_claims_total: number;
  completed_handovers_total: number;
}

export interface ItemFilterParams {
  search?: string;
  type?: 'all' | ItemType;
  category?: string;
  location?: string;
  dateRange?: 'all' | 'today' | 'week' | 'month';
  status?: 'all' | ItemStatus;
  sort?: 'newest' | 'oldest';
}

export interface AuthSession {
  user: User | null;
  token: string;
  email_verified: boolean;
  pending_email?: string;
}

export interface SimilarItemMatch {
  item: PublicItem;
  score: number;
  reasons: string[];
}
