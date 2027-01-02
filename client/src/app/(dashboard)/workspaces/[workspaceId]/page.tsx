'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeftIcon,
  CircleAlertIcon,
  FolderKanbanIcon,
  HistoryIcon,
  MailPlusIcon,
  SettingsIcon,
  UsersIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { ActivityFeed } from '@/components/kanban/ActivityFeed';
import { WorkspaceBoardsSection } from '@/components/kanban/WorkspaceBoardsSection';
import { useAuth } from '@/components/providers/AuthProvider';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { WorkspaceInvitesTab } from '@/components/workspaces/WorkspaceInvitesTab';
import { WorkspaceMembersTab } from '@/components/workspaces/WorkspaceMembersTab';
import { WorkspaceSettingsTab } from '@/components/workspaces/WorkspaceSettingsTab';
import { useWorkspaceRealtime } from '@/hooks/useWorkspaceRealtime';
import { getApiErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  fetchWorkspaceDetail,
  formatWorkspaceDate,
  getRoleBadgeVariant,
  workspaceKeys,
} from '@/lib/workspace-api';

type WorkspaceTab = 'overview' | 'members' | 'invites' | 'activity' | 'settings';

function WorkspaceDetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>
      <Skeleton className="h-10 w-80" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  );
}

function WorkspaceDetailContent() {
  const router = useRouter();
  const params = useParams<{ workspaceId: string }>();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const workspaceId = typeof params?.workspaceId === 'string' ? params.workspaceId : '';

  useWorkspaceRealtime({
    workspaceId,
    userId: user?.id ?? null,
    onWorkspaceDeleted: () => {
      toast.add({
        title: 'Workspace deleted',
        description: 'This workspace is no longer available.',
        type: 'info',
      });
      router.replace('/workspaces');
    },
  });

  const workspaceQuery = useQuery({
    queryKey: workspaceKeys.detail(workspaceId),
    queryFn: () => fetchWorkspaceDetail(workspaceId),
    enabled: Boolean(workspaceId),
  });

  if (workspaceQuery.isLoading) {
    return <WorkspaceDetailSkeleton />;
  }

  if (workspaceQuery.isError || !workspaceQuery.data) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
          <CircleAlertIcon className="size-8 text-destructive" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium">Unable to open workspace</p>
            <p className="max-w-md text-sm text-muted-foreground">
              {getApiErrorMessage(
                workspaceQuery.error,
                'This workspace may not exist or you no longer have access.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/workspaces"
              className={cn(buttonVariants({ variant: 'outline' }))}
            >
              <ArrowLeftIcon className="size-4" aria-hidden="true" />
              Back to workspaces
            </Link>
            <Button onClick={() => workspaceQuery.refetch()}>Retry</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const workspace = workspaceQuery.data;
  const canManageInvites = workspace.myRole === 'OWNER' || workspace.myRole === 'ADMIN';

  const rawTab = searchParams.get('tab');
  const activeTab: WorkspaceTab =
    rawTab === 'members'
      ? 'members'
      : rawTab === 'invites' && canManageInvites
        ? 'invites'
        : rawTab === 'activity'
          ? 'activity'
          : rawTab === 'settings'
            ? 'settings'
            : 'overview';

  function selectTab(nextTab: WorkspaceTab) {
    const href =
      nextTab === 'overview'
        ? `/workspaces/${workspaceId}`
        : `/workspaces/${workspaceId}?tab=${nextTab}`;
    router.replace(href, { scroll: false });
  }

  const tabs: Array<{
    id: WorkspaceTab;
    label: string;
    icon: typeof FolderKanbanIcon;
  }> = [
    { id: 'overview', label: 'Overview', icon: FolderKanbanIcon },
    { id: 'members', label: `Members (${workspace.members.length})`, icon: UsersIcon },
    ...(canManageInvites
      ? [{ id: 'invites' as const, label: 'Invites', icon: MailPlusIcon }]
      : []),
    { id: 'activity', label: 'Activity', icon: HistoryIcon },
    { id: 'settings', label: 'Settings', icon: SettingsIcon },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="truncate text-2xl font-semibold tracking-tight">
              {workspace.name}
            </h1>
            <Badge variant={getRoleBadgeVariant(workspace.myRole)}>
              {workspace.myRole}
            </Badge>
          </div>
          <p className="font-mono text-xs text-muted-foreground">/{workspace.slug}</p>
          {workspace.description && (
            <p className="max-w-2xl pt-1 text-sm text-muted-foreground">
              {workspace.description}
            </p>
          )}
        </div>
        <Link
          href="/workspaces"
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'self-start')}
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          All workspaces
        </Link>
      </div>

      <div
        role="tablist"
        aria-label="Workspace sections"
        className="flex flex-wrap gap-1 border-b pb-2"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => selectTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Members</CardDescription>
                <CardTitle className="text-2xl">{workspace.members.length}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Your role</CardDescription>
                <CardTitle className="text-2xl">{workspace.myRole}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Created</CardDescription>
                <CardTitle className="text-lg">
                  {formatWorkspaceDate(workspace.createdAt)}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          <WorkspaceBoardsSection workspace={workspace} />
        </div>
      )}

      {activeTab === 'members' && (
        <WorkspaceMembersTab
          workspace={workspace}
          currentUserId={user?.id ?? ''}
          onLeftWorkspace={() => router.replace('/workspaces')}
        />
      )}

      {activeTab === 'invites' && canManageInvites && (
        <WorkspaceInvitesTab workspaceId={workspace.id} />
      )}

      {activeTab === 'activity' && (
        <Card>
          <CardHeader>
            <CardTitle>Workspace activity</CardTitle>
            <CardDescription>
              Recent boards, columns, tasks, and comments across {workspace.name}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ActivityFeed scope="workspace" workspaceId={workspace.id} />
          </CardContent>
        </Card>
      )}

      {activeTab === 'settings' && (
        <WorkspaceSettingsTab
          workspace={workspace}
          onDeleted={() => router.replace('/workspaces')}
        />
      )}
    </div>
  );
}

export default function WorkspaceDetailPage() {
  return (
    <Suspense fallback={<WorkspaceDetailSkeleton />}>
      <WorkspaceDetailContent />
    </Suspense>
  );
}
