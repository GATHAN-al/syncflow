'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { getAccessToken } from '@/lib/api';
import { kanbanKeys } from '@/lib/kanban-api';
import { getRealtimeSocket } from '@/lib/socket';
import { workspaceKeys } from '@/lib/workspace-api';
import type {
  ActivityCreatedPayload,
  BoardChangedPayload,
  ConnectionStatus,
  WorkspaceChangedPayload,
} from '@/types/realtime';

interface UseWorkspaceRealtimeOptions {
  workspaceId: string;
  userId: string | null;
  onWorkspaceDeleted?: () => void;
}

export function useWorkspaceRealtime({
  workspaceId,
  userId,
  onWorkspaceDeleted,
}: UseWorkspaceRealtimeOptions) {
  const queryClient = useQueryClient();
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('disconnected');
  const onWorkspaceDeletedRef = useRef(onWorkspaceDeleted);

  useEffect(() => {
    onWorkspaceDeletedRef.current = onWorkspaceDeleted;
  }, [onWorkspaceDeleted]);

  useEffect(() => {
    if (!userId || !workspaceId || !getAccessToken()) {
      return;
    }

    const socket = getRealtimeSocket(userId);
    setConnectionStatus(socket.connected ? 'connected' : 'connecting');

    const joinWorkspace = () => {
      socket.emit('workspace:join', { workspaceId });
    };

    const handleConnect = () => {
      setConnectionStatus('connected');
      joinWorkspace();
    };

    const handleDisconnect = () => {
      setConnectionStatus('disconnected');
    };

    const handleReconnectAttempt = () => {
      setConnectionStatus('reconnecting');
    };

    const handleBoardChanged = (payload: BoardChangedPayload) => {
      if (payload.workspaceId !== workspaceId) return;
      void queryClient.invalidateQueries({ queryKey: kanbanKeys.boards(workspaceId) });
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
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.io.on('reconnect_attempt', handleReconnectAttempt);
    socket.on('board:changed', handleBoardChanged);
    socket.on('workspace:changed', handleWorkspaceChanged);
    socket.on('activity:created', handleActivityCreated);

    if (socket.connected) {
      joinWorkspace();
    }

    return () => {
      socket.emit('workspace:leave', { workspaceId });
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.io.off('reconnect_attempt', handleReconnectAttempt);
      socket.off('board:changed', handleBoardChanged);
      socket.off('workspace:changed', handleWorkspaceChanged);
      socket.off('activity:created', handleActivityCreated);
    };
  }, [userId, workspaceId, queryClient]);

  return { connectionStatus };
}
