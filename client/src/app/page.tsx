'use client';

import { LayersIcon, Loader2Icon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/components/providers/AuthProvider';

export default function HomePage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;
    router.replace(isAuthenticated ? '/workspaces' : '/login');
  }, [isAuthenticated, isLoading, router]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-muted/30 p-6">
      <div className="flex items-center gap-2 text-foreground">
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <LayersIcon className="size-4" aria-hidden="true" />
        </span>
        <span className="text-lg font-semibold tracking-tight">SyncFlow</span>
      </div>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
        <span>Loading workspace...</span>
      </div>
    </main>
  );
}
