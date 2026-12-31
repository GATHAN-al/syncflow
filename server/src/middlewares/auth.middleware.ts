import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/appError.js';
import { verifyAccessToken } from '../utils/jwt.js';

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(AppError.unauthorized('Missing or malformed Authorization header', 'MISSING_AUTH_TOKEN'));
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next(AppError.unauthorized('Access token is empty', 'MISSING_AUTH_TOKEN'));
    return;
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = {
      id: payload.sub,
      email: payload.email,
    };
    next();
  } catch (err) {
    next(err);
  }
}
