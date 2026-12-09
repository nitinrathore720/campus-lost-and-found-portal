import {
  ActivityLog,
  DashboardStats,
  IssueReport,
  Item,
  ItemFilterParams,
  ItemStatus,
  ItemType,
  Photo,
  PublicItem,
  SimilarItemMatch,
} from '../types/models';
import {
  computeDashboardStats,
  filterAndSortItems,
  findSimilarItems,
  sanitizePublicItem,
} from '../utils/itemLogic';
import { apiRequest } from './apiClient';
import { isDemoMode } from './config';
import { getDemoCurrentUserId, loadDemoDb, saveDemoDb } from './demoStore';
import { firebasePortalService } from './firebasePortalService';

export interface CreateItemPayload {
  type: ItemType;
  category: string;
  title: string;
  location: string;
  description: string;
  date_event?: string;
  distinguishing_note?: string;
}

export interface UpdateItemPayload {
  title?: string;
  category?: string;
  location?: string;
  description?: string;
  status?: ItemStatus;
}

export const itemService = {
  async listItems(filters: ItemFilterParams = {}): Promise<PublicItem[]> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.listItems(filters);
      }
      const params = new URLSearchParams();
      if (filters.search) params.set('search', filters.search);
      if (filters.type && filters.type !== 'all') params.set('type', filters.type);
      if (filters.category && filters.category !== 'all') params.set('category', filters.category);
      if (filters.location && filters.location !== 'all') params.set('location', filters.location);
      if (filters.status && filters.status !== 'all') params.set('status', filters.status);
      if (filters.dateRange && filters.dateRange !== 'all') params.set('dateRange', filters.dateRange);
      if (filters.sort) params.set('sort', filters.sort);
      const query = params.toString();
      return apiRequest<PublicItem[]>(`/api/v1/items${query ? `?${query}` : ''}`);
    }

    await new Promise((r) => setTimeout(r, 140));
    const db = loadDemoDb();
    const publicItems = db.items.map((item) => {
      const reporter = db.users.find((u) => u.id === item.reporter_id);
      const pub = sanitizePublicItem(item, db.photos, reporter);
      pub.active_claims_count = db.claims.filter(
        (c) => c.item_id === item.id && (c.status === 'pending' || c.status === 'approved')
      ).length;
      return pub;
    });

    return filterAndSortItems(publicItems, filters);
  },

  async getItemById(id: string): Promise<PublicItem | null> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.getItemById(id);
      }
      return apiRequest<PublicItem>(`/api/v1/items/${encodeURIComponent(id)}`);
    }

    await new Promise((r) => setTimeout(r, 120));
    const db = loadDemoDb();
    const item = db.items.find((i) => i.id === id);
    if (!item) return null;
    const reporter = db.users.find((u) => u.id === item.reporter_id);
    const pub = sanitizePublicItem(item, db.photos, reporter);
    pub.active_claims_count = db.claims.filter(
      (c) => c.item_id === item.id && (c.status === 'pending' || c.status === 'approved')
    ).length;
    return pub;
  },

  async createItem(payload: CreateItemPayload, photoDataUrls: string[] = []): Promise<PublicItem> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.createItem(payload, photoDataUrls);
      }
      const created = await apiRequest<PublicItem>('/api/v1/items', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (photoDataUrls.length > 0) {
        const res = await apiRequest<{ item?: PublicItem }>(
          `/api/v1/items/${encodeURIComponent(created.id)}/photos`,
          {
            method: 'POST',
            body: JSON.stringify({ photos: photoDataUrls }),
          }
        );
        if (res && res.item) {
          return res.item;
        }
      }
      return created;
    }

    await new Promise((r) => setTimeout(r, 240));
    const db = loadDemoDb();
    const currentUserId = getDemoCurrentUserId() ?? 'demo-user-1';
    const currentUser = db.users.find((u) => u.id === currentUserId);
    const nowIso = new Date().toISOString();

    const newItem: Item = {
      id: `item-${Date.now()}`,
      reporter_id: currentUserId,
      type: payload.type,
      category: payload.category,
      title: payload.title.trim(),
      location: payload.location,
      description: payload.description.trim(),
      status: 'active',
      date_event: payload.date_event || nowIso.slice(0, 10),
      distinguishing_note: payload.distinguishing_note?.trim() || undefined,
      created_at: nowIso,
      updated_at: nowIso,
    };

    db.items.unshift(newItem);

    const newPhotos: Photo[] = photoDataUrls.map((dataUrl, idx) => ({
      id: `photo-${Date.now()}-${idx}`,
      item_id: newItem.id,
      storage_path: dataUrl,
      created_at: nowIso,
    }));
    db.photos.push(...newPhotos);

    // Check for smart matches against existing opposite-type items & notify!
    const allPublic = db.items.map((it) =>
      sanitizePublicItem(it, db.photos, db.users.find((u) => u.id === it.reporter_id))
    );
    const matches = findSimilarItems(newItem, allPublic, 2);
    if (matches.length > 0) {
      db.notifications.unshift({
        id: `notif-${Date.now()}`,
        user_id: currentUserId,
        type: 'matching_item_found',
        title: `Potential Match Detected (${matches[0].item.location})`,
        message: `Your ${newItem.type} report "${newItem.title}" closely matches "${matches[0].item.title}" in ${matches[0].item.category}.`,
        related_item_id: matches[0].item.id,
        is_read: false,
        created_at: nowIso,
      });
    }

    db.activityLogs.unshift({
      id: `log-${Date.now()}`,
      actor_name: currentUser?.full_name ?? 'Campus Member',
      actor_role: currentUser?.role ?? 'student',
      action: `Reported ${newItem.type} item (${newItem.category})`,
      target_label: newItem.title,
      created_at: nowIso,
    });

    saveDemoDb(db);
    return sanitizePublicItem(newItem, db.photos, currentUser);
  },

  async updateItem(id: string, payload: UpdateItemPayload): Promise<PublicItem> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.updateItem(id, payload);
      }
      return apiRequest<PublicItem>(`/api/v1/items/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    }

    const db = loadDemoDb();
    const currentUserId = getDemoCurrentUserId();
    const actor = db.users.find((u) => u.id === currentUserId);
    const idx = db.items.findIndex((i) => i.id === id);
    if (idx === -1) throw new Error('Item not found.');

    db.items[idx] = {
      ...db.items[idx],
      ...payload,
      updated_at: new Date().toISOString(),
    };

    if (actor) {
      db.activityLogs.unshift({
        id: `log-${Date.now()}`,
        actor_name: actor.full_name,
        actor_role: actor.role,
        action: `Updated item status to ${db.items[idx].status}`,
        target_label: db.items[idx].title,
        created_at: new Date().toISOString(),
      });
    }

    saveDemoDb(db);
    const reporter = db.users.find((u) => u.id === db.items[idx].reporter_id);
    return sanitizePublicItem(db.items[idx], db.photos, reporter);
  },

  async deleteItem(id: string): Promise<void> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        await firebasePortalService.deleteItem(id);
        return;
      }
      await apiRequest<void>(`/api/v1/items/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      return;
    }

    const db = loadDemoDb();
    const currentUserId = getDemoCurrentUserId();
    const actor = db.users.find((u) => u.id === currentUserId);
    if (!actor || (actor.role !== 'staff' && actor.role !== 'admin')) {
      throw new Error('Only authorized Help-Desk staff or admins can remove listings.');
    }

    const target = db.items.find((i) => i.id === id);
    db.items = db.items.filter((i) => i.id !== id);
    db.photos = db.photos.filter((p) => p.item_id !== id);
    db.claims = db.claims.filter((c) => c.item_id !== id);
    db.activityLogs.unshift({
      id: `log-${Date.now()}`,
      actor_name: actor.full_name,
      actor_role: actor.role,
      action: 'Removed listing',
      target_label: target?.title ?? id,
      created_at: new Date().toISOString(),
    });
    saveDemoDb(db);
  },

  async getDashboardStats(): Promise<DashboardStats> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.getDashboardStats();
      }
      return apiRequest<DashboardStats>('/api/v1/dashboard/stats');
    }

    const db = loadDemoDb();
    const currentUserId = getDemoCurrentUserId() ?? 'demo-user-1';
    return computeDashboardStats(db.items, db.claims, currentUserId);
  },

  async getSimilarItems(item: PublicItem, limit: number = 3): Promise<SimilarItemMatch[]> {
    const all = await this.listItems({});
    return findSimilarItems(item, all, limit);
  },

  async reportIssue(itemId: string, reason: string, details: string): Promise<IssueReport> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.reportIssue(itemId, reason, details);
      }
      return apiRequest<IssueReport>(`/api/v1/items/${encodeURIComponent(itemId)}/issues`, {
        method: 'POST',
        body: JSON.stringify({ reason, details }),
      });
    }

    const db = loadDemoDb();
    const currentUserId = getDemoCurrentUserId() ?? 'demo-user-1';
    const issue: IssueReport = {
      id: `issue-${Date.now()}`,
      item_id: itemId,
      reporter_id: currentUserId,
      reason,
      details: details.trim(),
      status: 'open',
      created_at: new Date().toISOString(),
    };
    db.issueReports.unshift(issue);
    saveDemoDb(db);
    return issue;
  },

  async listIssueReports(): Promise<IssueReport[]> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.listIssueReports();
      }
      return apiRequest<IssueReport[]>('/api/v1/admin/issues');
    }

    const db = loadDemoDb();
    return db.issueReports;
  },

  async resolveIssueReport(issueId: string): Promise<void> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        await firebasePortalService.resolveIssueReport(issueId);
        return;
      }
      await apiRequest(`/api/v1/admin/issues/${encodeURIComponent(issueId)}/resolve`, {
        method: 'PATCH',
      });
      return;
    }

    const db = loadDemoDb();
    const idx = db.issueReports.findIndex((i) => i.id === issueId);
    if (idx !== -1) {
      db.issueReports[idx].status = 'resolved';
      saveDemoDb(db);
    }
  },

  async listActivityLogs(): Promise<ActivityLog[]> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.listActivityLogs();
      }
      return apiRequest<ActivityLog[]>('/api/v1/admin/logs');
    }

    const db = loadDemoDb();
    return db.activityLogs;
  },
};
