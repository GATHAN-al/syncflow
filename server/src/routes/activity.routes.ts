import { Router } from 'express';
import * as activityController from '../controllers/activity.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireWorkspaceRole } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  boardActivityParamsSchema,
  listActivityQuerySchema,
  workspaceActivityParamsSchema,
} from '../validators/activity.validator.js';

export const workspaceActivityRouter = Router({ mergeParams: true });

workspaceActivityRouter.use(requireAuth);
workspaceActivityRouter.get(
  '/',
  validateRequest({ params: workspaceActivityParamsSchema, query: listActivityQuerySchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  activityController.listWorkspaceActivity
);

export const boardActivityRouter = Router({ mergeParams: true });

boardActivityRouter.use(requireAuth);
boardActivityRouter.get(
  '/',
  validateRequest({ params: boardActivityParamsSchema, query: listActivityQuerySchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  activityController.listBoardActivity
);
