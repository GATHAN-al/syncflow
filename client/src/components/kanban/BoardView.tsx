'use client';

import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeftIcon,
  CircleAlertIcon,
  HistoryIcon,
  Loader2Icon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  TagIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { BoardActivityDrawer } from '@/components/kanban/BoardActivityDrawer';
import { BoardPresenceBar } from '@/components/kanban/BoardPresenceBar';
import { KanbanColumn } from '@/components/kanban/KanbanColumn';
import { KanbanTaskCard } from '@/components/kanban/KanbanTaskCard';
import { ManageLabelsDialog } from '@/components/kanban/ManageLabelsDialog';
import { TaskDialog } from '@/components/kanban/TaskDialog';
import { useAuth } from '@/components/providers/AuthProvider';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { toast } from '@/components/ui/toast';
import { useBoardRealtime } from '@/hooks/useBoardRealtime';
import { getApiErrorMessage } from '@/lib/api';
import {
  createColumn,
  createTask,
  deleteBoard,
  deleteColumn,
  fetchBoardDetail,
  fetchTasks,
  kanbanKeys,
  moveColumnInBoard,
  moveTask,
  moveTaskInBoard,
  reorderColumn,
  TASK_PRIORITY_OPTIONS,
  updateBoard,
  updateColumn,
  type UpdateBoardPayload,
} from '@/lib/kanban-api';
import { cn } from '@/lib/utils';
import { fetchWorkspaceDetail, workspaceKeys } from '@/lib/workspace-api';
import type {
  BoardDetailDto,
  BoardTaskDto,
  ColumnWithTasksDto,
  TaskFilterParams,
  TaskPriority,
} from '@/types/kanban';

type ActiveDragItem =
  | { type: 'column'; column: ColumnWithTasksDto }
  | { type: 'task'; task: BoardTaskDto };

interface BoardViewProps {
  workspaceId: string;
  boardId: string;
}

function findColumnByTaskId(
  board: BoardDetailDto,
  taskId: string
): { column: ColumnWithTasksDto; taskIndex: number } | null {
  for (const column of board.columns) {
    const idx = column.tasks.findIndex((task) => task.id === taskId);
    if (idx !== -1) {
      return { column, taskIndex: idx };
    }
  }
  return null;
}

function getColumnIdFromDndId(rawId: string): string | null {
  if (rawId.startsWith('col:')) return rawId.slice(4);
  if (rawId.startsWith('col-drop:')) return rawId.slice(9);
  return null;
}

export function BoardView({ workspaceId, boardId }: BoardViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const dndId = useId();
  const { user } = useAuth();

  const boardKey = useMemo(
    () => kanbanKeys.board(workspaceId, boardId),
    [workspaceId, boardId]
  );

  const boardQuery = useQuery({
    queryKey: boardKey,
    queryFn: () => fetchBoardDetail(workspaceId, boardId),
    enabled: Boolean(workspaceId && boardId),
  });

  const workspaceQuery = useQuery({
    queryKey: workspaceKeys.detail(workspaceId),
    queryFn: () => fetchWorkspaceDetail(workspaceId),
    enabled: Boolean(workspaceId),
  });

  const myRole = workspaceQuery.data?.myRole ?? 'MEMBER';
  const canManageBoard = myRole === 'OWNER' || myRole === 'ADMIN';
  const members = workspaceQuery.data?.members ?? [];

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | ''>('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [labelFilter, setLabelFilter] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const activeFilters = useMemo<TaskFilterParams>(() => {
    const filters: TaskFilterParams = {};
    if (debouncedSearch) filters.search = debouncedSearch;
    if (priorityFilter) filters.priority = priorityFilter;
    if (assigneeFilter) filters.assigneeId = assigneeFilter;
    if (labelFilter) filters.labelId = labelFilter;
    return filters;
  }, [debouncedSearch, priorityFilter, assigneeFilter, labelFilter]);

  const hasAppliedFilters = Boolean(
    activeFilters.search ||
      activeFilters.priority ||
      activeFilters.assigneeId ||
      activeFilters.labelId
  );
  const isFilterActive = Boolean(
    searchInput.trim() || priorityFilter || assigneeFilter || labelFilter
  );

  const filteredTasksQuery = useQuery({
    queryKey: kanbanKeys.boardTasks(workspaceId, boardId, activeFilters),
    queryFn: () => fetchTasks(workspaceId, boardId, activeFilters),
    enabled: Boolean(workspaceId && boardId && hasAppliedFilters),
  });

  const [dragBoard, setDragBoard] = useState<BoardDetailDto | null>(null);
  const [activeDrag, setActiveDrag] = useState<ActiveDragItem | null>(null);
  const dragOriginRef = useRef<{ taskId: string; columnId: string; index: number } | null>(
    null
  );
  const isDraggingRef = useRef(false);
  const pendingMovesRef = useRef(0);

  const { connectionStatus, onlineUsers, flushDeferredBoardSync } = useBoardRealtime({
    workspaceId,
    boardId,
    userId: user?.id ?? null,
    isDraggingRef,
    onBoardDeleted: () => {
      toast.add({
        title: 'Board deleted',
        description: 'This board was deleted by another member.',
        type: 'info',
      });
      router.replace(`/workspaces/${workspaceId}`);
    },
    onWorkspaceDeleted: () => {
      toast.add({
        title: 'Workspace deleted',
        description: 'This workspace is no longer available.',
        type: 'info',
      });
      router.replace('/workspaces');
    },
  });

  const [isAddingColumn, setIsAddingColumn] = useState(false);
  const [newColumnTitle, setNewColumnTitle] = useState('');

  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [taskDialogColumn, setTaskDialogColumn] = useState<ColumnWithTasksDto | null>(null);
  const [editingTask, setEditingTask] = useState<BoardTaskDto | null>(null);

  const [manageLabelsOpen, setManageLabelsOpen] = useState(false);
  const [activityDrawerOpen, setActivityDrawerOpen] = useState(false);

  const [editBoardOpen, setEditBoardOpen] = useState(false);
  const [boardTitleDraft, setBoardTitleDraft] = useState('');
  const [boardDescDraft, setBoardDescDraft] = useState('');
  const [boardEditError, setBoardEditError] = useState<string | null>(null);

  const [deleteBoardOpen, setDeleteBoardOpen] = useState(false);
  const [deleteColumnTarget, setDeleteColumnTarget] = useState<ColumnWithTasksDto | null>(
    null
  );

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const collisionDetection: CollisionDetection = useCallback((args) => {
    const activeRawId = String(args.active.id);

    if (activeRawId.startsWith('col:')) {
      const columnContainers = args.droppableContainers.filter((container) =>
        String(container.id).startsWith('col:')
      );
      return closestCorners({
        ...args,
        droppableContainers: columnContainers,
      });
    }

    const pointerCollisions = pointerWithin(args);
    if (pointerCollisions.length > 0) {
      const taskHits = pointerCollisions.filter((c) => String(c.id).startsWith('task:'));
      if (taskHits.length > 0) return taskHits;

      const dropZoneHits = pointerCollisions.filter((c) =>
        String(c.id).startsWith('col-drop:')
      );
      if (dropZoneHits.length > 0) return dropZoneHits;

      return pointerCollisions;
    }

    const fallbackContainers = args.droppableContainers.filter((container) => {
      const id = String(container.id);
      return id.startsWith('task:') || id.startsWith('col-drop:');
    });
    return closestCorners({
      ...args,
      droppableContainers: fallbackContainers,
    });
  }, []);

  async function invalidateActivity() {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: kanbanKeys.boardActivity(workspaceId, boardId),
      }),
      queryClient.invalidateQueries({
        queryKey: kanbanKeys.workspaceActivity(workspaceId),
      }),
    ]);
  }

  const addColumnMutation = useMutation({
    mutationFn: (title: string) => createColumn(workspaceId, boardId, title),
    onSuccess: async () => {
      setNewColumnTitle('');
      setIsAddingColumn(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: boardKey }),
        invalidateActivity(),
      ]);
      toast.add({ title: 'Column added', type: 'success' });
    },
    onError: (err) => {
      toast.add({
        title: 'Could not add column',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
  });

  const renameColumnMutation = useMutation({
    mutationFn: ({ columnId, title }: { columnId: string; title: string }) =>
      updateColumn(workspaceId, boardId, columnId, title),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: boardKey }),
        invalidateActivity(),
      ]);
      toast.add({ title: 'Column renamed', type: 'success' });
    },
    onError: (err) => {
      toast.add({
        title: 'Could not rename column',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
  });

  const deleteColumnMutation = useMutation({
    mutationFn: (columnId: string) => deleteColumn(workspaceId, boardId, columnId),
    onSuccess: async () => {
      setDeleteColumnTarget(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: boardKey }),
        queryClient.invalidateQueries({
          queryKey: kanbanKeys.boardTasksRoot(workspaceId, boardId),
        }),
        invalidateActivity(),
      ]);
      toast.add({ title: 'Column deleted', type: 'info' });
    },
    onError: (err) => {
      toast.add({
        title: 'Could not delete column',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
  });

  const quickCreateTaskMutation = useMutation({
    mutationFn: ({ columnId, title }: { columnId: string; title: string }) =>
      createTask(workspaceId, boardId, columnId, { title, priority: 'MEDIUM' }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: boardKey }),
        queryClient.invalidateQueries({
          queryKey: kanbanKeys.boardTasksRoot(workspaceId, boardId),
        }),
        invalidateActivity(),
      ]);
    },
    onError: (err) => {
      toast.add({
        title: 'Could not create task',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
  });

  const reorderColumnMutation = useMutation({
    mutationFn: (vars: {
      columnId: string;
      prevColumnId: string | null;
      nextColumnId: string | null;
      previousBoard: BoardDetailDto | undefined;
    }) =>
      reorderColumn(workspaceId, boardId, vars.columnId, {
        prevColumnId: vars.prevColumnId,
        nextColumnId: vars.nextColumnId,
      }),
    onSuccess: async (result) => {
      if (pendingMovesRef.current === 1) {
        const positionById = new Map(result.columns.map((c) => [c.id, c.position]));
        queryClient.setQueryData<BoardDetailDto>(boardKey, (current) => {
          if (!current) return current;
          const nextColumns = current.columns
            .map((col) => {
              const serverPos = positionById.get(col.id);
              return serverPos !== undefined ? { ...col, position: serverPos } : col;
            })
            .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
          return { ...current, columns: nextColumns };
        });
        if (result.rebalanced) {
          await queryClient.invalidateQueries({ queryKey: boardKey });
        }
      }
      await invalidateActivity();
    },
    onError: async (err, vars) => {
      if (pendingMovesRef.current === 1 && vars.previousBoard) {
        queryClient.setQueryData(boardKey, vars.previousBoard);
      } else {
        await queryClient.invalidateQueries({ queryKey: boardKey });
      }
      toast.add({
        title: 'Could not reorder column',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
    onSettled: () => {
      pendingMovesRef.current = Math.max(0, pendingMovesRef.current - 1);
      if (pendingMovesRef.current === 0) {
        flushDeferredBoardSync();
      }
    },
  });

  const moveTaskMutation = useMutation({
    mutationFn: (vars: {
      taskId: string;
      targetColumnId: string;
      prevTaskId: string | null;
      nextTaskId: string | null;
      previousBoard: BoardDetailDto | undefined;
    }) =>
      moveTask(workspaceId, boardId, vars.taskId, {
        targetColumnId: vars.targetColumnId,
        prevTaskId: vars.prevTaskId,
        nextTaskId: vars.nextTaskId,
      }),
    onSuccess: async (result, vars) => {
      if (pendingMovesRef.current === 1) {
        const posById = new Map(result.tasks.map((item) => [item.id, item]));
        queryClient.setQueryData<BoardDetailDto>(boardKey, (current) => {
          if (!current) return current;
          const nextColumns = current.columns.map((col) => {
            if (col.id !== vars.targetColumnId) {
              return {
                ...col,
                tasks: col.tasks.filter((task) => task.id !== vars.taskId),
              };
            }
            const withoutMoved = col.tasks.filter((task) => task.id !== vars.taskId);
            const updatedTasks = [
              ...withoutMoved,
              { ...result.task, columnId: vars.targetColumnId },
            ]
              .map((task) => {
                const posItem = posById.get(task.id);
                return posItem
                  ? { ...task, position: posItem.position, columnId: posItem.columnId }
                  : task;
              })
              .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
            return { ...col, tasks: updatedTasks };
          });
          return { ...current, columns: nextColumns };
        });
        if (result.rebalanced) {
          await queryClient.invalidateQueries({ queryKey: boardKey });
        }
      }
      await invalidateActivity();
    },
    onError: async (err, vars) => {
      if (pendingMovesRef.current === 1 && vars.previousBoard) {
        queryClient.setQueryData(boardKey, vars.previousBoard);
      } else {
        await queryClient.invalidateQueries({ queryKey: boardKey });
      }
      toast.add({
        title: 'Could not move task',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
    onSettled: () => {
      pendingMovesRef.current = Math.max(0, pendingMovesRef.current - 1);
      if (pendingMovesRef.current === 0) {
        flushDeferredBoardSync();
      }
    },
  });

  const updateBoardMutation = useMutation({
    mutationFn: (payload: UpdateBoardPayload) => updateBoard(workspaceId, boardId, payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: boardKey }),
        queryClient.invalidateQueries({ queryKey: kanbanKeys.boards(workspaceId) }),
        invalidateActivity(),
      ]);
      setEditBoardOpen(false);
      toast.add({ title: 'Board updated', type: 'success' });
    },
    onError: (err) => {
      setBoardEditError(getApiErrorMessage(err, 'Failed to update board.'));
    },
  });

  const deleteBoardMutation = useMutation({
    mutationFn: () => deleteBoard(workspaceId, boardId),
    onSuccess: async (message) => {
      setDeleteBoardOpen(false);
      queryClient.removeQueries({ queryKey: boardKey });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: kanbanKeys.boards(workspaceId) }),
        queryClient.invalidateQueries({
          queryKey: kanbanKeys.workspaceActivity(workspaceId),
        }),
      ]);
      toast.add({
        title: 'Board deleted',
        description: message,
        type: 'info',
      });
      router.replace(`/workspaces/${workspaceId}`);
    },
    onError: (err) => {
      toast.add({
        title: 'Could not delete board',
        description: getApiErrorMessage(err),
        type: 'error',
      });
    },
  });

  function clearFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setPriorityFilter('');
    setAssigneeFilter('');
    setLabelFilter('');
  }

  function handleLabelDeleted(deletedLabelId: string) {
    if (labelFilter === deletedLabelId) {
      setLabelFilter('');
    }
  }

  function handleDragStart(event: DragStartEvent) {
    if (isFilterActive) return;
    const currentBoard = queryClient.getQueryData<BoardDetailDto>(boardKey) ?? boardQuery.data;
    if (!currentBoard) return;

    const rawId = String(event.active.id);
    if (rawId.startsWith('col:')) {
      if (!canManageBoard) return;
      const columnId = rawId.slice(4);
      const col = currentBoard.columns.find((c) => c.id === columnId);
      if (!col) return;
      isDraggingRef.current = true;
      setDragBoard(currentBoard);
      setActiveDrag({ type: 'column', column: col });
      return;
    }

    if (rawId.startsWith('task:')) {
      const taskId = rawId.slice(5);
      const located = findColumnByTaskId(currentBoard, taskId);
      if (!located) return;
      isDraggingRef.current = true;
      dragOriginRef.current = {
        taskId,
        columnId: located.column.id,
        index: located.taskIndex,
      };
      setDragBoard(currentBoard);
      setActiveDrag({ type: 'task', task: located.column.tasks[located.taskIndex] });
    }
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over || isFilterActive) return;

    const activeRawId = String(active.id);
    const overRawId = String(over.id);

    if (!activeRawId.startsWith('task:') || activeRawId === overRawId) return;
    const taskId = activeRawId.slice(5);

    setDragBoard((prevBoard) => {
      if (!prevBoard) return prevBoard;

      const activeLocated = findColumnByTaskId(prevBoard, taskId);
      if (!activeLocated) return prevBoard;

      let targetColumnId: string | null = null;
      let insertIndex = 0;

      if (overRawId.startsWith('task:')) {
        const overTaskId = overRawId.slice(5);
        const overLocated = findColumnByTaskId(prevBoard, overTaskId);
        if (!overLocated) return prevBoard;
        targetColumnId = overLocated.column.id;

        if (activeLocated.column.id === targetColumnId) {
          return prevBoard;
        }

        const activeTop = active.rect.current.translated?.top ?? 0;
        const isBelowOver = activeTop > over.rect.top + over.rect.height / 2;
        insertIndex = isBelowOver ? overLocated.taskIndex + 1 : overLocated.taskIndex;
      } else {
        targetColumnId = getColumnIdFromDndId(overRawId);
        if (!targetColumnId || activeLocated.column.id === targetColumnId) {
          return prevBoard;
        }
        const targetColumn = prevBoard.columns.find((col) => col.id === targetColumnId);
        if (!targetColumn) return prevBoard;
        insertIndex = targetColumn.tasks.length;
      }

      const result = moveTaskInBoard(prevBoard, taskId, targetColumnId, insertIndex);
      return result.didChange ? result.nextBoard : prevBoard;
    });
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    const workingBoard = dragBoard ?? boardQuery.data ?? null;
    const previousBoard = queryClient.getQueryData<BoardDetailDto>(boardKey);
    const origin = dragOriginRef.current;

    isDraggingRef.current = false;
    setActiveDrag(null);
    setDragBoard(null);
    dragOriginRef.current = null;

    if (!over || !workingBoard || isFilterActive) {
      flushDeferredBoardSync();
      return;
    }

    const activeRawId = String(active.id);
    const overRawId = String(over.id);

    if (activeRawId.startsWith('col:')) {
      if (!canManageBoard) {
        flushDeferredBoardSync();
        return;
      }
      const columnId = activeRawId.slice(4);
      let targetColumnId = getColumnIdFromDndId(overRawId);

      if (!targetColumnId && overRawId.startsWith('task:')) {
        const overTaskLocated = findColumnByTaskId(workingBoard, overRawId.slice(5));
        targetColumnId = overTaskLocated?.column.id ?? null;
      }

      if (!targetColumnId || targetColumnId === columnId) {
        flushDeferredBoardSync();
        return;
      }

      const targetIndex = workingBoard.columns.findIndex((col) => col.id === targetColumnId);
      if (targetIndex === -1) {
        flushDeferredBoardSync();
        return;
      }

      const result = moveColumnInBoard(workingBoard, columnId, targetIndex);
      if (!result.didChange) {
        flushDeferredBoardSync();
        return;
      }

      queryClient.setQueryData(boardKey, result.nextBoard);
      pendingMovesRef.current += 1;
      reorderColumnMutation.mutate({
        columnId,
        prevColumnId: result.prevColumnId,
        nextColumnId: result.nextColumnId,
        previousBoard,
      });
      return;
    }

    if (activeRawId.startsWith('task:')) {
      const taskId = activeRawId.slice(5);
      const previewLocated = findColumnByTaskId(workingBoard, taskId);
      if (!previewLocated) {
        flushDeferredBoardSync();
        return;
      }

      let targetColumnId = previewLocated.column.id;
      let targetIndex = previewLocated.taskIndex;

      if (overRawId.startsWith('task:')) {
        const overTaskId = overRawId.slice(5);
        if (overTaskId !== taskId) {
          const overLocated = findColumnByTaskId(workingBoard, overTaskId);
          if (overLocated) {
            targetColumnId = overLocated.column.id;
            targetIndex = overLocated.taskIndex;
          }
        }
      } else {
        const overColumnId = getColumnIdFromDndId(overRawId);
        if (overColumnId && overColumnId !== previewLocated.column.id) {
          const targetCol = workingBoard.columns.find((col) => col.id === overColumnId);
          if (targetCol) {
            targetColumnId = overColumnId;
            targetIndex = targetCol.tasks.length;
          }
        }
      }

      if (
        origin &&
        origin.taskId === taskId &&
        origin.columnId === targetColumnId &&
        origin.index === targetIndex
      ) {
        flushDeferredBoardSync();
        return;
      }

      const moved = moveTaskInBoard(workingBoard, taskId, targetColumnId, targetIndex);
      const finalBoard = moved.nextBoard;

      const finalCol = finalBoard.columns.find((col) => col.id === targetColumnId);
      if (!finalCol) {
        flushDeferredBoardSync();
        return;
      }
      const finalIdx = finalCol.tasks.findIndex((task) => task.id === taskId);
      if (finalIdx === -1) {
        flushDeferredBoardSync();
        return;
      }

      const prevTaskId = finalIdx > 0 ? finalCol.tasks[finalIdx - 1].id : null;
      const nextTaskId =
        finalIdx < finalCol.tasks.length - 1 ? finalCol.tasks[finalIdx + 1].id : null;

      queryClient.setQueryData(boardKey, finalBoard);
      pendingMovesRef.current += 1;
      moveTaskMutation.mutate({
        taskId,
        targetColumnId,
        prevTaskId,
        nextTaskId,
        previousBoard,
      });
      return;
    }

    flushDeferredBoardSync();
  }

  function handleDragCancel() {
    isDraggingRef.current = false;
    setActiveDrag(null);
    setDragBoard(null);
    dragOriginRef.current = null;
    flushDeferredBoardSync();
  }

  function handleAddColumnSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = newColumnTitle.trim();
    if (!trimmed) return;
    addColumnMutation.mutate(trimmed);
  }

  function handleOpenEditBoard(board: BoardDetailDto) {
    setBoardTitleDraft(board.title);
    setBoardDescDraft(board.description ?? '');
    setBoardEditError(null);
    setEditBoardOpen(true);
  }

  function handleSaveBoardEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const current = boardQuery.data;
    if (!current) return;
    setBoardEditError(null);

    const trimmedTitle = boardTitleDraft.trim();
    const trimmedDesc = boardDescDraft.trim();

    if (trimmedTitle.length < 2 || trimmedTitle.length > 100) {
      setBoardEditError('Board title must be between 2 and 100 characters.');
      return;
    }
    if (trimmedDesc.length > 500) {
      setBoardEditError('Description must be at most 500 characters.');
      return;
    }

    const payload: UpdateBoardPayload = {};
    if (trimmedTitle !== current.title) payload.title = trimmedTitle;
    const nextDesc = trimmedDesc === '' ? null : trimmedDesc;
    if (nextDesc !== current.description) payload.description = nextDesc;

    if (Object.keys(payload).length === 0) {
      toast.add({
        title: 'No changes',
        description: 'Update title or description before saving.',
        type: 'info',
      });
      return;
    }

    updateBoardMutation.mutate(payload);
  }

  if (boardQuery.isLoading) {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-96" />
        </div>
        <div className="flex gap-4 overflow-x-auto pb-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-80 w-80 shrink-0 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (boardQuery.isError || !boardQuery.data) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
          <CircleAlertIcon className="size-8 text-destructive" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium">Unable to load board</p>
            <p className="max-w-md text-sm text-muted-foreground">
              {getApiErrorMessage(
                boardQuery.error,
                'This board may have been deleted or you no longer have access.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link
              href={`/workspaces/${workspaceId}`}
              className={cn(buttonVariants({ variant: 'outline' }))}
            >
              <ArrowLeftIcon className="size-4" aria-hidden="true" />
              Back to workspace
            </Link>
            <Button onClick={() => boardQuery.refetch()}>Retry</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const baseBoard = dragBoard ?? boardQuery.data;
  const matchedTaskIds =
    hasAppliedFilters && filteredTasksQuery.data
      ? new Set(filteredTasksQuery.data.map((task) => task.id))
      : null;

  const displayedBoard: BoardDetailDto =
    matchedTaskIds !== null
      ? {
          ...baseBoard,
          columns: baseBoard.columns.map((col) => ({
            ...col,
            tasks: col.tasks.filter((task) => matchedTaskIds.has(task.id)),
          })),
        }
      : baseBoard;

  const totalTasks = baseBoard.columns.reduce((sum, col) => sum + col.tasks.length, 0);
  const visibleTasks = displayedBoard.columns.reduce(
    (sum, col) => sum + col.tasks.length,
    0
  );
  const columnIds = displayedBoard.columns.map((col) => `col:${col.id}`);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <Link
            href={`/workspaces/${workspaceId}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
            Back to {workspaceQuery.data?.name ?? 'workspace'}
          </Link>
          <h1 className="truncate text-2xl font-semibold tracking-tight">
            {baseBoard.title}
          </h1>
          {baseBoard.description && (
            <p className="max-w-2xl text-sm text-muted-foreground">
              {baseBoard.description}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-0.5">
            <p className="text-xs text-muted-foreground">
              {baseBoard.columns.length} columns · {totalTasks} tasks
              {!canManageBoard && ' · Drag tasks to update status'}
            </p>
            <BoardPresenceBar
              connectionStatus={connectionStatus}
              users={onlineUsers}
              currentUserId={user?.id ?? ''}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setManageLabelsOpen(true)}
          >
            <TagIcon className="size-3.5" aria-hidden="true" />
            Labels ({boardQuery.data.labels.length})
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setActivityDrawerOpen(true)}
          >
            <HistoryIcon className="size-3.5" aria-hidden="true" />
            Activity
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              boardQuery.refetch();
              if (hasAppliedFilters) filteredTasksQuery.refetch();
            }}
            disabled={boardQuery.isFetching}
          >
            <RefreshCwIcon
              className={cn('size-3.5', boardQuery.isFetching && 'animate-spin')}
              aria-hidden="true"
            />
            Refresh
          </Button>

          {canManageBoard && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleOpenEditBoard(boardQuery.data)}
              >
                <PencilIcon className="size-3.5" aria-hidden="true" />
                Edit
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setDeleteBoardOpen(true)}
              >
                <Trash2Icon className="size-3.5" aria-hidden="true" />
                Delete
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-xl border bg-card p-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label="Search tasks"
              placeholder="Search tasks by title or description..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-8"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | '')}
              className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <option value="">All priorities</option>
              {TASK_PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <select
              aria-label="Filter by assignee"
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <option value="">All assignees</option>
              {members.map((member) => (
                <option key={member.userId} value={member.userId}>
                  {member.user.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              aria-label="Filter by label"
              value={labelFilter}
              onChange={(e) => setLabelFilter(e.target.value)}
              className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <option value="">All labels</option>
              {boardQuery.data.labels.map((label) => (
                <option key={label.id} value={label.id}>
                  {label.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end lg:col-span-1">
            {isFilterActive && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="w-full lg:w-auto"
              >
                <XIcon className="size-3.5" aria-hidden="true" />
                Clear
              </Button>
            )}
          </div>
        </div>

        {isFilterActive && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              {filteredTasksQuery.isFetching ? (
                <Loader2Icon className="size-3.5 animate-spin" aria-hidden="true" />
              ) : null}
              <span>
                {filteredTasksQuery.isError
                  ? getApiErrorMessage(filteredTasksQuery.error, 'Filter failed.')
                  : `Showing ${visibleTasks} of ${totalTasks} tasks`}
              </span>
            </div>
            <Badge variant="outline" className="text-[11px] font-normal">
              Drag-and-drop paused while filters are active
            </Badge>
          </div>
        )}
      </div>

      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="flex items-start gap-4 overflow-x-auto pb-6">
          <SortableContext items={columnIds} strategy={horizontalListSortingStrategy}>
            {displayedBoard.columns.map((column) => (
              <KanbanColumn
                key={column.id}
                column={column}
                canManageColumns={canManageBoard}
                dragDisabled={isFilterActive}
                onOpenCreateTask={(col) => {
                  setEditingTask(null);
                  setTaskDialogColumn(col);
                  setTaskDialogOpen(true);
                }}
                onSelectTask={(task) => {
                  const col =
                    baseBoard.columns.find((c) => c.id === task.columnId) ?? null;
                  setTaskDialogColumn(col);
                  setEditingTask(task);
                  setTaskDialogOpen(true);
                }}
                onQuickCreateTask={async (columnId, title) => {
                  await quickCreateTaskMutation.mutateAsync({ columnId, title });
                }}
                onRenameColumn={async (columnId, title) => {
                  await renameColumnMutation.mutateAsync({ columnId, title });
                }}
                onRequestDeleteColumn={(col) => setDeleteColumnTarget(col)}
              />
            ))}
          </SortableContext>

          {canManageBoard && (
            <div className="w-72 shrink-0">
              {isAddingColumn ? (
                <form
                  onSubmit={handleAddColumnSubmit}
                  className="space-y-2.5 rounded-xl border bg-card p-3 shadow-xs"
                >
                  <Input
                    autoFocus
                    placeholder="Column title (e.g. Review)"
                    value={newColumnTitle}
                    onChange={(e) => setNewColumnTitle(e.target.value)}
                    disabled={addColumnMutation.isPending}
                    maxLength={80}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setNewColumnTitle('');
                        setIsAddingColumn(false);
                      }
                    }}
                  />
                  <div className="flex items-center gap-2">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={addColumnMutation.isPending || !newColumnTitle.trim()}
                    >
                      {addColumnMutation.isPending && (
                        <Loader2Icon className="size-3.5 animate-spin" aria-hidden="true" />
                      )}
                      Add column
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Cancel adding column"
                      disabled={addColumnMutation.isPending}
                      onClick={() => {
                        setNewColumnTitle('');
                        setIsAddingColumn(false);
                      }}
                    >
                      <XIcon className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </form>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 w-full justify-start border-dashed bg-transparent text-muted-foreground hover:text-foreground"
                  onClick={() => setIsAddingColumn(true)}
                >
                  <PlusIcon className="size-4" aria-hidden="true" />
                  Add column
                </Button>
              )}
            </div>
          )}
        </div>

        <DragOverlay>
          {activeDrag?.type === 'task' ? (
            <div className="w-[18.75rem]">
              <KanbanTaskCard task={activeDrag.task} onSelect={() => {}} isOverlay />
            </div>
          ) : activeDrag?.type === 'column' ? (
            <KanbanColumn
              column={activeDrag.column}
              canManageColumns={false}
              onOpenCreateTask={() => {}}
              onSelectTask={() => {}}
              onQuickCreateTask={async () => {}}
              onRenameColumn={async () => {}}
              onRequestDeleteColumn={() => {}}
              isOverlay
            />
          ) : null}
        </DragOverlay>
      </DndContext>

      <TaskDialog
        open={taskDialogOpen}
        onOpenChange={setTaskDialogOpen}
        workspaceId={workspaceId}
        boardId={boardId}
        columnId={editingTask ? editingTask.columnId : taskDialogColumn?.id ?? null}
        columnTitle={taskDialogColumn?.title}
        task={editingTask}
        members={members}
        boardLabels={boardQuery.data.labels}
        currentUserId={user?.id ?? ''}
        myRole={myRole}
        onLabelDeleted={handleLabelDeleted}
      />

      <ManageLabelsDialog
        open={manageLabelsOpen}
        onOpenChange={setManageLabelsOpen}
        workspaceId={workspaceId}
        boardId={boardId}
        labels={boardQuery.data.labels}
        onLabelDeleted={handleLabelDeleted}
      />

      <BoardActivityDrawer
        open={activityDrawerOpen}
        onClose={() => setActivityDrawerOpen(false)}
        workspaceId={workspaceId}
        boardId={boardId}
      />

      <Dialog
        open={editBoardOpen}
        onOpenChange={(open) => {
          if (!open && !updateBoardMutation.isPending) {
            setEditBoardOpen(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit board</DialogTitle>
            <DialogDescription>
              Update the title or description for this board.
            </DialogDescription>
          </DialogHeader>
          <form id="edit-board-form" onSubmit={handleSaveBoardEdit} className="space-y-4">
            {boardEditError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{boardEditError}</span>
              </div>
            )}
            <div className="space-y-1.5">
              <label htmlFor="edit-board-title" className="text-sm font-medium">
                Title
              </label>
              <Input
                id="edit-board-title"
                value={boardTitleDraft}
                onChange={(e) => setBoardTitleDraft(e.target.value)}
                disabled={updateBoardMutation.isPending}
                maxLength={100}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="edit-board-desc" className="text-sm font-medium">
                Description
              </label>
              <textarea
                id="edit-board-desc"
                rows={3}
                value={boardDescDraft}
                onChange={(e) => setBoardDescDraft(e.target.value)}
                disabled={updateBoardMutation.isPending}
                maxLength={500}
                placeholder="No description"
                className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
              />
            </div>
          </form>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditBoardOpen(false)}
              disabled={updateBoardMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="edit-board-form"
              disabled={updateBoardMutation.isPending}
            >
              {updateBoardMutation.isPending && (
                <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
              )}
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleteBoardOpen}
        onOpenChange={(open) => {
          if (!open && !deleteBoardMutation.isPending) {
            setDeleteBoardOpen(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete board?</DialogTitle>
            <DialogDescription>
              &ldquo;{boardQuery.data.title}&rdquo; and all of its columns, tasks, labels,
              and comments will be permanently deleted.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteBoardOpen(false)}
              disabled={deleteBoardMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => deleteBoardMutation.mutate()}
              disabled={deleteBoardMutation.isPending}
            >
              {deleteBoardMutation.isPending && (
                <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
              )}
              Delete board
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleteColumnTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleteColumnMutation.isPending) {
            setDeleteColumnTarget(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete column?</DialogTitle>
            <DialogDescription>
              Deleting &ldquo;{deleteColumnTarget?.title}&rdquo; will also delete all{' '}
              {deleteColumnTarget?.tasks.length ?? 0} task(s) inside it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteColumnTarget(null)}
              disabled={deleteColumnMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (deleteColumnTarget) {
                  deleteColumnMutation.mutate(deleteColumnTarget.id);
                }
              }}
              disabled={deleteColumnMutation.isPending}
            >
              {deleteColumnMutation.isPending && (
                <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
              )}
              Delete column
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
