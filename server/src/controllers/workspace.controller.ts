import type { Request, Response } from 'express';
import { emitWorkspaceChanged, getSocketIdFromRequest } from '../realtime/socket.js';
import * as workspaceService from '../services/workspace.service.js';
import { AppError } from '../utils/appError.js';
import type {
  AcceptInviteInput,
  CreateInviteInput,
  CreateWorkspaceInput,
  UpdateMemberRoleInput,
  UpdateWorkspaceInput,
} from '../validators/workspace.validator.js';

function getRequiredParam(req: Request, key: string): string {
  const source = req.validated?.params ?? req.params;
  const raw = source[key];
  const value = Array.isArray(raw) ? raw[0] : raw;

  if (!value) {
    throw AppError.badRequest(`Missing route parameter: ${key}`, undefined, 'MISSING_PARAM');
  }
  return value;
}

export async function createWorkspace(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const input = req.body as CreateWorkspaceInput;
  const workspace = await workspaceService.createWorkspace(req.user.id, input);

  res.status(201).json({
    success: true,
    data: { workspace },
  });
}

export async function listWorkspaces(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaces = await workspaceService.listUserWorkspaces(req.user.id);

  res.status(200).json({
    success: true,
    data: { workspaces },
  });
}

export async function getWorkspace(req: Request, res: Response): Promise<void> {
  if (!req.workspaceMember) {
    throw AppError.forbidden('Workspace membership context missing', 'WORKSPACE_ACCESS_DENIED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const workspace = await workspaceService.getWorkspaceDetail(
    workspaceId,
    req.workspaceMember.role
  );

  res.status(200).json({
    success: true,
    data: { workspace },
  });
}

export async function updateWorkspace(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const input = req.body as UpdateWorkspaceInput;
  const workspace = await workspaceService.updateWorkspace(workspaceId, req.user.id, input);

  emitWorkspaceChanged(
    {
      workspaceId,
      change: 'updated',
      actorId: req.user.id,
    },
    getSocketIdFromRequest(req)
  );

  res.status(200).json({
    success: true,
    data: { workspace },
  });
}

export async function deleteWorkspace(req: Request, res: Response): Promise<void> {
  const workspaceId = getRequiredParam(req, 'workspaceId');
  await workspaceService.deleteWorkspace(workspaceId);

  emitWorkspaceChanged(
    {
      workspaceId,
      change: 'deleted',
      actorId: req.user?.id ?? null,
    },
    getSocketIdFromRequest(req)
  );

  res.status(200).json({
    success: true,
    message: 'Workspace deleted successfully',
  });
}

export async function updateMemberRole(req: Request, res: Response): Promise<void> {
  if (!req.workspaceMember) {
    throw AppError.forbidden('Workspace membership context missing', 'WORKSPACE_ACCESS_DENIED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const memberId = getRequiredParam(req, 'memberId');
  const input = req.body as UpdateMemberRoleInput;

  const member = await workspaceService.updateMemberRole(
    workspaceId,
    memberId,
    { userId: req.workspaceMember.userId, role: req.workspaceMember.role },
    input
  );

  emitWorkspaceChanged(
    {
      workspaceId,
      change: 'member_updated',
      actorId: req.workspaceMember.userId,
    },
    getSocketIdFromRequest(req)
  );

  res.status(200).json({
    success: true,
    data: { member },
  });
}

export async function removeMember(req: Request, res: Response): Promise<void> {
  if (!req.workspaceMember) {
    throw AppError.forbidden('Workspace membership context missing', 'WORKSPACE_ACCESS_DENIED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const memberId = getRequiredParam(req, 'memberId');

  const result = await workspaceService.removeMember(workspaceId, memberId, {
    userId: req.workspaceMember.userId,
    role: req.workspaceMember.role,
  });

  emitWorkspaceChanged(
    {
      workspaceId,
      change: 'member_removed',
      actorId: req.workspaceMember.userId,
    },
    getSocketIdFromRequest(req)
  );

  res.status(200).json({
    success: true,
    message: result.leftSelf
      ? 'You have left the workspace'
      : 'Member removed from workspace',
  });
}

export async function createInvite(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const input = req.body as CreateInviteInput;
  const result = await workspaceService.createInvite(workspaceId, req.user.id, input);

  emitWorkspaceChanged(
    {
      workspaceId,
      change: 'invite_changed',
      actorId: req.user.id,
    },
    getSocketIdFromRequest(req)
  );

  res.status(201).json({
    success: true,
    data: result,
  });
}

export async function listPendingInvites(req: Request, res: Response): Promise<void> {
  const workspaceId = getRequiredParam(req, 'workspaceId');
  const invites = await workspaceService.listPendingInvites(workspaceId);

  res.status(200).json({
    success: true,
    data: { invites },
  });
}

export async function revokeInvite(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const workspaceId = getRequiredParam(req, 'workspaceId');
  const inviteId = getRequiredParam(req, 'inviteId');
  await workspaceService.revokeInvite(workspaceId, inviteId, req.user.id);

  emitWorkspaceChanged(
    {
      workspaceId,
      change: 'invite_changed',
      actorId: req.user.id,
    },
    getSocketIdFromRequest(req)
  );

  res.status(200).json({
    success: true,
    message: 'Invite revoked successfully',
  });
}

export async function acceptInvite(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const input = req.body as AcceptInviteInput;
  const workspace = await workspaceService.acceptInvite(req.user.id, input);

  emitWorkspaceChanged(
    {
      workspaceId: workspace.id,
      change: 'member_updated',
      actorId: req.user.id,
    },
    getSocketIdFromRequest(req)
  );

  res.status(200).json({
    success: true,
    data: { workspace },
  });
}
