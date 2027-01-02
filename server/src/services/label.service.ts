import { db } from '../prisma/db.js';
import { AppError } from '../utils/appError.js';
import type { LabelDto } from './board.service.js';
import type {
  AttachLabelInput,
  CreateLabelInput,
  UpdateLabelInput,
} from '../validators/label.validator.js';

export interface TaskLabelResult {
  taskId: string;
  labelId: string;
  label: LabelDto;
}

async function collectRows<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const rows: T[] = [];
  for await (const row of iterable) {
    rows.push(row);
  }
  return rows;
}

async function assertBoardInWorkspace(workspaceId: string, boardId: string) {
  const board = await db.orm.public.Board.where({ id: boardId, workspaceId }).first();
  if (!board) {
    throw AppError.notFound('Board not found in this workspace', 'BOARD_NOT_FOUND');
  }
  return board;
}

async function assertLabelInBoard(boardId: string, labelId: string) {
  const label = await db.orm.public.Label.where({ id: labelId, boardId }).first();
  if (!label) {
    throw AppError.notFound('Label not found in this board', 'LABEL_NOT_FOUND');
  }
  return label;
}

async function assertTaskInBoard(boardId: string, taskId: string) {
  const task = await db.orm.public.Task.where({ id: taskId }).include('column').first();
  if (!task || task.column.boardId !== boardId) {
    throw AppError.notFound('Task not found in this board', 'TASK_NOT_FOUND');
  }
  return task;
}

export async function createLabel(
  workspaceId: string,
  boardId: string,
  input: CreateLabelInput
): Promise<LabelDto> {
  await assertBoardInWorkspace(workspaceId, boardId);

  const duplicate = await db.orm.public.Label.select('id')
    .where({ boardId, name: input.name })
    .first();

  if (duplicate) {
    throw AppError.conflict(
      'A label with this name already exists in the board',
      'LABEL_ALREADY_EXISTS'
    );
  }

  return db.orm.public.Label.create({
    name: input.name,
    color: input.color,
    boardId,
  });
}

export async function listLabels(
  workspaceId: string,
  boardId: string
): Promise<LabelDto[]> {
  await assertBoardInWorkspace(workspaceId, boardId);

  const labels = await collectRows(db.orm.public.Label.where({ boardId }).all());
  return labels.sort((a, b) => a.name.localeCompare(b.name));
}

export async function updateLabel(
  workspaceId: string,
  boardId: string,
  labelId: string,
  input: UpdateLabelInput
): Promise<LabelDto> {
  await assertBoardInWorkspace(workspaceId, boardId);
  const existing = await assertLabelInBoard(boardId, labelId);

  if (input.name !== undefined && input.name !== existing.name) {
    const duplicate = await db.orm.public.Label.select('id')
      .where({ boardId, name: input.name })
      .first();

    if (duplicate) {
      throw AppError.conflict(
        'A label with this name already exists in the board',
        'LABEL_ALREADY_EXISTS'
      );
    }
  }

  const updateData: { name?: string; color?: string } = {};
  if (input.name !== undefined) updateData.name = input.name;
  if (input.color !== undefined) updateData.color = input.color;

  const updated = await db.orm.public.Label.where({ id: labelId, boardId }).updateFirst(
    updateData
  );

  if (!updated) {
    throw AppError.notFound('Label not found in this board', 'LABEL_NOT_FOUND');
  }

  return updated;
}

export async function deleteLabel(
  workspaceId: string,
  boardId: string,
  labelId: string
): Promise<void> {
  await assertBoardInWorkspace(workspaceId, boardId);
  await assertLabelInBoard(boardId, labelId);

  await db.orm.public.Label.where({ id: labelId, boardId }).deleteFirst();
}

export async function attachLabelToTask(
  workspaceId: string,
  boardId: string,
  taskId: string,
  input: AttachLabelInput
): Promise<TaskLabelResult> {
  await assertBoardInWorkspace(workspaceId, boardId);
  await assertTaskInBoard(boardId, taskId);
  const label = await assertLabelInBoard(boardId, input.labelId);

  const existing = await db.orm.public.TaskLabel.where({
    taskId,
    labelId: input.labelId,
  }).first();

  if (existing) {
    throw AppError.conflict(
      'Label is already attached to this task',
      'LABEL_ALREADY_ATTACHED'
    );
  }

  await db.orm.public.TaskLabel.create({
    taskId,
    labelId: input.labelId,
  });

  return {
    taskId,
    labelId: label.id,
    label,
  };
}

export async function detachLabelFromTask(
  workspaceId: string,
  boardId: string,
  taskId: string,
  labelId: string
): Promise<void> {
  await assertBoardInWorkspace(workspaceId, boardId);
  await assertTaskInBoard(boardId, taskId);
  await assertLabelInBoard(boardId, labelId);

  const deleted = await db.orm.public.TaskLabel.where({ taskId, labelId }).deleteFirst();
  if (!deleted) {
    throw AppError.notFound('Label is not attached to this task', 'TASK_LABEL_NOT_FOUND');
  }
}
