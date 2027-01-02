import type { Request, Response } from 'express';
import {
  emitBoardChanged,
  emitColumnChanged,
  getSocketIdFromRequest,
} from '../realtime/socket.js';
import * as boardService from '../services/board.service.js';
import { AppError } from '../utils/appError.js';
import type {
  CreateBoardInput,
  CreateColumnInput,
  ReorderColumnInput,
  UpdateBoardInput,
  UpdateColumnInput,
} from '../validators/board.validator.js';

function getRequiredParam(req: Request, key: string): string {
  const source = req.validated?.params ?? req.params;
  const raw = source[key];
  const value = Array.isArray(raw) ? raw[0] : raw;

  if (!value) {
    throw AppError.badRequest(`Missing route parameter: ${key}`, undefined, 'MISSING_PARAM');
  }
  return value;
}

export async function createBoard(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const input = req.body as CreateBoardInput;
  const board = await boardService.createBoard(workspaceId, req.user.id, input);

  emitBoardChanged(
    {
      workspaceId,
      boardId: board.id,
      change: 'created',
      actorId: req.user.id,
    },
    getSocketIdFromRequest(req)
  );

  res.status(201).json({
    success: true,
    data: { board },
  });
}

export async function listBoards(req: Request, res: Response): Promise<void> {
  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boards = await boardService.listBoards(workspaceId);

  res.status(200).json({
    success: true,
    data: { boards },
  });
}

export async function getBoardDetail(req: Request, res: Response): Promise<void> {
  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const board = await boardService.getBoardDetail(workspaceId, boardId);

  res.status(200).json({
    success: true,
    data: { board },
  });
}

export async function updateBoard(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const input = req.body as UpdateBoardInput;
  const board = await boardService.updateBoard(workspaceId, boardId, req.user.id, input);

  emitBoardChanged(
    {
      workspaceId,
      boardId: board.id,
      change: 'updated',
      actorId: req.user.id,
    },
    getSocketIdFromRequest(req)
  );

  res.status(200).json({
    success: true,
    data: { board },
  });
}

export async function deleteBoard(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  await boardService.deleteBoard(workspaceId, boardId, req.user.id);

  emitBoardChanged(
    {
      workspaceId,
      boardId,
      change: 'deleted',
      actorId: req.user.id,
    },
    getSocketIdFromRequest(req)
  );

  res.status(200).json({
    success: true,
    message: 'Board deleted successfully',
  });
}

export async function createColumn(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const input = req.body as CreateColumnInput;
  const column = await boardService.createColumn(workspaceId, boardId, req.user.id, input);

  emitColumnChanged(
    {
      workspaceId,
      boardId,
      columnId: column.id,
      change: 'created',
      actorId: req.user.id,
    },
    getSocketIdFromRequest(req)
  );

  res.status(201).json({
    success: true,
    data: { column },
  });
}

export async function updateColumn(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const columnId = getRequiredParam(req, 'columnId');
  const input = req.body as UpdateColumnInput;
  const column = await boardService.updateColumn(
    workspaceId,
    boardId,
    columnId,
    req.user.id,
    input
  );

  emitColumnChanged(
    {
      workspaceId,
      boardId,
      columnId: column.id,
      change: 'updated',
      actorId: req.user.id,
    },
    getSocketIdFromRequest(req)
  );

  res.status(200).json({
    success: true,
    data: { column },
  });
}

export async function reorderColumn(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const columnId = getRequiredParam(req, 'columnId');
  const input = req.body as ReorderColumnInput;
  const result = await boardService.reorderColumn(
    workspaceId,
    boardId,
    columnId,
    req.user.id,
    input
  );

  emitColumnChanged(
    {
      workspaceId,
      boardId,
      columnId: result.column.id,
      change: 'reordered',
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

export async function deleteColumn(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const columnId = getRequiredParam(req, 'columnId');
  await boardService.deleteColumn(workspaceId, boardId, columnId, req.user.id);

  emitColumnChanged(
    {
      workspaceId,
      boardId,
      columnId,
      change: 'deleted',
      actorId: req.user.id,
    },
    getSocketIdFromRequest(req)
  );

  res.status(200).json({
    success: true,
    message: 'Column deleted successfully',
  });
}
