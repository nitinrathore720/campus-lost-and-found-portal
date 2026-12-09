import type { Unsubscribe } from 'firebase/firestore';
import { NotificationItem, NotificationPreferences } from '../types/models';
import { firebasePortalService } from './firebasePortalService';

export const notificationService = {
  subscribeNotifications(
    userId: string,
    onUpdate: (items: NotificationItem[]) => void
  ): Unsubscribe {
    return firebasePortalService.subscribeNotifications(userId, onUpdate);
  },

  async listNotifications(): Promise<NotificationItem[]> {
    return firebasePortalService.listNotifications();
  },

  async markAsRead(id: string): Promise<NotificationItem> {
    return firebasePortalService.markAsRead(id);
  },

  async markAllAsRead(): Promise<void> {
    await firebasePortalService.markAllAsRead();
  },

  async getPreferences(): Promise<NotificationPreferences> {
    return firebasePortalService.getPreferences();
  },

  async updatePreferences(prefs: NotificationPreferences): Promise<NotificationPreferences> {
    return firebasePortalService.updatePreferences(prefs);
  },
};
