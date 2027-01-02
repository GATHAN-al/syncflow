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
import { createBoard, kanbanKeys } from '@/lib/kanban-api';
import type { BoardWithColumnsDto } from '@/types/kanban';

interface CreateBoardDialogProps {
  workspaceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (board: BoardWithColumnsDto) => void;
}

export function CreateBoardDialog({
  workspaceId,
  open,
  onOpenChange,
  onCreated,
}: CreateBoardDialogProps) {
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (payload: { title: string; description?: string }) =>
      createBoard(workspaceId, payload),
    onSuccess: async (board) => {
      await queryClient.invalidateQueries({ queryKey: kanbanKeys.boards(workspaceId) });
      toast.add({
        title: 'Board created',
        description: `${board.title} is ready with default columns.`,
        type: 'success',
      });
      resetForm();
      onOpenChange(false);
      onCreated?.(board);
    },
    onError: (err) => {
      setError(getApiErrorMessage(err, 'Failed to create board.'));
    },
  });

  function resetForm() {
    setTitle('');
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

    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();

    if (trimmedTitle.length < 2 || trimmedTitle.length > 100) {
      setError('Board title must be between 2 and 100 characters.');
      return;
    }

    if (trimmedDescription.length > 500) {
      setError('Description must be at most 500 characters.');
      return;
    }

    mutation.mutate({
      title: trimmedTitle,
      ...(trimmedDescription ? { description: trimmedDescription } : {}),
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create board</DialogTitle>
          <DialogDescription>
            New boards start with To Do, In Progress, and Done columns.
          </DialogDescription>
        </DialogHeader>

        <form id="create-board-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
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
            <label htmlFor="board-title" className="text-sm font-medium">
              Board title
            </label>
            <Input
              id="board-title"
              placeholder="Sprint 12 — Core Platform"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={mutation.isPending}
              maxLength={100}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="board-description" className="text-sm font-medium">
              Description <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <textarea
              id="board-description"
              rows={3}
              placeholder="What workflow or sprint does this board track?"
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
          <Button type="submit" form="create-board-form" disabled={mutation.isPending}>
            {mutation.isPending && (
              <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
            )}
            {mutation.isPending ? 'Creating...' : 'Create board'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
