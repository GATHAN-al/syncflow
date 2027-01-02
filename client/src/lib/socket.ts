import { io, type Socket } from 'socket.io-client';
import {
  API_BASE_URL,
  getAccessToken,
  refreshSessionToken,
  setSocketId,
} from '@/lib/api';
import type { ClientToServerEvents, ServerToClientEvents } from '@/types/realtime';

export type SyncFlowClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL || API_BASE_URL.replace(/\/api\/?$/, '');

const AUTH_ERROR_CODES = new Set([
  'TOKEN_EXPIRED',
  'TOKEN_INVALID',
  'INVALID_TOKEN',
  'MISSING_AUTH_TOKEN',
  'UNAUTHORIZED',
]);

let socketInstance: SyncFlowClientSocket | null = null;
let socketOwnerUserId: string | null = null;
let refreshingForSocket = false;
let hasRetriedRefresh = false;

export function getRealtimeSocket(userId: string): SyncFlowClientSocket {
  if (socketInstance && socketOwnerUserId !== userId) {
    disconnectRealtimeSocket();
  }

  if (!socketInstance) {
    socketOwnerUserId = userId;
    const socket: SyncFlowClientSocket = io(SOCKET_URL, {
      autoConnect: false,
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      auth: (cb) => {
        cb({ token: getAccessToken() ?? '' });
      },
    });

    socket.on('connect', () => {
      hasRetriedRefresh = false;
      setSocketId(socket.id ?? null);
    });

    socket.on('disconnect', () => {
      setSocketId(null);
    });

    socket.on('connect_error', async (err) => {
      setSocketId(null);
      if (
        !AUTH_ERROR_CODES.has(err.message) ||
        refreshingForSocket ||
        hasRetriedRefresh
      ) {
        return;
      }

      refreshingForSocket = true;
      hasRetriedRefresh = true;
      try {
        const session = await refreshSessionToken();
        if (session && socketInstance === socket) {
          socket.connect();
        }
      } finally {
        refreshingForSocket = false;
      }
    });

    socketInstance = socket;
  }

  if (!socketInstance.connected && getAccessToken()) {
    socketInstance.connect();
  }

  return socketInstance;
}

export function disconnectRealtimeSocket(): void {
  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
  }
  socketOwnerUserId = null;
  refreshingForSocket = false;
  hasRetriedRefresh = false;
  setSocketId(null);
}
