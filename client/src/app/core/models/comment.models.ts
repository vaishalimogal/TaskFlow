export interface TaskCommentDto {
  id: string;
  taskId: string;
  authorId: string;
  authorDisplayName: string;
  body: string;
  createdAt: string;
}

export interface TaskCommentCreateRequest {
  body: string;
}
