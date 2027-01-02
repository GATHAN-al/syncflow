'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleAlertIcon, Loader2Icon, Trash2Icon } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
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
import { toast } from '@/components/ui/toast';
import { getApiErrorMessage } from '@/lib/api';
import {
  deleteWorkspace,
  updateWorkspace,
  workspaceKeys,
  type UpdateWorkspacePayload,
} from '@/lib/workspace-api';
import type { WorkspaceDetail } from '@/types/workspace';

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

interface WorkspaceSettingsTabProps {
  workspace: WorkspaceDetail;
  onDeleted: () => void;
}

export function WorkspaceSettingsTab({
  workspace,
  onDeleted,
}: WorkspaceSettingsTabProps) {
  const queryClient = useQueryClient();

  const canEdit = workspace.myRole === 'OWNER' || workspace.myRole === 'ADMIN';
  const isOwner = workspace.myRole === 'OWNER';

  const [name, setName] = useState(workspace.name);
  const [slug, setSlug] = useState(workspace.slug);
  const [description, setDescription] = useState(workspace.description ?? '');
  const [error, setError] = useState<string | null>(null);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [confirmName, setConfirmName] = useState('');

  useEffect(() => {
    setName(workspace.name);
    setSlug(workspace.slug);
    setDescription(workspace.description ?? '');
    setError(null);
  }, [workspace.id, workspace.name, workspace.slug, workspace.description]);

  const updateMutation = useMutation({
    mutationFn: (payload: UpdateWorkspacePayload) => updateWorkspace(workspace.id, payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: workspaceKeys.detail(workspace.id) }),
        queryClient.invalidateQueries({ queryKey: workspaceKeys.list() }),
      ]);
      toast.add({
        title: 'Workspace updated',
        description: 'Your changes have been saved.',
        type: 'success',
      });
    },
    onError: (err) => {
      setError(getApiErrorMessage(err, 'Failed to update workspace.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteWorkspace(workspace.id),
    onSuccess: async (message) => {
      setDeleteDialogOpen(false);
      queryClient.removeQueries({ queryKey: workspaceKeys.detail(workspace.id) });
      queryClient.removeQueries({ queryKey: workspaceKeys.invites(workspace.id) });
      await queryClient.invalidateQueries({ queryKey: workspaceKeys.list() });
      toast.add({
        title: 'Workspace deleted',
        description: message,
        type: 'info',
      });
      onDeleted();
    },
    onError: (err) => {
      toast.add({
        title: 'Failed to delete workspace',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
  });

  function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canEdit) return;
    setError(null);

    const trimmedName = name.trim();
    const trimmedSlug = slug.trim().toLowerCase();
    const trimmedDescription = description.trim();

    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setError('Workspace name must be between 2 and 80 characters.');
      return;
    }
    if (trimmedSlug.length < 3 || trimmedSlug.length > 60 || !SLUG_REGEX.test(trimmedSlug)) {
      setError(
        'Slug must be 3-60 characters and contain only lowercase letters, numbers, and single hyphens.'
      );
      return;
    }
    if (trimmedDescription.length > 500) {
      setError('Description must be at most 500 characters.');
      return;
    }

    const payload: UpdateWorkspacePayload = {};
    if (trimmedName !== workspace.name) payload.name = trimmedName;
    if (trimmedSlug !== workspace.slug) payload.slug = trimmedSlug;
    const currentDescription = workspace.description ?? '';
    if (trimmedDescription !== currentDescription) {
      payload.description = trimmedDescription === '' ? null : trimmedDescription;
    }

    if (Object.keys(payload).length === 0) {
      toast.add({
        title: 'No changes',
        description: 'Update at least one field before saving.',
        type: 'info',
      });
      return;
    }

    updateMutation.mutate(payload);
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>General settings</CardTitle>
          <CardDescription>
            {canEdit
              ? 'Update the name, slug, or description for this workspace.'
              : 'Only workspace owners and admins can edit these settings.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4" noValidate>
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="settings-name" className="text-sm font-medium">
                Workspace name
              </label>
              <Input
                id="settings-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={!canEdit || updateMutation.isPending}
                maxLength={80}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="settings-slug" className="text-sm font-medium">
                Slug
              </label>
              <Input
                id="settings-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                disabled={!canEdit || updateMutation.isPending}
                maxLength={60}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="settings-description" className="text-sm font-medium">
                Description
              </label>
              <textarea
                id="settings-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={!canEdit || updateMutation.isPending}
                maxLength={500}
                placeholder="No description"
                className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
              />
            </div>

            {canEdit && (
              <div className="flex justify-end">
                <Button type="submit" disabled={updateMutation.isPending}>
                  {updateMutation.isPending && (
                    <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
                  )}
                  {updateMutation.isPending ? 'Saving...' : 'Save changes'}
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {isOwner && (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="text-destructive">Danger zone</CardTitle>
            <CardDescription>
              Permanently delete this workspace along with all its boards, tasks, members,
              and invites. This action cannot be undone.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-end">
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setConfirmName('');
                setDeleteDialogOpen(true);
              }}
            >
              <Trash2Icon className="size-4" aria-hidden="true" />
              Delete workspace
            </Button>
          </CardContent>
        </Card>
      )}

      <Dialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) {
            setDeleteDialogOpen(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete workspace permanently?</DialogTitle>
            <DialogDescription>
              Type <strong>{workspace.name}</strong> to confirm deleting this workspace
              and all associated data.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <label htmlFor="confirm-workspace-name" className="text-sm font-medium">
              Workspace name
            </label>
            <Input
              id="confirm-workspace-name"
              placeholder={workspace.name}
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              disabled={deleteMutation.isPending}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={deleteMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => deleteMutation.mutate()}
              disabled={
                deleteMutation.isPending || confirmName.trim() !== workspace.name
              }
            >
              {deleteMutation.isPending && (
                <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
              )}
              Delete workspace
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
