import { z } from 'zod';

const idSchema = z.string().trim().min(1, 'ID is required').max(64, 'Invalid ID');

export const taskCommentParamsSchema = z.object({
  workspaceId: idSchema,
  boardId: idSchema,
  taskId: idSchema,
});

export const commentIdParamsSchema = z.object({
  workspaceId: idSchema,
  boardId: idSchema,
  taskId: idSchema,
  commentId: idSchema,
});

export const createCommentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Comment content is required')
    .max(5000, 'Comment content must be at most 5000 characters'),
});

export const updateCommentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Comment content is required')
    .max(5000, 'Comment content must be at most 5000 characters'),
});

export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type UpdateCommentInput = z.infer<typeof updateCommentSchema>;
