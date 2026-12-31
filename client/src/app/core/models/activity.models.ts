export enum ActivityType {
  Created = 0,
  Updated = 1,
  StatusChanged = 2,
  Assigned = 3,
  CommentAdded = 4,
  Deleted = 5,
}

export interface TaskActivityDto {
  id: string;
  taskId: string;
  projectId: string;
  actorId: string;
  actorDisplayName: string;
  type: ActivityType;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
}

export interface TaskActivityListQuery {
  page?: number;
  pageSize?: number;
}
