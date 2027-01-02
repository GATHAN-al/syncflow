export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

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
  dueDate: string | null;
  columnId: string;
  creatorId: string | null;
  assigneeId: string | null;
  createdAt: string;
  updatedAt: string;
  creator: PublicUserSummary | null;
  assignee: PublicUserSummary | null;
  labels: LabelDto[];
}

export interface ColumnDto {
  id: string;
  title: string;
  position: number;
  boardId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ColumnWithTasksDto extends ColumnDto {
  tasks: BoardTaskDto[];
}

export interface BoardSummaryDto {
  id: string;
  title: string;
  description: string | null;
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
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

export interface CommentDto {
  id: string;
  content: string;
  taskId: string;
  authorId: string;
  createdAt: string;
  updatedAt: string;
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

export interface TaskFilterParams {
  search?: string;
  priority?: TaskPriority;
  assigneeId?: string;
  labelId?: string;
  columnId?: string;
}

export interface ActivityLogDto {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: unknown;
  workspaceId: string;
  boardId: string | null;
  userId: string | null;
  createdAt: string;
  user: PublicUserSummary | null;
}

export interface ActivityFeedResult {
  items: ActivityLogDto[];
  nextCursor: string | null;
}
