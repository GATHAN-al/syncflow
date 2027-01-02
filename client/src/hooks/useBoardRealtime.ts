'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { getAccessToken } from '@/lib/api';
import { kanbanKeys } from '@/lib/kanban-api';
import { getRealtimeSocket } from '@/lib/socket';
import { workspaceKeys } from '@/lib/workspace-api';
import type {
  ActivityCreatedPayload,
  BoardChangedPayload,
  ColumnChangedPayload,
  CommentChangedPayload,
  ConnectionStatus,
  LabelChangedPayload,
  PresenceUpdatePayload,
  PresenceUser,
  TaskChangedPayload,
  WorkspaceChangedPayload,
} from '@/types/realtime';

interface UseBoardRealtimeOptions {
  workspaceId: string;
  boardId: string;
  userId: string | null;
  isDraggingRef: MutableRefObject<boolean>;
  onBoardDeleted?: () => void;
  onWorkspaceDeleted?: () => void;
}

export function useBoardRealtime({
  workspaceId,
  boardId,
  userId,
  isDraggingRef,
  onBoardDeleted,
  onWorkspaceDeleted,
}: UseBoardRealtimeOptions) {
  const queryClient = useQueryClient();
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('disconnected');
  const [onlineUsers, setOnlineUsers] = useState<PresenceUser[]>([]);

  const deferredBoardSyncRef = useRef(false);
  const onBoardDeletedRef = useRef(onBoardDeleted);
  const onWorkspaceDeletedRef = useRef(onWorkspaceDeleted);

  useEffect(() => {
    onBoardDeletedRef.current = onBoardDeleted;
  }, [onBoardDeleted]);

  useEffect(() => {
    onWorkspaceDeletedRef.current = onWorkspaceDeleted;
  }, [onWorkspaceDeleted]);

  const flushDeferredBoardSync = useCallback(() => {
    if (!deferredBoardSyncRef.current) return;
    deferredBoardSyncRef.current = false;
    void queryClient.invalidateQueries({
      queryKey: kanbanKeys.board(workspaceId, boardId),
    });
    void queryClient.invalidateQueries({
      queryKey: kanbanKeys.boardTasksRoot(workspaceId, boardId),
    });
  }, [queryClient, workspaceId, boardId]);

  useEffect(() => {
    if (!userId || !workspaceId || !boardId || !getAccessToken()) {
      return;
    }

    const socket = getRealtimeSocket(userId);
    setConnectionStatus(socket.connected ? 'connected' : 'connecting');

    const joinBoard = () => {
      socket.emit('board:join', { workspaceId, boardId }, (res) => {
        if (res?.ok && res.data) {
          setOnlineUsers(res.data.users);
        }
      });
    };

    const scheduleBoardInvalidation = () => {
      if (isDraggingRef.current) {
        deferredBoardSyncRef.current = true;
        return;
      }
      void queryClient.invalidateQueries({
        queryKey: kanbanKeys.board(workspaceId, boardId),
      });
      void queryClient.invalidateQueries({
        queryKey: kanbanKeys.boardTasksRoot(workspaceId, boardId),
      });
    };

    const handleConnect = () => {
      setConnectionStatus('connected');
      joinBoard();
    };

    const handleDisconnect = () => {
      setConnectionStatus('disconnected');
    };

    const handleReconnectAttempt = () => {
      setConnectionStatus('reconnecting');
    };

    const handleConnectError = () => {
      setConnectionStatus('reconnecting');
    };

    const handlePresenceUpdate = (payload: PresenceUpdatePayload) => {
      if (payload.boardId !== boardId) return;
      setOnlineUsers(payload.users);
    };

    const handleBoardChanged = (payload: BoardChangedPayload) => {
      if (payload.workspaceId !== workspaceId) return;
      void queryClient.invalidateQueries({ queryKey: kanbanKeys.boards(workspaceId) });

      if (payload.boardId !== boardId) return;
      if (payload.change === 'deleted') {
        onBoardDeletedRef.current?.();
        return;
      }
      scheduleBoardInvalidation();
    };

    const handleColumnChanged = (payload: ColumnChangedPayload) => {
      if (payload.boardId !== boardId) return;
      scheduleBoardInvalidation();
    };

    const handleTaskChanged = (payload: TaskChangedPayload) => {
      if (payload.boardId !== boardId) return;
      scheduleBoardInvalidation();
      if (payload.change === 'updated' || payload.change === 'moved') {
        void queryClient.invalidateQueries({
          queryKey: kanbanKeys.taskDetail(workspaceId, boardId, payload.taskId),
        });
      }
    };

    const handleLabelChanged = (payload: LabelChangedPayload) => {
      if (payload.boardId !== boardId) return;
      scheduleBoardInvalidation();
      void queryClient.invalidateQueries({
        queryKey: kanbanKeys.labels(workspaceId, boardId),
      });
      if (payload.taskId) {
        void queryClient.invalidateQueries({
          queryKey: kanbanKeys.taskDetail(workspaceId, boardId, payload.taskId),
        });
      } else {
        void queryClient.invalidateQueries({
          queryKey: [...kanbanKeys.all, 'task', workspaceId, boardId],
        });
      }
    };

    const handleCommentChanged = (payload: CommentChangedPayload) => {
      if (payload.boardId !== boardId) return;
      void queryClient.invalidateQueries({
        queryKey: kanbanKeys.taskDetail(workspaceId, boardId, payload.taskId),
      });
    };

    const handleWorkspaceChanged = (payload: WorkspaceChangedPayload) => {
      if (payload.workspaceId !== workspaceId) return;
      if (payload.change === 'deleted') {
        onWorkspaceDeletedRef.current?.();
        return;
      }
      void queryClient.invalidateQueries({
        queryKey: workspaceKeys.detail(workspaceId),
      });
    };

    const handleActivityCreated = (payload: ActivityCreatedPayload) => {
      if (payload.workspaceId !== workspaceId) return;
      void queryClient.invalidateQueries({
        queryKey: kanbanKeys.workspaceActivity(workspaceId),
      });
      if (payload.boardId === boardId) {
        void queryClient.invalidateQueries({
          queryKey: kanbanKeys.boardActivity(workspaceId, boardId),
        });
      }
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.io.on('reconnect_attempt', handleReconnectAttempt);
    socket.on('connect_error', handleConnectError);
    socket.on('presence:update', handlePresenceUpdate);
    socket.on('board:changed', handleBoardChanged);
    socket.on('column:changed', handleColumnChanged);
    socket.on('task:changed', handleTaskChanged);
    socket.on('label:changed', handleLabelChanged);
    socket.on('comment:changed', handleCommentChanged);
    socket.on('workspace:changed', handleWorkspaceChanged);
    socket.on('activity:created', handleActivityCreated);

    if (socket.connected) {
      joinBoard();
    }

    return () => {
      socket.emit('board:leave', { boardId });
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.io.off('reconnect_attempt', handleReconnectAttempt);
      socket.off('connect_error', handleConnectError);
      socket.off('presence:update', handlePresenceUpdate);
      socket.off('board:changed', handleBoardChanged);
      socket.off('column:changed', handleColumnChanged);
      socket.off('task:changed', handleTaskChanged);
      socket.off('label:changed', handleLabelChanged);
      socket.off('comment:changed', handleCommentChanged);
      socket.off('workspace:changed', handleWorkspaceChanged);
      socket.off('activity:created', handleActivityCreated);
      setOnlineUsers([]);
    };
  }, [userId, workspaceId, boardId, queryClient, isDraggingRef]);

  return {
    connectionStatus,
    onlineUsers,
    flushDeferredBoardSync,
  };
}
