export enum TaskStatus {
  Todo = 0,
  InProgress = 1,
  InReview = 2,
  Done = 3,
}

export enum TaskPriority {
  Low = 0,
  Medium = 1,
  High = 2,
  Critical = 3,
}

export interface TaskListItemDto {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  assigneeDisplayName: string | null;
  createdById: string;
  createdByDisplayName: string;
  dueDate: string | null;
  orderIndex: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDetailDto {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  assigneeDisplayName: string | null;
  createdById: string;
  createdByDisplayName: string;
  dueDate: string | null;
  orderIndex: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskCreateRequest {
  title: string;
  description: string | null;
  priority: TaskPriority;
  assigneeId: string | null;
  dueDate: string | null;
}

export interface TaskUpdateRequest {
  title: string;
  description: string | null;
  priority: TaskPriority;
  dueDate: string | null;
}

export interface TaskStatusMoveRequest {
  newStatus: TaskStatus;
  targetOrderIndex: number;
}

export interface TaskOrderMoveRequest {
  targetOrderIndex: number;
}

export interface TaskAssignRequest {
  assigneeId: string | null;
}

export interface TaskListQuery {
  status?: TaskStatus;
  assigneeId?: string;
  priority?: TaskPriority;
  dueDateFrom?: string;
  dueDateTo?: string;
  search?: string;
}

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  [TaskStatus.Todo]: 'To do',
  [TaskStatus.InProgress]: 'In progress',
  [TaskStatus.InReview]: 'In review',
  [TaskStatus.Done]: 'Done',
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  [TaskPriority.Low]: 'Low',
  [TaskPriority.Medium]: 'Medium',
  [TaskPriority.High]: 'High',
  [TaskPriority.Critical]: 'Critical',
};

export const TASK_STATUSES: TaskStatus[] = [
  TaskStatus.Todo,
  TaskStatus.InProgress,
  TaskStatus.InReview,
  TaskStatus.Done,
];

export const TASK_PRIORITIES: TaskPriority[] = [
  TaskPriority.Low,
  TaskPriority.Medium,
  TaskPriority.High,
  TaskPriority.Critical,
];
