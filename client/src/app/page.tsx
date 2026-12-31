import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle className="text-2xl">SyncFlow</CardTitle>
          <CardDescription>
            Collaborative Project Management SaaS — Fase 1 foundation ready.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Client (Next.js App Router, Tailwind CSS, TanStack Query) dan server
          (Express 5, Prisma 8, Socket.io) siap dilanjutkan ke Fase 2:
          Autentikasi &amp; Session Management.
        </CardContent>
      </Card>
    </main>
  );
}
