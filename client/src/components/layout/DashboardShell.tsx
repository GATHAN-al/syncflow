'use client';

import { useQuery } from '@tanstack/react-query';
import {
  CheckIcon,
  ChevronsUpDownIcon,
  FolderKanbanIcon,
  LayersIcon,
  LayoutGridIcon,
  LogOutIcon,
  MailPlusIcon,
  MenuIcon,
  PlusIcon,
  SettingsIcon,
  UsersIcon,
  XIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@/components/providers/AuthProvider';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { CreateWorkspaceDialog } from '@/components/workspaces/CreateWorkspaceDialog';
import { cn } from '@/lib/utils';
import {
  fetchWorkspaces,
  getInitials,
  getRoleBadgeVariant,
  workspaceKeys,
} from '@/lib/workspace-api';

export function DashboardShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ workspaceId?: string }>();
  const { user, isAuthenticated, isLoading, logout } = useAuth();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const activeWorkspaceId =
    typeof params?.workspaceId === 'string' ? params.workspaceId : null;

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      const nextTarget = pathname && pathname.startsWith('/') ? pathname : '/workspaces';
      router.replace(`/login?next=${encodeURIComponent(nextTarget)}`);
    }
  }, [isLoading, isAuthenticated, pathname, router]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const workspacesQuery = useQuery({
    queryKey: workspaceKeys.list(),
    queryFn: fetchWorkspaces,
    enabled: isAuthenticated,
  });

  const workspaces = workspacesQuery.data ?? [];
  const activeWorkspace = activeWorkspaceId
    ? workspaces.find((ws) => ws.id === activeWorkspaceId) ?? null
    : null;
  const canManageInvites =
    activeWorkspace?.role === 'OWNER' || activeWorkspace?.role === 'ADMIN';

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await logout();
      router.replace('/login');
    } finally {
      setIsLoggingOut(false);
    }
  }

  if (isLoading || !isAuthenticated) {
    return (
      <div className="flex min-h-screen bg-muted/20">
        <aside className="hidden w-64 shrink-0 border-r bg-sidebar p-4 lg:flex lg:flex-col lg:gap-4">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-10 w-full" />
          <div className="space-y-2 pt-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        </aside>
        <div className="flex flex-1 flex-col">
          <header className="flex h-14 items-center justify-between border-b bg-background px-4 lg:px-6">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="size-8 rounded-full" />
          </header>
          <main className="flex-1 p-6">
            <Skeleton className="h-8 w-56" />
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
              <Skeleton className="h-36 w-full rounded-xl" />
              <Skeleton className="h-36 w-full rounded-xl" />
              <Skeleton className="h-36 w-full rounded-xl" />
            </div>
          </main>
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between border-b border-sidebar-border px-4">
        <Link
          href="/workspaces"
          className="flex items-center gap-2 text-sidebar-foreground transition-opacity hover:opacity-80"
        >
          <span className="flex size-7 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <LayersIcon className="size-4" aria-hidden="true" />
          </span>
          <span className="text-base font-semibold tracking-tight">SyncFlow</span>
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
        >
          <XIcon className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="p-3">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="outline"
                className="h-10 w-full justify-between px-2.5 text-left font-normal"
              />
            }
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold text-foreground">
                {activeWorkspace ? getInitials(activeWorkspace.name) : <FolderKanbanIcon className="size-3.5" />}
              </span>
              <span className="truncate text-sm font-medium">
                {activeWorkspace ? activeWorkspace.name : 'Select workspace'}
              </span>
            </span>
            <ChevronsUpDownIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-60" align="start">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
              {workspacesQuery.isLoading ? (
                <div className="px-2 py-2 text-xs text-muted-foreground">Loading...</div>
              ) : workspaces.length === 0 ? (
                <div className="px-2 py-2 text-xs text-muted-foreground">
                  No workspaces yet
                </div>
              ) : (
                workspaces.map((ws) => (
                  <DropdownMenuItem
                    key={ws.id}
                    onClick={() => router.push(`/workspaces/${ws.id}`)}
                    className="justify-between"
                  >
                    <span className="truncate">{ws.name}</span>
                    {ws.id === activeWorkspaceId && (
                      <CheckIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    )}
                  </DropdownMenuItem>
                ))
              )}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem onClick={() => setCreateDialogOpen(true)}>
                <PlusIcon className="size-4" aria-hidden="true" />
                Create workspace
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push('/workspaces')}>
                <LayoutGridIcon className="size-4" aria-hidden="true" />
                All workspaces
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-2" aria-label="Main navigation">
        <div className="space-y-1">
          <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">General</p>
          <Link
            href="/workspaces"
            className={cn(
              'flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
              pathname === '/workspaces'
                ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground'
            )}
          >
            <LayoutGridIcon className="size-4 shrink-0" aria-hidden="true" />
            All workspaces
          </Link>
        </div>

        {activeWorkspaceId && (
          <div className="space-y-1">
            <div className="flex items-center justify-between px-2 pb-1">
              <p className="text-xs font-medium text-muted-foreground">Workspace</p>
              {activeWorkspace && (
                <Badge variant={getRoleBadgeVariant(activeWorkspace.role)} className="h-4 px-1.5 text-[10px]">
                  {activeWorkspace.role}
                </Badge>
              )}
            </div>

            <Link
              href={`/workspaces/${activeWorkspaceId}`}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
            >
              <FolderKanbanIcon className="size-4 shrink-0" aria-hidden="true" />
              Overview
            </Link>

            <Link
              href={`/workspaces/${activeWorkspaceId}?tab=members`}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
            >
              <UsersIcon className="size-4 shrink-0" aria-hidden="true" />
              Members
            </Link>

            {canManageInvites && (
              <Link
                href={`/workspaces/${activeWorkspaceId}?tab=invites`}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
              >
                <MailPlusIcon className="size-4 shrink-0" aria-hidden="true" />
                Invites
              </Link>
            )}

            <Link
              href={`/workspaces/${activeWorkspaceId}?tab=settings`}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
            >
              <SettingsIcon className="size-4 shrink-0" aria-hidden="true" />
              Settings
            </Link>
          </div>
        )}
      </nav>

      <div className="border-t border-sidebar-border p-3">
        <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
          <Avatar size="sm">
            {user?.avatarUrl && <AvatarImage src={user.avatarUrl} alt={user.name} />}
            <AvatarFallback>{getInitials(user?.name ?? 'User')}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium leading-tight">{user?.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-muted/20">
      <aside className="hidden w-64 shrink-0 border-r border-sidebar-border bg-sidebar lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-64 border-r border-sidebar-border bg-sidebar shadow-lg">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b bg-background/95 px-4 backdrop-blur-sm lg:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <MenuIcon className="size-4" aria-hidden="true" />
            </Button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <Link
                href="/workspaces"
                className="font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                Workspaces
              </Link>
              {activeWorkspace && (
                <>
                  <span className="text-muted-foreground">/</span>
                  <span className="truncate font-semibold text-foreground">
                    {activeWorkspace.name}
                  </span>
                </>
              )}
            </div>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="sm" className="gap-2 pl-1 pr-2" />
              }
            >
              <Avatar size="sm">
                {user?.avatarUrl && <AvatarImage src={user.avatarUrl} alt={user.name} />}
                <AvatarFallback>{getInitials(user?.name ?? 'User')}</AvatarFallback>
              </Avatar>
              <span className="hidden max-w-36 truncate text-sm font-medium sm:inline">
                {user?.name}
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="flex flex-col gap-0.5 py-1.5">
                  <span className="truncate text-sm font-medium text-foreground">
                    {user?.name}
                  </span>
                  <span className="truncate text-xs font-normal text-muted-foreground">
                    {user?.email}
                  </span>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => setCreateDialogOpen(true)}>
                  <PlusIcon className="size-4" aria-hidden="true" />
                  New workspace
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                >
                  <LogOutIcon className="size-4" aria-hidden="true" />
                  {isLoggingOut ? 'Signing out...' : 'Sign out'}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 lg:p-6">{children}</main>
      </div>

      <CreateWorkspaceDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onCreated={(workspace) => router.push(`/workspaces/${workspace.id}`)}
      />
    </div>
  );
}
