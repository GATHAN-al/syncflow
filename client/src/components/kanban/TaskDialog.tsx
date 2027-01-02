'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleAlertIcon, Loader2Icon, Trash2Icon } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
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
import {
  createTask,
  dateInputToIso,
  deleteTask,
  kanbanKeys,
  TASK_PRIORITY_OPTIONS,
  toDateInputValue,
  updateTask,
  type UpdateTaskPayload,
} from '@/lib/kanban-api';
import type { BoardTaskDto, TaskPriority } from '@/types/kanban';
import type { WorkspaceMember } from '@/types/workspace';

interface TaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  boardId: string;
  columnId: string | null;
  columnTitle?: string;
  task: BoardTaskDto | null;
  members: WorkspaceMember[];
}

export function TaskDialog({
  open,
  onOpenChange,
  workspaceId,
  boardId,
  columnId,
  columnTitle,
  task,
  members,
}: TaskDialogProps) {
  const queryClient = useQueryClient();
  const isEditing = task !== null;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [dueDate, setDueDate] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmDeleteOpen(false);
    if (task) {
      setTitle(task.title);
      setDescription(task.description ?? '');
      setPriority(task.priority);
      setDueDate(toDateInputValue(task.dueDate));
      setAssigneeId(task.assigneeId ?? '');
    } else {
      setTitle('');
      setDescription('');
      setPriority('MEDIUM');
      setDueDate('');
      setAssigneeId('');
    }
  }, [open, task]);

  const boardKey = kanbanKeys.board(workspaceId, boardId);

  const createMutation = useMutation({
    mutationFn: (payload: {
      targetColumnId: string;
      title: string;
      description: string | null;
      priority: TaskPriority;
      dueDate: string | null;
      assigneeId: string | null;
    }) =>
      createTask(workspaceId, boardId, payload.targetColumnId, {
        title: payload.title,
        description: payload.description,
        priority: payload.priority,
        dueDate: payload.dueDate,
        assigneeId: payload.assigneeId,
      }),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: boardKey });
      toast.add({
        title: 'Task created',
        description: `"${created.title}" added to the board.`,
        type: 'success',
      });
      onOpenChange(false);
    },
    onError: (err) => {
      setError(getApiErrorMessage(err, 'Failed to create task.'));
    },
  });

  const updateMutation = useMutation({
    mutationFn: (payload: UpdateTaskPayload) =>
      updateTask(workspaceId, boardId, task!.id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: boardKey });
      toast.add({
        title: 'Task updated',
        description: 'Changes saved successfully.',
        type: 'success',
      });
      onOpenChange(false);
    },
    onError: (err) => {
      setError(getApiErrorMessage(err, 'Failed to update task.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteTask(workspaceId, boardId, task!.id),
    onSuccess: async () => {
      setConfirmDeleteOpen(false);
      await queryClient.invalidateQueries({ queryKey: boardKey });
      toast.add({
        title: 'Task deleted',
        description: 'The task has been removed from this board.',
        type: 'info',
      });
      onOpenChange(false);
    },
    onError: (err) => {
      toast.add({
        title: 'Failed to delete task',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
  });

  const isBusy =
    createMutation.isPending || updateMutation.isPending || deleteMutation.isPending;

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && isBusy) return;
    onOpenChange(nextOpen);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    const normalizedDueDate = dateInputToIso(dueDate);
    const normalizedAssignee = assigneeId.trim() ? assigneeId.trim() : null;

    if (trimmedTitle.length < 1 || trimmedTitle.length > 160) {
      setError('Task title must be between 1 and 160 characters.');
      return;
    }

    if (trimmedDescription.length > 5000) {
      setError('Description must be at most 5000 characters.');
      return;
    }

    if (dueDate.trim() && !normalizedDueDate) {
      setError('Please enter a valid due date.');
      return;
    }

    if (isEditing && task) {
      const payload: UpdateTaskPayload = {};
      if (trimmedTitle !== task.title) payload.title = trimmedTitle;

      const nextDesc = trimmedDescription === '' ? null : trimmedDescription;
      if (nextDesc !== task.description) payload.description = nextDesc;

      if (priority !== task.priority) payload.priority = priority;

      const currentDueDateInput = toDateInputValue(task.dueDate);
      if (dueDate.trim() !== currentDueDateInput) {
        payload.dueDate = normalizedDueDate;
      }

      if (normalizedAssignee !== task.assigneeId) {
        payload.assigneeId = normalizedAssignee;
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
      return;
    }

    if (!columnId) {
      setError('Target column is missing.');
      return;
    }

    createMutation.mutate({
      targetColumnId: columnId,
      title: trimmedTitle,
      description: trimmedDescription === '' ? null : trimmedDescription,
      priority,
      dueDate: normalizedDueDate,
      assigneeId: normalizedAssignee,
    });
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{isEditing ? 'Edit task' : 'New task'}</DialogTitle>
            <DialogDescription>
              {isEditing
                ? 'Update task details, priority, due date, or assignee.'
                : `Add a task${columnTitle ? ` to "${columnTitle}"` : ''}.`}
            </DialogDescription>
          </DialogHeader>

          <form id="task-dialog-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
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
              <label htmlFor="task-title" className="text-sm font-medium">
                Title
              </label>
              <Input
                id="task-title"
                placeholder="Implement drag-and-drop sync"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={isBusy}
                maxLength={160}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="task-description" className="text-sm font-medium">
                Description <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <textarea
                id="task-description"
                rows={4}
                placeholder="Add acceptance criteria, links, or notes..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={isBusy}
                maxLength={5000}
                className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label htmlFor="task-priority" className="text-sm font-medium">
                  Priority
                </label>
                <select
                  id="task-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  disabled={isBusy}
                  className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                >
                  {TASK_PRIORITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="task-due-date" className="text-sm font-medium">
                  Due date
                </label>
                <Input
                  id="task-due-date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  disabled={isBusy}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="task-assignee" className="text-sm font-medium">
                  Assignee
                </label>
                <select
                  id="task-assignee"
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  disabled={isBusy}
                  className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                >
                  <option value="">Unassigned</option>
                  {members.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {member.user.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </form>

          <DialogFooter className="sm:justify-between">
            {isEditing ? (
              <Button
                type="button"
                variant="destructive"
                onClick={() => setConfirmDeleteOpen(true)}
                disabled={isBusy}
              >
                <Trash2Icon className="size-4" aria-hidden="true" />
                Delete
              </Button>
            ) : (
              <span />
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={isBusy}
              >
                Cancel
              </Button>
              <Button type="submit" form="task-dialog-form" disabled={isBusy}>
                {(createMutation.isPending || updateMutation.isPending) && (
                  <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
                )}
                {isEditing
                  ? updateMutation.isPending
                    ? 'Saving...'
                    : 'Save changes'
                  : createMutation.isPending
                    ? 'Creating...'
                    : 'Create task'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmDeleteOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !deleteMutation.isPending) {
            setConfirmDeleteOpen(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete task?</DialogTitle>
            <DialogDescription>
              &ldquo;{task?.title}&rdquo; will be permanently deleted along with its
              comments.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmDeleteOpen(false)}
              disabled={deleteMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => deleteMutation.mutate()}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending && (
                <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
              )}
              Delete task
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
