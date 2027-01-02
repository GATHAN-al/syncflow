import type http from 'http';
import type { Request } from 'express';
import { Server, type Socket } from 'socket.io';
import { corsOptions } from '../config/cors.js';
import { db } from '../prisma/db.js';
import { AppError } from '../utils/appError.js';
import { verifyAccessToken } from '../utils/jwt.js';
import type {
  ActivityCreatedPayload,
  BoardChangedPayload,
  ClientToServerEvents,
  ColumnChangedPayload,
  CommentChangedPayload,
  LabelChangedPayload,
  PresenceUser,
  ServerToClientEvents,
  TaskChangedPayload,
  WorkspaceChangedPayload,
} from './events.js';

interface SocketData {
  user: PresenceUser;
  joinedWorkspaces: Set<string>;
  joinedBoards: Set<string>;
}

type SyncFlowIO = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;
type SyncFlowSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

interface PresenceEntry {
  user: PresenceUser;
  sockets: Set<string>;
}

let ioInstance: SyncFlowIO | null = null;

// boardId -> (userId -> { user, sockets })
const boardPresence = new Map<string, Map<string, PresenceEntry>>();
// boardId -> workspaceId (for cleanup when a workspace is deleted or a member is removed)
const boardToWorkspace = new Map<string, string>();

function workspaceRoom(workspaceId: string): string {
  return `workspace:${workspaceId}`;
}

function boardRoom(boardId: string): string {
  return `board:${boardId}`;
}

function isValidId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 64;
}

function getPresenceUsers(boardId: string): PresenceUser[] {
  const membersMap = boardPresence.get(boardId);
  if (!membersMap) return [];
  return Array.from(membersMap.values()).map((entry) => entry.user);
}

function addPresence(boardId: string, user: PresenceUser, socketId: string): void {
  let membersMap = boardPresence.get(boardId);
  if (!membersMap) {
    membersMap = new Map<string, PresenceEntry>();
    boardPresence.set(boardId, membersMap);
  }
  const existing = membersMap.get(user.id);
  if (existing) {
    existing.user = user;
    existing.sockets.add(socketId);
  } else {
    membersMap.set(user.id, { user, sockets: new Set([socketId]) });
  }
}

function removePresence(boardId: string, userId: string, socketId: string): boolean {
  const membersMap = boardPresence.get(boardId);
  if (!membersMap) return false;
  const entry = membersMap.get(userId);
  if (!entry) return false;

  entry.sockets.delete(socketId);
  if (entry.sockets.size === 0) {
    membersMap.delete(userId);
  }
  if (membersMap.size === 0) {
    boardPresence.delete(boardId);
  }
  return true;
}

function broadcastPresence(boardId: string): void {
  if (!ioInstance) return;
  ioInstance.to(boardRoom(boardId)).emit('presence:update', {
    boardId,
    users: getPresenceUsers(boardId),
  });
}

async function assertWorkspaceMembership(workspaceId: string, userId: string): Promise<boolean> {
  const member = await db.orm.public.WorkspaceMember.where({
    workspaceId,
    userId,
  }).first();
  return Boolean(member);
}

async function evictNonMembersFromWorkspace(workspaceId: string): Promise<void> {
  const io = ioInstance;
  if (!io) return;

  const wsRoom = workspaceRoom(workspaceId);
  const sockets = await io.in(wsRoom).fetchSockets();
  const membershipCache = new Map<string, boolean>();
  const affectedBoards = new Set<string>();

  const workspaceBoardIds: string[] = [];
  for (const [boardId, wsId] of boardToWorkspace.entries()) {
    if (wsId === workspaceId) workspaceBoardIds.push(boardId);
  }

  for (const remote of sockets) {
    const userId = remote.data.user.id;
    let isMember = membershipCache.get(userId);
    if (isMember === undefined) {
      isMember = await assertWorkspaceMembership(workspaceId, userId);
      membershipCache.set(userId, isMember);
    }

    if (isMember) continue;

    remote.leave(wsRoom);
    const localSocket = io.sockets.sockets.get(remote.id);
    localSocket?.data.joinedWorkspaces.delete(workspaceId);

    for (const boardId of workspaceBoardIds) {
      const bRoom = boardRoom(boardId);
      if (remote.rooms.has(bRoom)) {
        remote.leave(bRoom);
        localSocket?.data.joinedBoards.delete(boardId);
        if (removePresence(boardId, userId, remote.id)) {
          affectedBoards.add(boardId);
        }
      }
    }
  }

  for (const boardId of affectedBoards) {
    broadcastPresence(boardId);
  }
}

export function getSocketIdFromRequest(req: Request): string | undefined {
  const raw = req.headers['x-socket-id'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) return undefined;
  return trimmed;
}

export function initSocket(server: http.Server): SyncFlowIO {
  const io: SyncFlowIO = new Server(server, {
    cors: {
      origin: corsOptions.origin,
      credentials: corsOptions.credentials,
    },
  });

  io.use(async (socket, next) => {
    try {
      const authToken = socket.handshake.auth?.token;
      if (typeof authToken !== 'string' || !authToken.trim()) {
        next(new Error('MISSING_AUTH_TOKEN'));
        return;
      }

      const payload = verifyAccessToken(authToken.trim());
      const user = await db.orm.public.User.select('id', 'name', 'email', 'avatarUrl')
        .where({ id: payload.sub })
        .first();

      if (!user) {
        next(new Error('USER_NOT_FOUND'));
        return;
      }

      socket.data.user = {
        id: user.id,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
      };
      socket.data.joinedWorkspaces = new Set();
      socket.data.joinedBoards = new Set();
      next();
    } catch (err) {
      if (err instanceof AppError) {
        next(new Error(err.code));
        return;
      }
      next(new Error('TOKEN_INVALID'));
    }
  });

  io.on('connection', (socket: SyncFlowSocket) => {
    const user = socket.data.user;
    console.log(`[socket] connected: ${socket.id} (${user.email})`);

    socket.on('workspace:join', async (payload, ack) => {
      try {
        const workspaceId = payload?.workspaceId;
        if (!isValidId(workspaceId)) {
          ack?.({ ok: false, error: 'INVALID_WORKSPACE_ID' });
          return;
        }

        const isMember = await assertWorkspaceMembership(workspaceId, user.id);
        if (!isMember) {
          ack?.({ ok: false, error: 'WORKSPACE_ACCESS_DENIED' });
          return;
        }

        await socket.join(workspaceRoom(workspaceId));
        socket.data.joinedWorkspaces.add(workspaceId);
        ack?.({ ok: true });
      } catch (err) {
        console.error('[socket] workspace:join error:', err);
        ack?.({ ok: false, error: 'JOIN_FAILED' });
      }
    });

    socket.on('workspace:leave', async (payload) => {
      const workspaceId = payload?.workspaceId;
      if (!isValidId(workspaceId)) return;
      await socket.leave(workspaceRoom(workspaceId));
      socket.data.joinedWorkspaces.delete(workspaceId);
    });

    socket.on('board:join', async (payload, ack) => {
      try {
        const workspaceId = payload?.workspaceId;
        const boardId = payload?.boardId;
        if (!isValidId(workspaceId) || !isValidId(boardId)) {
          ack?.({ ok: false, error: 'INVALID_PARAMS' });
          return;
        }

        const isMember = await assertWorkspaceMembership(workspaceId, user.id);
        if (!isMember) {
          ack?.({ ok: false, error: 'WORKSPACE_ACCESS_DENIED' });
          return;
        }

        const board = await db.orm.public.Board.where({ id: boardId, workspaceId }).first();
        if (!board) {
          ack?.({ ok: false, error: 'BOARD_NOT_FOUND' });
          return;
        }

        boardToWorkspace.set(boardId, workspaceId);

        await socket.join(workspaceRoom(workspaceId));
        socket.data.joinedWorkspaces.add(workspaceId);

        await socket.join(boardRoom(boardId));
        socket.data.joinedBoards.add(boardId);

        addPresence(boardId, user, socket.id);
        const users = getPresenceUsers(boardId);
        broadcastPresence(boardId);

        ack?.({ ok: true, data: { users } });
      } catch (err) {
        console.error('[socket] board:join error:', err);
        ack?.({ ok: false, error: 'JOIN_FAILED' });
      }
    });

    socket.on('board:leave', async (payload) => {
      const boardId = payload?.boardId;
      if (!isValidId(boardId)) return;
      await socket.leave(boardRoom(boardId));
      socket.data.joinedBoards.delete(boardId);

      if (removePresence(boardId, user.id, socket.id)) {
        broadcastPresence(boardId);
      }
    });

    socket.on('disconnect', () => {
      for (const boardId of socket.data.joinedBoards) {
        if (removePresence(boardId, user.id, socket.id)) {
          broadcastPresence(boardId);
        }
      }
      socket.data.joinedBoards.clear();
      socket.data.joinedWorkspaces.clear();
      console.log(`[socket] disconnected: ${socket.id} (${user.email})`);
    });
  });

  ioInstance = io;
  return io;
}

export function getIO(): SyncFlowIO | null {
  return ioInstance;
}

function targetRoom(room: string, excludeSocketId?: string) {
  if (!ioInstance) return null;
  return excludeSocketId ? ioInstance.to(room).except(excludeSocketId) : ioInstance.to(room);
}

export function emitBoardChanged(
  payload: BoardChangedPayload,
  excludeSocketId?: string
): void {
  const emitter = targetRoom(workspaceRoom(payload.workspaceId), excludeSocketId);
  emitter?.emit('board:changed', payload);
  emitActivityCreated(
    {
      workspaceId: payload.workspaceId,
      boardId: payload.change === 'deleted' ? null : payload.boardId,
      actorId: payload.actorId,
    },
    excludeSocketId
  );

  if (payload.change === 'deleted') {
    evictBoardRoom(payload.boardId);
  }
}

export function emitColumnChanged(
  payload: ColumnChangedPayload,
  excludeSocketId?: string
): void {
  targetRoom(boardRoom(payload.boardId), excludeSocketId)?.emit('column:changed', payload);
  emitActivityCreated(
    {
      workspaceId: payload.workspaceId,
      boardId: payload.boardId,
      actorId: payload.actorId,
    },
    excludeSocketId
  );
}

export function emitTaskChanged(
  payload: TaskChangedPayload,
  excludeSocketId?: string
): void {
  targetRoom(boardRoom(payload.boardId), excludeSocketId)?.emit('task:changed', payload);
  emitActivityCreated(
    {
      workspaceId: payload.workspaceId,
      boardId: payload.boardId,
      actorId: payload.actorId,
    },
    excludeSocketId
  );
}

export function emitLabelChanged(
  payload: LabelChangedPayload,
  excludeSocketId?: string
): void {
  targetRoom(boardRoom(payload.boardId), excludeSocketId)?.emit('label:changed', payload);
}

export function emitCommentChanged(
  payload: CommentChangedPayload,
  excludeSocketId?: string
): void {
  targetRoom(boardRoom(payload.boardId), excludeSocketId)?.emit('comment:changed', payload);
  if (payload.change === 'created') {
    emitActivityCreated(
      {
        workspaceId: payload.workspaceId,
        boardId: payload.boardId,
        actorId: payload.actorId,
      },
      excludeSocketId
    );
  }
}

export function emitWorkspaceChanged(
  payload: WorkspaceChangedPayload,
  excludeSocketId?: string
): void {
  targetRoom(workspaceRoom(payload.workspaceId), excludeSocketId)?.emit(
    'workspace:changed',
    payload
  );

  if (payload.change === 'deleted') {
    evictWorkspaceRooms(payload.workspaceId);
  } else if (payload.change === 'member_removed') {
    void evictNonMembersFromWorkspace(payload.workspaceId).catch((err) => {
      console.error('[socket] evictNonMembersFromWorkspace error:', err);
    });
  }
}

export function emitActivityCreated(
  payload: ActivityCreatedPayload,
  excludeSocketId?: string
): void {
  targetRoom(workspaceRoom(payload.workspaceId), excludeSocketId)?.emit(
    'activity:created',
    payload
  );
}

export function evictBoardRoom(boardId: string): void {
  boardPresence.delete(boardId);
  boardToWorkspace.delete(boardId);
  ioInstance?.in(boardRoom(boardId)).socketsLeave(boardRoom(boardId));
}

export function evictWorkspaceRooms(workspaceId: string): void {
  for (const [boardId, wsId] of boardToWorkspace.entries()) {
    if (wsId === workspaceId) {
      evictBoardRoom(boardId);
    }
  }
  ioInstance?.in(workspaceRoom(workspaceId)).socketsLeave(workspaceRoom(workspaceId));
}
