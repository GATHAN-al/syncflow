'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckIcon,
  CircleAlertIcon,
  Loader2Icon,
  TagIcon,
  Trash2Icon,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ManageLabelsDialog } from '@/components/kanban/ManageLabelsDialog';
import { TaskCommentsSection } from '@/components/kanban/TaskCommentsSection';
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
  attachLabelToTask,
  createTask,
  dateInputToIso,
  deleteTask,
  detachLabelFromTask,
  fetchTaskDetail,
  kanbanKeys,
  TASK_PRIORITY_OPTIONS,
  toDateInputValue,
  updateTask,
  type UpdateTaskPayload,
} from '@/lib/kanban-api';
import { cn } from '@/lib/utils';
import { formatWorkspaceDateTime } from '@/lib/workspace-api';
import type { BoardTaskDto, LabelDto, TaskPriority } from '@/types/kanban';
import type { WorkspaceMember, WorkspaceRole } from '@/types/workspace';

interface TaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  boardId: string;
  columnId: string | null;
  columnTitle?: string;
  task: BoardTaskDto | null;
  members: WorkspaceMember[];
  boardLabels: LabelDto[];
  currentUserId: string;
  myRole: WorkspaceRole;
  onLabelDeleted?: (labelId: string) => void;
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
  boardLabels,
  currentUserId,
  myRole,
  onLabelDeleted,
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
  const [manageLabelsOpen, setManageLabelsOpen] = useState(false);
  const [togglingLabelId, setTogglingLabelId] = useState<string | null>(null);

  const taskId = task?.id ?? null;

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmDeleteOpen(false);
    setManageLabelsOpen(false);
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
    // Reset form only when dialog opens or switches to a different task
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, taskId]);

  const boardKey = kanbanKeys.board(workspaceId, boardId);
  const taskDetailKey = taskId
    ? kanbanKeys.taskDetail(workspaceId, boardId, taskId)
    : null;

  const taskDetailQuery = useQuery({
    queryKey: taskDetailKey ?? ['kanban', 'task-idle'],
    queryFn: () => fetchTaskDetail(workspaceId, boardId, taskId!),
    enabled: Boolean(open && taskId),
  });

  async function invalidateBoardAndActivity() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: boardKey }),
      queryClient.invalidateQueries({
        queryKey: kanbanKeys.boardTasksRoot(workspaceId, boardId),
      }),
      queryClient.invalidateQueries({
        queryKey: kanbanKeys.boardActivity(workspaceId, boardId),
      }),
      queryClient.invalidateQueries({
        queryKey: kanbanKeys.workspaceActivity(workspaceId),
      }),
    ]);
  }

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
      await invalidateBoardAndActivity();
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
      await Promise.all([
        invalidateBoardAndActivity(),
        taskDetailKey
          ? queryClient.invalidateQueries({ queryKey: taskDetailKey })
          : Promise.resolve(),
      ]);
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
      if (taskDetailKey) {
        queryClient.removeQueries({ queryKey: taskDetailKey });
      }
      await invalidateBoardAndActivity();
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

  const toggleLabelMutation = useMutation({
    mutationFn: async ({ labelId, attached }: { labelId: string; attached: boolean }) => {
      if (!taskId) return;
      if (attached) {
        await detachLabelFromTask(workspaceId, boardId, taskId, labelId);
      } else {
        await attachLabelToTask(workspaceId, boardId, taskId, labelId);
      }
    },
    onMutate: ({ labelId }) => {
      setTogglingLabelId(labelId);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: boardKey }),
        queryClient.invalidateQueries({
          queryKey: kanbanKeys.boardTasksRoot(workspaceId, boardId),
        }),
        taskDetailKey
          ? queryClient.invalidateQueries({ queryKey: taskDetailKey })
          : Promise.resolve(),
      ]);
    },
    onError: (err) => {
      toast.add({
        title: 'Could not update label',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
    onSettled: () => {
      setTogglingLabelId(null);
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
      const baseTask = taskDetailQuery.data ?? task;
      const payload: UpdateTaskPayload = {};
      if (trimmedTitle !== baseTask.title) payload.title = trimmedTitle;

      const nextDesc = trimmedDescription === '' ? null : trimmedDescription;
      if (nextDesc !== baseTask.description) payload.description = nextDesc;

      if (priority !== baseTask.priority) payload.priority = priority;

      const currentDueDateInput = toDateInputValue(baseTask.dueDate);
      if (dueDate.trim() !== currentDueDateInput) {
        payload.dueDate = normalizedDueDate;
      }

      if (normalizedAssignee !== baseTask.assigneeId) {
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

  const activeTaskLabels = taskDetailQuery.data?.labels ?? task?.labels ?? [];
  const attachedLabelIds = new Set(activeTaskLabels.map((l) => l.id));

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          className={cn(
            'max-h-[90vh] overflow-y-auto',
            isEditing ? 'sm:max-w-3xl' : 'sm:max-w-lg'
          )}
        >
          <DialogHeader>
            <DialogTitle>{isEditing ? 'Task details' : 'New task'}</DialogTitle>
            <DialogDescription>
              {isEditing
                ? `In column "${columnTitle ?? 'Board'}" — update fields, manage labels, and discuss in comments.`
                : `Add a task${columnTitle ? ` to "${columnTitle}"` : ''}.`}
            </DialogDescription>
          </DialogHeader>

          <div
            className={cn(
              isEditing ? 'grid grid-cols-1 gap-6 md:grid-cols-5' : 'space-y-4'
            )}
          >
            <div className={cn(isEditing && 'space-y-5 md:col-span-3')}>
              <form
                id="task-dialog-form"
                onSubmit={handleSubmit}
                className="space-y-4"
                noValidate
              >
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
                    Description{' '}
                    <span className="font-normal text-muted-foreground">(optional)</span>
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

              {isEditing && taskId && (
                <TaskCommentsSection
                  workspaceId={workspaceId}
                  boardId={boardId}
                  taskId={taskId}
                  comments={taskDetailQuery.data?.comments ?? []}
                  isLoading={taskDetailQuery.isLoading}
                  isError={taskDetailQuery.isError}
                  errorMessage={
                    taskDetailQuery.isError
                      ? getApiErrorMessage(taskDetailQuery.error)
                      : undefined
                  }
                  onRetry={() => taskDetailQuery.refetch()}
                  currentUserId={currentUserId}
                  myRole={myRole}
                />
              )}
            </div>

            {isEditing && task && (
              <div className="space-y-4 md:col-span-2 md:border-l md:pl-5">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                      <TagIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
                      Labels
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setManageLabelsOpen(true)}
                    >
                      Manage
                    </Button>
                  </div>

                  {boardLabels.length === 0 ? (
                    <div className="rounded-lg border border-dashed p-3 text-center">
                      <p className="text-xs text-muted-foreground">No board labels yet.</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        className="mt-2"
                        onClick={() => setManageLabelsOpen(true)}
                      >
                        Create label
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {boardLabels.map((label) => {
                        const isAttached = attachedLabelIds.has(label.id);
                        const isToggling = togglingLabelId === label.id;

                        return (
                          <button
                            key={label.id}
                            type="button"
                            disabled={isToggling}
                            onClick={() =>
                              toggleLabelMutation.mutate({
                                labelId: label.id,
                                attached: isAttached,
                              })
                            }
                            aria-pressed={isAttached}
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-60',
                              isAttached
                                ? 'border-foreground/40 bg-accent text-foreground'
                                : 'border-border bg-background text-muted-foreground hover:border-foreground/25 hover:text-foreground'
                            )}
                          >
                            <span
                              className="size-2 rounded-full"
                              style={{ backgroundColor: label.color }}
                              aria-hidden="true"
                            />
                            <span className="max-w-28 truncate">{label.name}</span>
                            {isToggling ? (
                              <Loader2Icon
                                className="size-3 animate-spin"
                                aria-hidden="true"
                              />
                            ) : isAttached ? (
                              <CheckIcon className="size-3" aria-hidden="true" />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="space-y-2 rounded-xl border bg-muted/25 p-3 text-xs text-muted-foreground">
                  <div className="flex justify-between gap-2">
                    <span>Creator</span>
                    <span className="truncate font-medium text-foreground">
                      {taskDetailQuery.data?.creator?.name ?? task.creator?.name ?? '-'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Created</span>
                    <span className="font-medium text-foreground">
                      {formatWorkspaceDateTime(task.createdAt)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Updated</span>
                    <span className="font-medium text-foreground">
                      {formatWorkspaceDateTime(
                        taskDetailQuery.data?.updatedAt ?? task.updatedAt
                      )}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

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
              <p className="self-center text-xs text-muted-foreground">
                Save first to add labels &amp; comments.
              </p>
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

      <ManageLabelsDialog
        open={manageLabelsOpen}
        onOpenChange={setManageLabelsOpen}
        workspaceId={workspaceId}
        boardId={boardId}
        labels={boardLabels}
        onLabelDeleted={onLabelDeleted}
      />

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
