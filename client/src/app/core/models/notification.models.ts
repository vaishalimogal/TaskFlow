export enum NotificationType {
  TaskAssigned = 0,
  TaskStatusChanged = 1,
  TaskCommentAdded = 2,
  ProjectMembershipChanged = 3,
}

export interface NotificationDto {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedProjectId: string | null;
  relatedTaskId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationListQuery {
  isRead?: boolean;
  page?: number;
  pageSize?: number;
}

export interface MarkAllReadResult {
  updated: number;
}
