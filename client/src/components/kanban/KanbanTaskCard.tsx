'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CalendarIcon } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  formatDueDate,
  getPriorityBadgeClass,
  getPriorityLabel,
  isDueDateOverdue,
} from '@/lib/kanban-api';
import { cn } from '@/lib/utils';
import { getInitials } from '@/lib/workspace-api';
import type { BoardTaskDto } from '@/types/kanban';

interface KanbanTaskCardProps {
  task: BoardTaskDto;
  onSelect: (task: BoardTaskDto) => void;
  isOverlay?: boolean;
  dragDisabled?: boolean;
}

export function KanbanTaskCard({
  task,
  onSelect,
  isOverlay = false,
  dragDisabled = false,
}: KanbanTaskCardProps) {
  const overdue = isDueDateOverdue(task.dueDate);

  return (
    <div
      role="button"
      tabIndex={isOverlay ? -1 : 0}
      onClick={() => {
        if (!isOverlay) onSelect(task);
      }}
      onKeyDown={(e) => {
        if (isOverlay) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(task);
        }
      }}
      className={cn(
        'group rounded-xl border bg-card p-3 text-left shadow-xs transition-colors outline-none select-none',
        'hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
        isOverlay
          ? 'cursor-grabbing border-primary/40 shadow-lg ring-2 ring-primary/15'
          : dragDisabled
            ? 'cursor-pointer'
            : 'cursor-grab active:cursor-grabbing'
      )}
    >
      {task.labels.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1">
          {task.labels.map((label) => (
            <span
              key={label.id}
              className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium text-foreground"
            >
              <span
                className="size-1.5 rounded-full"
                style={{ backgroundColor: label.color }}
                aria-hidden="true"
              />
              {label.name}
            </span>
          ))}
        </div>
      )}

      <p className="line-clamp-3 text-sm font-medium leading-snug text-card-foreground">
        {task.title}
      </p>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge
            variant="outline"
            className={cn(
              'h-5 px-1.5 text-[10px] font-medium',
              getPriorityBadgeClass(task.priority)
            )}
          >
            {getPriorityLabel(task.priority)}
          </Badge>

          {task.dueDate && (
            <span
              className={cn(
                'inline-flex items-center gap-1 text-[11px]',
                overdue ? 'font-medium text-destructive' : 'text-muted-foreground'
              )}
            >
              <CalendarIcon className="size-3" aria-hidden="true" />
              {formatDueDate(task.dueDate)}
            </span>
          )}
        </div>

        {task.assignee && (
          <Avatar size="sm" title={`Assigned to ${task.assignee.name}`}>
            {task.assignee.avatarUrl && (
              <AvatarImage src={task.assignee.avatarUrl} alt={task.assignee.name} />
            )}
            <AvatarFallback className="text-[10px]">
              {getInitials(task.assignee.name)}
            </AvatarFallback>
          </Avatar>
        )}
      </div>
    </div>
  );
}

interface SortableTaskCardProps {
  task: BoardTaskDto;
  onSelect: (task: BoardTaskDto) => void;
  dragDisabled?: boolean;
}

export function SortableTaskCard({
  task,
  onSelect,
  dragDisabled = false,
}: SortableTaskCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({
      id: `task:${task.id}`,
      data: {
        type: 'task',
        taskId: task.id,
        columnId: task.columnId,
      },
      disabled: dragDisabled,
    });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(isDragging && 'opacity-35')}
      {...(dragDisabled ? {} : attributes)}
      {...(dragDisabled ? {} : listeners)}
    >
      <KanbanTaskCard task={task} onSelect={onSelect} dragDisabled={dragDisabled} />
    </div>
  );
}
