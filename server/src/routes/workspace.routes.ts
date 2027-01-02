import { Router } from 'express';
import * as workspaceController from '../controllers/workspace.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireWorkspaceRole } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  acceptInviteSchema,
  createInviteSchema,
  createWorkspaceSchema,
  updateMemberRoleSchema,
  updateWorkspaceSchema,
  workspaceIdParamsSchema,
  workspaceInviteParamsSchema,
  workspaceMemberParamsSchema,
} from '../validators/workspace.validator.js';

const workspaceRouter = Router();

workspaceRouter.use(requireAuth);

// Static invite acceptance path MUST be declared before /:workspaceId routes
workspaceRouter.post(
  '/invites/accept',
  validateRequest({ body: acceptInviteSchema }),
  workspaceController.acceptInvite
);

workspaceRouter.post(
  '/',
  validateRequest({ body: createWorkspaceSchema }),
  workspaceController.createWorkspace
);

workspaceRouter.get('/', workspaceController.listWorkspaces);

workspaceRouter.get(
  '/:workspaceId',
  validateRequest({ params: workspaceIdParamsSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  workspaceController.getWorkspace
);

workspaceRouter.patch(
  '/:workspaceId',
  validateRequest({ params: workspaceIdParamsSchema, body: updateWorkspaceSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN']),
  workspaceController.updateWorkspace
);

workspaceRouter.delete(
  '/:workspaceId',
  validateRequest({ params: workspaceIdParamsSchema }),
  requireWorkspaceRole(['OWNER']),
  workspaceController.deleteWorkspace
);

workspaceRouter.patch(
  '/:workspaceId/members/:memberId',
  validateRequest({ params: workspaceMemberParamsSchema, body: updateMemberRoleSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN']),
  workspaceController.updateMemberRole
);

workspaceRouter.delete(
  '/:workspaceId/members/:memberId',
  validateRequest({ params: workspaceMemberParamsSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  workspaceController.removeMember
);

workspaceRouter.post(
  '/:workspaceId/invites',
  validateRequest({ params: workspaceIdParamsSchema, body: createInviteSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN']),
  workspaceController.createInvite
);

workspaceRouter.get(
  '/:workspaceId/invites',
  validateRequest({ params: workspaceIdParamsSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN']),
  workspaceController.listPendingInvites
);

workspaceRouter.delete(
  '/:workspaceId/invites/:inviteId',
  validateRequest({ params: workspaceInviteParamsSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN']),
  workspaceController.revokeInvite
);

export default workspaceRouter;
