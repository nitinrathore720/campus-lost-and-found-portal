import {
  Claim,
  ClaimStatus,
  DashboardStats,
  Item,
  ItemFilterParams,
  Photo,
  PublicItem,
  SimilarItemMatch,
  User,
  UserRole,
} from '../types/models';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'near', 'from', 'that', 'this', 'into', 'your',
  'have', 'found', 'lost', 'item', 'campus', 'inside', 'outside', 'around',
]);

export function sanitizePublicItem(
  item: Item,
  photos: Photo[],
  reporter?: Pick<User, 'id' | 'role'>
): PublicItem {
  const itemPhotos = photos.filter((p) => p.item_id === item.id);
  let reporterLabel = 'Verified Campus Member';
  if (reporter?.role === 'staff' || reporter?.role === 'admin') {
    reporterLabel = 'Campus Help-Desk Staff';
  } else if (reporter?.role === 'student') {
    reporterLabel = 'Verified Student Member';
  }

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
    photos: itemPhotos,
    reporter_label: reporterLabel,
    active_claims_count: 0,
  };
}

export function filterAndSortItems(
  items: PublicItem[],
  filters: ItemFilterParams,
  nowMs: number = Date.now()
): PublicItem[] {
  const searchTerm = (filters.search ?? '').trim().toLowerCase();
  const typeFilter = filters.type ?? 'all';
  const categoryFilter = filters.category ?? 'all';
  const locationFilter = filters.location ?? 'all';
  const statusFilter = filters.status ?? 'all';
  const dateRange = filters.dateRange ?? 'all';
  const sortOrder = filters.sort ?? 'newest';

  const filtered = items.filter((item) => {
    if (typeFilter !== 'all' && item.type !== typeFilter) {
      return false;
    }

    if (
      categoryFilter !== 'all' &&
      item.category.toLowerCase() !== categoryFilter.toLowerCase()
    ) {
      return false;
    }

    if (
      locationFilter !== 'all' &&
      item.location.toLowerCase() !== locationFilter.toLowerCase()
    ) {
      return false;
    }

    if (statusFilter !== 'all' && item.status !== statusFilter) {
      return false;
    }

    if (dateRange !== 'all') {
      const createdMs = new Date(item.created_at).getTime();
      const diffHours = (nowMs - createdMs) / (1000 * 60 * 60);
      if (dateRange === 'today' && diffHours > 24) return false;
      if (dateRange === 'week' && diffHours > 24 * 7) return false;
      if (dateRange === 'month' && diffHours > 24 * 30) return false;
    }

    if (searchTerm.length > 0) {
      const haystack = `${item.title} ${item.description} ${item.category} ${item.location}`.toLowerCase();
      if (!haystack.includes(searchTerm)) {
        return false;
      }
    }

    return true;
  });

  return filtered.sort((a, b) => {
    const timeA = new Date(a.created_at).getTime();
    const timeB = new Date(b.created_at).getTime();
    return sortOrder === 'oldest' ? timeA - timeB : timeB - timeA;
  });
}

export function tokenizeText(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
}

export function findSimilarItems(
  target: Pick<Item, 'id' | 'type' | 'category' | 'title' | 'location' | 'description'>,
  allItems: PublicItem[],
  limit: number = 3
): SimilarItemMatch[] {
  const targetTokens = new Set(tokenizeText(`${target.title} ${target.description}`));
  const candidates: SimilarItemMatch[] = [];

  for (const candidate of allItems) {
    if (candidate.id === target.id) continue;
    if (candidate.status === 'closed' || candidate.status === 'returned') continue;

    let score = 0;
    const reasons: string[] = [];

    if (candidate.type !== target.type) {
      score += 25;
      reasons.push(candidate.type === 'found' ? 'Matching Found Report' : 'Matching Lost Report');
    }

    if (candidate.category.toLowerCase() === target.category.toLowerCase()) {
      score += 30;
      reasons.push(`Same category (${candidate.category})`);
    }

    if (candidate.location.toLowerCase() === target.location.toLowerCase()) {
      score += 20;
      reasons.push(`Same location (${candidate.location})`);
    }

    const candidateTokens = tokenizeText(`${candidate.title} ${candidate.description}`);
    const sharedKeywords = candidateTokens.filter((token) => targetTokens.has(token));
    const uniqueShared = Array.from(new Set(sharedKeywords));

    if (uniqueShared.length > 0) {
      score += Math.min(25, uniqueShared.length * 10);
      reasons.push(`Shared keywords: ${uniqueShared.slice(0, 3).join(', ')}`);
    }

    if (score >= 30) {
      candidates.push({ item: candidate, score, reasons });
    }
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function canUserTransitionClaim(
  userRole: UserRole,
  currentStatus: ClaimStatus,
  action: 'approve' | 'reject' | 'complete_handover' | 'withdraw'
): boolean {
  if (action === 'withdraw') {
    return currentStatus === 'pending';
  }

  if (userRole !== 'staff' && userRole !== 'admin') {
    return false;
  }

  if (action === 'approve' || action === 'reject') {
    return currentStatus === 'pending';
  }

  if (action === 'complete_handover') {
    return currentStatus === 'approved';
  }

  return false;
}

export function generateHandoverCode(seed?: number): string {
  const num =
    typeof seed === 'number'
      ? Math.abs(Math.floor(seed)) % 9000 + 1000
      : Math.floor(1000 + Math.random() * 9000);
  return `CLF-${num}`;
}

export function computeDashboardStats(
  items: Item[],
  claims: Claim[],
  currentUserId?: string
): DashboardStats {
  const total_items = items.length;
  const found_items = items.filter((i) => i.type === 'found').length;
  const lost_items = items.filter((i) => i.type === 'lost').length;
  const returned_items = items.filter((i) => i.status === 'returned').length;
  const my_active_claims = currentUserId
    ? claims.filter(
        (c) =>
          c.claimant_id === currentUserId &&
          (c.status === 'pending' || c.status === 'approved')
      ).length
    : 0;

  return {
    total_items,
    found_items,
    lost_items,
    returned_items,
    my_active_claims,
    pending_claims_total: claims.filter((c) => c.status === 'pending').length,
    approved_claims_total: claims.filter((c) => c.status === 'approved').length,
    completed_handovers_total: claims.filter((c) => c.status === 'completed').length,
  };
}

export function validateImageFile(file: {
  name: string;
  type: string;
  size: number;
}): { valid: boolean; error?: string } {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
  const maxBytes = 5 * 1024 * 1024;

  if (!allowedTypes.includes(file.type.toLowerCase())) {
    return {
      valid: false,
      error: `${file.name}: Only JPG, PNG, or WEBP images are supported.`,
    };
  }

  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `${file.name}: Image must be smaller than 5 MB.`,
    };
  }

  return { valid: true };
}

export function formatRelativeTime(isoDate: string, nowMs: number = Date.now()): string {
  const thenMs = new Date(isoDate).getTime();
  if (Number.isNaN(thenMs)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((nowMs - thenMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr === 1 ? '' : 's'} ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
  return new Date(isoDate).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
