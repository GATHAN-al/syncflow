import { z } from 'zod';

const idSchema = z.string().trim().min(1, 'ID is required').max(64, 'Invalid ID');

export const boardWorkspaceParamsSchema = z.object({
  workspaceId: idSchema,
});

export const boardIdParamsSchema = z.object({
  workspaceId: idSchema,
  boardId: idSchema,
});

export const columnIdParamsSchema = z.object({
  workspaceId: idSchema,
  boardId: idSchema,
  columnId: idSchema,
});

export const createBoardSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Board title must be at least 2 characters')
    .max(100, 'Board title must be at most 100 characters'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be at most 500 characters')
    .optional(),
});

export const updateBoardSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Board title must be at least 2 characters')
      .max(100, 'Board title must be at most 100 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, 'Description must be at most 500 characters')
      .nullable()
      .optional(),
  })
  .refine(
    (data) => data.title !== undefined || data.description !== undefined,
    {
      message: 'At least one field (title or description) must be provided',
    }
  );

export const createColumnSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Column title is required')
    .max(80, 'Column title must be at most 80 characters'),
});

export const updateColumnSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Column title is required')
    .max(80, 'Column title must be at most 80 characters'),
});

export const reorderColumnSchema = z.object({
  prevColumnId: idSchema.nullable().optional(),
  nextColumnId: idSchema.nullable().optional(),
});

export type CreateBoardInput = z.infer<typeof createBoardSchema>;
export type UpdateBoardInput = z.infer<typeof updateBoardSchema>;
export type CreateColumnInput = z.infer<typeof createColumnSchema>;
export type UpdateColumnInput = z.infer<typeof updateColumnSchema>;
export type ReorderColumnInput = z.infer<typeof reorderColumnSchema>;
