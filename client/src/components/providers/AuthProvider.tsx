'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  api,
  refreshSessionToken,
  setAccessToken,
  setAuthCallbacks,
} from '@/lib/api';
import { disconnectRealtimeSocket } from '@/lib/socket';
import type { ApiSuccessResponse, AuthSessionData, AuthUser } from '@/types/auth';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<AuthSessionData | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const hasBootstrappedRef = useRef(false);

  useEffect(() => {
    setAuthCallbacks({
      onSessionRefreshed: (session) => {
        setUser(session.user);
      },
      onAuthFailure: () => {
        disconnectRealtimeSocket();
        setUser(null);
      },
    });

    return () => {
      setAuthCallbacks({});
    };
  }, []);

  useEffect(() => {
    // Prevents React 19 Strict Mode double-mount from firing two concurrent
    // refresh requests against a rotating refresh-token backend.
    if (hasBootstrappedRef.current) return;
    hasBootstrappedRef.current = true;

    void refreshSessionToken()
      .then((session) => {
        setUser(session?.user ?? null);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  const applySession = useCallback((session: AuthSessionData): AuthUser => {
    setAccessToken(session.accessToken);
    setUser(session.user);
    return session.user;
  }, []);

  const login = useCallback(
    async (payload: LoginPayload): Promise<AuthUser> => {
      const res = await api.post<ApiSuccessResponse<AuthSessionData>>(
        '/auth/login',
        payload
      );
      disconnectRealtimeSocket();
      queryClient.clear();
      return applySession(res.data.data);
    },
    [applySession, queryClient]
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<AuthUser> => {
      const res = await api.post<ApiSuccessResponse<AuthSessionData>>(
        '/auth/register',
        payload
      );
      disconnectRealtimeSocket();
      queryClient.clear();
      return applySession(res.data.data);
    },
    [applySession, queryClient]
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await api.post('/auth/logout');
    } finally {
      disconnectRealtimeSocket();
      setAccessToken(null);
      setUser(null);
      queryClient.clear();
    }
  }, [queryClient]);

  const refreshSession = useCallback(async () => {
    return refreshSessionToken();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: user !== null,
      login,
      register,
      logout,
      refreshSession,
    }),
    [user, isLoading, login, register, logout, refreshSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return context;
}
