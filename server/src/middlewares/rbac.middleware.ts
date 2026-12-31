import type { NextFunction, Request, Response } from 'express';
import { db } from '../prisma/db.js';
import type { WorkspaceRole } from '../types/express.js';
import { AppError } from '../utils/appError.js';

/**
 * Ensures the authenticated user belongs to the target workspace
 * and holds one of the allowed RBAC roles (OWNER, ADMIN, MEMBER).
 * Must be placed after requireAuth.
 */
export function requireWorkspaceRole(
  allowedRoles: readonly WorkspaceRole[],
  workspaceIdParam = 'workspaceId'
) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
      }

      const rawWorkspaceId = req.params[workspaceIdParam];
      const workspaceId = Array.isArray(rawWorkspaceId) ? rawWorkspaceId[0] : rawWorkspaceId;

      if (!workspaceId) {
        throw AppError.badRequest(
          `Missing required route parameter: ${workspaceIdParam}`,
          undefined,
          'MISSING_WORKSPACE_ID'
        );
      }

      const membership = await db.orm.public.WorkspaceMember.select(
        'id',
        'workspaceId',
        'userId',
        'role'
      )
        .where({ workspaceId, userId: req.user.id })
        .first();

      if (!membership) {
        throw AppError.forbidden(
          'You are not a member of this workspace',
          'WORKSPACE_ACCESS_DENIED'
        );
      }

      if (!allowedRoles.includes(membership.role)) {
        throw AppError.forbidden(
          'You do not have sufficient role permissions for this action',
          'INSUFFICIENT_ROLE'
        );
      }

      req.workspaceMember = {
        id: membership.id,
        workspaceId: membership.workspaceId,
        userId: membership.userId,
        role: membership.role,
      };

      next();
    } catch (err) {
      next(err);
    }
  };
}
