import type { Request, Response } from 'express';
import * as labelService from '../services/label.service.js';
import { AppError } from '../utils/appError.js';
import type {
  AttachLabelInput,
  CreateLabelInput,
  UpdateLabelInput,
} from '../validators/label.validator.js';

function getRequiredParam(req: Request, key: string): string {
  const source = req.validated?.params ?? req.params;
  const raw = source[key];
  const value = Array.isArray(raw) ? raw[0] : raw;

  if (!value) {
    throw AppError.badRequest(`Missing route parameter: ${key}`, undefined, 'MISSING_PARAM');
  }
  return value;
}

export async function createLabel(req: Request, res: Response): Promise<void> {
  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const input = req.body as CreateLabelInput;

  const label = await labelService.createLabel(workspaceId, boardId, input);

  res.status(201).json({
    success: true,
    data: { label },
  });
}

export async function listLabels(req: Request, res: Response): Promise<void> {
  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');

  const labels = await labelService.listLabels(workspaceId, boardId);

  res.status(200).json({
    success: true,
    data: { labels },
  });
}

export async function updateLabel(req: Request, res: Response): Promise<void> {
  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const labelId = getRequiredParam(req, 'labelId');
  const input = req.body as UpdateLabelInput;

  const label = await labelService.updateLabel(workspaceId, boardId, labelId, input);

  res.status(200).json({
    success: true,
    data: { label },
  });
}

export async function deleteLabel(req: Request, res: Response): Promise<void> {
  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const labelId = getRequiredParam(req, 'labelId');

  await labelService.deleteLabel(workspaceId, boardId, labelId);

  res.status(200).json({
    success: true,
    message: 'Label deleted successfully',
  });
}

export async function attachLabelToTask(req: Request, res: Response): Promise<void> {
  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const taskId = getRequiredParam(req, 'taskId');
  const input = req.body as AttachLabelInput;

  const result = await labelService.attachLabelToTask(workspaceId, boardId, taskId, input);

  res.status(201).json({
    success: true,
    data: result,
  });
}

export async function detachLabelFromTask(req: Request, res: Response): Promise<void> {
  const workspaceId = getRequiredParam(req, 'workspaceId');
  const boardId = getRequiredParam(req, 'boardId');
  const taskId = getRequiredParam(req, 'taskId');
  const labelId = getRequiredParam(req, 'labelId');

  await labelService.detachLabelFromTask(workspaceId, boardId, taskId, labelId);

  res.status(200).json({
    success: true,
    message: 'Label detached from task successfully',
  });
}
