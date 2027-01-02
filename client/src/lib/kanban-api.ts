import { api } from '@/lib/api';
import type { ApiMessageResponse, ApiSuccessResponse } from '@/types/auth';
import type {
  BoardDetailDto,
  BoardSummaryDto,
  BoardTaskDto,
  BoardWithColumnsDto,
  ColumnDto,
  MoveTaskResult,
  ReorderColumnResult,
  TaskPriority,
} from '@/types/kanban';

export const kanbanKeys = {
  all: ['kanban'] as const,
  boards: (workspaceId: string) => [...kanbanKeys.all, 'boards', workspaceId] as const,
  board: (workspaceId: string, boardId: string) =>
    [...kanbanKeys.all, 'board', workspaceId, boardId] as const,
};

export interface CreateBoardPayload {
  title: string;
  description?: string;
}

export interface UpdateBoardPayload {
  title?: string;
  description?: string | null;
}

export interface CreateTaskPayload {
  title: string;
  description?: string | null;
  priority?: TaskPriority;
  dueDate?: string | null;
  assigneeId?: string | null;
}

export interface UpdateTaskPayload {
  title?: string;
  description?: string | null;
  priority?: TaskPriority;
  dueDate?: string | null;
  assigneeId?: string | null;
}

export interface ReorderColumnPayload {
  prevColumnId: string | null;
  nextColumnId: string | null;
}

export interface MoveTaskPayload {
  targetColumnId: string;
  prevTaskId: string | null;
  nextTaskId: string | null;
}

const OPTIMISTIC_GAP = 1024;

function boardBasePath(workspaceId: string): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}/boards`;
}

export async function fetchBoards(workspaceId: string): Promise<BoardSummaryDto[]> {
  const res = await api.get<ApiSuccessResponse<{ boards: BoardSummaryDto[] }>>(
    boardBasePath(workspaceId)
  );
  return res.data.data.boards;
}

export async function createBoard(
  workspaceId: string,
  payload: CreateBoardPayload
): Promise<BoardWithColumnsDto> {
  const res = await api.post<ApiSuccessResponse<{ board: BoardWithColumnsDto }>>(
    boardBasePath(workspaceId),
    payload
  );
  return res.data.data.board;
}

export async function fetchBoardDetail(
  workspaceId: string,
  boardId: string
): Promise<BoardDetailDto> {
  const res = await api.get<ApiSuccessResponse<{ board: BoardDetailDto }>>(
    `${boardBasePath(workspaceId)}/${encodeURIComponent(boardId)}`
  );
  return res.data.data.board;
}

export async function updateBoard(
  workspaceId: string,
  boardId: string,
  payload: UpdateBoardPayload
): Promise<BoardSummaryDto> {
  const res = await api.patch<ApiSuccessResponse<{ board: BoardSummaryDto }>>(
    `${boardBasePath(workspaceId)}/${encodeURIComponent(boardId)}`,
    payload
  );
  return res.data.data.board;
}

export async function deleteBoard(workspaceId: string, boardId: string): Promise<string> {
  const res = await api.delete<ApiMessageResponse>(
    `${boardBasePath(workspaceId)}/${encodeURIComponent(boardId)}`
  );
  return res.data.message;
}

export async function createColumn(
  workspaceId: string,
  boardId: string,
  title: string
): Promise<ColumnDto> {
  const res = await api.post<ApiSuccessResponse<{ column: ColumnDto }>>(
    `${boardBasePath(workspaceId)}/${encodeURIComponent(boardId)}/columns`,
    { title }
  );
  return res.data.data.column;
}

export async function updateColumn(
  workspaceId: string,
  boardId: string,
  columnId: string,
  title: string
): Promise<ColumnDto> {
  const res = await api.patch<ApiSuccessResponse<{ column: ColumnDto }>>(
    `${boardBasePath(workspaceId)}/${encodeURIComponent(boardId)}/columns/${encodeURIComponent(columnId)}`,
    { title }
  );
  return res.data.data.column;
}

export async function reorderColumn(
  workspaceId: string,
  boardId: string,
  columnId: string,
  payload: ReorderColumnPayload
): Promise<ReorderColumnResult> {
  const res = await api.patch<ApiSuccessResponse<ReorderColumnResult>>(
    `${boardBasePath(workspaceId)}/${encodeURIComponent(boardId)}/columns/${encodeURIComponent(columnId)}/reorder`,
    payload
  );
  return res.data.data;
}

export async function deleteColumn(
  workspaceId: string,
  boardId: string,
  columnId: string
): Promise<string> {
  const res = await api.delete<ApiMessageResponse>(
    `${boardBasePath(workspaceId)}/${encodeURIComponent(boardId)}/columns/${encodeURIComponent(columnId)}`
  );
  return res.data.message;
}

export async function createTask(
  workspaceId: string,
  boardId: string,
  columnId: string,
  payload: CreateTaskPayload
): Promise<BoardTaskDto> {
  const res = await api.post<ApiSuccessResponse<{ task: BoardTaskDto }>>(
    `${boardBasePath(workspaceId)}/${encodeURIComponent(boardId)}/columns/${encodeURIComponent(columnId)}/tasks`,
    payload
  );
  return res.data.data.task;
}

export async function updateTask(
  workspaceId: string,
  boardId: string,
  taskId: string,
  payload: UpdateTaskPayload
): Promise<BoardTaskDto> {
  const res = await api.patch<ApiSuccessResponse<{ task: BoardTaskDto }>>(
    `${boardBasePath(workspaceId)}/${encodeURIComponent(boardId)}/tasks/${encodeURIComponent(taskId)}`,
    payload
  );
  return res.data.data.task;
}

export async function moveTask(
  workspaceId: string,
  boardId: string,
  taskId: string,
  payload: MoveTaskPayload
): Promise<MoveTaskResult> {
  const res = await api.patch<ApiSuccessResponse<MoveTaskResult>>(
    `${boardBasePath(workspaceId)}/${encodeURIComponent(boardId)}/tasks/${encodeURIComponent(taskId)}/move`,
    payload
  );
  return res.data.data;
}

export async function deleteTask(
  workspaceId: string,
  boardId: string,
  taskId: string
): Promise<string> {
  const res = await api.delete<ApiMessageResponse>(
    `${boardBasePath(workspaceId)}/${encodeURIComponent(boardId)}/tasks/${encodeURIComponent(taskId)}`
  );
  return res.data.message;
}

export const TASK_PRIORITY_OPTIONS: ReadonlyArray<{
  value: TaskPriority;
  label: string;
}> = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'URGENT', label: 'Urgent' },
];

export function getPriorityBadgeClass(priority: TaskPriority): string {
  switch (priority) {
    case 'URGENT':
      return 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300';
    case 'HIGH':
      return 'border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300';
    case 'MEDIUM':
      return 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300';
    case 'LOW':
    default:
      return 'border-border bg-muted text-muted-foreground';
  }
}

export function getPriorityLabel(priority: TaskPriority): string {
  switch (priority) {
    case 'URGENT':
      return 'Urgent';
    case 'HIGH':
      return 'High';
    case 'MEDIUM':
      return 'Medium';
    case 'LOW':
    default:
      return 'Low';
  }
}

export function toDateInputValue(isoDate: string | null): string {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function dateInputToIso(dateValue: string): string | null {
  const trimmed = dateValue.trim();
  if (!trimmed) return null;
  // Use midday UTC so timezone offsets do not shift the calendar day
  const iso = `${trimmed}T12:00:00.000Z`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export function formatDueDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '-';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(parsed);
}

export function isDueDateOverdue(isoDate: string | null): boolean {
  if (!isoDate) return false;
  const due = new Date(isoDate);
  if (Number.isNaN(due.getTime())) return false;
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  return due.getTime() < todayStart.getTime();
}

function estimatePosition(prevPos: number | null, nextPos: number | null): number {
  if (prevPos === null && nextPos === null) return OPTIMISTIC_GAP;
  if (prevPos === null && nextPos !== null) return nextPos - OPTIMISTIC_GAP;
  if (prevPos !== null && nextPos === null) return prevPos + OPTIMISTIC_GAP;
  return (prevPos! + nextPos!) / 2;
}

export function moveColumnInBoard(
  board: BoardDetailDto,
  columnId: string,
  targetIndex: number
): {
  nextBoard: BoardDetailDto;
  prevColumnId: string | null;
  nextColumnId: string | null;
  didChange: boolean;
} {
  const fromIndex = board.columns.findIndex((col) => col.id === columnId);
  if (fromIndex === -1) {
    return { nextBoard: board, prevColumnId: null, nextColumnId: null, didChange: false };
  }

  const moved = board.columns[fromIndex];
  const others = board.columns.filter((col) => col.id !== columnId);
  const insertIndex = Math.max(0, Math.min(targetIndex, others.length));

  if (insertIndex === fromIndex) {
    return { nextBoard: board, prevColumnId: null, nextColumnId: null, didChange: false };
  }

  const prevCol = insertIndex > 0 ? others[insertIndex - 1] : null;
  const nextCol = insertIndex < others.length ? others[insertIndex] : null;
  const updatedCol = {
    ...moved,
    position: estimatePosition(prevCol ? prevCol.position : null, nextCol ? nextCol.position : null),
  };

  const nextColumns = [...others];
  nextColumns.splice(insertIndex, 0, updatedCol);

  return {
    nextBoard: { ...board, columns: nextColumns },
    prevColumnId: prevCol ? prevCol.id : null,
    nextColumnId: nextCol ? nextCol.id : null,
    didChange: true,
  };
}

export function moveTaskInBoard(
  board: BoardDetailDto,
  taskId: string,
  targetColumnId: string,
  targetIndex: number
): {
  nextBoard: BoardDetailDto;
  prevTaskId: string | null;
  nextTaskId: string | null;
  didChange: boolean;
} {
  let sourceColIndex = -1;
  let sourceTaskIndex = -1;

  for (let i = 0; i < board.columns.length; i += 1) {
    const idx = board.columns[i].tasks.findIndex((task) => task.id === taskId);
    if (idx !== -1) {
      sourceColIndex = i;
      sourceTaskIndex = idx;
      break;
    }
  }

  const targetColIndex = board.columns.findIndex((col) => col.id === targetColumnId);
  if (sourceColIndex === -1 || targetColIndex === -1) {
    return { nextBoard: board, prevTaskId: null, nextTaskId: null, didChange: false };
  }

  const sourceCol = board.columns[sourceColIndex];
  const targetCol = board.columns[targetColIndex];
  const movedTask = sourceCol.tasks[sourceTaskIndex];

  const targetOthers = targetCol.tasks.filter((task) => task.id !== taskId);
  const insertIndex = Math.max(0, Math.min(targetIndex, targetOthers.length));

  if (sourceColIndex === targetColIndex && insertIndex === sourceTaskIndex) {
    return { nextBoard: board, prevTaskId: null, nextTaskId: null, didChange: false };
  }

  const prevTask = insertIndex > 0 ? targetOthers[insertIndex - 1] : null;
  const nextTask = insertIndex < targetOthers.length ? targetOthers[insertIndex] : null;
  const updatedTask: BoardTaskDto = {
    ...movedTask,
    columnId: targetColumnId,
    position: estimatePosition(
      prevTask ? prevTask.position : null,
      nextTask ? nextTask.position : null
    ),
  };

  const nextColumns = board.columns.map((col, idx) => {
    if (idx === sourceColIndex && idx === targetColIndex) {
      const nextTasks = [...targetOthers];
      nextTasks.splice(insertIndex, 0, updatedTask);
      return { ...col, tasks: nextTasks };
    }
    if (idx === sourceColIndex) {
      return { ...col, tasks: col.tasks.filter((task) => task.id !== taskId) };
    }
    if (idx === targetColIndex) {
      const nextTasks = [...targetOthers];
      nextTasks.splice(insertIndex, 0, updatedTask);
      return { ...col, tasks: nextTasks };
    }
    return col;
  });

  return {
    nextBoard: { ...board, columns: nextColumns },
    prevTaskId: prevTask ? prevTask.id : null,
    nextTaskId: nextTask ? nextTask.id : null,
    didChange: true,
  };
}
