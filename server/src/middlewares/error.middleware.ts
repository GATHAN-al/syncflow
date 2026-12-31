import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../utils/appError.js';

interface SqlErrorLike {
  sqlState?: string;
  code?: string;
  constraint?: string;
  cause?: unknown;
}

function extractSqlError(err: unknown): { sqlState?: string; constraint?: string } | null {
  let current: unknown = err;
  for (let depth = 0; depth < 3 && typeof current === 'object' && current !== null; depth += 1) {
    const candidate = current as SqlErrorLike;
    const state =
      typeof candidate.sqlState === 'string'
        ? candidate.sqlState
        : typeof candidate.code === 'string' && /^[0-9A-Z]{5}$/.test(candidate.code)
          ? candidate.code
          : undefined;
    if (state) {
      return {
        sqlState: state,
        constraint: typeof candidate.constraint === 'string' ? candidate.constraint : undefined,
      };
    }
    current = candidate.cause;
  }
  return null;
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
      },
    });
    return;
  }

  const sqlError = extractSqlError(err);
  if (sqlError?.sqlState === '23505') {
    res.status(409).json({
      success: false,
      error: {
        code: 'UNIQUE_CONSTRAINT_VIOLATION',
        message: 'A record with the provided unique value already exists',
        ...(sqlError.constraint ? { details: { constraint: sqlError.constraint } } : {}),
      },
    });
    return;
  }

  if (sqlError?.sqlState === '23503') {
    res.status(400).json({
      success: false,
      error: {
        code: 'FOREIGN_KEY_VIOLATION',
        message: 'Referenced record does not exist',
      },
    });
    return;
  }

  if (sqlError?.sqlState === '22P02') {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_INPUT_SYNTAX',
        message: 'Invalid identifier or value syntax',
      },
    });
    return;
  }

  console.error('Unhandled error:', err);

  const message =
    env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err instanceof Error
        ? err.message
        : 'Internal server error';

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message,
    },
  });
}
