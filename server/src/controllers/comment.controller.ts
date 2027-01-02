import type { Request, Response } from 'express';
import { emitCommentChanged, getSocketIdFromRequest } from '../realtime/socket.js';
import * as commentService from '../services/comment.service.js';
import { AppError } from '../utils/appError.js';
import type {
  CreateCommentInput,
  UpdateCommentInput,
} from '../validators/comment.validator.js';

function getRequiredParam(req: Request, key: string): string {
  const source = req.validated?.params ?? req.params;
  const raw = source[key];
  const value = Array.isArray(raw) ? raw[0] : raw;

  if (!value) {
    throw AppError.badRequest(`Missing route parameter: ${key}`, undefined, 'MISSING_PARAM');
  }
  return value;
}

export async function createComment(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const taskId = getRequiredParam(req, 'taskId');
  const input = req.body as CreateCommentInput;

  const comment = await commentService.createComment(
    workspaceId,
    boardId,
    taskId,
    req.user.id,
    input
  );

  emitCommentChanged(
    {
      workspaceId,
      boardId,
      taskId,
      commentId: comment.id,
      change: 'created',
      actorId: req.user.id,
    },
    getSocketIdFromRequest(req)
  );

  res.status(201).json({
    success: true,
    data: { comment },
  });
}

export async function listComments(req: Request, res: Response): Promise<void> {
  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const taskId = getRequiredParam(req, 'taskId');

  const comments = await commentService.listComments(workspaceId, boardId, taskId);

  res.status(200).json({
    success: true,
    data: { comments },
  });
}

export async function updateComment(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const taskId = getRequiredParam(req, 'taskId');
  const commentId = getRequiredParam(req, 'commentId');
  const input = req.body as UpdateCommentInput;

  const comment = await commentService.updateComment(
    workspaceId,
    boardId,
    taskId,
    commentId,
    req.user.id,
    input
  );

  emitCommentChanged(
    {
      workspaceId,
      boardId,
      taskId,
      commentId: comment.id,
      change: 'updated',
      actorId: req.user.id,
    },
    getSocketIdFromRequest(req)
  );

  res.status(200).json({
    success: true,
    data: { comment },
  });
}

export async function deleteComment(req: Request, res: Response): Promise<void> {
  if (!req.workspaceMember) {
    throw AppError.forbidden('Workspace membership context missing', 'WORKSPACE_ACCESS_DENIED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const taskId = getRequiredParam(req, 'taskId');
  const commentId = getRequiredParam(req, 'commentId');

  await commentService.deleteComment(workspaceId, boardId, taskId, commentId, {
    userId: req.workspaceMember.userId,
    role: req.workspaceMember.role,
  });

  emitCommentChanged(
    {
      workspaceId,
      boardId,
      taskId,
      commentId,
      change: 'deleted',
      actorId: req.workspaceMember.userId,
    },
    getSocketIdFromRequest(req)
  );

  res.status(200).json({
    success: true,
    message: 'Comment deleted successfully',
  });
}
