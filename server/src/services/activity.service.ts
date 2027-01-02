import { and, or } from '@prisma/orm-postgres/orm-client';
import { db } from '../prisma/db.js';
import { AppError } from '../utils/appError.js';
import type { PublicUserSummary } from './board.service.js';
import type { ListActivityQuery } from '../validators/activity.validator.js';

export interface ActivityLogDto {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: unknown;
  workspaceId: string;
  boardId: string | null;
  userId: string | null;
  createdAt: Date;
  user: PublicUserSummary | null;
}

export interface ActivityFeedResult {
  items: ActivityLogDto[];
  nextCursor: string | null;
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

async function queryActivityFeed(
  scope: { workspaceId: string; boardId?: string },
  query: ListActivityQuery
): Promise<ActivityFeedResult> {
  const { limit, cursor } = query;

  let cursorRow: { id: string; createdAt: Date } | null = null;
  if (cursor) {
    const found =
      scope.boardId !== undefined
        ? await db.orm.public.ActivityLog.select('id', 'createdAt')
            .where({ id: cursor, workspaceId: scope.workspaceId, boardId: scope.boardId })
            .first()
        : await db.orm.public.ActivityLog.select('id', 'createdAt')
            .where({ id: cursor, workspaceId: scope.workspaceId })
            .first();

    if (!found) {
      throw AppError.badRequest('Invalid activity cursor', undefined, 'INVALID_CURSOR');
    }
    cursorRow = found;
  }

  const baseQuery =
    scope.boardId !== undefined
      ? db.orm.public.ActivityLog.where({
          workspaceId: scope.workspaceId,
          boardId: scope.boardId,
        })
      : db.orm.public.ActivityLog.where({ workspaceId: scope.workspaceId });

  const rows = await collectRows(
    baseQuery
      .with(
        (q) =>
          cursorRow &&
          q.where((a) =>
            or(
              a.createdAt.lt(cursorRow.createdAt),
              and(a.createdAt.eq(cursorRow.createdAt), a.id.lt(cursorRow.id))
            )
          )
      )
      .include('user')
      .orderBy((a) => a.createdAt.desc())
      .orderBy((a) => a.id.desc())
      .limit(limit + 1)
      .all()
  );

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? pageRows[pageRows.length - 1].id : null;

  const items: ActivityLogDto[] = pageRows.map((row) => ({
    id: row.id,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    metadata: row.metadata,
    workspaceId: row.workspaceId,
    boardId: row.boardId,
    userId: row.userId,
    createdAt: row.createdAt,
    user: row.user
      ? {
          id: row.user.id,
          name: row.user.name,
          email: row.user.email,
          avatarUrl: row.user.avatarUrl,
        }
      : null,
  }));

  return {
    items,
    nextCursor,
  };
}

export async function listWorkspaceActivity(
  workspaceId: string,
  query: ListActivityQuery
): Promise<ActivityFeedResult> {
  return queryActivityFeed({ workspaceId }, query);
}

export async function listBoardActivity(
  workspaceId: string,
  boardId: string,
  query: ListActivityQuery
): Promise<ActivityFeedResult> {
  await assertBoardInWorkspace(workspaceId, boardId);
  return queryActivityFeed({ workspaceId, boardId }, query);
}
