export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MEMBER';

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  role: WorkspaceRole;
  joinedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMember {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  joinedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
  };
}

export interface WorkspaceDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  myRole: WorkspaceRole;
  members: WorkspaceMember[];
}

export interface WorkspaceInvite {
  id: string;
  workspaceId: string;
  email: string | null;
  role: WorkspaceRole;
  expiresAt: string;
  createdAt: string;
  isExpired: boolean;
  invitedBy: {
    id: string;
    name: string;
    email: string;
  };
}

export interface CreatedInviteResult {
  invite: WorkspaceInvite;
  inviteToken: string;
  invitePath: string;
}
