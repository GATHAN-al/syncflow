import type { Request, Response } from 'express';
import { emitTaskChanged, getSocketIdFromRequest } from '../realtime/socket.js';
import * as taskService from '../services/task.service.js';
import { AppError } from '../utils/appError.js';
import type {
  CreateTaskInput,
  ListTasksQuery,
  MoveTaskInput,
  UpdateTaskInput,
} from '../validators/task.validator.js';

function getRequiredParam(req: Request, key: string): string {
  const source = req.validated?.params ?? req.params;
  const raw = source[key];
  const value = Array.isArray(raw) ? raw[0] : raw;

  if (!value) {
    throw AppError.badRequest(`Missing route parameter: ${key}`, undefined, 'MISSING_PARAM');
  }
  return value;
}

export async function createTask(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const columnId = getRequiredParam(req, 'columnId');
  const input = req.body as CreateTaskInput;

  const task = await taskService.createTask(
    workspaceId,
    boardId,
    columnId,
    req.user.id,
    input
  );

  emitTaskChanged(
    {
      workspaceId,
      boardId,
      taskId: task.id,
      columnId: task.columnId,
      change: 'created',
      actorId: req.user.id,
    },
    getSocketIdFromRequest(req)
  );

  res.status(201).json({
    success: true,
    data: { task },
  });
}

export async function listTasks(req: Request, res: Response): Promise<void> {
  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const query = (req.validated?.query ?? {}) as ListTasksQuery;

  const tasks = await taskService.listTasks(workspaceId, boardId, query);

  res.status(200).json({
    success: true,
    data: { tasks },
  });
}

export async function getTaskDetail(req: Request, res: Response): Promise<void> {
  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const taskId = getRequiredParam(req, 'taskId');

  const task = await taskService.getTaskDetail(workspaceId, boardId, taskId);

  res.status(200).json({
    success: true,
    data: { task },
  });
}

export async function updateTask(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const taskId = getRequiredParam(req, 'taskId');
  const input = req.body as UpdateTaskInput;

  const task = await taskService.updateTask(
    workspaceId,
    boardId,
    taskId,
    req.user.id,
    input
  );

  emitTaskChanged(
    {
      workspaceId,
      boardId,
      taskId: task.id,
      columnId: task.columnId,
      change: 'updated',
      actorId: req.user.id,
    },
    getSocketIdFromRequest(req)
  );

  res.status(200).json({
    success: true,
    data: { task },
  });
}

export async function moveTask(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const taskId = getRequiredParam(req, 'taskId');
  const input = req.body as MoveTaskInput;

  const result = await taskService.moveTask(
    workspaceId,
    boardId,
    taskId,
    req.user.id,
    input
  );

  emitTaskChanged(
    {
      workspaceId,
      boardId,
      taskId: result.task.id,
      columnId: result.task.columnId,
      change: 'moved',
      actorId: req.user.id,
      rebalanced: result.rebalanced,
    },
    getSocketIdFromRequest(req)
  );

  res.status(200).json({
    success: true,
    data: result,
  });
}

export async function deleteTask(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const taskId = getRequiredParam(req, 'taskId');

  await taskService.deleteTask(workspaceId, boardId, taskId, req.user.id);

  emitTaskChanged(
    {
      workspaceId,
      boardId,
      taskId,
      change: 'deleted',
      actorId: req.user.id,
    },
    getSocketIdFromRequest(req)
  );

  res.status(200).json({
    success: true,
    message: 'Task deleted successfully',
  });
}
