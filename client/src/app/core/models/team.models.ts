export interface TeamMemberDto {
  userId: string;
  displayName: string;
  email: string;
  joinedAt: string;
}

export interface TeamListItemDto {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  memberCount: number;
}

export interface TeamDetailDto {
  id: string;
  name: string;
  description: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string | null;
  members: TeamMemberDto[];
}
