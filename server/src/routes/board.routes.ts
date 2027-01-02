import { Router } from 'express';
import * as boardController from '../controllers/board.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireWorkspaceRole } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  boardIdParamsSchema,
  boardWorkspaceParamsSchema,
  columnIdParamsSchema,
  createBoardSchema,
  createColumnSchema,
  reorderColumnSchema,
  updateBoardSchema,
  updateColumnSchema,
} from '../validators/board.validator.js';

const boardRouter = Router({ mergeParams: true });

boardRouter.use(requireAuth);

boardRouter.post(
  '/',
  validateRequest({ params: boardWorkspaceParamsSchema, body: createBoardSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN']),
  boardController.createBoard
);

boardRouter.get(
  '/',
  validateRequest({ params: boardWorkspaceParamsSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  boardController.listBoards
);

boardRouter.get(
  '/:boardId',
  validateRequest({ params: boardIdParamsSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  boardController.getBoardDetail
);

boardRouter.patch(
  '/:boardId',
  validateRequest({ params: boardIdParamsSchema, body: updateBoardSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN']),
  boardController.updateBoard
);

boardRouter.delete(
  '/:boardId',
  validateRequest({ params: boardIdParamsSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN']),
  boardController.deleteBoard
);

boardRouter.post(
  '/:boardId/columns',
  validateRequest({ params: boardIdParamsSchema, body: createColumnSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN']),
  boardController.createColumn
);

boardRouter.patch(
  '/:boardId/columns/:columnId',
  validateRequest({ params: columnIdParamsSchema, body: updateColumnSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN']),
  boardController.updateColumn
);

boardRouter.patch(
  '/:boardId/columns/:columnId/reorder',
  validateRequest({ params: columnIdParamsSchema, body: reorderColumnSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN']),
  boardController.reorderColumn
);

boardRouter.delete(
  '/:boardId/columns/:columnId',
  validateRequest({ params: columnIdParamsSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN']),
  boardController.deleteColumn
);

export default boardRouter;
