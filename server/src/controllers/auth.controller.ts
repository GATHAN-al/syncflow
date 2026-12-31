import type { Request, Response } from 'express';
import * as authService from '../services/auth.service.js';
import { AppError } from '../utils/appError.js';
import {
  clearRefreshTokenCookie,
  REFRESH_COOKIE_NAME,
  setRefreshTokenCookie,
} from '../utils/cookies.js';
import type { LoginInput, RegisterInput } from '../validators/auth.validator.js';

export async function register(req: Request, res: Response): Promise<void> {
  const input = req.body as RegisterInput;
  const session = await authService.register(input);

  setRefreshTokenCookie(res, session.refreshToken);

  res.status(201).json({
    success: true,
    data: {
      user: session.user,
      accessToken: session.accessToken,
    },
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  const input = req.body as LoginInput;
  const session = await authService.login(input);

  setRefreshTokenCookie(res, session.refreshToken);

  res.status(200).json({
    success: true,
    data: {
      user: session.user,
      accessToken: session.accessToken,
    },
  });
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;

  try {
    const session = await authService.refreshSession(rawToken);
    setRefreshTokenCookie(res, session.refreshToken);

    res.status(200).json({
      success: true,
      data: {
        user: session.user,
        accessToken: session.accessToken,
      },
    });
  } catch (err) {
    clearRefreshTokenCookie(res);
    throw err;
  }
}

export async function logout(req: Request, res: Response): Promise<void> {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  await authService.logout(rawToken);
  clearRefreshTokenCookie(res);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
}

export async function me(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const user = await authService.getMe(req.user.id);

  res.status(200).json({
    success: true,
    data: { user },
  });
}
