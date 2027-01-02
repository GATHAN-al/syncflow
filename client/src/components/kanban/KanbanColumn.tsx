'use client';

import { useDroppable } from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  GripVerticalIcon,
  Loader2Icon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { KanbanTaskCard, SortableTaskCard } from '@/components/kanban/KanbanTaskCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { BoardTaskDto, ColumnWithTasksDto } from '@/types/kanban';

interface KanbanColumnProps {
  column: ColumnWithTasksDto;
  canManageColumns: boolean;
  onOpenCreateTask: (column: ColumnWithTasksDto) => void;
  onSelectTask: (task: BoardTaskDto) => void;
  onQuickCreateTask: (columnId: string, title: string) => Promise<void>;
  onRenameColumn: (columnId: string, title: string) => Promise<void>;
  onRequestDeleteColumn: (column: ColumnWithTasksDto) => void;
  isOverlay?: boolean;
  dragDisabled?: boolean;
}

export function KanbanColumn({
  column,
  canManageColumns,
  onOpenCreateTask,
  onSelectTask,
  onQuickCreateTask,
  onRenameColumn,
  onRequestDeleteColumn,
  isOverlay = false,
  dragDisabled = false,
}: KanbanColumnProps) {
  const {
    attributes,
    listeners,
    setNodeRef: setSortableRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `col:${column.id}`,
    data: {
      type: 'column',
      columnId: column.id,
    },
    disabled: !canManageColumns || isOverlay || dragDisabled,
  });

  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `col-drop:${column.id}`,
    data: {
      type: 'column-drop',
      columnId: column.id,
    },
    disabled: isOverlay || dragDisabled,
  });

  const [isRenaming, setIsRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState(column.title);
  const [isSavingTitle, setIsSavingTitle] = useState(false);
  const renameInputRef = useRef<HTMLInputElement>(null);

  const [isAddingTask, setIsAddingTask] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [isCreatingTask, setIsCreatingTask] = useState(false);
  const quickInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftTitle(column.title);
  }, [column.title]);

  useEffect(() => {
    if (isRenaming) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [isRenaming]);

  useEffect(() => {
    if (isAddingTask) {
      quickInputRef.current?.focus();
    }
  }, [isAddingTask]);

  async function handleSaveRename(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = draftTitle.trim();
    if (!trimmed) {
      setDraftTitle(column.title);
      setIsRenaming(false);
      return;
    }
    if (trimmed === column.title) {
      setIsRenaming(false);
      return;
    }

    setIsSavingTitle(true);
    try {
      await onRenameColumn(column.id, trimmed);
      setIsRenaming(false);
    } finally {
      setIsSavingTitle(false);
    }
  }

  async function handleQuickAdd(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;

    setIsCreatingTask(true);
    try {
      await onQuickCreateTask(column.id, trimmed);
      setQuickTitle('');
      setIsAddingTask(false);
    } finally {
      setIsCreatingTask(false);
    }
  }

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const taskIds = column.tasks.map((task) => `task:${task.id}`);

  return (
    <div
      ref={isOverlay ? undefined : setSortableRef}
      style={isOverlay ? undefined : style}
      className={cn(
        'flex max-h-[calc(100vh-17rem)] w-80 shrink-0 flex-col rounded-xl border bg-muted/50',
        isDragging && 'opacity-40',
        isOverlay && 'rotate-1 border-primary/40 bg-muted shadow-xl ring-2 ring-primary/15'
      )}
    >
      <div className="flex items-center gap-1.5 px-3 py-2.5">
        {canManageColumns && !isOverlay && !dragDisabled && (
          <button
            type="button"
            aria-label={`Reorder column ${column.title}`}
            className="flex size-6 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVerticalIcon className="size-4" aria-hidden="true" />
          </button>
        )}

        {isRenaming ? (
          <form onSubmit={handleSaveRename} className="flex flex-1 items-center gap-1">
            <Input
              ref={renameInputRef}
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              disabled={isSavingTitle}
              maxLength={80}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setDraftTitle(column.title);
                  setIsRenaming(false);
                }
              }}
              className="h-7 bg-background text-sm font-semibold"
            />
            <Button type="submit" size="xs" disabled={isSavingTitle}>
              {isSavingTitle ? (
                <Loader2Icon className="size-3 animate-spin" aria-hidden="true" />
              ) : (
                'Save'
              )}
            </Button>
          </form>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-foreground">
              {column.title}
            </h3>
            <Badge variant="secondary" className="h-5 px-1.5 text-[11px] font-medium">
              {column.tasks.length}
            </Badge>
          </div>
        )}

        {canManageColumns && !isOverlay && !isRenaming && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Column actions for ${column.title}`}
                />
              }
            >
              <MoreHorizontalIcon className="size-4" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => onOpenCreateTask(column)}>
                  <PlusIcon className="size-4" aria-hidden="true" />
                  Add task (full)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setIsRenaming(true)}>
                  <PencilIcon className="size-4" aria-hidden="true" />
                  Rename column
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => onRequestDeleteColumn(column)}
                >
                  <Trash2Icon className="size-4" aria-hidden="true" />
                  Delete column
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <div
        ref={isOverlay ? undefined : setDropRef}
        className={cn(
          'flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-2.5 transition-colors',
          isOver &&
            !isOverlay &&
            !dragDisabled &&
            'rounded-lg bg-primary/5 ring-1 ring-inset ring-primary/25'
        )}
      >
        {isOverlay ? (
          column.tasks.slice(0, 4).map((task) => (
            <KanbanTaskCard key={task.id} task={task} onSelect={() => {}} isOverlay />
          ))
        ) : (
          <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
            {column.tasks.map((task) => (
              <SortableTaskCard
                key={task.id}
                task={task}
                onSelect={onSelectTask}
                dragDisabled={dragDisabled}
              />
            ))}
          </SortableContext>
        )}

        {column.tasks.length === 0 && !isAddingTask && (
          <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border/80 px-3 py-6 text-center text-xs text-muted-foreground">
            {dragDisabled ? 'No matching tasks' : 'Drop tasks here'}
          </div>
        )}
      </div>

      {!isOverlay && (
        <div className="border-t border-border/60 p-2">
          {isAddingTask ? (
            <form onSubmit={handleQuickAdd} className="space-y-2">
              <Input
                ref={quickInputRef}
                placeholder="Enter task title..."
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                disabled={isCreatingTask}
                maxLength={160}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setQuickTitle('');
                    setIsAddingTask(false);
                  }
                }}
                className="h-8 bg-background text-sm"
              />
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  <Button
                    type="submit"
                    size="xs"
                    disabled={isCreatingTask || !quickTitle.trim()}
                  >
                    {isCreatingTask && (
                      <Loader2Icon className="size-3 animate-spin" aria-hidden="true" />
                    )}
                    Add
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Cancel adding task"
                    disabled={isCreatingTask}
                    onClick={() => {
                      setQuickTitle('');
                      setIsAddingTask(false);
                    }}
                  >
                    <XIcon className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  title="Open full task form"
                  disabled={isCreatingTask}
                  onClick={() => {
                    setQuickTitle('');
                    setIsAddingTask(false);
                    onOpenCreateTask(column);
                  }}
                >
                  <SlidersHorizontalIcon className="size-3" aria-hidden="true" />
                  Details
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="flex-1 justify-start text-muted-foreground hover:text-foreground"
                onClick={() => setIsAddingTask(true)}
              >
                <PlusIcon className="size-4" aria-hidden="true" />
                Add task
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title="Create task with full details"
                aria-label={`Create detailed task in ${column.title}`}
                onClick={() => onOpenCreateTask(column)}
              >
                <SlidersHorizontalIcon
                  className="size-3.5 text-muted-foreground"
                  aria-hidden="true"
                />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
