'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowRightIcon,
  CircleAlertIcon,
  FolderKanbanIcon,
  PlusIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { CreateWorkspaceDialog } from '@/components/workspaces/CreateWorkspaceDialog';
import { getApiErrorMessage } from '@/lib/api';
import {
  fetchWorkspaces,
  formatWorkspaceDate,
  getRoleBadgeVariant,
  workspaceKeys,
} from '@/lib/workspace-api';

export default function WorkspacesPage() {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);

  const workspacesQuery = useQuery({
    queryKey: workspaceKeys.list(),
    queryFn: fetchWorkspaces,
  });

  const workspaces = workspacesQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Workspaces</h1>
          <p className="text-sm text-muted-foreground">
            Choose a workspace or create a new one for your team.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="self-start sm:self-auto">
          <PlusIcon className="size-4" aria-hidden="true" />
          New workspace
        </Button>
      </div>

      {workspacesQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Card key={index}>
              <CardHeader>
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-28" />
              </CardHeader>
              <CardContent className="space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-24" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : workspacesQuery.isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <CircleAlertIcon className="size-8 text-destructive" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-medium">Failed to load workspaces</p>
              <p className="text-sm text-muted-foreground">
                {getApiErrorMessage(workspacesQuery.error)}
              </p>
            </div>
            <Button variant="outline" onClick={() => workspacesQuery.refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : workspaces.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-4 py-14 text-center">
            <span className="flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <FolderKanbanIcon className="size-6" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <p className="text-base font-medium">No workspaces yet</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Create your first workspace to invite teammates and start organizing
                Kanban boards.
              </p>
            </div>
            <Button onClick={() => setCreateOpen(true)}>
              <PlusIcon className="size-4" aria-hidden="true" />
              Create your first workspace
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {workspaces.map((ws) => (
            <Link
              key={ws.id}
              href={`/workspaces/${ws.id}`}
              className="group block rounded-xl focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Card className="h-full transition-colors group-hover:border-foreground/25">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="truncate text-base">{ws.name}</CardTitle>
                      <CardDescription className="truncate font-mono text-xs">
                        /{ws.slug}
                      </CardDescription>
                    </div>
                    <Badge variant={getRoleBadgeVariant(ws.role)}>{ws.role}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="flex h-[calc(100%-5.25rem)] flex-col justify-between gap-4">
                  <p className="line-clamp-2 text-sm text-muted-foreground">
                    {ws.description || 'No description provided.'}
                  </p>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Joined {formatWorkspaceDate(ws.joinedAt)}</span>
                    <span className="inline-flex items-center gap-1 font-medium text-foreground transition-transform group-hover:translate-x-0.5">
                      Open
                      <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <CreateWorkspaceDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(workspace) => router.push(`/workspaces/${workspace.id}`)}
      />
    </div>
  );
}
