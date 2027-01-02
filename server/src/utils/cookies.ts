import type { CookieOptions, Response } from 'express';
import { env } from '../config/env.js';
import { parseDurationToMs } from './jwt.js';

export const REFRESH_COOKIE_NAME = 'syncflow_refresh_token';

function getBaseCookieOptions(): CookieOptions {
  const sameSite = env.COOKIE_SAME_SITE;
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production' || sameSite === 'none',
    sameSite,
    path: '/api/auth',
  };
}

export function setRefreshTokenCookie(res: Response, rawToken: string): void {
  res.cookie(REFRESH_COOKIE_NAME, rawToken, {
    ...getBaseCookieOptions(),
    maxAge: parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN),
  });
}

export function clearRefreshTokenCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, getBaseCookieOptions());
}
