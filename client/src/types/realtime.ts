export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface PresenceUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
}

export interface BoardChangedPayload {
  workspaceId: string;
  boardId: string;
  change: 'created' | 'updated' | 'deleted';
  actorId: string | null;
}

export interface ColumnChangedPayload {
  workspaceId: string;
  boardId: string;
  columnId: string;
  change: 'created' | 'updated' | 'reordered' | 'deleted';
  actorId: string | null;
  rebalanced?: boolean;
}

export interface TaskChangedPayload {
  workspaceId: string;
  boardId: string;
  taskId: string;
  columnId?: string;
  change: 'created' | 'updated' | 'moved' | 'deleted';
  actorId: string | null;
  rebalanced?: boolean;
}

export interface LabelChangedPayload {
  workspaceId: string;
  boardId: string;
  labelId: string;
  taskId?: string;
  change: 'created' | 'updated' | 'deleted' | 'attached' | 'detached';
  actorId: string | null;
}

export interface CommentChangedPayload {
  workspaceId: string;
  boardId: string;
  taskId: string;
  commentId: string;
  change: 'created' | 'updated' | 'deleted';
  actorId: string | null;
}

export interface WorkspaceChangedPayload {
  workspaceId: string;
  change: 'updated' | 'deleted' | 'member_updated' | 'member_removed' | 'invite_changed';
  actorId: string | null;
}

export interface ActivityCreatedPayload {
  workspaceId: string;
  boardId: string | null;
  actorId: string | null;
}

export interface PresenceUpdatePayload {
  boardId: string;
  users: PresenceUser[];
}

export interface SocketAck<T = Record<string, never>> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface ServerToClientEvents {
  'board:changed': (payload: BoardChangedPayload) => void;
  'column:changed': (payload: ColumnChangedPayload) => void;
  'task:changed': (payload: TaskChangedPayload) => void;
  'label:changed': (payload: LabelChangedPayload) => void;
  'comment:changed': (payload: CommentChangedPayload) => void;
  'workspace:changed': (payload: WorkspaceChangedPayload) => void;
  'activity:created': (payload: ActivityCreatedPayload) => void;
  'presence:update': (payload: PresenceUpdatePayload) => void;
}

export interface ClientToServerEvents {
  'workspace:join': (
    payload: { workspaceId: string },
    ack?: (res: SocketAck) => void
  ) => void;
  'workspace:leave': (payload: { workspaceId: string }) => void;
  'board:join': (
    payload: { workspaceId: string; boardId: string },
    ack?: (res: SocketAck<{ users: PresenceUser[] }>) => void
  ) => void;
  'board:leave': (payload: { boardId: string }) => void;
}
