import { z } from 'zod';

const idSchema = z.string().trim().min(1, 'ID is required').max(64, 'Invalid ID');

export const taskPrioritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);

const dueDateSchema = z.iso.datetime({
  message: 'dueDate must be a valid ISO datetime string',
});

export const boardTaskParamsSchema = z.object({
  workspaceId: idSchema,
  boardId: idSchema,
});

export const columnTaskParamsSchema = z.object({
  workspaceId: idSchema,
  boardId: idSchema,
  columnId: idSchema,
});

export const taskIdParamsSchema = z.object({
  workspaceId: idSchema,
  boardId: idSchema,
  taskId: idSchema,
});

export const createTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Task title is required')
    .max(160, 'Task title must be at most 160 characters'),
  description: z
    .string()
    .trim()
    .max(5000, 'Description must be at most 5000 characters')
    .nullable()
    .optional(),
  priority: taskPrioritySchema.default('MEDIUM'),
  dueDate: dueDateSchema.nullable().optional(),
  assigneeId: idSchema.nullable().optional(),
});

export const updateTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Task title is required')
      .max(160, 'Task title must be at most 160 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(5000, 'Description must be at most 5000 characters')
      .nullable()
      .optional(),
    priority: taskPrioritySchema.optional(),
    dueDate: dueDateSchema.nullable().optional(),
    assigneeId: idSchema.nullable().optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.description !== undefined ||
      data.priority !== undefined ||
      data.dueDate !== undefined ||
      data.assigneeId !== undefined,
    {
      message: 'At least one field must be provided to update the task',
    }
  );

export const moveTaskSchema = z.object({
  targetColumnId: idSchema,
  prevTaskId: idSchema.nullable().optional(),
  nextTaskId: idSchema.nullable().optional(),
});

export const listTasksQuerySchema = z.object({
  search: z.string().trim().min(1).max(160).optional(),
  priority: taskPrioritySchema.optional(),
  assigneeId: idSchema.optional(),
  labelId: idSchema.optional(),
  columnId: idSchema.optional(),
});

export type TaskPriority = z.infer<typeof taskPrioritySchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type MoveTaskInput = z.infer<typeof moveTaskSchema>;
export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;
