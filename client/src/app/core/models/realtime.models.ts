export interface TaskCreatedRealtimeDto {
  taskId: string;
  projectId: string;
  title: string;
  status: number;
  priority: number;
  assigneeId: string | null;
  orderIndex: number;
  occurredAtUtc: string;
}

export interface TaskUpdatedRealtimeDto {
  taskId: string;
  projectId: string;
  title: string;
  status: number;
  priority: number;
  assigneeId: string | null;
  dueDate: string | null;
  occurredAtUtc: string;
}

export interface TaskStatusChangedRealtimeDto {
  taskId: string;
  projectId: string;
  oldStatus: number;
  newStatus: number;
  orderIndex: number;
  occurredAtUtc: string;
}

export interface TaskAssignedRealtimeDto {
  taskId: string;
  projectId: string;
  oldAssigneeId: string | null;
  newAssigneeId: string | null;
  occurredAtUtc: string;
}

export interface TaskDeletedRealtimeDto {
  taskId: string;
  projectId: string;
  occurredAtUtc: string;
}

export interface TaskCommentAddedRealtimeDto {
  commentId: string;
  taskId: string;
  projectId: string;
  authorId: string;
  occurredAtUtc: string;
}

export interface NotificationReceivedRealtimeDto {
  notificationId: string;
  userId: string;
  title: string;
  occurredAtUtc: string;
}
