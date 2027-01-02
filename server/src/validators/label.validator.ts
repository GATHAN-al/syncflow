import { z } from 'zod';

const idSchema = z.string().trim().min(1, 'ID is required').max(64, 'Invalid ID');

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a valid hex code (#RRGGBB)')
  .transform((value) => value.toLowerCase());

export const boardLabelParamsSchema = z.object({
  workspaceId: idSchema,
  boardId: idSchema,
});

export const labelIdParamsSchema = z.object({
  workspaceId: idSchema,
  boardId: idSchema,
  labelId: idSchema,
});

export const taskLabelBodyParamsSchema = z.object({
  workspaceId: idSchema,
  boardId: idSchema,
  taskId: idSchema,
});

export const taskLabelParamsSchema = z.object({
  workspaceId: idSchema,
  boardId: idSchema,
  taskId: idSchema,
  labelId: idSchema,
});

export const createLabelSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Label name is required')
    .max(32, 'Label name must be at most 32 characters'),
  color: hexColorSchema,
});

export const updateLabelSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Label name is required')
      .max(32, 'Label name must be at most 32 characters')
      .optional(),
    color: hexColorSchema.optional(),
  })
  .refine((data) => data.name !== undefined || data.color !== undefined, {
    message: 'At least one field (name or color) must be provided',
  });

export const attachLabelSchema = z.object({
  labelId: idSchema,
});

export type CreateLabelInput = z.infer<typeof createLabelSchema>;
export type UpdateLabelInput = z.infer<typeof updateLabelSchema>;
export type AttachLabelInput = z.infer<typeof attachLabelSchema>;
