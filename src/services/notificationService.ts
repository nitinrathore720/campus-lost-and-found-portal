import { NotificationItem, NotificationPreferences } from '../types/models';
import { apiRequest } from './apiClient';
import { isDemoMode } from './config';
import { getDemoCurrentUserId, loadDemoDb, saveDemoDb } from './demoStore';
import { firebasePortalService } from './firebasePortalService';

const DEFAULT_PREFS: NotificationPreferences = {
  matching_items: true,
  claim_updates: true,
  handover_reminders: true,
  email_digest: false,
};

export const notificationService = {
  async listNotifications(): Promise<NotificationItem[]> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.listNotifications();
      }
      try {
        return await apiRequest<NotificationItem[]>('/api/v1/notifications');
      } catch {
        return [];
      }
    }

    const db = loadDemoDb();
    const currentUserId = getDemoCurrentUserId() ?? 'demo-user-1';
    return db.notifications
      .filter((n) => n.user_id === currentUserId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  },

  async markAsRead(id: string): Promise<NotificationItem> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.markAsRead(id);
      }
      return apiRequest<NotificationItem>(`/api/v1/notifications/${encodeURIComponent(id)}/read`, {
        method: 'PATCH',
      });
    }

    const db = loadDemoDb();
    const idx = db.notifications.findIndex((n) => n.id === id);
    if (idx === -1) throw new Error('Notification not found.');
    db.notifications[idx] = { ...db.notifications[idx], is_read: true };
    saveDemoDb(db);
    return db.notifications[idx];
  },

  async markAllAsRead(): Promise<void> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        await firebasePortalService.markAllAsRead();
        return;
      }
      await apiRequest('/api/v1/notifications/read-all', { method: 'PATCH' });
      return;
    }

    const db = loadDemoDb();
    const currentUserId = getDemoCurrentUserId() ?? 'demo-user-1';
    db.notifications = db.notifications.map((n) =>
      n.user_id === currentUserId ? { ...n, is_read: true } : n
    );
    saveDemoDb(db);
  },

  async getPreferences(): Promise<NotificationPreferences> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.getPreferences();
      }
      try {
        return await apiRequest<NotificationPreferences>('/api/v1/notifications/preferences');
      } catch {
        return DEFAULT_PREFS;
      }
    }

    const db = loadDemoDb();
    const currentUserId = getDemoCurrentUserId() ?? 'demo-user-1';
    return db.preferencesByUser[currentUserId] ?? DEFAULT_PREFS;
  },

  async updatePreferences(prefs: NotificationPreferences): Promise<NotificationPreferences> {
    if (!isDemoMode()) {
      if (firebasePortalService.isFirebaseSignedIn()) {
        return firebasePortalService.updatePreferences(prefs);
      }
      return apiRequest<NotificationPreferences>('/api/v1/notifications/preferences', {
        method: 'PATCH',
        body: JSON.stringify(prefs),
      });
    }

    const db = loadDemoDb();
    const currentUserId = getDemoCurrentUserId() ?? 'demo-user-1';
    db.preferencesByUser[currentUserId] = prefs;
    saveDemoDb(db);
    return prefs;
  },
};
