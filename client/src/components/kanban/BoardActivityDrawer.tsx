'use client';

import { HistoryIcon, XIcon } from 'lucide-react';
import { useEffect } from 'react';
import { ActivityFeed } from '@/components/kanban/ActivityFeed';
import { Button } from '@/components/ui/button';

interface BoardActivityDrawerProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  boardId: string;
}

export function BoardActivityDrawer({
  open,
  onClose,
  workspaceId,
  boardId,
}: BoardActivityDrawerProps) {
  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Board activity"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l bg-background shadow-xl"
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b px-4">
          <div className="flex items-center gap-2">
            <HistoryIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Board activity</h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close activity panel"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <ActivityFeed scope="board" workspaceId={workspaceId} boardId={boardId} />
        </div>
      </aside>
    </div>
  );
}
