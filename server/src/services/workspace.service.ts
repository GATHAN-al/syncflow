import crypto from 'node:crypto';
import { db } from '../prisma/db.js';
import type { WorkspaceRole } from '../types/express.js';
import { AppError } from '../utils/appError.js';
import { hashToken } from '../utils/hash.js';
import { appendSlugSuffix, slugifyWorkspaceName } from '../utils/slug.js';
import type {
  AcceptInviteInput,
  CreateInviteInput,
  CreateWorkspaceInput,
  UpdateMemberRoleInput,
  UpdateWorkspaceInput,
} from '../validators/workspace.validator.js';

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  role: WorkspaceRole;
  joinedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceMemberDto {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  joinedAt: Date;
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
  };
}

export interface WorkspaceDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  myRole: WorkspaceRole;
  members: WorkspaceMemberDto[];
}

export interface WorkspaceInviteDto {
  id: string;
  workspaceId: string;
  email: string | null;
  role: WorkspaceRole;
  expiresAt: Date;
  createdAt: Date;
  isExpired: boolean;
  invitedBy: {
    id: string;
    name: string;
    email: string;
  };
}

export interface CreatedInviteResult {
  invite: WorkspaceInviteDto;
  inviteToken: string;
  invitePath: string;
}

async function collectRows<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const rows: T[] = [];
  for await (const row of iterable) {
    rows.push(row);
  }
  return rows;
}

async function resolveUniqueSlug(name: string, requestedSlug?: string): Promise<string> {
  if (requestedSlug) {
    const existing = await db.orm.public.Workspace.select('id')
      .where({ slug: requestedSlug })
      .first();

    if (existing) {
      throw AppError.conflict('Workspace slug is already in use', 'SLUG_ALREADY_EXISTS');
    }
    return requestedSlug;
  }

  const baseSlug = slugifyWorkspaceName(name);
  let candidate = baseSlug;

  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await db.orm.public.Workspace.select('id')
      .where({ slug: candidate })
      .first();

    if (!existing) {
      return candidate;
    }
    candidate = appendSlugSuffix(baseSlug);
  }

  return appendSlugSuffix(`${baseSlug}-${Date.now().toString(36)}`);
}

export async function createWorkspace(
  userId: string,
  input: CreateWorkspaceInput
): Promise<WorkspaceSummary> {
  const slug = await resolveUniqueSlug(input.name, input.slug);

  return db.transaction(async (tx) => {
    const workspace = await tx.orm.public.Workspace.create({
      name: input.name,
      slug,
      description: input.description ?? null,
    });

    const membership = await tx.orm.public.WorkspaceMember.create({
      workspaceId: workspace.id,
      userId,
      role: 'OWNER',
    });

    await tx.orm.public.ActivityLog.create({
      action: 'workspace.created',
      entityType: 'workspace',
      entityId: workspace.id,
      workspaceId: workspace.id,
      userId,
      metadata: {
        name: workspace.name,
        slug: workspace.slug,
      },
    });

    return {
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      description: workspace.description,
      role: membership.role,
      joinedAt: membership.joinedAt,
      createdAt: workspace.createdAt,
      updatedAt: workspace.updatedAt,
    };
  });
}

export async function listUserWorkspaces(userId: string): Promise<WorkspaceSummary[]> {
  const memberships = await collectRows(
    db.orm.public.WorkspaceMember.where({ userId }).include('workspace').all()
  );

  return memberships
    .sort((a, b) => b.joinedAt.getTime() - a.joinedAt.getTime())
    .map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      slug: m.workspace.slug,
      description: m.workspace.description,
      role: m.role,
      joinedAt: m.joinedAt,
      createdAt: m.workspace.createdAt,
      updatedAt: m.workspace.updatedAt,
    }));
}

export async function getWorkspaceDetail(
  workspaceId: string,
  myRole: WorkspaceRole
): Promise<WorkspaceDetail> {
  const workspace = await db.orm.public.Workspace.where({ id: workspaceId }).first();
  if (!workspace) {
    throw AppError.notFound('Workspace not found', 'WORKSPACE_NOT_FOUND');
  }

  const rawMembers = await collectRows(
    db.orm.public.WorkspaceMember.where({ workspaceId }).include('user').all()
  );

  const members: WorkspaceMemberDto[] = rawMembers
    .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime())
    .map((m) => ({
      id: m.id,
      workspaceId: m.workspaceId,
      userId: m.userId,
      role: m.role,
      joinedAt: m.joinedAt,
      user: {
        id: m.user.id,
        name: m.user.name,
        email: m.user.email,
        avatarUrl: m.user.avatarUrl,
      },
    }));

  return {
    id: workspace.id,
    name: workspace.name,
    slug: workspace.slug,
    description: workspace.description,
    createdAt: workspace.createdAt,
    updatedAt: workspace.updatedAt,
    myRole,
    members,
  };
}

export async function updateWorkspace(
  workspaceId: string,
  actorUserId: string,
  input: UpdateWorkspaceInput
) {
  const existing = await db.orm.public.Workspace.where({ id: workspaceId }).first();
  if (!existing) {
    throw AppError.notFound('Workspace not found', 'WORKSPACE_NOT_FOUND');
  }

  if (input.slug && input.slug !== existing.slug) {
    const slugTaken = await db.orm.public.Workspace.select('id')
      .where({ slug: input.slug })
      .first();

    if (slugTaken) {
      throw AppError.conflict('Workspace slug is already in use', 'SLUG_ALREADY_EXISTS');
    }
  }

  return db.transaction(async (tx) => {
    const updateData: {
      name?: string;
      slug?: string;
      description?: string | null;
    } = {};

    if (input.name !== undefined) updateData.name = input.name;
    if (input.slug !== undefined) updateData.slug = input.slug;
    if (input.description !== undefined) updateData.description = input.description;

    const updated = await tx.orm.public.Workspace.where({ id: workspaceId }).updateFirst(
      updateData
    );

    if (!updated) {
      throw AppError.notFound('Workspace not found', 'WORKSPACE_NOT_FOUND');
    }

    await tx.orm.public.ActivityLog.create({
      action: 'workspace.updated',
      entityType: 'workspace',
      entityId: workspaceId,
      workspaceId,
      userId: actorUserId,
      metadata: {
        updatedFields: Object.keys(updateData),
      },
    });

    return updated;
  });
}

export async function deleteWorkspace(workspaceId: string): Promise<void> {
  const deleted = await db.orm.public.Workspace.where({ id: workspaceId }).deleteFirst();
  if (!deleted) {
    throw AppError.notFound('Workspace not found', 'WORKSPACE_NOT_FOUND');
  }
}

export async function updateMemberRole(
  workspaceId: string,
  memberId: string,
  actor: { userId: string; role: WorkspaceRole },
  input: UpdateMemberRoleInput
): Promise<WorkspaceMemberDto> {
  const target = await db.orm.public.WorkspaceMember.where({ id: memberId, workspaceId })
    .include('user')
    .first();

  if (!target) {
    throw AppError.notFound('Workspace member not found', 'MEMBER_NOT_FOUND');
  }

  if (input.role === 'OWNER' && actor.role !== 'OWNER') {
    throw AppError.forbidden('Only an OWNER can promote a member to OWNER', 'INSUFFICIENT_ROLE');
  }

  if (actor.role === 'ADMIN' && (target.role === 'OWNER' || target.role === 'ADMIN')) {
    throw AppError.forbidden(
      'Admins cannot modify the role of an OWNER or another ADMIN',
      'INSUFFICIENT_ROLE'
    );
  }

  if (target.role === input.role) {
    return {
      id: target.id,
      workspaceId: target.workspaceId,
      userId: target.userId,
      role: target.role,
      joinedAt: target.joinedAt,
      user: {
        id: target.user.id,
        name: target.user.name,
        email: target.user.email,
        avatarUrl: target.user.avatarUrl,
      },
    };
  }

  const updated = await db.transaction(async (tx) => {
    if (target.role === 'OWNER' && input.role !== 'OWNER') {
      const owners = await collectRows(
        tx.orm.public.WorkspaceMember.select('id')
          .where({ workspaceId, role: 'OWNER' })
          .all()
      );

      if (owners.length <= 1) {
        throw AppError.badRequest(
          'Cannot demote the last OWNER. Promote another member to OWNER first.',
          undefined,
          'LAST_OWNER_CANNOT_BE_DEMOTED'
        );
      }
    }

    const row = await tx.orm.public.WorkspaceMember.where({ id: memberId, workspaceId }).updateFirst(
      { role: input.role }
    );

    if (!row) {
      throw AppError.notFound('Workspace member not found', 'MEMBER_NOT_FOUND');
    }

    await tx.orm.public.ActivityLog.create({
      action: 'member.role_updated',
      entityType: 'workspace_member',
      entityId: memberId,
      workspaceId,
      userId: actor.userId,
      metadata: {
        targetUserId: target.userId,
        previousRole: target.role,
        newRole: input.role,
      },
    });

    return row;
  });

  return {
    id: updated.id,
    workspaceId: updated.workspaceId,
    userId: updated.userId,
    role: updated.role,
    joinedAt: updated.joinedAt,
    user: {
      id: target.user.id,
      name: target.user.name,
      email: target.user.email,
      avatarUrl: target.user.avatarUrl,
    },
  };
}

export async function removeMember(
  workspaceId: string,
  memberId: string,
  actor: { userId: string; role: WorkspaceRole }
): Promise<{ leftSelf: boolean }> {
  const target = await db.orm.public.WorkspaceMember.where({ id: memberId, workspaceId }).first();
  if (!target) {
    throw AppError.notFound('Workspace member not found', 'MEMBER_NOT_FOUND');
  }

  const isSelf = target.userId === actor.userId;

  if (!isSelf) {
    if (actor.role === 'MEMBER') {
      throw AppError.forbidden('You do not have permission to remove members', 'INSUFFICIENT_ROLE');
    }
    if (actor.role === 'ADMIN' && (target.role === 'OWNER' || target.role === 'ADMIN')) {
      throw AppError.forbidden(
        'Admins cannot remove an OWNER or another ADMIN',
        'INSUFFICIENT_ROLE'
      );
    }
  }

  await db.transaction(async (tx) => {
    if (target.role === 'OWNER') {
      const owners = await collectRows(
        tx.orm.public.WorkspaceMember.select('id')
          .where({ workspaceId, role: 'OWNER' })
          .all()
      );

      if (owners.length <= 1) {
        throw AppError.badRequest(
          'Cannot remove the last OWNER. Transfer ownership or delete the workspace instead.',
          undefined,
          'LAST_OWNER_CANNOT_LEAVE'
        );
      }
    }

    await tx.orm.public.WorkspaceMember.where({ id: memberId, workspaceId }).deleteFirst();

    await tx.orm.public.ActivityLog.create({
      action: isSelf ? 'member.left' : 'member.removed',
      entityType: 'workspace_member',
      entityId: memberId,
      workspaceId,
      userId: actor.userId,
      metadata: {
        targetUserId: target.userId,
        targetRole: target.role,
      },
    });
  });

  return { leftSelf: isSelf };
}

export async function createInvite(
  workspaceId: string,
  actorUserId: string,
  input: CreateInviteInput
): Promise<CreatedInviteResult> {
  if (input.email) {
    const existingUser = await db.orm.public.User.select('id')
      .where({ email: input.email })
      .first();

    if (existingUser) {
      const existingMember = await db.orm.public.WorkspaceMember.select('id')
        .where({ workspaceId, userId: existingUser.id })
        .first();

      if (existingMember) {
        throw AppError.conflict(
          'This user is already a member of the workspace',
          'ALREADY_A_MEMBER'
        );
      }
    }
  }

  const inviter = await db.orm.public.User.select('id', 'name', 'email')
    .where({ id: actorUserId })
    .first();

  if (!inviter) {
    throw AppError.unauthorized('User account not found', 'USER_NOT_FOUND');
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + input.expiresInHours * 60 * 60 * 1000);

  const invite = await db.transaction(async (tx) => {
    const created = await tx.orm.public.WorkspaceInvite.create({
      workspaceId,
      email: input.email ?? null,
      role: input.role,
      tokenHash,
      invitedById: actorUserId,
      expiresAt,
    });

    await tx.orm.public.ActivityLog.create({
      action: 'invite.created',
      entityType: 'workspace_invite',
      entityId: created.id,
      workspaceId,
      userId: actorUserId,
      metadata: {
        email: created.email,
        role: created.role,
        expiresAt: created.expiresAt.toISOString(),
      },
    });

    return created;
  });

  return {
    invite: {
      id: invite.id,
      workspaceId: invite.workspaceId,
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expiresAt,
      createdAt: invite.createdAt,
      isExpired: false,
      invitedBy: {
        id: inviter.id,
        name: inviter.name,
        email: inviter.email,
      },
    },
    inviteToken: rawToken,
    invitePath: `/invites/accept?token=${rawToken}`,
  };
}

export async function listPendingInvites(workspaceId: string): Promise<WorkspaceInviteDto[]> {
  const invites = await collectRows(
    db.orm.public.WorkspaceInvite.where((inv) => inv.workspaceId.eq(workspaceId))
      .where((inv) => inv.acceptedAt.isNull())
      .include('invitedBy')
      .all()
  );

  const now = Date.now();

  return invites
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map((inv) => ({
      id: inv.id,
      workspaceId: inv.workspaceId,
      email: inv.email,
      role: inv.role,
      expiresAt: inv.expiresAt,
      createdAt: inv.createdAt,
      isExpired: inv.expiresAt.getTime() <= now,
      invitedBy: {
        id: inv.invitedBy.id,
        name: inv.invitedBy.name,
        email: inv.invitedBy.email,
      },
    }));
}

export async function revokeInvite(
  workspaceId: string,
  inviteId: string,
  actorUserId: string
): Promise<void> {
  const invite = await db.orm.public.WorkspaceInvite.where({ id: inviteId, workspaceId }).first();

  if (!invite) {
    throw AppError.notFound('Invite not found', 'INVITE_NOT_FOUND');
  }

  if (invite.acceptedAt !== null) {
    throw AppError.badRequest(
      'Cannot revoke an invite that has already been accepted',
      undefined,
      'INVITE_ALREADY_ACCEPTED'
    );
  }

  await db.transaction(async (tx) => {
    await tx.orm.public.WorkspaceInvite.where({ id: inviteId, workspaceId }).deleteFirst();

    await tx.orm.public.ActivityLog.create({
      action: 'invite.revoked',
      entityType: 'workspace_invite',
      entityId: inviteId,
      workspaceId,
      userId: actorUserId,
      metadata: {
        email: invite.email,
        role: invite.role,
      },
    });
  });
}

export async function acceptInvite(
  userId: string,
  input: AcceptInviteInput
): Promise<WorkspaceSummary> {
  const tokenHash = hashToken(input.token);

  const invite = await db.orm.public.WorkspaceInvite.where({ tokenHash })
    .include('workspace')
    .first();

  if (!invite) {
    throw AppError.notFound('Invalid invite token', 'INVALID_INVITE_TOKEN');
  }

  if (invite.acceptedAt !== null) {
    throw AppError.conflict('This invite has already been accepted', 'INVITE_ALREADY_ACCEPTED');
  }

  if (invite.expiresAt.getTime() <= Date.now()) {
    throw AppError.badRequest('This invite has expired', undefined, 'INVITE_EXPIRED');
  }

  const user = await db.orm.public.User.select('id', 'email').where({ id: userId }).first();
  if (!user) {
    throw AppError.unauthorized('User account not found', 'USER_NOT_FOUND');
  }

  if (invite.email && invite.email.toLowerCase() !== user.email.toLowerCase()) {
    throw AppError.forbidden(
      'This invite was issued for a different email address',
      'INVITE_EMAIL_MISMATCH'
    );
  }

  const existingMember = await db.orm.public.WorkspaceMember.select('id')
    .where({ workspaceId: invite.workspaceId, userId })
    .first();

  if (existingMember) {
    throw AppError.conflict(
      'You are already a member of this workspace',
      'ALREADY_A_MEMBER'
    );
  }

  const now = new Date();

  const membership = await db.transaction(async (tx) => {
    const claimed = await tx.orm.public.WorkspaceInvite.where((inv) => inv.id.eq(invite.id))
      .where((inv) => inv.acceptedAt.isNull())
      .updateAndCount({ acceptedAt: now });

    if (claimed === 0) {
      throw AppError.conflict('This invite has already been accepted', 'INVITE_ALREADY_ACCEPTED');
    }

    const createdMember = await tx.orm.public.WorkspaceMember.create({
      workspaceId: invite.workspaceId,
      userId,
      role: invite.role,
    });

    await tx.orm.public.ActivityLog.create({
      action: 'invite.accepted',
      entityType: 'workspace_invite',
      entityId: invite.id,
      workspaceId: invite.workspaceId,
      userId,
      metadata: {
        role: invite.role,
      },
    });

    return createdMember;
  });

  return {
    id: invite.workspace.id,
    name: invite.workspace.name,
    slug: invite.workspace.slug,
    description: invite.workspace.description,
    role: membership.role,
    joinedAt: membership.joinedAt,
    createdAt: invite.workspace.createdAt,
    updatedAt: invite.workspace.updatedAt,
  };
}
