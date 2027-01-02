'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Loader2Icon,
  MessageSquareIcon,
  PencilIcon,
  SendIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { getApiErrorMessage } from '@/lib/api';
import {
  createComment,
  deleteComment,
  formatRelativeTime,
  kanbanKeys,
  updateComment,
} from '@/lib/kanban-api';
import { formatWorkspaceDateTime, getInitials } from '@/lib/workspace-api';
import type { CommentDto } from '@/types/kanban';
import type { WorkspaceRole } from '@/types/workspace';

interface TaskCommentsSectionProps {
  workspaceId: string;
  boardId: string;
  taskId: string;
  comments: CommentDto[];
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  onRetry: () => void;
  currentUserId: string;
  myRole: WorkspaceRole;
}

export function TaskCommentsSection({
  workspaceId,
  boardId,
  taskId,
  comments,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  currentUserId,
  myRole,
}: TaskCommentsSectionProps) {
  const queryClient = useQueryClient();

  const [newContent, setNewContent] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isPrivileged = myRole === 'OWNER' || myRole === 'ADMIN';

  async function invalidateCommentQueries() {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: kanbanKeys.taskDetail(workspaceId, boardId, taskId),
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
    mutationFn: (content: string) => createComment(workspaceId, boardId, taskId, content),
    onSuccess: async () => {
      setNewContent('');
      await invalidateCommentQueries();
    },
    onError: (err) => {
      toast.add({
        title: 'Could not post comment',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ commentId, content }: { commentId: string; content: string }) =>
      updateComment(workspaceId, boardId, taskId, commentId, content),
    onSuccess: async () => {
      setEditingId(null);
      setEditContent('');
      await invalidateCommentQueries();
    },
    onError: (err) => {
      toast.add({
        title: 'Could not update comment',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (commentId: string) =>
      deleteComment(workspaceId, boardId, taskId, commentId),
    onSuccess: async () => {
      setConfirmDeleteId(null);
      await invalidateCommentQueries();
    },
    onError: (err) => {
      toast.add({
        title: 'Could not delete comment',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
  });

  function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = newContent.trim();
    if (!trimmed) return;
    createMutation.mutate(trimmed);
  }

  function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingId) return;
    const trimmed = editContent.trim();
    if (!trimmed) return;
    updateMutation.mutate({ commentId: editingId, content: trimmed });
  }

  return (
    <div className="space-y-4 border-t pt-4">
      <div className="flex items-center gap-2">
        <MessageSquareIcon className="size-4 text-muted-foreground" aria-hidden="true" />
        <h3 className="text-sm font-semibold">Comments ({comments.length})</h3>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full rounded-lg" />
          <Skeleton className="h-14 w-full rounded-lg" />
        </div>
      ) : isError ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <span>{errorMessage || 'Failed to load comments.'}</span>
          <Button type="button" variant="outline" size="xs" onClick={onRetry}>
            Retry
          </Button>
        </div>
      ) : comments.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
          No comments yet. Start the discussion below.
        </p>
      ) : (
        <ul className="space-y-3">
          {comments.map((comment) => {
            const isAuthor = comment.authorId === currentUserId;
            const canEdit = isAuthor;
            const canDelete = isAuthor || isPrivileged;
            const isEditingRow = editingId === comment.id;
            const isConfirmingDelete = confirmDeleteId === comment.id;
            const wasEdited =
              Math.abs(
                new Date(comment.updatedAt).getTime() -
                  new Date(comment.createdAt).getTime()
              ) > 1000;

            return (
              <li
                key={comment.id}
                className="flex gap-2.5 rounded-lg border bg-muted/25 p-3"
              >
                <Avatar size="sm" className="mt-0.5">
                  {comment.author.avatarUrl && (
                    <AvatarImage
                      src={comment.author.avatarUrl}
                      alt={comment.author.name}
                    />
                  )}
                  <AvatarFallback className="text-[10px]">
                    {getInitials(comment.author.name)}
                  </AvatarFallback>
                </Avatar>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold text-foreground">
                        {comment.author.name}
                      </span>
                      <span
                        className="text-muted-foreground"
                        title={formatWorkspaceDateTime(comment.createdAt)}
                      >
                        {formatRelativeTime(comment.createdAt)}
                      </span>
                      {wasEdited && (
                        <span className="text-[11px] text-muted-foreground">(edited)</span>
                      )}
                    </div>

                    {!isEditingRow && (canEdit || canDelete) && (
                      <div className="flex items-center gap-1">
                        {isConfirmingDelete ? (
                          <>
                            <Button
                              type="button"
                              variant="destructive"
                              size="xs"
                              disabled={deleteMutation.isPending}
                              onClick={() => deleteMutation.mutate(comment.id)}
                            >
                              {deleteMutation.isPending && (
                                <Loader2Icon
                                  className="size-3 animate-spin"
                                  aria-hidden="true"
                                />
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
                          </>
                        ) : (
                          <>
                            {canEdit && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label="Edit comment"
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  setEditingId(comment.id);
                                  setEditContent(comment.content);
                                }}
                              >
                                <PencilIcon className="size-3" aria-hidden="true" />
                              </Button>
                            )}
                            {canDelete && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label="Delete comment"
                                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                onClick={() => setConfirmDeleteId(comment.id)}
                              >
                                <Trash2Icon className="size-3" aria-hidden="true" />
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {isEditingRow ? (
                    <form onSubmit={handleSaveEdit} className="space-y-2">
                      <textarea
                        rows={3}
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        disabled={updateMutation.isPending}
                        maxLength={5000}
                        className="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                      />
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="submit"
                          size="xs"
                          disabled={updateMutation.isPending || !editContent.trim()}
                        >
                          {updateMutation.isPending && (
                            <Loader2Icon
                              className="size-3 animate-spin"
                              aria-hidden="true"
                            />
                          )}
                          Save
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          disabled={updateMutation.isPending}
                          onClick={() => {
                            setEditingId(null);
                            setEditContent('');
                          }}
                        >
                          <XIcon className="size-3" aria-hidden="true" />
                          Cancel
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                      {comment.content}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <form onSubmit={handleCreate} className="space-y-2">
        <textarea
          rows={2}
          placeholder="Write a comment..."
          value={newContent}
          onChange={(e) => setNewContent(e.target.value)}
          disabled={createMutation.isPending}
          maxLength={5000}
          className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
        />
        <div className="flex justify-end">
          <Button
            type="submit"
            size="sm"
            disabled={createMutation.isPending || !newContent.trim()}
          >
            {createMutation.isPending ? (
              <Loader2Icon className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <SendIcon className="size-3.5" aria-hidden="true" />
            )}
            Post comment
          </Button>
        </div>
      </form>
    </div>
  );
}
