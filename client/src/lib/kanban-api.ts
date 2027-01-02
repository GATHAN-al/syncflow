import { api } from '@/lib/api';
import type { ApiMessageResponse, ApiSuccessResponse } from '@/types/auth';
import type {
  ActivityFeedResult,
  ActivityLogDto,
  BoardDetailDto,
  BoardSummaryDto,
  BoardTaskDto,
  BoardWithColumnsDto,
  ColumnDto,
  CommentDto,
  LabelDto,
  MoveTaskResult,
  ReorderColumnResult,
  TaskDetailDto,
  TaskFilterParams,
  TaskPriority,
} from '@/types/kanban';

export const kanbanKeys = {
  all: ['kanban'] as const,
  boards: (workspaceId: string) => [...kanbanKeys.all, 'boards', workspaceId] as const,
  board: (workspaceId: string, boardId: string) =>
    [...kanbanKeys.all, 'board', workspaceId, boardId] as const,
  boardTasksRoot: (workspaceId: string, boardId: string) =>
    [...kanbanKeys.all, 'board-tasks', workspaceId, boardId] as const,
  boardTasks: (workspaceId: string, boardId: string, filters: TaskFilterParams) =>
    [...kanbanKeys.boardTasksRoot(workspaceId, boardId), filters] as const,
  taskDetail: (workspaceId: string, boardId: string, taskId: string) =>
    [...kanbanKeys.all, 'task', workspaceId, boardId, taskId] as const,
  labels: (workspaceId: string, boardId: string) =>
    [...kanbanKeys.all, 'labels', workspaceId, boardId] as const,
  workspaceActivity: (workspaceId: string) =>
    [...kanbanKeys.all, 'workspace-activity', workspaceId] as const,
  boardActivity: (workspaceId: string, boardId: string) =>
    [...kanbanKeys.all, 'board-activity', workspaceId, boardId] as const,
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

export interface CreateLabelPayload {
  name: string;
  color: string;
}

export interface UpdateLabelPayload {
  name?: string;
  color?: string;
}

const OPTIMISTIC_GAP = 1024;

function workspaceBasePath(workspaceId: string): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}`;
}

function boardBasePath(workspaceId: string): string {
  return `${workspaceBasePath(workspaceId)}/boards`;
}

function boardDetailPath(workspaceId: string, boardId: string): string {
  return `${boardBasePath(workspaceId)}/${encodeURIComponent(boardId)}`;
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
    boardDetailPath(workspaceId, boardId)
  );
  return res.data.data.board;
}

export async function updateBoard(
  workspaceId: string,
  boardId: string,
  payload: UpdateBoardPayload
): Promise<BoardSummaryDto> {
  const res = await api.patch<ApiSuccessResponse<{ board: BoardSummaryDto }>>(
    boardDetailPath(workspaceId, boardId),
    payload
  );
  return res.data.data.board;
}

export async function deleteBoard(workspaceId: string, boardId: string): Promise<string> {
  const res = await api.delete<ApiMessageResponse>(boardDetailPath(workspaceId, boardId));
  return res.data.message;
}

export async function createColumn(
  workspaceId: string,
  boardId: string,
  title: string
): Promise<ColumnDto> {
  const res = await api.post<ApiSuccessResponse<{ column: ColumnDto }>>(
    `${boardDetailPath(workspaceId, boardId)}/columns`,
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
    `${boardDetailPath(workspaceId, boardId)}/columns/${encodeURIComponent(columnId)}`,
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
    `${boardDetailPath(workspaceId, boardId)}/columns/${encodeURIComponent(columnId)}/reorder`,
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
    `${boardDetailPath(workspaceId, boardId)}/columns/${encodeURIComponent(columnId)}`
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
    `${boardDetailPath(workspaceId, boardId)}/columns/${encodeURIComponent(columnId)}/tasks`,
    payload
  );
  return res.data.data.task;
}

export async function fetchTasks(
  workspaceId: string,
  boardId: string,
  filters: TaskFilterParams
): Promise<BoardTaskDto[]> {
  const params: Record<string, string> = {};
  if (filters.search?.trim()) params.search = filters.search.trim();
  if (filters.priority) params.priority = filters.priority;
  if (filters.assigneeId) params.assigneeId = filters.assigneeId;
  if (filters.labelId) params.labelId = filters.labelId;
  if (filters.columnId) params.columnId = filters.columnId;

  const res = await api.get<ApiSuccessResponse<{ tasks: BoardTaskDto[] }>>(
    `${boardDetailPath(workspaceId, boardId)}/tasks`,
    { params }
  );
  return res.data.data.tasks;
}

export async function fetchTaskDetail(
  workspaceId: string,
  boardId: string,
  taskId: string
): Promise<TaskDetailDto> {
  const res = await api.get<ApiSuccessResponse<{ task: TaskDetailDto }>>(
    `${boardDetailPath(workspaceId, boardId)}/tasks/${encodeURIComponent(taskId)}`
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
    `${boardDetailPath(workspaceId, boardId)}/tasks/${encodeURIComponent(taskId)}`,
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
    `${boardDetailPath(workspaceId, boardId)}/tasks/${encodeURIComponent(taskId)}/move`,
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
    `${boardDetailPath(workspaceId, boardId)}/tasks/${encodeURIComponent(taskId)}`
  );
  return res.data.message;
}

export async function fetchLabels(
  workspaceId: string,
  boardId: string
): Promise<LabelDto[]> {
  const res = await api.get<ApiSuccessResponse<{ labels: LabelDto[] }>>(
    `${boardDetailPath(workspaceId, boardId)}/labels`
  );
  return res.data.data.labels;
}

export async function createLabel(
  workspaceId: string,
  boardId: string,
  payload: CreateLabelPayload
): Promise<LabelDto> {
  const res = await api.post<ApiSuccessResponse<{ label: LabelDto }>>(
    `${boardDetailPath(workspaceId, boardId)}/labels`,
    payload
  );
  return res.data.data.label;
}

export async function updateLabel(
  workspaceId: string,
  boardId: string,
  labelId: string,
  payload: UpdateLabelPayload
): Promise<LabelDto> {
  const res = await api.patch<ApiSuccessResponse<{ label: LabelDto }>>(
    `${boardDetailPath(workspaceId, boardId)}/labels/${encodeURIComponent(labelId)}`,
    payload
  );
  return res.data.data.label;
}

export async function deleteLabel(
  workspaceId: string,
  boardId: string,
  labelId: string
): Promise<string> {
  const res = await api.delete<ApiMessageResponse>(
    `${boardDetailPath(workspaceId, boardId)}/labels/${encodeURIComponent(labelId)}`
  );
  return res.data.message;
}

export async function attachLabelToTask(
  workspaceId: string,
  boardId: string,
  taskId: string,
  labelId: string
): Promise<void> {
  await api.post(
    `${boardDetailPath(workspaceId, boardId)}/tasks/${encodeURIComponent(taskId)}/labels`,
    { labelId }
  );
}

export async function detachLabelFromTask(
  workspaceId: string,
  boardId: string,
  taskId: string,
  labelId: string
): Promise<string> {
  const res = await api.delete<ApiMessageResponse>(
    `${boardDetailPath(workspaceId, boardId)}/tasks/${encodeURIComponent(taskId)}/labels/${encodeURIComponent(labelId)}`
  );
  return res.data.message;
}

export async function fetchComments(
  workspaceId: string,
  boardId: string,
  taskId: string
): Promise<CommentDto[]> {
  const res = await api.get<ApiSuccessResponse<{ comments: CommentDto[] }>>(
    `${boardDetailPath(workspaceId, boardId)}/tasks/${encodeURIComponent(taskId)}/comments`
  );
  return res.data.data.comments;
}

export async function createComment(
  workspaceId: string,
  boardId: string,
  taskId: string,
  content: string
): Promise<CommentDto> {
  const res = await api.post<ApiSuccessResponse<{ comment: CommentDto }>>(
    `${boardDetailPath(workspaceId, boardId)}/tasks/${encodeURIComponent(taskId)}/comments`,
    { content }
  );
  return res.data.data.comment;
}

export async function updateComment(
  workspaceId: string,
  boardId: string,
  taskId: string,
  commentId: string,
  content: string
): Promise<CommentDto> {
  const res = await api.patch<ApiSuccessResponse<{ comment: CommentDto }>>(
    `${boardDetailPath(workspaceId, boardId)}/tasks/${encodeURIComponent(taskId)}/comments/${encodeURIComponent(commentId)}`,
    { content }
  );
  return res.data.data.comment;
}

export async function deleteComment(
  workspaceId: string,
  boardId: string,
  taskId: string,
  commentId: string
): Promise<string> {
  const res = await api.delete<ApiMessageResponse>(
    `${boardDetailPath(workspaceId, boardId)}/tasks/${encodeURIComponent(taskId)}/comments/${encodeURIComponent(commentId)}`
  );
  return res.data.message;
}

export async function fetchWorkspaceActivity(
  workspaceId: string,
  options: { limit?: number; cursor?: string } = {}
): Promise<ActivityFeedResult> {
  const params: Record<string, string | number> = { limit: options.limit ?? 20 };
  if (options.cursor) params.cursor = options.cursor;

  const res = await api.get<ApiSuccessResponse<ActivityFeedResult>>(
    `${workspaceBasePath(workspaceId)}/activity`,
    { params }
  );
  return res.data.data;
}

export async function fetchBoardActivity(
  workspaceId: string,
  boardId: string,
  options: { limit?: number; cursor?: string } = {}
): Promise<ActivityFeedResult> {
  const params: Record<string, string | number> = { limit: options.limit ?? 20 };
  if (options.cursor) params.cursor = options.cursor;

  const res = await api.get<ApiSuccessResponse<ActivityFeedResult>>(
    `${boardDetailPath(workspaceId, boardId)}/activity`,
    { params }
  );
  return res.data.data;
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

export function formatRelativeTime(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '-';
  const diffSeconds = Math.round((Date.now() - parsed.getTime()) / 1000);
  if (diffSeconds < 10) return 'just now';
  if (diffSeconds < 60) return `${diffSeconds}s ago`;
  const diffMinutes = Math.round(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.round(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(parsed);
}

function getMetadataRecord(metadata: unknown): Record<string, unknown> {
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    return metadata as Record<string, unknown>;
  }
  return {};
}

export function formatActivityDescription(activity: ActivityLogDto): string {
  const meta = getMetadataRecord(activity.metadata);
  const title = typeof meta.title === 'string' ? meta.title : null;
  const updatedFields = Array.isArray(meta.updatedFields)
    ? meta.updatedFields.filter((item): item is string => typeof item === 'string')
    : [];

  switch (activity.action) {
    case 'board.created':
      return title ? `created board "${title}"` : 'created a board';
    case 'board.updated':
      return updatedFields.length > 0
        ? `updated board (${updatedFields.join(', ')})`
        : 'updated a board';
    case 'board.deleted':
      return title ? `deleted board "${title}"` : 'deleted a board';
    case 'column.created':
      return title ? `added column "${title}"` : 'added a column';
    case 'column.updated':
      return title ? `renamed column to "${title}"` : 'updated a column';
    case 'column.reordered':
      return 'reordered a column';
    case 'column.deleted':
      return title ? `deleted column "${title}"` : 'deleted a column';
    case 'task.created':
      return title ? `created task "${title}"` : 'created a task';
    case 'task.updated':
      return updatedFields.length > 0
        ? `updated task (${updatedFields.join(', ')})`
        : 'updated a task';
    case 'task.moved':
      return title ? `moved task "${title}"` : 'moved a task';
    case 'task.deleted':
      return title ? `deleted task "${title}"` : 'deleted a task';
    case 'comment.created':
      return 'commented on a task';
    default:
      return activity.action.replace(/\./g, ' ');
  }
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
