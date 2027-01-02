import { Router } from 'express';
import * as labelController from '../controllers/label.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireWorkspaceRole } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  attachLabelSchema,
  boardLabelParamsSchema,
  createLabelSchema,
  labelIdParamsSchema,
  taskLabelBodyParamsSchema,
  taskLabelParamsSchema,
  updateLabelSchema,
} from '../validators/label.validator.js';

const labelRouter = Router({ mergeParams: true });

labelRouter.use(requireAuth);

labelRouter.post(
  '/labels',
  validateRequest({ params: boardLabelParamsSchema, body: createLabelSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  labelController.createLabel
);

labelRouter.get(
  '/labels',
  validateRequest({ params: boardLabelParamsSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  labelController.listLabels
);

labelRouter.patch(
  '/labels/:labelId',
  validateRequest({ params: labelIdParamsSchema, body: updateLabelSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  labelController.updateLabel
);

labelRouter.delete(
  '/labels/:labelId',
  validateRequest({ params: labelIdParamsSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  labelController.deleteLabel
);

labelRouter.post(
  '/tasks/:taskId/labels',
  validateRequest({ params: taskLabelBodyParamsSchema, body: attachLabelSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  labelController.attachLabelToTask
);

labelRouter.delete(
  '/tasks/:taskId/labels/:labelId',
  validateRequest({ params: taskLabelParamsSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  labelController.detachLabelFromTask
);

export default labelRouter;
