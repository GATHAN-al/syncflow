import { Router } from 'express';
import * as taskController from '../controllers/task.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireWorkspaceRole } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  boardTaskParamsSchema,
  columnTaskParamsSchema,
  createTaskSchema,
  listTasksQuerySchema,
  moveTaskSchema,
  taskIdParamsSchema,
  updateTaskSchema,
} from '../validators/task.validator.js';

const taskRouter = Router({ mergeParams: true });

taskRouter.use(requireAuth);

taskRouter.post(
  '/columns/:columnId/tasks',
  validateRequest({ params: columnTaskParamsSchema, body: createTaskSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  taskController.createTask
);

taskRouter.get(
  '/tasks',
  validateRequest({ params: boardTaskParamsSchema, query: listTasksQuerySchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  taskController.listTasks
);

taskRouter.get(
  '/tasks/:taskId',
  validateRequest({ params: taskIdParamsSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  taskController.getTaskDetail
);

taskRouter.patch(
  '/tasks/:taskId',
  validateRequest({ params: taskIdParamsSchema, body: updateTaskSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  taskController.updateTask
);

taskRouter.patch(
  '/tasks/:taskId/move',
  validateRequest({ params: taskIdParamsSchema, body: moveTaskSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  taskController.moveTask
);

taskRouter.delete(
  '/tasks/:taskId',
  validateRequest({ params: taskIdParamsSchema }),
  requireWorkspaceRole(['OWNER', 'ADMIN', 'MEMBER']),
  taskController.deleteTask
);

export default taskRouter;
