import { db } from '../prisma/db.js';
import type { WorkspaceRole } from '../types/express.js';
import { AppError } from '../utils/appError.js';
import type { CommentDto } from './task.service.js';
import type {
  CreateCommentInput,
  UpdateCommentInput,
} from '../validators/comment.validator.js';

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

async function assertTaskInBoard(boardId: string, taskId: string) {
  const task = await db.orm.public.Task.where({ id: taskId }).include('column').first();
  if (!task || task.column.boardId !== boardId) {
    throw AppError.notFound('Task not found in this board', 'TASK_NOT_FOUND');
  }
  return task;
}

async function assertCommentInTask(taskId: string, commentId: string) {
  const comment = await db.orm.public.Comment.where({ id: commentId, taskId }).first();
  if (!comment) {
    throw AppError.notFound('Comment not found in this task', 'COMMENT_NOT_FOUND');
  }
  return comment;
}

function mapCommentDto(comment: {
  id: string;
  content: string;
  taskId: string;
  authorId: string;
  createdAt: Date;
  updatedAt: Date;
  author: { id: string; name: string; email: string; avatarUrl: string | null };
}): CommentDto {
  return {
    id: comment.id,
    content: comment.content,
    taskId: comment.taskId,
    authorId: comment.authorId,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
    author: {
      id: comment.author.id,
      name: comment.author.name,
      email: comment.author.email,
      avatarUrl: comment.author.avatarUrl,
    },
  };
}

export async function createComment(
  workspaceId: string,
  boardId: string,
  taskId: string,
  actorUserId: string,
  input: CreateCommentInput
): Promise<CommentDto> {
  await assertBoardInWorkspace(workspaceId, boardId);
  await assertTaskInBoard(boardId, taskId);

  const created = await db.transaction(async (tx) => {
    const comment = await tx.orm.public.Comment.create({
      content: input.content,
      taskId,
      authorId: actorUserId,
    });

    await tx.orm.public.ActivityLog.create({
      action: 'comment.created',
      entityType: 'comment',
      entityId: comment.id,
      workspaceId,
      boardId,
      userId: actorUserId,
      metadata: {
        taskId,
      },
    });

    return comment;
  });

  const hydrated = await db.orm.public.Comment.where({ id: created.id })
    .include('author')
    .first();

  if (!hydrated) {
    throw AppError.notFound('Comment not found in this task', 'COMMENT_NOT_FOUND');
  }

  return mapCommentDto(hydrated);
}

export async function listComments(
  workspaceId: string,
  boardId: string,
  taskId: string
): Promise<CommentDto[]> {
  await assertBoardInWorkspace(workspaceId, boardId);
  await assertTaskInBoard(boardId, taskId);

  const comments = await collectRows(
    db.orm.public.Comment.where({ taskId }).include('author').all()
  );

  return comments
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
    .map(mapCommentDto);
}

export async function updateComment(
  workspaceId: string,
  boardId: string,
  taskId: string,
  commentId: string,
  actorUserId: string,
  input: UpdateCommentInput
): Promise<CommentDto> {
  await assertBoardInWorkspace(workspaceId, boardId);
  await assertTaskInBoard(boardId, taskId);
  const existing = await assertCommentInTask(taskId, commentId);

  if (existing.authorId !== actorUserId) {
    throw AppError.forbidden(
      'Only the comment author can edit this comment',
      'COMMENT_EDIT_FORBIDDEN'
    );
  }

  const updated = await db.orm.public.Comment.where({ id: commentId, taskId }).updateFirst({
    content: input.content,
  });

  if (!updated) {
    throw AppError.notFound('Comment not found in this task', 'COMMENT_NOT_FOUND');
  }

  const hydrated = await db.orm.public.Comment.where({ id: updated.id })
    .include('author')
    .first();

  if (!hydrated) {
    throw AppError.notFound('Comment not found in this task', 'COMMENT_NOT_FOUND');
  }

  return mapCommentDto(hydrated);
}

export async function deleteComment(
  workspaceId: string,
  boardId: string,
  taskId: string,
  commentId: string,
  actor: { userId: string; role: WorkspaceRole }
): Promise<void> {
  await assertBoardInWorkspace(workspaceId, boardId);
  await assertTaskInBoard(boardId, taskId);
  const existing = await assertCommentInTask(taskId, commentId);

  const isAuthor = existing.authorId === actor.userId;
  const isPrivileged = actor.role === 'OWNER' || actor.role === 'ADMIN';

  if (!isAuthor && !isPrivileged) {
    throw AppError.forbidden(
      'You can only delete your own comments unless you are an ADMIN or OWNER',
      'COMMENT_DELETE_FORBIDDEN'
    );
  }

  await db.orm.public.Comment.where({ id: commentId, taskId }).deleteFirst();
}
