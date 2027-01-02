import { LayersIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-muted/30 px-4 py-10">
      <Link
        href="/"
        className="mb-6 flex items-center gap-2 text-foreground transition-opacity hover:opacity-80"
      >
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <LayersIcon className="size-4" aria-hidden="true" />
        </span>
        <span className="text-lg font-semibold tracking-tight">SyncFlow</span>
      </Link>

      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
