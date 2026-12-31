import type { NextFunction, Request, Response } from 'express';
import type { z } from 'zod';

interface RequestSchemas {
  body?: z.ZodType;
  params?: z.ZodType;
  query?: z.ZodType;
}

/**
 * Validates req.body, req.params, and/or req.query using Zod 4.
 * Note: In Express 5, req.query is a read-only getter, so parsed query/params
 * are stored on req.validated instead of reassigning req.query directly.
 */
export function validateRequest(schemas: RequestSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      req.validated = req.validated ?? {};

      if (schemas.body) {
        const parsedBody = schemas.body.parse(req.body);
        req.body = parsedBody;
        req.validated.body = parsedBody;
      }

      if (schemas.params) {
        req.validated.params = schemas.params.parse(req.params) as Record<
          string,
          string | string[]
        >;
      }

      if (schemas.query) {
        req.validated.query = schemas.query.parse(req.query) as Record<string, unknown>;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
