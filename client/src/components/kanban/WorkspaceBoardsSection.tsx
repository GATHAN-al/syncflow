'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowRightIcon,
  CircleAlertIcon,
  KanbanSquareIcon,
  PlusIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CreateBoardDialog } from '@/components/kanban/CreateBoardDialog';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api';
import { fetchBoards, kanbanKeys } from '@/lib/kanban-api';
import { formatWorkspaceDate } from '@/lib/workspace-api';
import type { WorkspaceDetail } from '@/types/workspace';

interface WorkspaceBoardsSectionProps {
  workspace: WorkspaceDetail;
}

export function WorkspaceBoardsSection({ workspace }: WorkspaceBoardsSectionProps) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);

  const canManageBoards = workspace.myRole === 'OWNER' || workspace.myRole === 'ADMIN';

  const boardsQuery = useQuery({
    queryKey: kanbanKeys.boards(workspace.id),
    queryFn: () => fetchBoards(workspace.id),
  });

  const boards = boardsQuery.data ?? [];

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Boards</h2>
          <p className="text-sm text-muted-foreground">
            Open a Kanban board to manage columns, tasks, and workflow progress.
          </p>
        </div>
        {canManageBoards && (
          <Button onClick={() => setCreateOpen(true)} className="self-start sm:self-auto">
            <PlusIcon className="size-4" aria-hidden="true" />
            New board
          </Button>
        )}
      </div>

      {boardsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Card key={index}>
              <CardHeader>
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-24" />
              </CardHeader>
              <CardContent className="space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-20" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : boardsQuery.isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <CircleAlertIcon className="size-7 text-destructive" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-medium">Failed to load boards</p>
              <p className="text-sm text-muted-foreground">
                {getApiErrorMessage(boardsQuery.error)}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => boardsQuery.refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : boards.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <span className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <KanbanSquareIcon className="size-5" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <p className="font-medium">No boards yet</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                {canManageBoards
                  ? 'Create your first Kanban board to start tracking tasks with your team.'
                  : 'An owner or admin needs to create a board before tasks can be tracked here.'}
              </p>
            </div>
            {canManageBoards && (
              <Button onClick={() => setCreateOpen(true)}>
                <PlusIcon className="size-4" aria-hidden="true" />
                Create first board
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {boards.map((board) => (
            <Link
              key={board.id}
              href={`/workspaces/${workspace.id}/boards/${board.id}`}
              className="group block rounded-xl focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Card className="h-full transition-colors group-hover:border-foreground/25">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <KanbanSquareIcon
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="truncate">{board.title}</span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Created {formatWorkspaceDate(board.createdAt)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col justify-between gap-4">
                  <p className="line-clamp-2 text-sm text-muted-foreground">
                    {board.description || 'No description provided.'}
                  </p>
                  <div className="flex justify-end text-xs font-medium text-foreground">
                    <span className="inline-flex items-center gap-1 transition-transform group-hover:translate-x-0.5">
                      Open board
                      <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <CreateBoardDialog
        workspaceId={workspace.id}
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(board) =>
          router.push(`/workspaces/${workspace.id}/boards/${board.id}`)
        }
      />
    </section>
  );
}
