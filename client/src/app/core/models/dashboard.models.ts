export type TaskItemStatus = 0 | 1 | 2 | 3;
export type TaskPriority = 0 | 1 | 2 | 3;

export const TASK_STATUS_LABELS: Record<TaskItemStatus, string> = {
  0: 'To do',
  1: 'In progress',
  2: 'In review',
  3: 'Done',
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  0: 'Low',
  1: 'Medium',
  2: 'High',
  3: 'Critical',
};

export interface DashboardRecentTaskDto {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  status: TaskItemStatus;
  priority: TaskPriority;
  dueDate: string | null;
  updatedAt: string;
}

export interface DashboardSummaryDto {
  totalProjects: number;
  totalTasks: number;
  todoTasks: number;
  inProgressTasks: number;
  inReviewTasks: number;
  doneTasks: number;
  overdueTasks: number;
  myAssignedTasks: number;
  recentTasks: DashboardRecentTaskDto[];
}
