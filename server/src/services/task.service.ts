import { optionalFilters, or } from '@prisma/orm-postgres/orm-client';
import { db } from '../prisma/db.js';
import { AppError } from '../utils/appError.js';
import {
  buildRebalancedPositions,
  calculatePosition,
  needsRebalance,
} from '../utils/position.js';
import type {
  BoardTaskDto,
  LabelDto,
  PublicUserSummary,
} from './board.service.js';
import type {
  CreateTaskInput,
  ListTasksQuery,
  MoveTaskInput,
  TaskPriority,
  UpdateTaskInput,
} from '../validators/task.validator.js';

export interface CommentDto {
  id: string;
  content: string;
  taskId: string;
  authorId: string;
  createdAt: Date;
  updatedAt: Date;
  author: PublicUserSummary;
}

export interface TaskDetailDto extends BoardTaskDto {
  comments: CommentDto[];
}

export interface MoveTaskResult {
  task: BoardTaskDto;
  rebalanced: boolean;
  tasks: Array<{
    id: string;
    columnId: string;
    position: number;
  }>;
}

async function collectRows<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const rows: T[] = [];
  for await (const row of iterable) {
    rows.push(row);
  }
  return rows;
}

function toPublicUser(
  user: { id: string; name: string; email: string; avatarUrl: string | null } | null
): PublicUserSummary | null {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
  };
}

function sortByPosition<T extends { id: string; position: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
}

async function assertBoardInWorkspace(workspaceId: string, boardId: string) {
  const board = await db.orm.public.Board.where({ id: boardId, workspaceId }).first();
  if (!board) {
    throw AppError.notFound('Board not found in this workspace', 'BOARD_NOT_FOUND');
  }
  return board;
}

async function assertColumnInBoard(boardId: string, columnId: string) {
  const column = await db.orm.public.Column.where({ id: columnId, boardId }).first();
  if (!column) {
    throw AppError.notFound('Column not found in this board', 'COLUMN_NOT_FOUND');
  }
  return column;
}

async function assertAssigneeInWorkspace(workspaceId: string, assigneeId: string): Promise<void> {
  const member = await db.orm.public.WorkspaceMember.select('id')
    .where({ workspaceId, userId: assigneeId })
    .first();

  if (!member) {
    throw AppError.badRequest(
      'Assignee must be a member of this workspace',
      undefined,
      'INVALID_ASSIGNEE'
    );
  }
}

async function assertTaskInBoard(boardId: string, taskId: string) {
  const task = await db.orm.public.Task.where({ id: taskId }).include('column').first();
  if (!task || task.column.boardId !== boardId) {
    throw AppError.notFound('Task not found in this board', 'TASK_NOT_FOUND');
  }
  return task;
}

function mapTaskToDto(
  task: {
    id: string;
    title: string;
    description: string | null;
    position: number;
    priority: TaskPriority;
    dueDate: Date | null;
    columnId: string;
    creatorId: string | null;
    assigneeId: string | null;
    createdAt: Date;
    updatedAt: Date;
    creator: { id: string; name: string; email: string; avatarUrl: string | null } | null;
    assignee: { id: string; name: string; email: string; avatarUrl: string | null } | null;
    labels: Array<{ labelId: string }>;
  },
  labelsById: Map<string, LabelDto>
): BoardTaskDto {
  const taskLabels: LabelDto[] = [];
  for (const rel of task.labels) {
    const label = labelsById.get(rel.labelId);
    if (label) {
      taskLabels.push(label);
    }
  }
  taskLabels.sort((a, b) => a.name.localeCompare(b.name));

  return {
    id: task.id,
    title: task.title,
    description: task.description,
    position: task.position,
    priority: task.priority,
    dueDate: task.dueDate,
    columnId: task.columnId,
    creatorId: task.creatorId,
    assigneeId: task.assigneeId,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    creator: toPublicUser(task.creator),
    assignee: toPublicUser(task.assignee),
    labels: taskLabels,
  };
}

async function hydrateTaskDto(boardId: string, taskId: string): Promise<BoardTaskDto> {
  const [task, boardLabels] = await Promise.all([
    db.orm.public.Task.where({ id: taskId })
      .include('creator')
      .include('assignee')
      .include('labels')
      .first(),
    collectRows(db.orm.public.Label.where({ boardId }).all()),
  ]);

  if (!task) {
    throw AppError.notFound('Task not found in this board', 'TASK_NOT_FOUND');
  }

  const labelsById = new Map<string, LabelDto>(boardLabels.map((l) => [l.id, l]));
  return mapTaskToDto(task, labelsById);
}

export async function createTask(
  workspaceId: string,
  boardId: string,
  columnId: string,
  actorUserId: string,
  input: CreateTaskInput
): Promise<BoardTaskDto> {
  await assertBoardInWorkspace(workspaceId, boardId);
  await assertColumnInBoard(boardId, columnId);

  if (input.assigneeId) {
    await assertAssigneeInWorkspace(workspaceId, input.assigneeId);
  }

  const created = await db.transaction(async (tx) => {
    const existingTasks = await collectRows(
      tx.orm.public.Task.select('id', 'position').where({ columnId }).all()
    );

    const lastPosition =
      existingTasks.length === 0
        ? null
        : existingTasks.reduce(
            (max, t) => (t.position > max ? t.position : max),
            existingTasks[0].position
          );

    const position = calculatePosition(lastPosition, null);

    const task = await tx.orm.public.Task.create({
      title: input.title,
      description: input.description ?? null,
      position,
      priority: input.priority,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      columnId,
      creatorId: actorUserId,
      assigneeId: input.assigneeId ?? null,
    });

    await tx.orm.public.ActivityLog.create({
      action: 'task.created',
      entityType: 'task',
      entityId: task.id,
      workspaceId,
      boardId,
      userId: actorUserId,
      metadata: {
        title: task.title,
        columnId,
        priority: task.priority,
      },
    });

    return task;
  });

  return hydrateTaskDto(boardId, created.id);
}

export async function listTasks(
  workspaceId: string,
  boardId: string,
  query: ListTasksQuery
): Promise<BoardTaskDto[]> {
  await assertBoardInWorkspace(workspaceId, boardId);

  const [boardColumns, boardLabels] = await Promise.all([
    collectRows(db.orm.public.Column.select('id', 'position').where({ boardId }).all()),
    collectRows(db.orm.public.Label.where({ boardId }).all()),
  ]);

  const { search, priority, assigneeId, labelId, columnId } = query;

  if (columnId !== undefined) {
    const belongsToBoard = boardColumns.some((col) => col.id === columnId);
    if (!belongsToBoard) {
      throw AppError.notFound('Column not found in this board', 'COLUMN_NOT_FOUND');
    }
  }

  const targetColumnIds =
    columnId !== undefined ? [columnId] : boardColumns.map((col) => col.id);

  if (targetColumnIds.length === 0) {
    return [];
  }

  const columnOrder = new Map<string, number>(
    boardColumns.map((col) => [col.id, col.position])
  );
  const labelsById = new Map<string, LabelDto>(boardLabels.map((l) => [l.id, l]));

  const rawTasks = await collectRows(
    db.orm.public.Task.where((t) => t.columnId.in(targetColumnIds))
      .with(optionalFilters({ priority, assigneeId }))
      .with(
        (q) =>
          search &&
          q.where((t) =>
            or(t.title.ilike(`%${search}%`), t.description.ilike(`%${search}%`))
          )
      )
      .with((q) => labelId && q.where((t) => t.labels.some({ labelId })))
      .include('creator')
      .include('assignee')
      .include('labels')
      .all()
  );

  return rawTasks
    .sort((a, b) => {
      const colDiff = (columnOrder.get(a.columnId) ?? 0) - (columnOrder.get(b.columnId) ?? 0);
      if (colDiff !== 0) return colDiff;
      return a.position - b.position || a.id.localeCompare(b.id);
    })
    .map((task) => mapTaskToDto(task, labelsById));
}

export async function getTaskDetail(
  workspaceId: string,
  boardId: string,
  taskId: string
): Promise<TaskDetailDto> {
  await assertBoardInWorkspace(workspaceId, boardId);
  await assertTaskInBoard(boardId, taskId);

  const [taskDto, rawComments] = await Promise.all([
    hydrateTaskDto(boardId, taskId),
    collectRows(db.orm.public.Comment.where({ taskId }).include('author').all()),
  ]);

  const comments: CommentDto[] = rawComments
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
    .map((c) => ({
      id: c.id,
      content: c.content,
      taskId: c.taskId,
      authorId: c.authorId,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      author: {
        id: c.author.id,
        name: c.author.name,
        email: c.author.email,
        avatarUrl: c.author.avatarUrl,
      },
    }));

  return {
    ...taskDto,
    comments,
  };
}

export async function updateTask(
  workspaceId: string,
  boardId: string,
  taskId: string,
  actorUserId: string,
  input: UpdateTaskInput
): Promise<BoardTaskDto> {
  await assertBoardInWorkspace(workspaceId, boardId);
  await assertTaskInBoard(boardId, taskId);

  if (typeof input.assigneeId === 'string') {
    await assertAssigneeInWorkspace(workspaceId, input.assigneeId);
  }

  await db.transaction(async (tx) => {
    const updateData: {
      title?: string;
      description?: string | null;
      priority?: TaskPriority;
      dueDate?: Date | null;
      assigneeId?: string | null;
    } = {};

    if (input.title !== undefined) updateData.title = input.title;
    if (input.description !== undefined) updateData.description = input.description;
    if (input.priority !== undefined) updateData.priority = input.priority;
    if (input.dueDate !== undefined) {
      updateData.dueDate = input.dueDate === null ? null : new Date(input.dueDate);
    }
    if (input.assigneeId !== undefined) updateData.assigneeId = input.assigneeId;

    const updated = await tx.orm.public.Task.where({ id: taskId }).updateFirst(updateData);
    if (!updated) {
      throw AppError.notFound('Task not found in this board', 'TASK_NOT_FOUND');
    }

    await tx.orm.public.ActivityLog.create({
      action: 'task.updated',
      entityType: 'task',
      entityId: taskId,
      workspaceId,
      boardId,
      userId: actorUserId,
      metadata: {
        updatedFields: Object.keys(updateData),
      },
    });
  });

  return hydrateTaskDto(boardId, taskId);
}

export async function moveTask(
  workspaceId: string,
  boardId: string,
  taskId: string,
  actorUserId: string,
  input: MoveTaskInput
): Promise<MoveTaskResult> {
  await assertBoardInWorkspace(workspaceId, boardId);
  const existingTask = await assertTaskInBoard(boardId, taskId);
  await assertColumnInBoard(boardId, input.targetColumnId);

  const { targetColumnId } = input;
  const prevTaskId = input.prevTaskId ?? null;
  const nextTaskId = input.nextTaskId ?? null;

  if (prevTaskId === taskId || nextTaskId === taskId) {
    throw AppError.badRequest(
      'prevTaskId and nextTaskId cannot reference the task being moved',
      undefined,
      'INVALID_REORDER_TARGET'
    );
  }

  if (prevTaskId !== null && nextTaskId !== null && prevTaskId === nextTaskId) {
    throw AppError.badRequest(
      'prevTaskId and nextTaskId must be different tasks',
      undefined,
      'INVALID_REORDER_TARGET'
    );
  }

  const txResult = await db.transaction(async (tx) => {
    const targetTasks = sortByPosition(
      await collectRows(
        tx.orm.public.Task.select('id', 'columnId', 'position')
          .where({ columnId: targetColumnId })
          .all()
      )
    );

    const others = targetTasks.filter((t) => t.id !== taskId);

    const prevIndex = prevTaskId === null ? -1 : others.findIndex((t) => t.id === prevTaskId);
    const nextIndex = nextTaskId === null ? -1 : others.findIndex((t) => t.id === nextTaskId);

    if (prevTaskId !== null && prevIndex === -1) {
      throw AppError.notFound(
        'Previous task not found in target column',
        'TASK_NOT_FOUND'
      );
    }

    if (nextTaskId !== null && nextIndex === -1) {
      throw AppError.notFound(
        'Next task not found in target column',
        'TASK_NOT_FOUND'
      );
    }

    let insertIndex: number;

    if (prevTaskId === null && nextTaskId === null) {
      if (others.length > 0) {
        throw AppError.badRequest(
          'At least one of prevTaskId or nextTaskId is required when target column has other tasks',
          undefined,
          'INVALID_REORDER_TARGET'
        );
      }
      insertIndex = 0;
    } else if (prevTaskId === null && nextTaskId !== null) {
      if (nextIndex !== 0) {
        throw AppError.badRequest(
          'nextTaskId must be the first task in target column when prevTaskId is omitted',
          undefined,
          'INVALID_REORDER_ORDER'
        );
      }
      insertIndex = 0;
    } else if (prevTaskId !== null && nextTaskId === null) {
      if (prevIndex !== others.length - 1) {
        throw AppError.badRequest(
          'prevTaskId must be the last task in target column when nextTaskId is omitted',
          undefined,
          'INVALID_REORDER_ORDER'
        );
      }
      insertIndex = others.length;
    } else {
      if (prevIndex >= nextIndex || nextIndex !== prevIndex + 1) {
        throw AppError.badRequest(
          'prevTaskId and nextTaskId must be adjacent tasks in ascending order',
          undefined,
          'INVALID_REORDER_ORDER'
        );
      }
      insertIndex = nextIndex;
    }

    const prevPosition = prevTaskId === null ? null : others[prevIndex].position;
    const nextPosition = nextTaskId === null ? null : others[nextIndex].position;
    const shouldRebalance = needsRebalance(prevPosition, nextPosition);

    let newPosition: number;
    let orderedTasks: Array<{ id: string; columnId: string; position: number }>;

    if (shouldRebalance) {
      const movedStub = {
        id: taskId,
        columnId: targetColumnId,
        position: existingTask.position,
      };
      const reordered = [
        ...others.slice(0, insertIndex),
        movedStub,
        ...others.slice(insertIndex),
      ];
      const rebalancedPositions = buildRebalancedPositions(reordered);
      const positionById = new Map(rebalancedPositions.map((item) => [item.id, item.position]));

      orderedTasks = [];
      for (const item of reordered) {
        const nextPos = positionById.get(item.id)!;
        if (item.id === taskId) {
          await tx.orm.public.Task.where({ id: taskId }).updateFirst({
            columnId: targetColumnId,
            position: nextPos,
          });
        } else if (item.position !== nextPos) {
          await tx.orm.public.Task.where({ id: item.id, columnId: targetColumnId }).updateFirst({
            position: nextPos,
          });
        }
        orderedTasks.push({ id: item.id, columnId: targetColumnId, position: nextPos });
      }

      newPosition = positionById.get(taskId)!;
    } else {
      newPosition = calculatePosition(prevPosition, nextPosition);
      await tx.orm.public.Task.where({ id: taskId }).updateFirst({
        columnId: targetColumnId,
        position: newPosition,
      });

      orderedTasks = sortByPosition([
        ...others,
        { id: taskId, columnId: targetColumnId, position: newPosition },
      ]);
    }

    await tx.orm.public.ActivityLog.create({
      action: 'task.moved',
      entityType: 'task',
      entityId: taskId,
      workspaceId,
      boardId,
      userId: actorUserId,
      metadata: {
        fromColumnId: existingTask.columnId,
        toColumnId: targetColumnId,
        previousPosition: existingTask.position,
        newPosition,
        rebalanced: shouldRebalance,
      },
    });

    return {
      rebalanced: shouldRebalance,
      tasks: orderedTasks,
    };
  });

  const taskDto = await hydrateTaskDto(boardId, taskId);

  return {
    task: taskDto,
    rebalanced: txResult.rebalanced,
    tasks: txResult.tasks,
  };
}

export async function deleteTask(
  workspaceId: string,
  boardId: string,
  taskId: string,
  actorUserId: string
): Promise<void> {
  await assertBoardInWorkspace(workspaceId, boardId);
  const existing = await assertTaskInBoard(boardId, taskId);

  await db.transaction(async (tx) => {
    await tx.orm.public.Task.where({ id: taskId }).deleteFirst();

    await tx.orm.public.ActivityLog.create({
      action: 'task.deleted',
      entityType: 'task',
      entityId: taskId,
      workspaceId,
      boardId,
      userId: actorUserId,
      metadata: {
        title: existing.title,
        columnId: existing.columnId,
      },
    });
  });
}
