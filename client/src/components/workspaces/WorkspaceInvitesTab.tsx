'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckIcon,
  CircleAlertIcon,
  CopyIcon,
  Link2Icon,
  Loader2Icon,
  Trash2Icon,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { getApiErrorMessage } from '@/lib/api';
import {
  createWorkspaceInvite,
  fetchPendingInvites,
  formatWorkspaceDateTime,
  getRoleBadgeVariant,
  revokeWorkspaceInvite,
  workspaceKeys,
} from '@/lib/workspace-api';
import type { CreatedInviteResult, WorkspaceInvite } from '@/types/workspace';

interface WorkspaceInvitesTabProps {
  workspaceId: string;
}

export function WorkspaceInvitesTab({ workspaceId }: WorkspaceInvitesTabProps) {
  const queryClient = useQueryClient();

  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'MEMBER' | 'ADMIN'>('MEMBER');
  const [expiresInHours, setExpiresInHours] = useState('72');
  const [formError, setFormError] = useState<string | null>(null);
  const [createdInvite, setCreatedInvite] = useState<CreatedInviteResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<WorkspaceInvite | null>(null);

  const invitesQuery = useQuery({
    queryKey: workspaceKeys.invites(workspaceId),
    queryFn: () => fetchPendingInvites(workspaceId),
  });

  const createMutation = useMutation({
    mutationFn: (payload: {
      email?: string;
      role: 'ADMIN' | 'MEMBER';
      expiresInHours: number;
    }) => createWorkspaceInvite(workspaceId, payload),
    onSuccess: async (result) => {
      setCreatedInvite(result);
      setCopied(false);
      setEmail('');
      setRole('MEMBER');
      setExpiresInHours('72');
      await queryClient.invalidateQueries({ queryKey: workspaceKeys.invites(workspaceId) });
      toast.add({
        title: 'Invite link created',
        description: 'Copy and share it before leaving this page.',
        type: 'success',
      });
    },
    onError: (err) => {
      setFormError(getApiErrorMessage(err, 'Could not create invite.'));
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (inviteId: string) => revokeWorkspaceInvite(workspaceId, inviteId),
    onSuccess: async () => {
      setRevokeTarget(null);
      await queryClient.invalidateQueries({ queryKey: workspaceKeys.invites(workspaceId) });
      toast.add({
        title: 'Invite revoked',
        description: 'The invite link can no longer be used.',
        type: 'info',
      });
    },
    onError: (err) => {
      toast.add({
        title: 'Failed to revoke invite',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
  });

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    const parsedHours = Number(expiresInHours);
    if (!Number.isInteger(parsedHours) || parsedHours < 1 || parsedHours > 168) {
      setFormError('Expiration must be a whole number between 1 and 168 hours.');
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    createMutation.mutate({
      ...(trimmedEmail ? { email: trimmedEmail } : {}),
      role,
      expiresInHours: parsedHours,
    });
  }

  const generatedInviteUrl =
    createdInvite && typeof window !== 'undefined'
      ? `${window.location.origin}${createdInvite.invitePath}`
      : createdInvite?.invitePath ?? '';

  async function handleCopyLink() {
    if (!generatedInviteUrl) return;
    try {
      await navigator.clipboard.writeText(generatedInviteUrl);
      setCopied(true);
      toast.add({
        title: 'Copied to clipboard',
        description: 'Invite link is ready to share.',
        type: 'success',
      });
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.add({
        title: 'Copy failed',
        description: 'Please select and copy the URL manually.',
        type: 'warning',
      });
    }
  }

  const invites = invitesQuery.data ?? [];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Create invite link</CardTitle>
          <CardDescription>
            Generate a one-time link to invite teammates. Restrict by email optionally.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="space-y-1.5 md:col-span-6">
                <label htmlFor="invite-email" className="text-sm font-medium">
                  Email <span className="font-normal text-muted-foreground">(optional)</span>
                </label>
                <Input
                  id="invite-email"
                  type="email"
                  placeholder="teammate@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={createMutation.isPending}
                />
              </div>

              <div className="space-y-1.5 md:col-span-3">
                <label htmlFor="invite-role" className="text-sm font-medium">
                  Role
                </label>
                <select
                  id="invite-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'MEMBER' | 'ADMIN')}
                  disabled={createMutation.isPending}
                  className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                >
                  <option value="MEMBER">MEMBER</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </div>

              <div className="space-y-1.5 md:col-span-3">
                <label htmlFor="invite-expires" className="text-sm font-medium">
                  Expires (hours)
                </label>
                <Input
                  id="invite-expires"
                  type="number"
                  min={1}
                  max={168}
                  step={1}
                  value={expiresInHours}
                  onChange={(e) => setExpiresInHours(e.target.value)}
                  disabled={createMutation.isPending}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? (
                  <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Link2Icon className="size-4" aria-hidden="true" />
                )}
                {createMutation.isPending ? 'Generating...' : 'Generate invite link'}
              </Button>
            </div>
          </form>

          {createdInvite && (
            <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Invite link ready — shown only once
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Role: <strong>{createdInvite.invite.role}</strong>
                    {createdInvite.invite.email
                      ? ` · Locked to ${createdInvite.invite.email}`
                      : ' · Open to any account'}
                    {' · '}Expires {formatWorkspaceDateTime(createdInvite.invite.expiresAt)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setCreatedInvite(null)}
                >
                  Dismiss
                </Button>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  readOnly
                  value={generatedInviteUrl}
                  onFocus={(e) => e.target.select()}
                  className="bg-background font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCopyLink}
                  className="shrink-0"
                >
                  {copied ? (
                    <CheckIcon className="size-4 text-primary" aria-hidden="true" />
                  ) : (
                    <CopyIcon className="size-4" aria-hidden="true" />
                  )}
                  {copied ? 'Copied' : 'Copy link'}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pending invites ({invites.length})</CardTitle>
          <CardDescription>
            Active and expired invitations that have not been accepted yet.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {invitesQuery.isLoading ? (
            <div className="space-y-3 p-6">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : invitesQuery.isError ? (
            <div className="flex flex-col items-center gap-3 p-6 text-center">
              <p className="text-sm text-destructive">
                {getApiErrorMessage(invitesQuery.error, 'Could not load invites.')}
              </p>
              <Button variant="outline" size="sm" onClick={() => invitesQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : invites.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No pending invites right now.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-6">Recipient</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Invited by</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead className="pr-6 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invites.map((invite) => (
                    <TableRow key={invite.id}>
                      <TableCell className="pl-6">
                        {invite.email ? (
                          <span className="font-medium">{invite.email}</span>
                        ) : (
                          <span className="text-muted-foreground">Any email address</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={getRoleBadgeVariant(invite.role)}>
                          {invite.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {invite.invitedBy.name}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span
                            className={
                              invite.isExpired
                                ? 'text-muted-foreground line-through'
                                : 'text-foreground'
                            }
                          >
                            {formatWorkspaceDateTime(invite.expiresAt)}
                          </span>
                          {invite.isExpired && (
                            <Badge variant="destructive" className="h-4 px-1.5 text-[10px]">
                              Expired
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="pr-6 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => setRevokeTarget(invite)}
                        >
                          <Trash2Icon className="size-3.5" aria-hidden="true" />
                          Revoke
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={revokeTarget !== null}
        onOpenChange={(open) => {
          if (!open && !revokeMutation.isPending) {
            setRevokeTarget(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Revoke invite?</DialogTitle>
            <DialogDescription>
              The invite link
              {revokeTarget?.email ? ` for ${revokeTarget.email}` : ''} will stop
              working immediately.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRevokeTarget(null)}
              disabled={revokeMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (revokeTarget) {
                  revokeMutation.mutate(revokeTarget.id);
                }
              }}
              disabled={revokeMutation.isPending}
            >
              {revokeMutation.isPending && (
                <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
              )}
              Revoke invite
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
