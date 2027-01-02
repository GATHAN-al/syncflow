'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckIcon,
  CircleAlertIcon,
  Loader2Icon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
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
import { createLabel, deleteLabel, kanbanKeys, updateLabel } from '@/lib/kanban-api';
import { cn } from '@/lib/utils';
import type { LabelDto } from '@/types/kanban';

const LABEL_COLOR_PRESETS = [
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#06b6d4',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
] as const;

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

interface ManageLabelsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  boardId: string;
  labels: LabelDto[];
  onLabelDeleted?: (labelId: string) => void;
}

export function ManageLabelsDialog({
  open,
  onOpenChange,
  workspaceId,
  boardId,
  labels,
  onLabelDeleted,
}: ManageLabelsDialogProps) {
  const queryClient = useQueryClient();

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<string>(LABEL_COLOR_PRESETS[5]);
  const [formError, setFormError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<string>(LABEL_COLOR_PRESETS[5]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  async function invalidateLabelQueries() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: kanbanKeys.board(workspaceId, boardId) }),
      queryClient.invalidateQueries({ queryKey: kanbanKeys.labels(workspaceId, boardId) }),
      queryClient.invalidateQueries({
        queryKey: kanbanKeys.boardTasksRoot(workspaceId, boardId),
      }),
    ]);
  }

  const createMutation = useMutation({
    mutationFn: (payload: { name: string; color: string }) =>
      createLabel(workspaceId, boardId, payload),
    onSuccess: async (created) => {
      setNewName('');
      setFormError(null);
      await invalidateLabelQueries();
      toast.add({
        title: 'Label created',
        description: `"${created.name}" is ready to use on tasks.`,
        type: 'success',
      });
    },
    onError: (err) => {
      setFormError(getApiErrorMessage(err, 'Failed to create label.'));
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      labelId,
      name,
      color,
    }: {
      labelId: string;
      name: string;
      color: string;
    }) => updateLabel(workspaceId, boardId, labelId, { name, color }),
    onSuccess: async () => {
      setEditingId(null);
      setFormError(null);
      await invalidateLabelQueries();
      toast.add({ title: 'Label updated', type: 'success' });
    },
    onError: (err) => {
      setFormError(getApiErrorMessage(err, 'Failed to update label.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (labelId: string) => deleteLabel(workspaceId, boardId, labelId),
    onSuccess: async (_msg, labelId) => {
      setConfirmDeleteId(null);
      if (editingId === labelId) setEditingId(null);
      onLabelDeleted?.(labelId);
      await invalidateLabelQueries();
      toast.add({ title: 'Label deleted', type: 'info' });
    },
    onError: (err) => {
      toast.add({
        title: 'Failed to delete label',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
  });

  function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    const trimmedName = newName.trim();
    const normalizedColor = newColor.trim().toLowerCase();

    if (trimmedName.length < 1 || trimmedName.length > 32) {
      setFormError('Label name must be between 1 and 32 characters.');
      return;
    }
    if (!HEX_COLOR_REGEX.test(normalizedColor)) {
      setFormError('Color must be a valid hex code (#RRGGBB).');
      return;
    }

    createMutation.mutate({ name: trimmedName, color: normalizedColor });
  }

  function startEditing(label: LabelDto) {
    setFormError(null);
    setConfirmDeleteId(null);
    setEditingId(label.id);
    setEditName(label.name);
    setEditColor(label.color);
  }

  function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingId) return;
    setFormError(null);

    const trimmedName = editName.trim();
    const normalizedColor = editColor.trim().toLowerCase();

    if (trimmedName.length < 1 || trimmedName.length > 32) {
      setFormError('Label name must be between 1 and 32 characters.');
      return;
    }
    if (!HEX_COLOR_REGEX.test(normalizedColor)) {
      setFormError('Color must be a valid hex code (#RRGGBB).');
      return;
    }

    updateMutation.mutate({
      labelId: editingId,
      name: trimmedName,
      color: normalizedColor,
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setFormError(null);
          setEditingId(null);
          setConfirmDeleteId(null);
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Manage board labels</DialogTitle>
          <DialogDescription>
            Create color-coded labels to categorize and filter tasks on this board.
          </DialogDescription>
        </DialogHeader>

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleCreate} className="space-y-3 rounded-xl border bg-muted/30 p-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              placeholder="New label name (e.g. Bug, Backend)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              disabled={createMutation.isPending}
              maxLength={32}
              className="bg-background"
            />
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Pick new label color"
                value={HEX_COLOR_REGEX.test(newColor) ? newColor : '#3b82f6'}
                onChange={(e) => setNewColor(e.target.value)}
                disabled={createMutation.isPending}
                className="h-8 w-10 shrink-0 cursor-pointer rounded-md border border-input bg-background p-0.5"
              />
              <Button
                type="submit"
                size="sm"
                disabled={createMutation.isPending || !newName.trim()}
                className="shrink-0"
              >
                {createMutation.isPending ? (
                  <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <PlusIcon className="size-4" aria-hidden="true" />
                )}
                Add
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {LABEL_COLOR_PRESETS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Select color ${hex}`}
                onClick={() => setNewColor(hex)}
                className={cn(
                  'flex size-6 items-center justify-center rounded-full border transition-transform hover:scale-105',
                  newColor.toLowerCase() === hex
                    ? 'border-foreground ring-2 ring-ring/50'
                    : 'border-transparent'
                )}
                style={{ backgroundColor: hex }}
              >
                {newColor.toLowerCase() === hex && (
                  <CheckIcon className="size-3 text-white drop-shadow" aria-hidden="true" />
                )}
              </button>
            ))}
            <Input
              aria-label="Hex color code"
              value={newColor}
              onChange={(e) => setNewColor(e.target.value)}
              maxLength={7}
              placeholder="#3b82f6"
              className="ml-auto h-7 w-24 bg-background font-mono text-xs"
            />
          </div>
        </form>

        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            Existing labels ({labels.length})
          </p>

          {labels.length === 0 ? (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              No labels yet. Add your first label above.
            </p>
          ) : (
            <ul className="divide-y rounded-xl border">
              {labels.map((label) => {
                const isEditingRow = editingId === label.id;
                const isConfirmingDelete = confirmDeleteId === label.id;

                return (
                  <li key={label.id} className="p-2.5">
                    {isEditingRow ? (
                      <form onSubmit={handleSaveEdit} className="space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label="Edit label color"
                            value={HEX_COLOR_REGEX.test(editColor) ? editColor : '#3b82f6'}
                            onChange={(e) => setEditColor(e.target.value)}
                            disabled={updateMutation.isPending}
                            className="h-8 w-10 shrink-0 cursor-pointer rounded-md border border-input bg-background p-0.5"
                          />
                          <Input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            disabled={updateMutation.isPending}
                            maxLength={32}
                            className="h-8"
                          />
                          <Button
                            type="submit"
                            size="xs"
                            disabled={updateMutation.isPending || !editName.trim()}
                          >
                            {updateMutation.isPending && (
                              <Loader2Icon className="size-3 animate-spin" aria-hidden="true" />
                            )}
                            Save
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label="Cancel editing label"
                            onClick={() => setEditingId(null)}
                            disabled={updateMutation.isPending}
                          >
                            <XIcon className="size-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {LABEL_COLOR_PRESETS.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              aria-label={`Set label color ${hex}`}
                              onClick={() => setEditColor(hex)}
                              className={cn(
                                'flex size-5 items-center justify-center rounded-full border',
                                editColor.toLowerCase() === hex
                                  ? 'border-foreground ring-2 ring-ring/40'
                                  : 'border-transparent'
                              )}
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="size-3.5 shrink-0 rounded-full border border-black/10"
                            style={{ backgroundColor: label.color }}
                            aria-hidden="true"
                          />
                          <span className="truncate text-sm font-medium">{label.name}</span>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {label.color}
                          </span>
                        </div>

                        {isConfirmingDelete ? (
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              type="button"
                              variant="destructive"
                              size="xs"
                              disabled={deleteMutation.isPending}
                              onClick={() => deleteMutation.mutate(label.id)}
                            >
                              {deleteMutation.isPending && (
                                <Loader2Icon className="size-3 animate-spin" aria-hidden="true" />
                              )}
                              Delete
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              disabled={deleteMutation.isPending}
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label={`Edit label ${label.name}`}
                              onClick={() => startEditing(label)}
                            >
                              <PencilIcon className="size-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label={`Delete label ${label.name}`}
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => setConfirmDeleteId(label.id)}
                            >
                              <Trash2Icon className="size-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
