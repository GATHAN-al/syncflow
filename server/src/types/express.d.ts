export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MEMBER';

export interface AuthUser {
  id: string;
  email: string;
}

export interface WorkspaceMemberContext {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
}

export interface ValidatedRequestData {
  body?: unknown;
  params?: Record<string, string | string[]>;
  query?: Record<string, unknown>;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      workspaceMember?: WorkspaceMemberContext;
      validated?: ValidatedRequestData;
    }
  }
}

export {};
