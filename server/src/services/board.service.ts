import { db } from '../prisma/db.js';
import { AppError } from '../utils/appError.js';
import {
  buildRebalancedPositions,
  calculatePosition,
  needsRebalance,
  POSITION_GAP,
} from '../utils/position.js';
import type {
  CreateBoardInput,
  CreateColumnInput,
  ReorderColumnInput,
  UpdateBoardInput,
  UpdateColumnInput,
} from '../validators/board.validator.js';

type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface PublicUserSummary {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
}

export interface LabelDto {
  id: string;
  name: string;
  color: string;
  boardId: string;
}

export interface BoardTaskDto {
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
  creator: PublicUserSummary | null;
  assignee: PublicUserSummary | null;
  labels: LabelDto[];
}

export interface ColumnDto {
  id: string;
  title: string;
  position: number;
  boardId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ColumnWithTasksDto extends ColumnDto {
  tasks: BoardTaskDto[];
}

export interface BoardSummaryDto {
  id: string;
  title: string;
  description: string | null;
  workspaceId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface BoardWithColumnsDto extends BoardSummaryDto {
  columns: ColumnDto[];
}

export interface BoardDetailDto extends BoardSummaryDto {
  columns: ColumnWithTasksDto[];
  labels: LabelDto[];
}

export interface ReorderColumnResult {
  column: ColumnDto;
  rebalanced: boolean;
  columns: ColumnDto[];
}

const DEFAULT_COLUMNS: ReadonlyArray<{ title: string; position: number }> = [
  { title: 'To Do', position: POSITION_GAP },
  { title: 'In Progress', position: POSITION_GAP * 2 },
  { title: 'Done', position: POSITION_GAP * 3 },
];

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

function sortColumnsByPosition<T extends { id: string; position: number }>(columns: T[]): T[] {
  return [...columns].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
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

export async function createBoard(
  workspaceId: string,
  actorUserId: string,
  input: CreateBoardInput
): Promise<BoardWithColumnsDto> {
  return db.transaction(async (tx) => {
    const board = await tx.orm.public.Board.create({
      title: input.title,
      description: input.description ?? null,
      workspaceId,
    });

    const columns: ColumnDto[] = [];
    for (const col of DEFAULT_COLUMNS) {
      const created = await tx.orm.public.Column.create({
        title: col.title,
        position: col.position,
        boardId: board.id,
      });
      columns.push(created);
    }

    await tx.orm.public.ActivityLog.create({
      action: 'board.created',
      entityType: 'board',
      entityId: board.id,
      workspaceId,
      boardId: board.id,
      userId: actorUserId,
      metadata: {
        title: board.title,
      },
    });

    return {
      ...board,
      columns: sortColumnsByPosition(columns),
    };
  });
}

export async function listBoards(workspaceId: string): Promise<BoardSummaryDto[]> {
  const boards = await collectRows(db.orm.public.Board.where({ workspaceId }).all());
  return boards.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function getBoardDetail(
  workspaceId: string,
  boardId: string
): Promise<BoardDetailDto> {
  const board = await assertBoardInWorkspace(workspaceId, boardId);

  const [rawColumns, rawLabels] = await Promise.all([
    collectRows(db.orm.public.Column.where({ boardId }).all()),
    collectRows(db.orm.public.Label.where({ boardId }).all()),
  ]);

  const sortedColumns = sortColumnsByPosition(rawColumns);
  const sortedLabels = [...rawLabels].sort((a, b) => a.name.localeCompare(b.name));
  const labelsById = new Map<string, LabelDto>(sortedLabels.map((l) => [l.id, l]));

  const tasksByColumnId = new Map<string, BoardTaskDto[]>();
  const columnIds = sortedColumns.map((col) => col.id);

  if (columnIds.length > 0) {
    const rawTasks = await collectRows(
      db.orm.public.Task.where((t) => t.columnId.in(columnIds))
        .include('creator')
        .include('assignee')
        .include('labels')
        .all()
    );

    for (const task of rawTasks) {
      const taskLabels: LabelDto[] = [];
      for (const taskLabel of task.labels) {
        const label = labelsById.get(taskLabel.labelId);
        if (label) {
          taskLabels.push(label);
        }
      }
      taskLabels.sort((a, b) => a.name.localeCompare(b.name));

      const dto: BoardTaskDto = {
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

      const bucket = tasksByColumnId.get(task.columnId);
      if (bucket) {
        bucket.push(dto);
      } else {
        tasksByColumnId.set(task.columnId, [dto]);
      }
    }

    for (const bucket of tasksByColumnId.values()) {
      bucket.sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
    }
  }

  return {
    ...board,
    columns: sortedColumns.map((col) => ({
      ...col,
      tasks: tasksByColumnId.get(col.id) ?? [],
    })),
    labels: sortedLabels,
  };
}

export async function updateBoard(
  workspaceId: string,
  boardId: string,
  actorUserId: string,
  input: UpdateBoardInput
): Promise<BoardSummaryDto> {
  await assertBoardInWorkspace(workspaceId, boardId);

  return db.transaction(async (tx) => {
    const updateData: {
      title?: string;
      description?: string | null;
    } = {};

    if (input.title !== undefined) updateData.title = input.title;
    if (input.description !== undefined) updateData.description = input.description;

    const updated = await tx.orm.public.Board.where({ id: boardId, workspaceId }).updateFirst(
      updateData
    );

    if (!updated) {
      throw AppError.notFound('Board not found in this workspace', 'BOARD_NOT_FOUND');
    }

    await tx.orm.public.ActivityLog.create({
      action: 'board.updated',
      entityType: 'board',
      entityId: boardId,
      workspaceId,
      boardId,
      userId: actorUserId,
      metadata: {
        updatedFields: Object.keys(updateData),
      },
    });

    return updated;
  });
}

export async function deleteBoard(
  workspaceId: string,
  boardId: string,
  actorUserId: string
): Promise<void> {
  const existing = await assertBoardInWorkspace(workspaceId, boardId);

  await db.transaction(async (tx) => {
    // Store boardId as null because the board row is about to be deleted
    await tx.orm.public.ActivityLog.create({
      action: 'board.deleted',
      entityType: 'board',
      entityId: boardId,
      workspaceId,
      boardId: null,
      userId: actorUserId,
      metadata: {
        title: existing.title,
      },
    });

    await tx.orm.public.Board.where({ id: boardId, workspaceId }).deleteFirst();
  });
}

export async function createColumn(
  workspaceId: string,
  boardId: string,
  actorUserId: string,
  input: CreateColumnInput
): Promise<ColumnDto> {
  await assertBoardInWorkspace(workspaceId, boardId);

  return db.transaction(async (tx) => {
    const existingColumns = await collectRows(
      tx.orm.public.Column.select('id', 'position').where({ boardId }).all()
    );

    const lastPosition =
      existingColumns.length === 0
        ? null
        : existingColumns.reduce(
            (max, col) => (col.position > max ? col.position : max),
            existingColumns[0].position
          );

    const position = calculatePosition(lastPosition, null);

    const created = await tx.orm.public.Column.create({
      title: input.title,
      position,
      boardId,
    });

    await tx.orm.public.ActivityLog.create({
      action: 'column.created',
      entityType: 'column',
      entityId: created.id,
      workspaceId,
      boardId,
      userId: actorUserId,
      metadata: {
        title: created.title,
        position: created.position,
      },
    });

    return created;
  });
}

export async function updateColumn(
  workspaceId: string,
  boardId: string,
  columnId: string,
  actorUserId: string,
  input: UpdateColumnInput
): Promise<ColumnDto> {
  await assertBoardInWorkspace(workspaceId, boardId);
  await assertColumnInBoard(boardId, columnId);

  return db.transaction(async (tx) => {
    const updated = await tx.orm.public.Column.where({ id: columnId, boardId }).updateFirst({
      title: input.title,
    });

    if (!updated) {
      throw AppError.notFound('Column not found in this board', 'COLUMN_NOT_FOUND');
    }

    await tx.orm.public.ActivityLog.create({
      action: 'column.updated',
      entityType: 'column',
      entityId: columnId,
      workspaceId,
      boardId,
      userId: actorUserId,
      metadata: {
        title: updated.title,
      },
    });

    return updated;
  });
}

export async function deleteColumn(
  workspaceId: string,
  boardId: string,
  columnId: string,
  actorUserId: string
): Promise<void> {
  await assertBoardInWorkspace(workspaceId, boardId);
  const existing = await assertColumnInBoard(boardId, columnId);

  await db.transaction(async (tx) => {
    await tx.orm.public.Column.where({ id: columnId, boardId }).deleteFirst();

    await tx.orm.public.ActivityLog.create({
      action: 'column.deleted',
      entityType: 'column',
      entityId: columnId,
      workspaceId,
      boardId,
      userId: actorUserId,
      metadata: {
        title: existing.title,
      },
    });
  });
}

export async function reorderColumn(
  workspaceId: string,
  boardId: string,
  columnId: string,
  actorUserId: string,
  input: ReorderColumnInput
): Promise<ReorderColumnResult> {
  await assertBoardInWorkspace(workspaceId, boardId);

  const prevColumnId = input.prevColumnId ?? null;
  const nextColumnId = input.nextColumnId ?? null;

  if (prevColumnId === columnId || nextColumnId === columnId) {
    throw AppError.badRequest(
      'prevColumnId and nextColumnId cannot reference the column being moved',
      undefined,
      'INVALID_REORDER_TARGET'
    );
  }

  if (prevColumnId !== null && nextColumnId !== null && prevColumnId === nextColumnId) {
    throw AppError.badRequest(
      'prevColumnId and nextColumnId must be different columns',
      undefined,
      'INVALID_REORDER_TARGET'
    );
  }

  return db.transaction(async (tx) => {
    const allColumns = sortColumnsByPosition(
      await collectRows(tx.orm.public.Column.where({ boardId }).all())
    );

    const target = allColumns.find((col) => col.id === columnId);
    if (!target) {
      throw AppError.notFound('Column not found in this board', 'COLUMN_NOT_FOUND');
    }

    const others = allColumns.filter((col) => col.id !== columnId);

    const prevIndex =
      prevColumnId === null ? -1 : others.findIndex((col) => col.id === prevColumnId);
    const nextIndex =
      nextColumnId === null ? -1 : others.findIndex((col) => col.id === nextColumnId);

    if (prevColumnId !== null && prevIndex === -1) {
      throw AppError.notFound('Previous column not found in this board', 'COLUMN_NOT_FOUND');
    }

    if (nextColumnId !== null && nextIndex === -1) {
      throw AppError.notFound('Next column not found in this board', 'COLUMN_NOT_FOUND');
    }

    let insertIndex: number;

    if (prevColumnId === null && nextColumnId === null) {
      if (others.length > 0) {
        throw AppError.badRequest(
          'At least one of prevColumnId or nextColumnId is required when reordering among multiple columns',
          undefined,
          'INVALID_REORDER_TARGET'
        );
      }
      insertIndex = 0;
    } else if (prevColumnId === null && nextColumnId !== null) {
      if (nextIndex !== 0) {
        throw AppError.badRequest(
          'nextColumnId must be the first column when prevColumnId is omitted',
          undefined,
          'INVALID_REORDER_ORDER'
        );
      }
      insertIndex = 0;
    } else if (prevColumnId !== null && nextColumnId === null) {
      if (prevIndex !== others.length - 1) {
        throw AppError.badRequest(
          'prevColumnId must be the last column when nextColumnId is omitted',
          undefined,
          'INVALID_REORDER_ORDER'
        );
      }
      insertIndex = others.length;
    } else {
      if (prevIndex >= nextIndex || nextIndex !== prevIndex + 1) {
        throw AppError.badRequest(
          'prevColumnId and nextColumnId must be adjacent columns in ascending order',
          undefined,
          'INVALID_REORDER_ORDER'
        );
      }
      insertIndex = nextIndex;
    }

    const prevPosition = prevColumnId === null ? null : others[prevIndex].position;
    const nextPosition = nextColumnId === null ? null : others[nextIndex].position;
    const shouldRebalance = needsRebalance(prevPosition, nextPosition);

    let updatedTarget: ColumnDto;
    let finalColumns: ColumnDto[];

    if (shouldRebalance) {
      const reordered = [
        ...others.slice(0, insertIndex),
        target,
        ...others.slice(insertIndex),
      ];
      const rebalancedPositions = buildRebalancedPositions(reordered);
      const positionById = new Map(rebalancedPositions.map((item) => [item.id, item.position]));

      finalColumns = [];
      for (const col of reordered) {
        const nextPos = positionById.get(col.id)!;
        if (col.position !== nextPos) {
          const updated = await tx.orm.public.Column.where({ id: col.id, boardId }).updateFirst({
            position: nextPos,
          });
          finalColumns.push(updated ?? { ...col, position: nextPos });
        } else {
          finalColumns.push(col);
        }
      }

      updatedTarget = finalColumns.find((col) => col.id === columnId)!;
    } else {
      const newPosition = calculatePosition(prevPosition, nextPosition);
      const updated = await tx.orm.public.Column.where({ id: columnId, boardId }).updateFirst({
        position: newPosition,
      });

      if (!updated) {
        throw AppError.notFound('Column not found in this board', 'COLUMN_NOT_FOUND');
      }

      updatedTarget = updated;
      finalColumns = sortColumnsByPosition([...others, updatedTarget]);
    }

    await tx.orm.public.ActivityLog.create({
      action: 'column.reordered',
      entityType: 'column',
      entityId: columnId,
      workspaceId,
      boardId,
      userId: actorUserId,
      metadata: {
        previousPosition: target.position,
        newPosition: updatedTarget.position,
        rebalanced: shouldRebalance,
      },
    });

    return {
      column: updatedTarget,
      rebalanced: shouldRebalance,
      columns: finalColumns,
    };
  });
}
