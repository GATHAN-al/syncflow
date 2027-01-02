import { z } from 'zod';

const idSchema = z.string().trim().min(1, 'ID is required').max(64, 'Invalid ID');

export const workspaceActivityParamsSchema = z.object({
  workspaceId: idSchema,
});

export const boardActivityParamsSchema = z.object({
  workspaceId: idSchema,
  boardId: idSchema,
});

export const listActivityQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int('Limit must be an integer')
    .min(1, 'Limit must be at least 1')
    .max(50, 'Limit must be at most 50')
    .default(20),
  cursor: z.string().trim().min(1).max(64).optional(),
});

export type ListActivityQuery = z.infer<typeof listActivityQuerySchema>;
