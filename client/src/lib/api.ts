import axios, { type InternalAxiosRequestConfig } from 'axios';
import type { ApiSuccessResponse, AuthSessionData } from '@/types/auth';

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

// Access token lives in memory only to limit XSS exposure;
// the refresh token stays in an HttpOnly cookie managed by the server.
let accessToken: string | null = null;
let socketId: string | null = null;
let refreshPromise: Promise<AuthSessionData | null> | null = null;

type AuthCallbacks = {
  onSessionRefreshed?: (session: AuthSessionData) => void;
  onAuthFailure?: () => void;
};

let authCallbacks: AuthCallbacks = {};

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getSocketId(): string | null {
  return socketId;
}

export function setSocketId(id: string | null): void {
  socketId = id;
}

export function setAuthCallbacks(callbacks: AuthCallbacks): void {
  authCallbacks = callbacks;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Separate instance without interceptors so /auth/refresh never triggers a retry loop.
const refreshClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

const AUTH_BYPASS_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
];

function shouldBypassRefresh(url?: string): boolean {
  if (!url) return false;
  return AUTH_BYPASS_PATHS.some((path) => url.includes(path));
}

export async function refreshSessionToken(): Promise<AuthSessionData | null> {
  if (!refreshPromise) {
    refreshPromise = refreshClient
      .post<ApiSuccessResponse<AuthSessionData>>('/auth/refresh')
      .then((res) => {
        const session = res.data.data;
        setAccessToken(session.accessToken);
        authCallbacks.onSessionRefreshed?.(session);
        return session;
      })
      .catch(() => {
        setAccessToken(null);
        authCallbacks.onAuthFailure?.();
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

api.interceptors.request.use((config) => {
  if (!shouldBypassRefresh(config.url)) {
    if (accessToken) {
      config.headers.set('Authorization', `Bearer ${accessToken}`);
    }
    if (socketId) {
      config.headers.set('X-Socket-Id', socketId);
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError<ApiErrorResponse>(error) || !error.config) {
      return Promise.reject(error);
    }

    const originalRequest = error.config as RetryableRequestConfig;
    const status = error.response?.status;

    if (
      status !== 401 ||
      originalRequest._retry ||
      shouldBypassRefresh(originalRequest.url)
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    const session = await refreshSessionToken();
    if (!session) {
      return Promise.reject(error);
    }

    originalRequest.headers.set('Authorization', `Bearer ${session.accessToken}`);
    return api(originalRequest);
  }
);

export function getApiErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    return error.response?.data?.error?.message || error.message || fallback;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
