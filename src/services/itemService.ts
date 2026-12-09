import {
  ActivityLog,
  DashboardStats,
  IssueReport,
  ItemFilterParams,
  ItemStatus,
  ItemType,
  PublicItem,
  SimilarItemMatch,
  User,
  UserRole,
} from '../types/models';
import { findSimilarItems } from '../utils/itemLogic';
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
  async listCategories(): Promise<string[]> {
    return firebasePortalService.listCategories();
  },

  async listItems(filters: ItemFilterParams = {}): Promise<PublicItem[]> {
    return firebasePortalService.listItems(filters);
  },

  async getItemById(id: string): Promise<PublicItem | null> {
    return firebasePortalService.getItemById(id);
  },

  async createItem(payload: CreateItemPayload, photoFiles: File[] = []): Promise<PublicItem> {
    return firebasePortalService.createItem(payload, photoFiles);
  },

  async updateItem(id: string, payload: UpdateItemPayload): Promise<PublicItem> {
    return firebasePortalService.updateItem(id, payload);
  },

  async deleteItem(id: string): Promise<void> {
    await firebasePortalService.deleteItem(id);
  },

  async getDashboardStats(): Promise<DashboardStats> {
    return firebasePortalService.getDashboardStats();
  },

  async getSimilarItems(item: PublicItem, limit: number = 3): Promise<SimilarItemMatch[]> {
    const all = await this.listItems({});
    return findSimilarItems(item, all, limit);
  },

  async reportIssue(itemId: string, reason: string, details: string): Promise<IssueReport> {
    return firebasePortalService.reportIssue(itemId, reason, details);
  },

  async listIssueReports(): Promise<IssueReport[]> {
    return firebasePortalService.listIssueReports();
  },

  async resolveIssueReport(reportId: string): Promise<void> {
    await firebasePortalService.resolveIssueReport(reportId);
  },

  async listActivityLogs(): Promise<ActivityLog[]> {
    return firebasePortalService.listActivityLogs();
  },

  async listAllUsers(): Promise<User[]> {
    return firebasePortalService.listAllUsers();
  },

  async updateUserRole(targetUser: User, nextRole: UserRole): Promise<void> {
    await firebasePortalService.updateUserRole(targetUser, nextRole);
  },

  async seedInitialCampusItems(): Promise<number> {
    return firebasePortalService.seedInitialCampusItems();
  },
};
