import { Router } from 'express';
import * as commentController from '../controllers/comment.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireWorkspaceRole } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  commentIdParamsSchema,
  createCommentSchema,
  taskCommentParamsSchema,
  updateCommentSchema,
} from '../validators/comment.validator.js';

const commentRouter = Router({ mergeParams: true });

commentRouter.use(requireAuth);

commentRouter.post(
  '/',
  validateRequest({ params: taskCommentParamsSchema, body: createCommentSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  commentController.createComment
);

commentRouter.get(
  '/',
  validateRequest({ params: taskCommentParamsSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  commentController.listComments
);

commentRouter.patch(
  '/:commentId',
  validateRequest({ params: commentIdParamsSchema, body: updateCommentSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  commentController.updateComment
);

commentRouter.delete(
  '/:commentId',
  validateRequest({ params: commentIdParamsSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  commentController.deleteComment
);

export default commentRouter;
