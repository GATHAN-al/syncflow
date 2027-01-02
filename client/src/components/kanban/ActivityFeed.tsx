'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import {
  CircleAlertIcon,
  HistoryIcon,
  Loader2Icon,
  RefreshCwIcon,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api';
import {
  fetchBoardActivity,
  fetchWorkspaceActivity,
  formatActivityDescription,
  formatRelativeTime,
  kanbanKeys,
} from '@/lib/kanban-api';
import { cn } from '@/lib/utils';
import { formatWorkspaceDateTime, getInitials } from '@/lib/workspace-api';

interface ActivityFeedProps {
  scope: 'workspace' | 'board';
  workspaceId: string;
  boardId?: string;
}

export function ActivityFeed({ scope, workspaceId, boardId }: ActivityFeedProps) {
  const isBoardScope = scope === 'board' && Boolean(boardId);

  const activityQuery = useInfiniteQuery({
    queryKey: isBoardScope
      ? kanbanKeys.boardActivity(workspaceId, boardId!)
      : kanbanKeys.workspaceActivity(workspaceId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      isBoardScope
        ? fetchBoardActivity(workspaceId, boardId!, { limit: 20, cursor: pageParam })
        : fetchWorkspaceActivity(workspaceId, { limit: 20, cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(workspaceId && (scope === 'workspace' || boardId)),
  });

  const items = activityQuery.data?.pages.flatMap((page) => page.items) ?? [];

  if (activityQuery.isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="flex items-start gap-3">
            <Skeleton className="size-7 shrink-0 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (activityQuery.isError) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <CircleAlertIcon className="size-7 text-destructive" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">
          {getApiErrorMessage(activityQuery.error, 'Could not load activity log.')}
        </p>
        <Button variant="outline" size="sm" onClick={() => activityQuery.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          {items.length} event{items.length === 1 ? '' : 's'} loaded
        </p>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => activityQuery.refetch()}
          disabled={activityQuery.isFetching}
        >
          <RefreshCwIcon
            className={cn('size-3', activityQuery.isFetching && 'animate-spin')}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-10 text-center">
          <HistoryIcon className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium">No activity yet</p>
          <p className="max-w-xs text-xs text-muted-foreground">
            Board, column, task, and comment updates will appear here automatically.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((entry) => {
            const actorName = entry.user?.name ?? 'Deleted user';
            return (
              <li key={entry.id} className="flex items-start gap-3 text-sm">
                <Avatar size="sm" className="mt-0.5">
                  {entry.user?.avatarUrl && (
                    <AvatarImage src={entry.user.avatarUrl} alt={actorName} />
                  )}
                  <AvatarFallback className="text-[10px]">
                    {getInitials(actorName)}
                  </AvatarFallback>
                </Avatar>

                <div className="min-w-0 flex-1 space-y-1">
                  <p className="leading-snug text-foreground">
                    <span className="font-medium">{actorName}</span>{' '}
                    <span className="text-muted-foreground">
                      {formatActivityDescription(entry)}
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span title={formatWorkspaceDateTime(entry.createdAt)}>
                      {formatRelativeTime(entry.createdAt)}
                    </span>
                    <Badge variant="outline" className="h-4 px-1.5 text-[10px] capitalize">
                      {entry.entityType}
                    </Badge>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {activityQuery.hasNextPage && (
        <div className="flex justify-center pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => activityQuery.fetchNextPage()}
            disabled={activityQuery.isFetchingNextPage}
          >
            {activityQuery.isFetchingNextPage && (
              <Loader2Icon className="size-3.5 animate-spin" aria-hidden="true" />
            )}
            {activityQuery.isFetchingNextPage ? 'Loading...' : 'Load more'}
          </Button>
        </div>
      )}
    </div>
  );
}
