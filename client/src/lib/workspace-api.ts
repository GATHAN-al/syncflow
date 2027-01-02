import { api } from '@/lib/api';
import type { ApiMessageResponse, ApiSuccessResponse } from '@/types/auth';
import type {
  CreatedInviteResult,
  WorkspaceDetail,
  WorkspaceInvite,
  WorkspaceMember,
  WorkspaceRole,
  WorkspaceSummary,
} from '@/types/workspace';

export const workspaceKeys = {
  all: ['workspaces'] as const,
  list: () => [...workspaceKeys.all, 'list'] as const,
  detail: (workspaceId: string) => [...workspaceKeys.all, 'detail', workspaceId] as const,
  invites: (workspaceId: string) => [...workspaceKeys.all, 'invites', workspaceId] as const,
};

export interface CreateWorkspacePayload {
  name: string;
  slug?: string;
  description?: string;
}

export interface UpdateWorkspacePayload {
  name?: string;
  slug?: string;
  description?: string | null;
}

export interface CreateInvitePayload {
  email?: string;
  role: 'ADMIN' | 'MEMBER';
  expiresInHours: number;
}

export async function fetchWorkspaces(): Promise<WorkspaceSummary[]> {
  const res = await api.get<ApiSuccessResponse<{ workspaces: WorkspaceSummary[] }>>(
    '/workspaces'
  );
  return res.data.data.workspaces;
}

export async function fetchWorkspaceDetail(workspaceId: string): Promise<WorkspaceDetail> {
  const res = await api.get<ApiSuccessResponse<{ workspace: WorkspaceDetail }>>(
    `/workspaces/${encodeURIComponent(workspaceId)}`
  );
  return res.data.data.workspace;
}

export async function createWorkspace(
  payload: CreateWorkspacePayload
): Promise<WorkspaceSummary> {
  const res = await api.post<ApiSuccessResponse<{ workspace: WorkspaceSummary }>>(
    '/workspaces',
    payload
  );
  return res.data.data.workspace;
}

export async function updateWorkspace(
  workspaceId: string,
  payload: UpdateWorkspacePayload
): Promise<WorkspaceSummary> {
  const res = await api.patch<ApiSuccessResponse<{ workspace: WorkspaceSummary }>>(
    `/workspaces/${encodeURIComponent(workspaceId)}`,
    payload
  );
  return res.data.data.workspace;
}

export async function deleteWorkspace(workspaceId: string): Promise<string> {
  const res = await api.delete<ApiMessageResponse>(
    `/workspaces/${encodeURIComponent(workspaceId)}`
  );
  return res.data.message;
}

export async function updateMemberRole(
  workspaceId: string,
  memberId: string,
  role: WorkspaceRole
): Promise<WorkspaceMember> {
  const res = await api.patch<ApiSuccessResponse<{ member: WorkspaceMember }>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(memberId)}`,
    { role }
  );
  return res.data.data.member;
}

export async function removeMember(
  workspaceId: string,
  memberId: string
): Promise<string> {
  const res = await api.delete<ApiMessageResponse>(
    `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(memberId)}`
  );
  return res.data.message;
}

export async function fetchPendingInvites(
  workspaceId: string
): Promise<WorkspaceInvite[]> {
  const res = await api.get<ApiSuccessResponse<{ invites: WorkspaceInvite[] }>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/invites`
  );
  return res.data.data.invites;
}

export async function createWorkspaceInvite(
  workspaceId: string,
  payload: CreateInvitePayload
): Promise<CreatedInviteResult> {
  const res = await api.post<ApiSuccessResponse<CreatedInviteResult>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/invites`,
    payload
  );
  return res.data.data;
}

export async function revokeWorkspaceInvite(
  workspaceId: string,
  inviteId: string
): Promise<string> {
  const res = await api.delete<ApiMessageResponse>(
    `/workspaces/${encodeURIComponent(workspaceId)}/invites/${encodeURIComponent(inviteId)}`
  );
  return res.data.message;
}

export function getRoleBadgeVariant(
  role: WorkspaceRole
): 'default' | 'secondary' | 'outline' {
  if (role === 'OWNER') return 'default';
  if (role === 'ADMIN') return 'secondary';
  return 'outline';
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatWorkspaceDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '-';
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
  }).format(parsed);
}

export function formatWorkspaceDateTime(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '-';
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}
