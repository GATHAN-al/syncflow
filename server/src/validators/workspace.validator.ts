import { z } from 'zod';

const idSchema = z.string().trim().min(1, 'ID is required').max(64, 'Invalid ID');

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Slug must be at least 3 characters')
  .max(60, 'Slug must be at most 60 characters')
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug may only contain lowercase letters, numbers, and single hyphens'
  );

export const workspaceIdParamsSchema = z.object({
  workspaceId: idSchema,
});

export const workspaceMemberParamsSchema = z.object({
  workspaceId: idSchema,
  memberId: idSchema,
});

export const workspaceInviteParamsSchema = z.object({
  workspaceId: idSchema,
  inviteId: idSchema,
});

export const createWorkspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Workspace name must be at least 2 characters')
    .max(80, 'Workspace name must be at most 80 characters'),
  slug: slugSchema.optional(),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be at most 500 characters')
    .optional(),
});

export const updateWorkspaceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Workspace name must be at least 2 characters')
      .max(80, 'Workspace name must be at most 80 characters')
      .optional(),
    slug: slugSchema.optional(),
    description: z
      .string()
      .trim()
      .max(500, 'Description must be at most 500 characters')
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined || data.slug !== undefined || data.description !== undefined,
    {
      message: 'At least one field (name, slug, or description) must be provided',
    }
  );

export const updateMemberRoleSchema = z.object({
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER']),
});

export const createInviteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Invalid email address')).optional(),
  role: z.enum(['ADMIN', 'MEMBER']).default('MEMBER'),
  expiresInHours: z
    .number()
    .int('Expiration must be an integer')
    .min(1, 'Expiration must be at least 1 hour')
    .max(168, 'Expiration cannot exceed 168 hours (7 days)')
    .default(72),
});

export const acceptInviteSchema = z.object({
  token: z
    .string()
    .trim()
    .min(16, 'Invalid invite token')
    .max(256, 'Invalid invite token'),
});

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type CreateInviteInput = z.infer<typeof createInviteSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
