'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleAlertIcon, Loader2Icon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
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
import { createWorkspace, workspaceKeys } from '@/lib/workspace-api';
import type { WorkspaceSummary } from '@/types/workspace';

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

interface CreateWorkspaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (workspace: WorkspaceSummary) => void;
}

export function CreateWorkspaceDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateWorkspaceDialogProps) {
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: createWorkspace,
    onSuccess: async (workspace) => {
      await queryClient.invalidateQueries({ queryKey: workspaceKeys.list() });
      toast.add({
        title: 'Workspace created',
        description: `${workspace.name} is ready to use.`,
        type: 'success',
      });
      resetForm();
      onOpenChange(false);
      onCreated?.(workspace);
    },
    onError: (err) => {
      setError(getApiErrorMessage(err, 'Failed to create workspace.'));
    },
  });

  function resetForm() {
    setName('');
    setSlug('');
    setDescription('');
    setError(null);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && mutation.isPending) return;
    if (!nextOpen) {
      resetForm();
    }
    onOpenChange(nextOpen);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedSlug = slug.trim().toLowerCase();
    const trimmedDescription = description.trim();

    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setError('Workspace name must be between 2 and 80 characters.');
      return;
    }

    if (trimmedSlug.length > 0) {
      if (trimmedSlug.length < 3 || trimmedSlug.length > 60) {
        setError('Slug must be between 3 and 60 characters.');
        return;
      }
      if (!SLUG_REGEX.test(trimmedSlug)) {
        setError('Slug may only contain lowercase letters, numbers, and single hyphens.');
        return;
      }
    }

    if (trimmedDescription.length > 500) {
      setError('Description must be at most 500 characters.');
      return;
    }

    mutation.mutate({
      name: trimmedName,
      ...(trimmedSlug ? { slug: trimmedSlug } : {}),
      ...(trimmedDescription ? { description: trimmedDescription } : {}),
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create workspace</DialogTitle>
          <DialogDescription>
            Workspaces keep your team&apos;s boards, members, and invites organized.
          </DialogDescription>
        </DialogHeader>

        <form id="create-workspace-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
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
            <label htmlFor="ws-name" className="text-sm font-medium">
              Workspace name
            </label>
            <Input
              id="ws-name"
              placeholder="Acme Product Team"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={mutation.isPending}
              maxLength={80}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ws-slug" className="text-sm font-medium">
              Slug <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Input
              id="ws-slug"
              placeholder="acme-product-team"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              disabled={mutation.isPending}
              maxLength={60}
            />
            <p className="text-xs text-muted-foreground">
              Leave blank to generate automatically from the name.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ws-description" className="text-sm font-medium">
              Description <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <textarea
              id="ws-description"
              rows={3}
              placeholder="What is this workspace for?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={mutation.isPending}
              maxLength={500}
              className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
            />
          </div>
        </form>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={mutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-workspace-form"
            disabled={mutation.isPending}
          >
            {mutation.isPending && (
              <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
            )}
            {mutation.isPending ? 'Creating...' : 'Create workspace'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
