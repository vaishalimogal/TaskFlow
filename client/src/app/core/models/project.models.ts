export interface ProjectMemberDto {
  userId: string;
  displayName: string;
  email: string;
  joinedAt: string;
}

export interface ProjectListItemDto {
  id: string;
  name: string;
  description: string | null;
  teamId: string | null;
  ownerId: string;
  ownerDisplayName: string;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  totalTasks: number;
  doneTasks: number;
}

export interface ProjectDetailDto {
  id: string;
  name: string;
  description: string | null;
  teamId: string | null;
  teamName: string | null;
  ownerId: string;
  ownerDisplayName: string;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  updatedAt: string | null;
  totalTasks: number;
  doneTasks: number;
  members: ProjectMemberDto[];
}

export interface ProjectCreateRequest {
  name: string;
  description: string | null;
  teamId: string | null;
  startDate: string | null;
  endDate: string | null;
}

export interface ProjectUpdateRequest {
  name: string;
  description: string | null;
  teamId: string | null;
  startDate: string | null;
  endDate: string | null;
}

export interface ProjectMemberAddRequest {
  userId: string;
}

export interface ProjectListQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  teamId?: string;
}
