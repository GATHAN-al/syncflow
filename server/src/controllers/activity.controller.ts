import type { Request, Response } from 'express';
import * as activityService from '../services/activity.service.js';
import { AppError } from '../utils/appError.js';
import type { ListActivityQuery } from '../validators/activity.validator.js';

function getRequiredParam(req: Request, key: string): string {
  const source = req.validated?.params ?? req.params;
  const raw = source[key];
  const value = Array.isArray(raw) ? raw[0] : raw;

  if (!value) {
    throw AppError.badRequest(`Missing route parameter: ${key}`, undefined, 'MISSING_PARAM');
  }
  return value;
}

export async function listWorkspaceActivity(req: Request, res: Response): Promise<void> {
  const workspaceId = getRequiredParam(req, 'workspaceId');
  const query = (req.validated?.query ?? { limit: 20 }) as ListActivityQuery;

  const result = await activityService.listWorkspaceActivity(workspaceId, query);

  res.status(200).json({
    success: true,
    data: result,
  });
}

export async function listBoardActivity(req: Request, res: Response): Promise<void> {
  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const query = (req.validated?.query ?? { limit: 20 }) as ListActivityQuery;

  const result = await activityService.listBoardActivity(workspaceId, boardId, query);

  res.status(200).json({
    success: true,
    data: result,
  });
}
