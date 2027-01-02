'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2Icon, LogOutIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
  formatWorkspaceDate,
  getInitials,
  getRoleBadgeVariant,
  removeMember,
  updateMemberRole,
  workspaceKeys,
} from '@/lib/workspace-api';
import type { WorkspaceDetail, WorkspaceMember, WorkspaceRole } from '@/types/workspace';

interface WorkspaceMembersTabProps {
  workspace: WorkspaceDetail;
  currentUserId: string;
  onLeftWorkspace: () => void;
}

export function WorkspaceMembersTab({
  workspace,
  currentUserId,
  onLeftWorkspace,
}: WorkspaceMembersTabProps) {
  const queryClient = useQueryClient();
  const [confirmTarget, setConfirmTarget] = useState<WorkspaceMember | null>(null);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);

  const actorRole = workspace.myRole;

  const roleMutation = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: WorkspaceRole }) =>
      updateMemberRole(workspace.id, memberId, role),
    onMutate: ({ memberId }) => {
      setUpdatingMemberId(memberId);
    },
    onSuccess: async (updated) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: workspaceKeys.detail(workspace.id) }),
        queryClient.invalidateQueries({ queryKey: workspaceKeys.list() }),
      ]);
      toast.add({
        title: 'Role updated',
        description: `${updated.user.name} is now ${updated.role}.`,
        type: 'success',
      });
    },
    onError: (err) => {
      toast.add({
        title: 'Could not update role',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
    onSettled: () => {
      setUpdatingMemberId(null);
    },
  });

  const removeMutation = useMutation({
    mutationFn: (member: WorkspaceMember) => removeMember(workspace.id, member.id),
    onSuccess: async (message, member) => {
      const isSelf = member.userId === currentUserId;
      setConfirmTarget(null);

      if (isSelf) {
        queryClient.removeQueries({ queryKey: workspaceKeys.detail(workspace.id) });
        queryClient.removeQueries({ queryKey: workspaceKeys.invites(workspace.id) });
        await queryClient.invalidateQueries({ queryKey: workspaceKeys.list() });
        toast.add({
          title: 'Left workspace',
          description: message,
          type: 'info',
        });
        onLeftWorkspace();
        return;
      }

      await queryClient.invalidateQueries({ queryKey: workspaceKeys.detail(workspace.id) });
      toast.add({
        title: 'Member removed',
        description: `${member.user.name} has been removed.`,
        type: 'success',
      });
    },
    onError: (err) => {
      toast.add({
        title: 'Action failed',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
  });

  function canEditRole(target: WorkspaceMember): boolean {
    if (target.userId === currentUserId) return false;
    if (actorRole === 'OWNER') return true;
    if (actorRole === 'ADMIN') return target.role !== 'OWNER';
    return false;
  }

  function getAvailableRoles(): WorkspaceRole[] {
    if (actorRole === 'OWNER') return ['OWNER', 'ADMIN', 'MEMBER'];
    return ['ADMIN', 'MEMBER'];
  }

  function canRemoveMember(target: WorkspaceMember): boolean {
    const isSelf = target.userId === currentUserId;
    if (isSelf) return true;
    if (actorRole === 'OWNER') return target.role !== 'OWNER';
    if (actorRole === 'ADMIN') return target.role === 'MEMBER';
    return false;
  }

  const isRemovingSelf = confirmTarget?.userId === currentUserId;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Members ({workspace.members.length})</CardTitle>
          <CardDescription>
            Manage team access and roles inside {workspace.name}.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Member</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="pr-6 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workspace.members.map((member) => {
                  const isSelf = member.userId === currentUserId;
                  const editable = canEditRole(member);
                  const removable = canRemoveMember(member);
                  const isUpdating = updatingMemberId === member.id;

                  return (
                    <TableRow key={member.id}>
                      <TableCell className="pl-6">
                        <div className="flex items-center gap-3">
                          <Avatar size="sm">
                            {member.user.avatarUrl && (
                              <AvatarImage
                                src={member.user.avatarUrl}
                                alt={member.user.name}
                              />
                            )}
                            <AvatarFallback>{getInitials(member.user.name)}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 font-medium text-foreground">
                              <span className="truncate">{member.user.name}</span>
                              {isSelf && (
                                <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                                  You
                                </Badge>
                              )}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {member.user.email}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {editable ? (
                          <div className="flex items-center gap-2">
                            <select
                              aria-label={`Role for ${member.user.name}`}
                              value={member.role}
                              disabled={isUpdating}
                              onChange={(e) =>
                                roleMutation.mutate({
                                  memberId: member.id,
                                  role: e.target.value as WorkspaceRole,
                                })
                              }
                              className="h-8 rounded-lg border border-input bg-background px-2 text-xs font-medium outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                            >
                              {getAvailableRoles().map((roleOption) => (
                                <option key={roleOption} value={roleOption}>
                                  {roleOption}
                                </option>
                              ))}
                            </select>
                            {isUpdating && (
                              <Loader2Icon
                                className="size-3.5 animate-spin text-muted-foreground"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                        ) : (
                          <Badge variant={getRoleBadgeVariant(member.role)}>
                            {member.role}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatWorkspaceDate(member.joinedAt)}
                      </TableCell>
                      <TableCell className="pr-6 text-right">
                        {removable ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className={
                              isSelf
                                ? 'text-muted-foreground hover:text-destructive'
                                : 'text-destructive hover:bg-destructive/10 hover:text-destructive'
                            }
                            onClick={() => setConfirmTarget(member)}
                          >
                            {isSelf ? (
                              <>
                                <LogOutIcon className="size-3.5" aria-hidden="true" />
                                Leave
                              </>
                            ) : (
                              <>
                                <Trash2Icon className="size-3.5" aria-hidden="true" />
                                Remove
                              </>
                            )}
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={confirmTarget !== null}
        onOpenChange={(open) => {
          if (!open && !removeMutation.isPending) {
            setConfirmTarget(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {isRemovingSelf ? 'Leave workspace?' : 'Remove member?'}
            </DialogTitle>
            <DialogDescription>
              {isRemovingSelf
                ? `You will lose access to ${workspace.name} until someone invites you back.`
                : `${confirmTarget?.user.name ?? 'This member'} will immediately lose access to ${workspace.name}.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmTarget(null)}
              disabled={removeMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (confirmTarget) {
                  removeMutation.mutate(confirmTarget);
                }
              }}
              disabled={removeMutation.isPending}
            >
              {removeMutation.isPending && (
                <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
              )}
              {isRemovingSelf ? 'Leave workspace' : 'Remove member'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
