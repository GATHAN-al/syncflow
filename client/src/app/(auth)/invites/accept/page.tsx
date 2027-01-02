'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  CircleAlertIcon,
  CircleCheckIcon,
  Loader2Icon,
  LogOutIcon,
  MailCheckIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/providers/AuthProvider';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { api, getApiErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { ApiSuccessResponse } from '@/types/auth';
import type { WorkspaceSummary } from '@/types/workspace';

function AcceptInviteContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isLoading, logout } = useAuth();

  const initialToken = searchParams.get('token') ?? '';
  const [token, setToken] = useState(initialToken);
  const [error, setError] = useState<string | null>(null);
  const [acceptedWorkspace, setAcceptedWorkspace] = useState<WorkspaceSummary | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const currentInvitePath = token.trim()
    ? `/invites/accept?token=${encodeURIComponent(token.trim())}`
    : '/invites/accept';

  async function handleAccept(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedToken = token.trim();
    if (trimmedToken.length < 16) {
      setError('Please provide a valid invite token.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.post<ApiSuccessResponse<{ workspace: WorkspaceSummary }>>(
        '/workspaces/invites/accept',
        { token: trimmedToken }
      );
      const workspace = res.data.data.workspace;
      setAcceptedWorkspace(workspace);
      await queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      toast.add({
        title: 'Joined workspace',
        description: `You are now a ${workspace.role} in ${workspace.name}.`,
        type: 'success',
      });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to accept this invite.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSwitchAccount() {
    await logout();
    router.replace(`/login?next=${encodeURIComponent(currentInvitePath)}`);
  }

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-64" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-9 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (acceptedWorkspace) {
    return (
      <Card>
        <CardHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
            <CircleCheckIcon className="size-5" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl">Welcome to {acceptedWorkspace.name}</CardTitle>
          <CardDescription>
            You joined this workspace as <strong>{acceptedWorkspace.role}</strong>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href="/workspaces"
            className={cn(buttonVariants({ size: 'lg' }), 'w-full')}
          >
            Go to workspaces
          </Link>
        </CardContent>
      </Card>
    );
  }

  if (!isAuthenticated) {
    return (
      <Card>
        <CardHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-muted text-foreground">
            <MailCheckIcon className="size-5" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl">Workspace Invitation</CardTitle>
          <CardDescription>
            Sign in or create an account to accept this workspace invitation.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Link
            href={`/login?next=${encodeURIComponent(currentInvitePath)}`}
            className={cn(buttonVariants({ size: 'lg' }), 'w-full')}
          >
            Sign in to accept
          </Link>
          <Link
            href={`/register?next=${encodeURIComponent(currentInvitePath)}`}
            className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'w-full')}
          >
            Create a new account
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-muted text-foreground">
          <MailCheckIcon className="size-5" aria-hidden="true" />
        </div>
        <CardTitle className="text-xl">Accept workspace invite</CardTitle>
        <CardDescription>
          You are currently signed in as <strong>{user?.email}</strong>.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleAccept} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
            >
              <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {!initialToken && (
            <div className="space-y-1.5">
              <label htmlFor="inviteToken" className="text-sm font-medium">
                Invite token
              </label>
              <Input
                id="inviteToken"
                type="text"
                placeholder="Paste your invite token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting && (
              <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
            )}
            {isSubmitting ? 'Joining workspace...' : 'Accept invite'}
          </Button>
        </form>

        <div className="mt-4 flex items-center justify-between border-t pt-4 text-xs text-muted-foreground">
          <span>Wrong account?</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleSwitchAccount}
            disabled={isSubmitting}
          >
            <LogOutIcon className="size-3.5" aria-hidden="true" />
            Switch account
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense
      fallback={
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-64" />
          </CardHeader>
          <CardContent className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-9 w-full" />
          </CardContent>
        </Card>
      }
    >
      <AcceptInviteContent />
    </Suspense>
  );
}
