'use client';

import { useParams } from 'next/navigation';
import { Suspense } from 'react';
import { BoardView } from '@/components/kanban/BoardView';
import { Skeleton } from '@/components/ui/skeleton';

function BoardPageSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-96" />
      </div>
      <div className="flex gap-4 overflow-x-auto pb-4">
        <Skeleton className="h-80 w-80 shrink-0 rounded-xl" />
        <Skeleton className="h-80 w-80 shrink-0 rounded-xl" />
        <Skeleton className="h-80 w-80 shrink-0 rounded-xl" />
      </div>
    </div>
  );
}

function BoardPageContent() {
  const params = useParams<{ workspaceId: string; boardId: string }>();
  const workspaceId = typeof params?.workspaceId === 'string' ? params.workspaceId : '';
  const boardId = typeof params?.boardId === 'string' ? params.boardId : '';

  if (!workspaceId || !boardId) {
    return <BoardPageSkeleton />;
  }

  return <BoardView workspaceId={workspaceId} boardId={boardId} />;
}

export default function BoardPage() {
  return (
    <Suspense fallback={<BoardPageSkeleton />}>
      <BoardPageContent />
    </Suspense>
  );
}
